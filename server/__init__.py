import argparse
import base64
import gzip
import hashlib
import io
import json
import ipaddress
import os
import re
import socket
import sqlite3
import ssl
import sys
import tempfile
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread, current_thread
from urllib.parse import urlsplit

from operativo import operativo_api
from operativo import operativo_store
from operativo.operativo_store import OperativoError

from .boards import PROJECT_NAMES, apply_mutation, validate_state
from .config_store import (
    RequestError, backup_config, exclusive_lock, read_config, read_recoverable_config, reject_json_constant,
    restore_config, write_atomic, write_config,
)
from .config_store import acquire_lock as acquire_lock
from .marketing_reports import (
    empty_marketing, parse_report_submission, put_report, sort_reports, validate_historical_reports, validate_marketing
)
from .office_google import GoogleBusinessError, business_performance
from . import marketing_campaigns as campaigns
from .marketing_campaigns import (
    CampaignError, apply_action, empty_campaigns, mission, new_campaign, recommend, validate_campaigns, write_text,
)
from .office_integrations import (
    MAX_PHOTO, ProviderError, facebook_page, facebook_publish, facebook_ready, google_maps_embed, google_maps_link,
    photo_kind,
)
from .office_layout import ASSET_DIGEST, BUSINESSES, MAX_OFFICE_PAYLOAD, empty_office, prepare_update, validate_office


BASE_DIR = str(Path(__file__).resolve().parents[1])
WEB_DIR = os.path.join(BASE_DIR, "web")
STATE_FILES = {
    "nancy": os.path.join(BASE_DIR, "project_state.json"),
    "lafra": os.path.join(BASE_DIR, "LAFRA", "project_state.json"),
}
STATE_EXAMPLE = os.path.join(BASE_DIR, "project_state.example.json")
OFFICE_FILE = os.path.join(BASE_DIR, "office_config.json")
OFFICE_LOCK_FILE = OFFICE_FILE + ".lock"
MARKETING_FILES = {
    "nancy": os.path.join(BASE_DIR, "Marketing", "reportes.json"),
    "lafra": os.path.join(BASE_DIR, "LAFRA", "Marketing", "reportes.json"),
}
CAMPAIGN_FILES = {business: os.path.join(os.path.dirname(path), "campana.json") for business, path in MARKETING_FILES.items()}
MAX_CAMPAIGN_PAYLOAD = 6 * 1024 * 1024  # foto de hasta 4 MB en base64
FACEBOOK_BUSINESS = {"nancy": "nancy-couture", "lafra": "lafra"}
OFFICE_ASSET_DIR = "office-assets"
PORT = 8080
STATIC_FILES = {
    "/", "/index.html", "/board.css", "/office-panels.css", "/styles.css", "/app.js", "/office.js",
    "/office-editor.js", "/office-theme.js", "/map-zoom.js",
    "/marketing.js", "/marketing-campana.js", "/estaciones.js", "/crm.js", "/map-motion.css", "/map-motion.js", "/mapa-lafra.jpg", "/mapa-limpio.png",
    "/icono.png",
    "/interior-motion.css", "/interior-motion.js",
    "/interior-nc.png", "/interior-lafra.png", "/interior-nc-limpio.png", "/interior-lafra-limpio.png",
    "/interior-sprites/personas.json",
    "/vendor/three.min.js", "/oficina-3d/inicio.js", "/oficina-3d/mundo.js", "/oficina-3d/motor.js",
    "/oficina-3d/kit.js", "/oficina-3d/muebles.js", "/oficina-3d/mapa.js", "/oficina-3d/interior-nc.js",
    "/oficina-3d/interior-lafra.js", "/oficina-3d/personas.js", "/oficina-3d/calle.js",
}
# El navegador solo ejecuta código de la propia oficina, aunque algún texto lograra colarse como HTML,
# y ninguna otra página puede meterla en un marco. El único marco externo es el mapa de Google.
SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        "media-src 'self' blob:; connect-src 'self'; frame-src https://www.google.com https://maps.google.com "
        "https://google.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
    ),
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}
# Más que los 10 s tras los que un celular revisa si su conexión sigue viva antes de reusarla para guardar.
IDLE_SECONDS = 20
SPRITE_PATH = re.compile(r"/(?:sprites|interior-sprites)/[a-zA-Z0-9][a-zA-Z0-9_-]*\.png")


def read_state(business="nancy"):
    try:
        return read_recoverable_config(STATE_FILES[business], lambda state: validate_state(state, business))
    except FileNotFoundError:
        if business != "lafra":
            raise
        state = read_config(STATE_EXAMPLE, validate_state)
        state["project"] = PROJECT_NAMES[business]
        for department in state["departments"].values():
            department["cards"].clear()
        return state


def read_office():
    try:
        return read_recoverable_config(OFFICE_FILE, validate_office)
    except FileNotFoundError:
        return empty_office()


def read_marketing(business="nancy"):
    try:
        config = read_recoverable_config(MARKETING_FILES[business], validate_marketing)
    except FileNotFoundError:
        return empty_marketing()
    config["reports"] = sort_reports(config["reports"])
    return config


def operativo_store_now():
    return operativo_store.local_now().replace(second=0, microsecond=0)


def operativo_store_today():
    return operativo_store.local_now().date()


def read_campaigns(business="nancy"):
    try:
        return read_recoverable_config(CAMPAIGN_FILES[business], validate_campaigns)
    except FileNotFoundError:
        return empty_campaigns()


def campaign_photo_path(business, name):
    return os.path.join(os.path.dirname(CAMPAIGN_FILES[business]), "campana-fotos", name)


def save_office(office, images):
    created = []
    try:
        if images:
            asset_folder = os.path.join(BASE_DIR, OFFICE_ASSET_DIR)
            os.makedirs(asset_folder, exist_ok=True)
            for digest, data in images.items():
                path = os.path.join(asset_folder, digest + ".png")
                if not os.path.exists(path):
                    write_atomic(data, path)
                    created.append(path)
        write_config(office, OFFICE_FILE, validate_office)
    except Exception as error:
        for path in created:
            try:
                os.remove(path)
            except FileNotFoundError:
                pass
            except OSError:
                error.add_note(f"No se pudo retirar la imagen {os.path.basename(path)}.")
        raise


def is_static_file(path):
    if path in STATIC_FILES:
        return True
    if not SPRITE_PATH.fullmatch(path):
        return False
    try:
        sprite = Path(WEB_DIR).resolve() / path.lstrip("/")
        return sprite.is_file() and sprite.resolve() == sprite
    except OSError:
        return False


@lru_cache(maxsize=32)
def compressed_file(path, modified, size):
    """Se comprime una vez por versión del archivo (fecha y tamaño)."""
    return gzip.compress(Path(path).read_bytes(), mtime=0)


def is_office_asset(path):
    prefix = f"/{OFFICE_ASSET_DIR}/"
    return (
        path.startswith(prefix)
        and path.endswith(".png")
        and ASSET_DIGEST.fullmatch(path[len(prefix):-4]) is not None
    )


class CoutureHandler(SimpleHTTPRequestHandler):
    server_version = "Oficina"  # Sin anunciar versiones de Python.
    sys_version = ""
    path = ""  # Una petición ilegible se rechaza antes de tener ruta.
    # Una conexión sirve para varias peticiones: en el celular cada conexión nueva cuesta dos viajes de ida
    # y vuelta (TCP y TLS) antes de pedir nada.
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True  # Encabezados y datos van en dos envíos: que el segundo no espere al primero.

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def guess_type(self, path):
        # Los módulos de la oficina en 3D solo cargan si llegan como JavaScript; en Windows el tipo
        # puede venir mal del registro, así que se fija aquí.
        if os.fspath(path).endswith(".js"):
            return "text/javascript"
        return super().guess_type(path)

    def translate_path(self, path):
        if is_office_asset(path):
            return os.path.join(BASE_DIR, path.lstrip("/"))
        return super().translate_path(path)

    def setup(self):
        if isinstance(self.request, ssl.SSLSocket):
            # El saludo TLS va aquí, en el hilo de esta conexión y con límite de tiempo. Hecho al aceptar,
            # una conexión que no terminaba de saludar (celular sin señal) congelaba al servidor entero.
            self.request.settimeout(10)
            self.request.do_handshake()
        super().setup()
        self.connection.settimeout(10)

    def parse_request(self):
        busy = getattr(self.server, "busy", None)
        if busy is not None:
            busy.add(current_thread())  # Ya trajo su petición: el cierre la deja terminar.
        self.connection.settimeout(10)
        if not super().parse_request():
            return False
        # Si se rechaza la petición sin leer sus datos, la conexión se cierra: de otro modo lo que quedó
        # sin leer se tomaría como la petición siguiente. read_payload la deja abierta cuando ya los leyó.
        self.keep_open = not self.close_connection and "Transfer-Encoding" not in self.headers
        if "Content-Length" in self.headers or "Transfer-Encoding" in self.headers:
            self.close_connection = True
        return True

    def handle_one_request(self):
        try:
            super().handle_one_request()
        finally:
            busy = getattr(self.server, "busy", None)
            if busy is not None:
                busy.discard(current_thread())  # Entre peticiones el cierre no la espera.
                if self.server.closing:
                    self.close_connection = True
            if not self.close_connection:
                self.connection.settimeout(IDLE_SECONDS)

    def allowed_host(self):
        port = self.server.server_port
        origin = getattr(self.server, "operativo_origin", None)
        if origin:
            return self.headers.get("Host", "").lower() == urlsplit(origin).netloc.lower()
        return self.headers.get("Host", "").lower() in {
            f"127.0.0.1:{port}",
            f"localhost:{port}",
        }

    def send_json(self, status, value, cookie=None):
        data = json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        if cookie:
            self.send_header("Set-Cookie", cookie + ("; Secure" if getattr(self.server, "operativo_origin", None) else ""))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def operativo_request(self, write, path, query):
        try:
            operativo_api.route(self, write, path, query)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, sqlite3.Error) as error:
            self.log_error("NC Operativo: %s", type(error).__name__)
            self.send_json(500, {"error": "No se pudo completar la operación."})

    def log_request(self, code="-", size="-"):
        if self.path.startswith((operativo_api.API, operativo_api.DEMO_API)):
            self.log_message('"%s /api/operativo" %s %s', self.command, code, size)
        else:
            super().log_request(code, size)

    def end_headers(self):
        if self.path == "/operativo/service-worker.js":
            self.send_header("Service-Worker-Allowed", "/operativo")
        for name, value in SECURITY_HEADERS.items():
            self.send_header(name, value)
        if self.close_connection:
            self.send_header("Connection", "close")
        if getattr(self, "revalidar", False):
            # Que el navegador pregunte antes de reusar su copia: tras una actualización no debe
            # mezclar un index.html nuevo con scripts viejos. Si no cambió, recibe un 304 sin datos.
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def protect_office(self, path):
        if not (path in ("/", "/index.html") or path.startswith("/api/") or is_office_asset(path)):
            return False
        try:
            allowed = operativo_api.office_administrator(self)
        except (OSError, sqlite3.Error):
            self.send_json(503, {"error": "No se pudo verificar el acceso a NC Admin."})
            return True
        if allowed:
            return False
        if path in ("/", "/index.html"):
            self.send_response(303)
            self.send_header("Location", "/operativo?panel=oficina")
            self.send_header("Content-Length", "0")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
        elif allowed is None:
            self.send_json(401, {"error": "Tu sesión venció. Vuelve a entrar a la oficina."})
        else:
            self.send_json(403, {"error": "Entra a la oficina con un usuario autorizado."})
        return True

    def foreign_origin(self):
        # Un navegador siempre dice desde qué página manda un cambio; los programas locales no lo envían.
        if self.headers.get("Origin") is None:
            return False
        try:
            operativo_api.require_same_origin(self)
        except OperativoError:
            return True
        return False

    def do_GET(self):
        self.serve_request(super().do_GET)

    def do_HEAD(self):
        self.serve_request(super().do_HEAD)

    def serve_request(self, serve):
        path, _, query = self.path.partition("?")
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif path.startswith((operativo_api.API, operativo_api.DEMO_API)):
            self.operativo_request(False, path, query)
        elif operativo_api.SHELL.fullmatch(path):
            self.path = "/operativo/index.html"
            self.serve_checked(serve)
        elif path in operativo_api.FILES:
            self.path = path
            self.serve_checked(serve)
        elif self.protect_office(path):
            return
        elif path == "/api/state":
            self.handle_business_request(query, self.handle_get_state)
        elif path == "/api/office":
            self.handle_get_office()
        elif path == "/api/marketing":
            self.handle_business_request(query, self.handle_get_marketing)
        elif path == "/api/marketing/campaign":
            self.handle_nancy_request(query, self.handle_get_campaign)
        elif path == "/api/marketing/campaign/photo":
            self.handle_get_campaign_photo("nancy")  # «?v=» solo cambia la dirección para que el navegador la recargue
        elif path == "/api/stations":
            self.handle_get_stations()
        else:
            self.serve_static(serve)

    def serve_static(self, serve):
        if not is_static_file(self.path) and not is_office_asset(self.path):
            self.send_error(404, "Página no encontrada")
            return
        if self.path == "/":
            self.path = "/index.html"
        self.serve_checked(serve)

    def serve_checked(self, serve):
        # Solo para esta respuesta: con la conexión abierta, la siguiente puede ser de la API.
        self.revalidar = True
        try:
            serve()
        finally:
            self.revalidar = False

    def send_head(self):
        # Al celular los textos de la app le llegan comprimidos; en la PC no hace falta.
        path = self.translate_path(self.path)
        if not (getattr(self, "revalidar", False) and getattr(self.server, "operativo_origin", None)
                and path.endswith((".html", ".js", ".css")) and "gzip" in self.headers.get("Accept-Encoding", "")):
            return super().send_head()
        try:
            stat = os.stat(path)
            data = compressed_file(path, stat.st_mtime_ns, stat.st_size)
        except OSError:
            return super().send_head()
        modified = self.date_time_string(stat.st_mtime)
        if self.headers.get("If-Modified-Since") == modified:
            return super().send_head()  # Sin cambios: responde 304.
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Last-Modified", modified)
        self.end_headers()
        return io.BytesIO(data)

    def do_POST(self):
        path, _, query = self.path.partition("?")
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif path.startswith((operativo_api.API, operativo_api.DEMO_API)):
            self.operativo_request(True, path, query)
        elif self.protect_office(path):
            return
        elif self.foreign_origin():
            self.send_json(403, {"error": "Abre la oficina en su dirección local."})
        elif path == "/api/state":
            self.handle_business_request(query, self.handle_mutate_state)
        elif path == "/api/office":
            self.handle_save_office()
        elif path == "/api/marketing":
            self.handle_business_request(query, self.handle_save_marketing)
        elif path == "/api/marketing/campaign":
            self.handle_nancy_request(query, self.handle_campaign_action)
        elif path == "/api/office/connections":
            self.handle_office_connection()
        elif path == "/api/backups":
            self.handle_backup()
        else:
            self.send_json(404, {"error": "Ruta no encontrada."})

    def handle_backup(self):
        try:
            operativo_api.require_same_origin(self)
            payload = self.read_payload()
            action, target = payload.get("action"), payload.get("target")
            if action not in ("backup", "restore") or not isinstance(target, str):
                raise RequestError(400, "Selecciona un respaldo y una acción válidos.")
            if action == "restore" and payload.get("confirmed") is not True:
                raise RequestError(400, "Confirma la restauración antes de continuar.")
            if target == "office":
                path, validate, lock = OFFICE_FILE, validate_office, OFFICE_LOCK_FILE
                versioned = True
            else:
                business, _, kind = target.partition("-")
                if business not in STATE_FILES or kind not in ("board", "marketing"):
                    raise RequestError(400, "Selecciona un respaldo válido.")
                versioned = kind == "marketing"
                if versioned:
                    path, validate = MARKETING_FILES[business], validate_marketing
                else:
                    path = STATE_FILES[business]
                    validate = partial(validate_state, business=business)
                lock = path + ".lock"

            with exclusive_lock(lock):
                if action == "backup":
                    backup_config(path, validate)
                    message = "Respaldo guardado en esta computadora."
                else:
                    restore_config(path, validate, versioned=versioned)
                    message = "Respaldo restaurado."
        except (RequestError, OperativoError) as error:
            self.send_json(error.status, {"error": str(error)})
        except FileNotFoundError:
            message = "Todavía no hay datos para respaldar." if action == "backup" else "Todavía no hay un respaldo."
            self.send_json(404, {"error": message})
        except ValueError:
            self.send_json(409, {"error": "El archivo no es válido. No se pudo completar la operación."})
        except OSError as error:
            self.log_error("Error en el respaldo: %s", type(error).__name__)
            self.send_json(500, {"error": "No se pudo completar la operación de respaldo."})
        else:
            self.send_json(200, {"message": message})

    def handle_business_request(self, query, handle):
        if query in ("", "business=nancy"):
            handle("nancy")
        elif query == "business=lafra":
            handle("lafra")
        else:
            self.send_json(400, {"error": "Selecciona un negocio válido."})

    def handle_nancy_request(self, query, handle):
        # La campaña redacta para Nancy Couture; LAFRA tendrá la suya con sus propios textos.
        if query in ("", "business=nancy"):
            handle("nancy")
        else:
            self.send_json(404, {"error": "La campaña de Marketing es solo para Nancy Couture por ahora."})

    def handle_get_state(self, business):
        try:
            self.send_json(200, read_state(business))
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo el estado: %s", error)
            self.send_json(500, {"error": "No se pudo leer un estado válido."})

    def handle_get_stations(self):
        try:
            self.send_json(200, operativo_api.stations_summary(self))
        except (OSError, sqlite3.Error) as error:
            self.log_error("Error leyendo los resúmenes de estaciones: %s", type(error).__name__)
            self.send_json(503, {"error": "No se pudo leer el resumen de pedidos."})

    def read_payload(self, limit=65536):
        if self.headers.get_content_type() != "application/json":
            raise RequestError(415, "Envía el cambio como JSON.")
        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 0 < length <= limit:
                raise ValueError("Tamaño inválido.")
            body = self.rfile.read(length)
            self.close_connection = not self.keep_open or len(body) < length
            payload = json.loads(body.decode("utf-8"), parse_constant=reject_json_constant)
            if not isinstance(payload, dict):
                raise ValueError("El cambio debe ser un objeto.")
            json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
        except (ValueError, TimeoutError):
            raise RequestError(400, "La solicitud no contiene un objeto JSON válido.") from None
        return payload

    def handle_mutate_state(self, business):
        try:
            payload = self.read_payload()
            path = STATE_FILES[business]
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with exclusive_lock(path + ".lock"):
                state = read_state(business)
                apply_mutation(state, payload, business)
                try:
                    validate_state(state, business)
                except ValueError as error:
                    raise RequestError(400, str(error)) from error
                write_config(state, path, lambda previous: validate_state(previous, business))
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
            return
        except (OSError, ValueError) as error:
            self.log_error("Error guardando el estado: %s", error)
            self.send_json(500, {"error": "No se pudo guardar el estado. Vuelve a cargarlo antes de reintentar."})
            return
        self.send_json(200, state)


    def handle_get_office(self):
        try:
            self.send_json(200, read_office())
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo la oficina: %s", error)
            self.send_json(500, {"error": "No se pudo leer la configuración de la oficina."})

    def handle_save_office(self):
        try:
            payload = self.read_payload(MAX_OFFICE_PAYLOAD)
            if payload.keys() - {"revision", "locations", "images"} or type(payload.get("revision")) is not int:
                raise RequestError(400, "La revisión de la oficina no es válida.")
            with exclusive_lock(OFFICE_LOCK_FILE):
                current = read_office()
                if current["revision"] != payload["revision"]:
                    raise RequestError(409, "La oficina cambió en otra ventana. Vuelve a abrir el editor.")
                try:
                    updated, images = prepare_update(current, payload)
                except ValueError as error:
                    raise RequestError(400, str(error)) from error
                save_office(updated, images)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
            return
        except (OSError, ValueError) as error:
            self.log_error("Error guardando la oficina: %s", error)
            self.send_json(500, {"error": "No se pudo guardar la configuración de la oficina."})
            return
        self.send_json(200, updated)

    def handle_get_marketing(self, business):
        try:
            config = read_marketing(business)
            path = os.path.join(os.path.dirname(MARKETING_FILES[business]), "reportes-historicos.json")
            config["historicalReports"] = []
            try:
                config["historicalReports"] = read_config(path, validate_historical_reports)
            except FileNotFoundError:
                pass
            except (OSError, RequestError, ValueError) as error:
                self.log_error("Error leyendo los reportes históricos de Marketing: %s", error)
            self.send_json(200, config)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo los reportes de Marketing: %s", error)
            self.send_json(500, {"error": "No se pudieron leer los reportes de Marketing."})

    def handle_save_marketing(self, business):
        try:
            payload = self.read_payload()
            try:
                revision, report = parse_report_submission(payload)
            except ValueError as error:
                raise RequestError(400, str(error)) from error

            path = MARKETING_FILES[business]
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with exclusive_lock(path + ".lock"):
                current = read_marketing(business)
                if current["revision"] != revision:
                    raise RequestError(409, "Los reportes cambiaron en otra ventana. Vuelve a cargar el panel.")
                updated = put_report(current, report)
                write_config(updated, path, validate_marketing)
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
            return
        except (OSError, ValueError) as error:
            self.log_error("Error guardando el reporte de Marketing: %s", error)
            self.send_json(500, {"error": "No se pudo guardar el reporte de Marketing."})
            return
        self.send_json(200, updated)

    def campaign_view(self, business, config):
        page_id = read_office()["locations"].get(business, {}).get("facebookPageId", "")
        view = dict(config, mission=mission(config, operativo_store_today()), checks=None,
                    facebook=facebook_ready(FACEBOOK_BUSINESS[business], page_id))
        if config["active"]:
            text = config["active"]["text"]
            view["checks"] = {"noMoney": not campaigns.mentions_money(text),
                              "noClients": not campaigns.mentions_phone(text) and not operativo_api.mentions_client(text)}
        return view

    def handle_get_campaign(self, business):
        try:
            self.send_json(200, self.campaign_view(business, read_campaigns(business)))
        except (OSError, ValueError, sqlite3.Error, ProviderError) as error:
            self.log_error("Error leyendo la campaña de Marketing: %s", type(error).__name__)
            self.send_json(500, {"error": "No se pudo leer la campaña de Marketing."})

    def handle_get_campaign_photo(self, business):
        try:
            active = read_campaigns(business)["active"]
            if not active or not active["photo"]:
                raise FileNotFoundError
            with open(campaign_photo_path(business, active["photo"]), "rb") as source:
                data = source.read(MAX_PHOTO + 1)
        except (OSError, ValueError):
            self.send_json(404, {"error": "La campaña no tiene foto."})
            return
        self.send_response(200)
        self.send_header("Content-Type", photo_kind(data)[0] if photo_kind(data) else "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def campaign_photo(self, business, value):
        """Guarda la foto elegida (JPEG o PNG, hasta 4 MB) y devuelve su nombre; None la quita."""
        if value is None:
            return None
        if not isinstance(value, str) or len(value) > MAX_CAMPAIGN_PAYLOAD:
            raise RequestError(400, "Elige una foto JPEG o PNG de hasta 4 MB.")
        try:
            data = base64.b64decode(value, validate=True)
        except ValueError:
            raise RequestError(400, "Elige una foto JPEG o PNG de hasta 4 MB.") from None
        kind = photo_kind(data)
        if kind is None or len(data) > MAX_PHOTO:
            raise RequestError(400, "Elige una foto JPEG o PNG de hasta 4 MB.")
        name = hashlib.sha256(data).hexdigest() + (".jpg" if kind[0] == "image/jpeg" else ".png")
        path = campaign_photo_path(business, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            write_atomic(data, path)
        return name

    def handle_campaign_action(self, business):
        try:
            payload = self.read_payload(MAX_CAMPAIGN_PAYLOAD)
            revision, action = payload.get("revision"), payload.get("action")
            if type(revision) is not int:
                raise RequestError(400, "La revisión de la campaña no es válida.")
            now = operativo_store_now()
            # Lo que lee NC Operativo o guarda la foto se hace antes de apartar el archivo.
            prepared = None
            if action == "recommend":
                suggestion = recommend(operativo_api.marketing_signals() if business == "nancy" else None, now)
                text, writer = write_text(suggestion)
                prepared = (suggestion, text, writer)
            elif action == "photo":
                prepared = self.campaign_photo(business, payload.get("photo"))
            path = CAMPAIGN_FILES[business]
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with exclusive_lock(path + ".lock"):
                current = read_campaigns(business)
                if current["revision"] != revision:
                    raise RequestError(409, "La campaña cambió en otra ventana. Vuelve a abrir Marketing.")
                if action == "recommend":
                    updated = dict(current, revision=current["revision"] + 1,
                                   active=new_campaign(current, *prepared, now))
                elif action == "photo":
                    active = current["active"]
                    if not active or active["status"] != "draft":
                        raise RequestError(409, "La foto se cambia antes de aprobar la publicación.")
                    updated = dict(current, revision=current["revision"] + 1, active=dict(active, photo=prepared))
                else:
                    page_id = read_office()["locations"].get(business, {}).get("facebookPageId", "")

                    def publisher(text, photo, scheduled):
                        data = None
                        if photo:
                            with open(campaign_photo_path(business, photo), "rb") as source:
                                data = source.read(MAX_PHOTO + 1)
                        return facebook_publish(FACEBOOK_BUSINESS[business], page_id, text, data, scheduled)

                    updated = apply_action(current, payload, now=now, actor=operativo_api.office_actor_name(self),
                                           mentions_client=operativo_api.mentions_client, publisher=publisher)
                write_config(updated, path, validate_campaigns)
            previous = (current["active"] or {}).get("photo")
            if previous and previous != (updated["active"] or {}).get("photo"):
                try:
                    os.remove(campaign_photo_path(business, previous))
                except OSError:
                    pass  # una foto sobrante no estorba
            view = self.campaign_view(business, updated)
        except (RequestError, CampaignError) as error:
            self.send_json(error.status, {"error": str(error)})
            return
        except ProviderError as error:
            self.send_json(502, {"error": str(error)})
            return
        except (OSError, ValueError, sqlite3.Error) as error:
            self.log_error("Error guardando la campaña de Marketing: %s", type(error).__name__)
            self.send_json(500, {"error": "No se pudo guardar la campaña de Marketing."})
            return
        self.send_json(200, view)

    def handle_office_connection(self):
        try:
            payload = self.read_payload()
            business = payload.get("business")
            provider = payload.get("provider")
            if not isinstance(business, str) or business not in BUSINESSES:
                raise RequestError(400, "Selecciona un negocio válido.")
            details = read_office()["locations"].get(business, {})
            if provider == "facebook":
                provider_business = "nancy-couture" if business == "nancy" else business
                result = facebook_page(provider_business, details.get("facebookPageId", ""))
                if not result.get("link") and details.get("facebookUrl"):
                    result["link"] = details["facebookUrl"]
            elif provider in ("google", "google-performance"):
                result = google_connection(details, provider)
            else:
                raise RequestError(400, "Selecciona un servicio válido.")
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
            return
        except ProviderError as error:
            self.send_json(502, {"error": str(error)})
            return
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo datos de conexión: %s", error)
            self.send_json(500, {"error": "No se pudo leer la conexión del negocio."})
            return
        self.send_json(200, result)


def google_connection(details, provider):
    address = details.get("address", "")
    link = google_maps_link(address) if address else None
    embed = details.get("googleEmbedUrl") or (google_maps_embed(address) if address else None)
    result = {"status": "connected" if link or embed else "unconfigured", "link": link, "embed": embed}
    if provider == "google-performance":
        try:
            result["performance"] = business_performance(details.get("googleLocationId", ""))
        except GoogleBusinessError as error:
            result["performance"] = {"status": "unavailable", "error": str(error)}
    return result


def open_local_office(demo_db_path, port=PORT):
    """127.0.0.1:8080 para la app de Windows; si el puerto está ocupado, la app abre su propio servidor."""
    try:
        local = LocalOfficeServer(("127.0.0.1", port), CoutureHandler)
    except OSError:
        print(f"El puerto {port} está ocupado: la oficina de la PC usará su propio servidor.", flush=True)
        return None
    local.operativo_origin = None
    local.demo_db_path = demo_db_path
    Thread(target=local.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True).start()
    print(f"Oficina de la PC disponible en http://127.0.0.1:{local.server_port}", flush=True)
    return local


def keep_bridge_alive(stop):
    """El servidor del celular anota cada minuto que sigue encendido; la oficina lo muestra en Inicio."""
    while True:
        operativo_api.note_bridge("server")
        if stop.wait(operativo_api.BRIDGE_EVERY):
            return


def keep_daily_backup(stop, every=1800):
    """Respalda al abrir, cada media hora y una última vez al cerrar el servidor.

    Al cerrar se renueva la copia diaria, para que lleve también lo que se vendió después de abrir.
    """
    closing_down = False
    while True:
        for label, backup in (("el respaldo diario", partial(operativo_api.store.daily_backup, refresh=closing_down)),
                              ("la segunda copia", operativo_api.backups.external_backup)):
            try:
                backup()
            except operativo_api.backups.ERRORS as error:
                print(f"No se pudo crear {label}: {type(error).__name__}", file=sys.stderr, flush=True)
        if closing_down:
            return
        closing_down = stop.wait(every)


class OfficeServer(ThreadingHTTPServer):
    # Al cerrar solo se espera a las conexiones con una petición en curso (un cobro, un respaldo). El navegador
    # abre conexiones de antemano que a veces no usa; esperarlas retrasaba hasta 10 s el cierre de la ventana.
    daemon_threads = True
    block_on_close = False

    def __init__(self, *args, **kwargs):
        self.busy = set()
        self.closing = False
        super().__init__(*args, **kwargs)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.busy.discard(current_thread())

    def server_close(self):
        self.closing = True  # Antes de mirar quién sigue ocupado: quien termine ya no espera otra petición.
        super().server_close()
        for thread in list(self.busy):
            thread.join()

    def handle_error(self, request, client_address):
        # Un saludo TLS fallido o una conexión cortada es normal con el celular: no llena el registro.
        if isinstance(sys.exc_info()[1], (ssl.SSLError, ConnectionError, TimeoutError)):
            return
        super().handle_error(request, client_address)


class LocalOfficeServer(OfficeServer):
    """Oficina de la PC dentro del servidor del celular: así hay un solo proceso con la base abierta."""
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            # En Windows, sin esto otro programa podría escuchar en el mismo puerto.
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def use_tls(server, tls):
    """HTTPS sin saludar al aceptar: cada conexión saluda en su propio hilo (CoutureHandler.setup)."""
    server.socket = tls.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)


def shutdown_when_window_closes(server):
    sys.stdin.readline()
    server.shutdown()


# Tailscale da IP de 100.64.0.0/10: no es pública y solo la alcanzan los equipos de la cuenta.
TAILSCALE = ipaddress.IPv4Network("100.64.0.0/10")


def private_address(address):
    """IP v4 de la red de la casa, de esta PC o de Tailscale; nunca una de internet."""
    return ((address.is_private or address.is_loopback or address in TAILSCALE)
            and not (address.is_unspecified or address.is_multicast))


def main():
    parser = argparse.ArgumentParser(description="Servidor local de Nancy Couture.")
    parser.add_argument("--desktop", action="store_true", help="Usa un puerto local libre y cierra al recibir EOF.")
    parser.add_argument("--nc-origen", help="Origen HTTPS privado, incluido el puerto si es distinto de 443.")
    parser.add_argument("--nc-ip", help="IP v4 privada de la PC para acceso móvil HTTPS.")
    parser.add_argument("--nc-cert", help="Ruta al certificado HTTPS en formato PEM.")
    parser.add_argument("--nc-clave", help="Ruta a la clave privada HTTPS en formato PEM.")
    args = parser.parse_args()

    port = 0 if args.desktop else PORT
    bind = "127.0.0.1"
    tls = None
    https_args = (args.nc_origen, args.nc_ip, args.nc_cert, args.nc_clave)
    if any(https_args):
        if not all(https_args) or args.desktop:
            parser.error("Indica los cuatro parámetros HTTPS y abre este servidor fuera del modo escritorio.")
        origin = urlsplit(args.nc_origen)
        try:
            address = ipaddress.IPv4Address(args.nc_ip)
            port = origin.port or 443
        except ValueError as error:
            parser.error(str(error))
        if (origin.scheme != "https" or not origin.hostname or origin.username is not None or
                origin.path or origin.query or origin.fragment or not private_address(address)):
            parser.error("Usa una IP v4 privada y el origen HTTPS exacto, sin ruta ni parámetros.")
        if not operativo_api.store.DB_PATH.is_file():
            parser.error("Crea la cuenta administradora desde la PC antes de habilitar HTTPS privado.")
        with operativo_api.store.database() as db:
            if not operativo_api.store.initialized(db):
                parser.error("Crea la cuenta administradora desde la PC antes de habilitar HTTPS privado.")
        bind = str(address)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.minimum_version = ssl.TLSVersion.TLSv1_2
        tls.load_cert_chain(args.nc_cert, args.nc_clave)
    with (tempfile.TemporaryDirectory(prefix="nc-demo-") as demo_dir,
          OfficeServer((bind, port), CoutureHandler) as server):
        server.operativo_origin = args.nc_origen
        server.demo_db_path = Path(demo_dir) / "demo.sqlite3"
        if tls:
            use_tls(server, tls)
        url = args.nc_origen or f"http://127.0.0.1:{server.server_port}"
        if args.desktop:
            Thread(target=shutdown_when_window_closes, args=(server,), daemon=True).start()
            print(url, flush=True)
        else:
            print(f"Tablero Nancy Couture disponible en {url}", flush=True)
        stop_backup = Event()
        backup_thread = Thread(target=keep_daily_backup, args=(stop_backup,), daemon=True)
        backup_thread.start()
        local = None
        if tls:
            Thread(target=keep_bridge_alive, args=(stop_backup,), daemon=True).start()
            local = open_local_office(server.demo_db_path)
        try:
            server.serve_forever(poll_interval=0.1)
        except KeyboardInterrupt:
            pass
        finally:
            if local:
                local.shutdown()
                local.server_close()
            stop_backup.set()
            backup_thread.join(timeout=8)  # La ventana de Windows espera 12 s antes de forzar el cierre.
