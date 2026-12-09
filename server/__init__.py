import argparse
import json
import ipaddress
import os
import re
import sqlite3
import ssl
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from operativo import operativo_api

from .marketing_reports import (
    empty_marketing, parse_report_submission, put_report, sort_reports, validate_historical_reports, validate_marketing
)
from .office_google import GoogleBusinessError, business_performance
from .office_integrations import ProviderError, facebook_page, google_maps_embed, google_maps_link
from .office_layout import ASSET_DIGEST, BUSINESSES, MAX_OFFICE_PAYLOAD, empty_office, prepare_update, validate_office


BASE_DIR = str(Path(__file__).resolve().parents[1])
WEB_DIR = os.path.join(BASE_DIR, "web")
PROJECT_NAMES = {"nancy": "Nancy Couture", "lafra": "LAFRA"}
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
OFFICE_ASSET_DIR = "office-assets"
PORT = 8080
STATIC_FILES = {
    "/", "/index.html", "/board.css", "/office-panels.css", "/styles.css", "/app.js", "/office.js",
    "/office-editor.js",
    "/marketing.js", "/map-motion.css", "/map-motion.js", "/mapa-lafra.jpg", "/mapa-limpio.png",
    "/interior-motion.css", "/interior-motion.js", "/showroom-estatico.png", "/showroom-limpio.png",
    "/lafra-interior.jpg", "/interior-sprites/posiciones.json",
}
SPRITE_PATH = re.compile(r"/(?:sprites|interior-sprites)/[a-zA-Z0-9][a-zA-Z0-9_-]*\.png")
DEPARTMENTS = {"Ventas", "Marketing", "Propuestas"}
SWIMLANES = [
    "Infraestructura Actual",
    "Proyectos Pendientes",
    "Cosas por Modificar",
    "Cosas por Añadir",
]
CARD_FIELDS = {"title", "swimlane"}
CONTACT_FIELDS = {"phone": ("teléfono", 64), "email": ("correo electrónico", 254), "notes": ("notas", 1000)}
CONTACT_EMAIL = re.compile(r"[^@\s,<>]+@[^@\s.,<>]+(?:\.[^@\s.,<>]+)+")
PALETTE = {
    "primary_background": "#F7F3EB",
    "secondary_background": "#EAE0CE",
    "text_and_accents": "#392B24",
    "highlights": "#C5AC81",
}
AGENTS = {"Codex", "Gemini", "Claude"}


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def nonempty_text(value):
    return isinstance(value, str) and bool(value.strip())


def validate_state(state, business="nancy"):
    project = PROJECT_NAMES[business]
    if not isinstance(state, dict) or state.get("project") != project:
        raise ValueError(f"El estado debe corresponder a {project}.")
    theme = state.get("theme")
    if not isinstance(theme, dict) or theme.get("palette") != PALETTE:
        raise ValueError("El estado debe conservar la paleta Couture Luxury.")
    agents = state.get("agent_orquestation")
    if not isinstance(agents, dict) or not all(nonempty_text(agents.get(name)) for name in AGENTS):
        raise ValueError("El estado debe conservar los roles de Codex, Gemini y Claude.")
    if state.get("swimlanes") != SWIMLANES:
        raise ValueError("El estado debe conservar los cuatro carriles en su orden.")

    departments = state.get("departments")
    if not isinstance(departments, dict) or set(departments) != DEPARTMENTS:
        raise ValueError("El estado debe conservar Ventas, Marketing y Propuestas.")

    seen_ids = set()
    for name, department in departments.items():
        if not isinstance(department, dict) or not isinstance(department.get("cards"), list):
            raise ValueError(f"Las tarjetas de {name} deben estar en una lista.")
        for card in department["cards"]:
            if not isinstance(card, dict):
                raise ValueError(f"Cada tarjeta de {name} debe ser un objeto.")
            card_id = card.get("id")
            if not nonempty_text(card_id) or card_id in seen_ids:
                raise ValueError(f"ID inválido o duplicado en {name}.")
            if not nonempty_text(card.get("title")) or card.get("swimlane") not in SWIMLANES:
                raise ValueError(f"Título o carril inválido en la tarjeta {card_id}.")
            if business == "lafra" and name == "Ventas":
                validate_contact(card)
            seen_ids.add(card_id)


def validate_contact(card):
    for field, (label, limit) in CONTACT_FIELDS.items():
        if field in card and (not isinstance(card[field], str) or len(card[field]) > limit):
            raise ValueError(f"El campo «{label}» debe contener texto de hasta {limit} caracteres.")
    if card.get("email") and not CONTACT_EMAIL.fullmatch(card["email"]):
        raise ValueError("Escribe un correo electrónico válido.")


def reject_json_constant(value):
    raise ValueError(f"Constante JSON inválida: {value}.")


def read_config_snapshot(path, validate):
    for attempt in range(5):
        try:
            with open(path, "rb") as source:
                data = source.read()
            config = json.loads(data.decode("utf-8-sig"), parse_constant=reject_json_constant)
            validate(config)
            return config, data
        except PermissionError:
            if attempt == 4:
                raise RequestError(503, "El archivo está ocupado temporalmente.")
            time.sleep(0.05)


def read_config(path, validate):
    return read_config_snapshot(path, validate)[0]


def read_recoverable_config(path, validate):
    try:
        return read_config(path, validate)
    except (FileNotFoundError, ValueError) as error:
        try:
            return read_config(f"{path}.bak", validate)
        except FileNotFoundError:
            raise error from None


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


@contextmanager
def exclusive_lock(path):
    fd = acquire_lock(path)
    try:
        yield
    finally:
        try:
            os.close(fd)
        finally:
            try:
                os.remove(path)
            except FileNotFoundError:
                pass


def acquire_lock(path, timeout=5.0):
    deadline = time.monotonic() + timeout
    while True:
        try:
            return os.open(path, os.O_CREAT | os.O_EXCL | os.O_RDWR)
        except FileExistsError:
            if time.monotonic() >= deadline:
                raise RequestError(423, "El estado está bloqueado por otra actualización.")
            time.sleep(0.05)


def replace_file(temp_path, destination):
    if os.name != "nt" or not os.path.exists(destination):
        os.replace(temp_path, destination)
        return

    # Usa la misma operación de Windows que el protocolo del README.
    powershell = os.path.join(
        os.environ["SystemRoot"], "System32", "WindowsPowerShell", "v1.0", "powershell.exe"
    )
    paths = {
        **os.environ,
        "NANCY_STATE_TEMP": temp_path,
        "NANCY_STATE_MASTER": destination,
    }
    subprocess.run(
        [
            powershell,
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$ErrorActionPreference = 'Stop'; "
            "[System.IO.File]::Replace($env:NANCY_STATE_TEMP, "
            "$env:NANCY_STATE_MASTER, [NullString]::Value)",
        ],
        env=paths,
        capture_output=True,
        check=True,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )


def write_atomic(data, destination):
    folder = os.path.dirname(destination)
    fd, temp_path = tempfile.mkstemp(dir=folder, prefix="state_", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        replace_file(temp_path, destination)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)


def write_config(config, path, validate):
    data = (json.dumps(config, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")
    try:
        _, previous = read_config_snapshot(path, validate)
    except (FileNotFoundError, ValueError):
        pass
    else:
        write_atomic(previous, f"{path}.bak")
    write_atomic(data, path)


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


def is_office_asset(path):
    prefix = f"/{OFFICE_ASSET_DIR}/"
    return (
        path.startswith(prefix)
        and path.endswith(".png")
        and ASSET_DIGEST.fullmatch(path[len(prefix):-4]) is not None
    )


def apply_mutation(state, payload, business="nancy"):
    action = payload.get("action")
    department = payload.get("department")
    card_id = payload.get("id")
    if action not in ("create", "update", "delete"):
        raise RequestError(400, "Acción no soportada.")
    if not isinstance(department, str) or department not in DEPARTMENTS:
        raise RequestError(400, "Departamento inválido.")
    if not nonempty_text(card_id):
        raise RequestError(400, "ID de tarjeta inválido.")

    allowed_fields = CARD_FIELDS
    if business == "lafra" and department == "Ventas":
        allowed_fields = CARD_FIELDS | CONTACT_FIELDS.keys()
    contact_fields = CONTACT_FIELDS.keys() & payload.keys()
    if contact_fields - allowed_fields:
        raise RequestError(400, "Los datos de contacto pertenecen al CRM de LAFRA.")

    cards = state["departments"][department]["cards"]
    if action == "create":
        cards.append({
            "id": card_id,
            "title": payload.get("title"),
            "swimlane": payload.get("swimlane"),
            **{field: payload[field] for field in contact_fields},
        })
        return

    target = next((card for card in cards if card["id"] == card_id), None)
    if target is None:
        raise RequestError(404, "Tarjeta no encontrada.")

    expected = payload.get("expected", {})
    if not isinstance(expected, dict) or expected.keys() - allowed_fields:
        raise RequestError(400, "Los campos de comparación de la tarjeta son inválidos.")
    if any(target.get(key) != value for key, value in expected.items()):
        raise RequestError(409, "La tarjeta cambió desde la última consulta. Revisa su estado actual.")

    if action == "delete":
        cards.remove(target)
    else:
        target.update({key: payload[key] for key in allowed_fields if key in payload})


class CoutureHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def translate_path(self, path):
        if is_office_asset(path):
            return os.path.join(BASE_DIR, path.lstrip("/"))
        return super().translate_path(path)

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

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
        if self.path.startswith(operativo_api.API):
            self.log_message('"%s /api/operativo" %s %s', self.command, code, size)
        else:
            super().log_request(code, size)

    def end_headers(self):
        if self.path == "/operativo/service-worker.js":
            self.send_header("Service-Worker-Allowed", "/operativo")
        if (self.path.startswith("/operativo/") or is_static_file(self.path)
                or is_office_asset(self.path)):
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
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
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
        else:
            self.send_json(403, {"error": "Entra a la oficina con un usuario autorizado."})
        return True

    def do_GET(self):
        self.serve_request(super().do_GET)

    def do_HEAD(self):
        self.serve_request(super().do_HEAD)

    def serve_request(self, serve):
        path, _, query = self.path.partition("?")
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif path.startswith(operativo_api.API):
            self.operativo_request(False, path, query)
        elif operativo_api.SHELL.fullmatch(path):
            self.path = "/operativo/index.html"
            serve()
        elif path in operativo_api.FILES:
            self.path = path
            serve()
        elif self.protect_office(path):
            return
        elif path == "/api/state":
            self.handle_business_request(query, self.handle_get_state)
        elif path == "/api/office":
            self.handle_get_office()
        elif path == "/api/marketing":
            self.handle_business_request(query, self.handle_get_marketing)
        else:
            self.serve_static(serve)

    def serve_static(self, serve):
        if not is_static_file(self.path) and not is_office_asset(self.path):
            self.send_error(404, "Página no encontrada")
            return
        if self.path == "/":
            self.path = "/index.html"
        serve()

    def do_POST(self):
        path, _, query = self.path.partition("?")
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif path.startswith(operativo_api.API):
            self.operativo_request(True, path, query)
        elif self.protect_office(path):
            return
        elif path == "/api/state":
            self.handle_business_request(query, self.handle_mutate_state)
        elif path == "/api/office":
            self.handle_save_office()
        elif path == "/api/marketing":
            self.handle_business_request(query, self.handle_save_marketing)
        elif path == "/api/office/connections":
            self.handle_office_connection()
        else:
            self.send_json(404, {"error": "Ruta no encontrada."})

    def handle_business_request(self, query, handle):
        if query in ("", "business=nancy"):
            handle("nancy")
        elif query == "business=lafra":
            handle("lafra")
        else:
            self.send_json(400, {"error": "Selecciona un negocio válido."})

    def handle_get_state(self, business):
        try:
            self.send_json(200, read_state(business))
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo el estado: %s", error)
            self.send_json(500, {"error": "No se pudo leer un estado válido."})

    def read_payload(self, limit=65536):
        if self.headers.get_content_type() != "application/json":
            raise RequestError(415, "Envía el cambio como JSON.")
        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 0 < length <= limit:
                raise ValueError("Tamaño inválido.")
            body = self.rfile.read(length).decode("utf-8")
            payload = json.loads(body, parse_constant=reject_json_constant)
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
        except (OSError, ValueError, subprocess.SubprocessError) as error:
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
        except (OSError, ValueError, subprocess.SubprocessError) as error:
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
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            self.log_error("Error guardando el reporte de Marketing: %s", error)
            self.send_json(500, {"error": "No se pudo guardar el reporte de Marketing."})
            return
        self.send_json(200, updated)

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


def shutdown_when_window_closes(server):
    sys.stdin.readline()
    server.shutdown()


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
                origin.path or origin.query or origin.fragment or not (address.is_private or address.is_loopback)
                or address.is_unspecified or address.is_multicast):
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
    with ThreadingHTTPServer((bind, port), CoutureHandler) as server:
        server.operativo_origin = args.nc_origen
        if tls:
            server.socket = tls.wrap_socket(server.socket, server_side=True)
        url = args.nc_origen or f"http://127.0.0.1:{server.server_port}"
        if args.desktop:
            server.daemon_threads = False
            Thread(target=shutdown_when_window_closes, args=(server,), daemon=True).start()
            print(url, flush=True)
        else:
            print(f"Tablero Nancy Couture disponible en {url}", flush=True)
        try:
            server.serve_forever(poll_interval=0.1)
        except KeyboardInterrupt:
            pass
