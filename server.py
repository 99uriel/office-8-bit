import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from marketing_reports import empty_marketing, parse_report_submission, put_report, sort_reports, validate_marketing
from office_google import GoogleBusinessError, business_performance
from office_integrations import ProviderError, facebook_page, google_maps_embed, google_maps_link
from office_layout import ASSET_DIGEST, BUSINESSES, MAX_OFFICE_PAYLOAD, empty_office, prepare_update, validate_office


BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATE_FILE = os.path.join(BASE_DIR, "project_state.json")
LOCK_FILE = os.path.join(BASE_DIR, "project_state.json.lock")
OFFICE_FILE = os.path.join(BASE_DIR, "office_config.json")
OFFICE_LOCK_FILE = os.path.join(BASE_DIR, "office_config.json.lock")
MARKETING_FILE = os.path.join(BASE_DIR, "Marketing", "reportes.json")
MARKETING_LOCK_FILE = MARKETING_FILE + ".lock"
OFFICE_ASSET_DIR = "office-assets"
PORT = 8080
STATIC_FILES = {"/", "/index.html", "/board.css", "/styles.css", "/app.js", "/office.js", "/marketing.js", "/mapa.png", "/map-motion.css", "/map-motion.js"}
STATIC_FILES.add("/mapa-limpio.png")
STATIC_FILES.update({
    "/sprites/car-burgundy.png", "/sprites/car-green-lafra.png", "/sprites/car-red.png",
    "/sprites/car-green.png", "/sprites/car-black.png", "/sprites/ped-pink-left.png",
    "/sprites/ped-pink-pair.png", "/sprites/ped-blue-pair.png", "/sprites/ped-man-backpack.png",
    "/sprites/ped-man-green.png", "/sprites/ped-red-park.png", "/sprites/ped-orange-crosswalk.png",
    "/sprites/ped-woman-gold.png", "/sprites/ped-man-blue.png", "/sprites/ped-green-north.png",
    "/sprites/ped-pale-north.png", "/sprites/ped-brown-east.png",
})
STATIC_FILES.update({
    "/interior-motion.css", "/interior-motion.js", "/showroom-estatico.png", "/showroom-limpio.png",
    "/interior-sprites/posiciones.json", "/interior-sprites/rec-recepcionista-torso.png",
    "/interior-sprites/rec-recepcionista-brazo.png", "/interior-sprites/rec-clienta-1.png",
    "/interior-sprites/rec-clienta-2.png", "/interior-sprites/mesa-hombre-torso.png",
    "/interior-sprites/mesa-hombre-tableta.png", "/interior-sprites/mesa-mujer-torso.png",
    "/interior-sprites/mesa-mujer-tela.png", "/interior-sprites/taller-costurera-cuerpo.png",
    "/interior-sprites/taller-costurera-manos.png", "/interior-sprites/taller-maquina-aguja.png",
})
DEPARTMENTS = {"Ventas", "Marketing", "Propuestas"}
SWIMLANES = [
    "Infraestructura Actual",
    "Proyectos Pendientes",
    "Cosas por Modificar",
    "Cosas por Añadir",
]
CARD_FIELDS = {"title", "swimlane"}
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


def validate_state(state):
    if not isinstance(state, dict) or state.get("project") != "Nancy Couture":
        raise ValueError("El estado debe corresponder a Nancy Couture.")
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
            seen_ids.add(card_id)


def reject_json_constant(value):
    raise ValueError(f"Constante JSON inválida: {value}.")


def read_config(path, validate):
    for attempt in range(5):
        try:
            with open(path, "r", encoding="utf-8-sig") as source:
                config = json.load(source, parse_constant=reject_json_constant)
            validate(config)
            return config
        except PermissionError:
            if attempt == 4:
                raise RequestError(503, "El archivo está ocupado temporalmente.")
            time.sleep(0.05)


def read_state():
    return read_config(STATE_FILE, validate_state)


def read_office():
    try:
        return read_config(OFFICE_FILE, validate_office)
    except FileNotFoundError:
        return empty_office()


def read_marketing():
    try:
        config = read_config(MARKETING_FILE, validate_marketing)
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
            os.remove(path)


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


def write_config(config, path):
    data = json.dumps(config, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    write_atomic(data.encode("utf-8"), path)


def save_office(office, images):
    if images:
        asset_folder = os.path.join(BASE_DIR, OFFICE_ASSET_DIR)
        os.makedirs(asset_folder, exist_ok=True)
        for digest, data in images.items():
            path = os.path.join(asset_folder, digest + ".png")
            if not os.path.exists(path):
                write_atomic(data, path)
    write_config(office, OFFICE_FILE)


def is_office_asset(path):
    prefix = f"/{OFFICE_ASSET_DIR}/"
    return (
        path.startswith(prefix)
        and path.endswith(".png")
        and ASSET_DIGEST.fullmatch(path[len(prefix):-4]) is not None
    )


def apply_mutation(state, payload):
    action = payload.get("action")
    department = payload.get("department")
    card_id = payload.get("id")
    if action not in ("create", "update", "delete"):
        raise RequestError(400, "Acción no soportada.")
    if not isinstance(department, str) or department not in DEPARTMENTS:
        raise RequestError(400, "Departamento inválido.")
    if not nonempty_text(card_id):
        raise RequestError(400, "ID de tarjeta inválido.")

    cards = state["departments"][department]["cards"]
    if action == "create":
        cards.append({
            "id": card_id,
            "title": payload.get("title"),
            "swimlane": payload.get("swimlane"),
        })
        return

    target = next((card for card in cards if card["id"] == card_id), None)
    if target is None:
        raise RequestError(404, "Tarjeta no encontrada.")

    expected = payload.get("expected", {})
    if not isinstance(expected, dict) or expected.keys() - CARD_FIELDS:
        raise RequestError(400, "Los campos de comparación de la tarjeta son inválidos.")
    if any(target[key] != value for key, value in expected.items()):
        raise RequestError(409, "La tarjeta cambió desde la última consulta. Revisa su estado actual.")

    if action == "delete":
        cards.remove(target)
    else:
        target.update({key: payload[key] for key in CARD_FIELDS if key in payload})


class CoutureHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def setup(self):
        super().setup()
        self.connection.settimeout(10)

    def allowed_host(self):
        port = self.server.server_port
        return self.headers.get("Host", "").lower() in {
            f"127.0.0.1:{port}",
            f"localhost:{port}",
        }

    def send_json(self, status, value):
        data = json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def do_GET(self):
        self.serve_request(super().do_GET)

    def do_HEAD(self):
        self.serve_request(super().do_HEAD)

    def serve_request(self, serve):
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif self.path == "/api/state":
            self.handle_get_state()
        elif self.path == "/api/office":
            self.handle_get_office()
        elif self.path == "/api/marketing":
            self.handle_get_marketing()
        else:
            self.serve_static(serve)

    def serve_static(self, serve):
        if self.path not in STATIC_FILES and not is_office_asset(self.path):
            self.send_error(404, "Página no encontrada")
            return
        if self.path == "/":
            self.path = "/index.html"
        serve()

    def do_POST(self):
        if not self.allowed_host():
            self.send_json(403, {"error": "Usa la dirección local del tablero."})
        elif self.path == "/api/state":
            self.handle_mutate_state()
        elif self.path == "/api/office":
            self.handle_save_office()
        elif self.path == "/api/marketing":
            self.handle_save_marketing()
        elif self.path == "/api/office/connections":
            self.handle_office_connection()
        else:
            self.send_json(404, {"error": "Ruta no encontrada."})

    def handle_get_state(self):
        try:
            self.send_json(200, read_state())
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

    def handle_mutate_state(self):
        try:
            payload = self.read_payload()
            with exclusive_lock(LOCK_FILE):
                state = read_state()
                apply_mutation(state, payload)
                try:
                    validate_state(state)
                except ValueError as error:
                    raise RequestError(400, str(error)) from error
                write_config(state, STATE_FILE)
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

    def handle_get_marketing(self):
        try:
            self.send_json(200, read_marketing())
        except RequestError as error:
            self.send_json(error.status, {"error": str(error)})
        except (OSError, ValueError) as error:
            self.log_error("Error leyendo los reportes de Marketing: %s", error)
            self.send_json(500, {"error": "No se pudieron leer los reportes de Marketing."})

    def handle_save_marketing(self):
        try:
            payload = self.read_payload()
            try:
                revision, report = parse_report_submission(payload)
            except ValueError as error:
                raise RequestError(400, str(error)) from error

            os.makedirs(os.path.dirname(MARKETING_FILE), exist_ok=True)
            with exclusive_lock(MARKETING_LOCK_FILE):
                current = read_marketing()
                if current["revision"] != revision:
                    raise RequestError(409, "Los reportes cambiaron en otra ventana. Vuelve a cargar el panel.")
                updated = put_report(current, report)
                write_config(updated, MARKETING_FILE)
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
    args = parser.parse_args()

    port = 0 if args.desktop else PORT
    with ThreadingHTTPServer(("127.0.0.1", port), CoutureHandler) as server:
        url = f"http://127.0.0.1:{server.server_port}"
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


if __name__ == "__main__":
    main()
