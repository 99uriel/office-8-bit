"""Pruebas de los recursos estáticos: que todo lo que la página necesita se sirva y nada más."""

import gzip
import json
import posixpath
import re
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import server
from operativo import operativo_api
from operativo import operativo_store as store

ROOT = Path(server.WEB_DIR)
LOCAL_REFERENCE = re.compile(r'(?:src|href)="([^"]*)"')
SCRIPT_LITERAL = re.compile(r'"([A-Za-z0-9_][A-Za-z0-9_./-]*\.(?:png|jpg|json|css|js))"')
SCRIPTS_WITH_ASSETS = ("app.js", "office.js", "office-editor.js", "marketing.js", "map-motion.js", "interior-motion.js")
FOLDERS_WITH_ASSETS = ("sprites", "interior-sprites")
SPRITE_TABLES = {"map-motion.js": ("routes", "sprites"), "interior-motion.js": ("pieces", "interior-sprites")}
MODULE_IMPORT = re.compile(r'\bfrom\s+"(\.{1,2}/[^"]+\.js)"')
MODULE_ENTRY = "/oficina-3d/inicio.js"


class QuietHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass


def html_references():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    found = set()
    for value in LOCAL_REFERENCE.findall(html):
        if not value or value.startswith(("#", "data:")) or "://" in value:
            continue
        path = "/" + value.lstrip("/")
        if operativo_api.SHELL.fullmatch(path):
            continue
        found.add(path)
    return found


def script_references():
    found = set()
    for name in SCRIPTS_WITH_ASSETS:
        source = (ROOT / name).read_text(encoding="utf-8")
        found.update("/" + value for value in SCRIPT_LITERAL.findall(source))
        if name in SPRITE_TABLES:
            table, folder = SPRITE_TABLES[name]
            match = re.search(rf"\bconst\s+{table}\s*=\s*\[(.*?)\];", source, re.DOTALL)
            if not match:
                raise AssertionError(f"No se encontró la tabla de recortes {table} en {name}")
            sprites = re.findall(r'"([a-zA-Z0-9_-]+)"', match[1])
            if not sprites:
                raise AssertionError(f"No se encontraron recortes en {table}")
            found.update(f"/{folder}/{sprite}.png" for sprite in sprites)
    return found


def module_references():
    """Módulos de la oficina en 3D que el navegador pide, siguiendo cada import desde la entrada."""
    found = set()
    pending = [MODULE_ENTRY]
    while pending:
        path = pending.pop()
        if path in found:
            continue
        found.add(path)
        source = (ROOT / path.lstrip("/")).read_text(encoding="utf-8")
        for relative in MODULE_IMPORT.findall(source):
            pending.append(posixpath.normpath(posixpath.join(posixpath.dirname(path), relative)))
    return found


class StaticRegistryTests(unittest.TestCase):
    def test_every_resource_in_index_html_is_served(self):
        missing = {path for path in html_references() if not server.is_static_file(path)}
        self.assertEqual(missing, set(), "index.html usa recursos que server.py no sirve.")

    def test_every_resource_named_in_scripts_is_served(self):
        missing = {path for path in script_references() if not server.is_static_file(path)}
        self.assertEqual(missing, set(), "Un script pide archivos que server.py no sirve.")

    def test_los_modulos_3d_y_sus_importaciones_estan_registrados(self):
        self.assertIn(MODULE_ENTRY, html_references())
        modules = module_references()
        self.assertIn("/vendor/three.min.js", modules)
        self.assertEqual(modules - server.STATIC_FILES, set())
        on_disk = {f"/oficina-3d/{path.name}" for path in (ROOT / "oficina-3d").glob("*.js")}
        self.assertEqual(on_disk - modules, set(), "Hay módulos 3D que nadie importa")

    def test_every_registered_file_exists_on_disk(self):
        absent = {path for path in server.STATIC_FILES if path != "/" and not (ROOT / path.lstrip("/")).is_file()}
        self.assertEqual(absent, set(), "server.py permite archivos que no existen.")

    def test_every_asset_in_sprite_folders_is_registered(self):
        on_disk = {
            "/" + path.relative_to(ROOT).as_posix()
            for folder in FOLDERS_WITH_ASSETS
            for path in (ROOT / folder).iterdir()
            if path.is_file() and path.suffix == ".png"
        }
        missing = {path for path in on_disk if not server.is_static_file(path)}
        self.assertEqual(missing, set(), "Hay sprites en disco que server.py no sirve.")

    def test_every_operativo_file_exists_on_disk(self):
        absent = {path for path in operativo_api.FILES if not (ROOT / path.lstrip("/")).is_file()}
        self.assertEqual(absent, set())


class StaticServingTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        original_database = store.DB_PATH
        store.DB_PATH = Path(temp.name) / "test.sqlite3"
        self.addCleanup(setattr, store, "DB_PATH", original_database)
        original_office = server.OFFICE_FILE
        server.OFFICE_FILE = str(Path(temp.name) / "office_config.json")
        self.addCleanup(setattr, server, "OFFICE_FILE", original_office)
        original_lock = server.OFFICE_LOCK_FILE
        server.OFFICE_LOCK_FILE = server.OFFICE_FILE + ".lock"
        self.addCleanup(setattr, server, "OFFICE_LOCK_FILE", original_lock)
        self.listener = listener = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        threading.Thread(target=listener.serve_forever, daemon=True).start()
        self.addCleanup(listener.server_close)
        self.addCleanup(listener.shutdown)
        self.origin = f"http://127.0.0.1:{listener.server_port}"

    def response(self, path, data=None, headers=None):
        payload = None if data is None else json.dumps(data).encode()
        headers = dict(headers or {})
        if payload:
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(self.origin + path, data=payload, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=10) as opened:
                return opened.status, opened.headers, opened.read()
        except urllib.error.HTTPError as error:
            with error:
                return error.code, error.headers, error.read()

    def status(self, path):
        return self.response(path)[0]

    def test_los_archivos_de_la_pagina_se_revisan_antes_de_reusar_la_copia(self):
        for path in ("/oficina-3d/inicio.js", "/board.css", "/operativo", "/operativo/views.js"):
            status, headers, _ = self.response(path)
            self.assertEqual(status, 200, path)
            self.assertEqual(headers.get_all("Cache-Control"), ["no-cache"], path)
            # Sin cambios, el navegador recibe un 304 y sigue pidiendo que se revise.
            status, headers, _ = self.response(path, headers={"If-Modified-Since": headers["Last-Modified"]})
            self.assertEqual(status, 304, path)
            self.assertEqual(headers.get_all("Cache-Control"), ["no-cache"], path)
        _, headers, _ = self.response("/api/office")
        self.assertEqual(headers.get_all("Cache-Control"), ["no-store"])

    def test_los_textos_van_comprimidos_solo_en_el_servidor_del_celular(self):
        original = (ROOT / "operativo/views.js").read_bytes()
        gzipped = {"Accept-Encoding": "gzip, deflate"}
        _, headers, body = self.response("/operativo/views.js", headers=gzipped)
        self.assertIsNone(headers["Content-Encoding"])
        self.assertEqual(body, original)

        self.listener.operativo_origin = self.origin.replace("http", "https")
        _, headers, body = self.response("/operativo/views.js")
        self.assertIsNone(headers["Content-Encoding"])
        self.assertEqual(body, original)
        _, headers, body = self.response("/operativo/views.js", headers=gzipped)
        self.assertEqual(headers["Content-Encoding"], "gzip")
        self.assertEqual(headers["Content-Type"].split(";")[0], "text/javascript")
        self.assertEqual(headers.get_all("Cache-Control"), ["no-cache"])
        for name, value in server.SECURITY_HEADERS.items():
            self.assertEqual(headers[name], value)
        self.assertEqual(gzip.decompress(body), original)
        again = {**gzipped, "If-Modified-Since": headers["Last-Modified"]}
        self.assertEqual(self.response("/operativo/views.js", headers=again)[::2], (304, b""))
        self.assertIsNone(self.response("/operativo/icon.svg", headers=gzipped)[1]["Content-Encoding"])
        self.assertEqual(self.response("/server.py", headers=gzipped)[0], 404)

    def test_api_office_acepta_parametros_en_la_url(self):
        status, _, body = self.response("/api/office?x=1")
        self.assertEqual(status, 200, body)
        status, _, body = self.response("/api/office?x=1", {"revision": 0, "locations": {}})
        self.assertEqual(status, 200, body)
        status, _, body = self.response(
            "/api/office/connections?x=1", {"business": "nancy", "provider": "google"})
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(body)["status"], "unconfigured")

    def test_api_office_recupera_la_copia_previa_de_un_principal_corrupto(self):
        for revision in (0, 1):
            status, _, body = self.response("/api/office", {"revision": revision, "locations": {}})
            self.assertEqual(status, 200, body)
            self.assertEqual(json.loads(body)["revision"], revision + 1)
        path = Path(server.OFFICE_FILE)
        backup = Path(f"{path}.bak")
        previous = backup.read_bytes()
        path.write_bytes(b"{")

        status, _, body = self.response("/api/office")
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(body)["revision"], 1)
        self.assertEqual(path.read_bytes(), b"{")

        status, _, body = self.response("/api/office", {"revision": 1, "locations": {}})
        self.assertEqual(status, 200, body)
        self.assertEqual(json.loads(path.read_bytes())["revision"], 2)
        self.assertEqual(backup.read_bytes(), previous)

    def backup_request(self, action, **fields):
        return self.response(
            "/api/backups", {"target": "office", "action": action, **fields},
            {"Origin": self.origin},
        )

    def test_respaldo_manual_persiste_tras_guardados_y_restaura_con_confirmacion(self):
        saved_locations = {"nancy": {"label": "Oficina de prueba inicial"}}
        current_locations = {"nancy": {"label": "Oficina de prueba editada"}}
        path = Path(server.OFFICE_FILE)
        backup = Path(f"{path}.manual.bak")

        status, _, body = self.response("/api/office", {"revision": 0, "locations": saved_locations})
        self.assertEqual(status, 200, body)
        initial = path.read_bytes()
        status, _, body = self.backup_request("backup")
        self.assertEqual(status, 200, body)
        self.assertTrue(json.loads(body)["message"])
        self.assertEqual(backup.read_bytes(), initial)

        for revision in (1, 2):
            status, _, body = self.response("/api/office", {"revision": revision, "locations": current_locations})
            self.assertEqual(status, 200, body)
        self.assertEqual(backup.read_bytes(), initial)
        current = path.read_bytes()

        for fields in ({}, {"confirmed": "true"}):
            with self.subTest(confirmation=fields):
                status, _, body = self.backup_request("restore", **fields)
                self.assertEqual(status, 400, body)
                self.assertEqual(path.read_bytes(), current)

        status, _, body = self.backup_request("restore", confirmed=True)
        self.assertEqual(status, 200, body)
        self.assertTrue(json.loads(body)["message"])
        self.assertEqual(backup.read_bytes(), initial)
        self.assertEqual(json.loads(path.read_bytes())["locations"], saved_locations)
        status, _, body = self.response("/api/office")
        self.assertEqual(status, 200, body)
        config = json.loads(body)
        self.assertEqual(config["locations"], saved_locations)
        self.assertGreater(config["revision"], 3)
        status, _, body = self.response("/api/office", {"revision": 3, "locations": current_locations})
        self.assertEqual(status, 409, body)

        status, _, body = self.response(
            "/api/office", {"revision": config["revision"], "locations": current_locations},
        )
        self.assertEqual(status, 200, body)
        path.write_bytes(b"{")
        status, _, body = self.response("/api/office")
        self.assertEqual(status, 200, body)
        recovered_revision = json.loads(body)["revision"]
        status, _, body = self.backup_request("restore", confirmed=True)
        self.assertEqual(status, 200, body)
        self.assertGreater(json.loads(path.read_bytes())["revision"], recovered_revision)

    def test_respaldo_manual_rechaza_origenes_y_archivos_invalidos(self):
        path = Path(server.OFFICE_FILE)
        backup = Path(f"{path}.manual.bak")
        data = {"target": "office", "action": "backup"}
        for headers in ({}, {"Origin": "http://localhost:1"}):
            with self.subTest(headers=headers):
                status, _, body = self.response("/api/backups", data, headers)
                self.assertEqual(status, 403, body)

        status, _, body = self.backup_request("backup", target="desconocido")
        self.assertEqual(status, 400, body)
        status, _, body = self.backup_request("backup")
        self.assertEqual(status, 404, body)
        status, _, body = self.backup_request("restore", confirmed=True)
        self.assertEqual(status, 404, body)
        self.assertFalse(path.exists())
        self.assertFalse(backup.exists())

        path.write_bytes(b"{")
        status, _, body = self.backup_request("backup")
        self.assertEqual(status, 409, body)
        self.assertFalse(backup.exists())

        path.write_text('{"revision": 2, "locations": {}, "assets": {}}', encoding="utf-8")
        current = path.read_bytes()
        backup.write_bytes(b"{")
        status, _, body = self.backup_request("restore", confirmed=True)
        self.assertEqual(status, 409, body)
        self.assertEqual(path.read_bytes(), current)

    def test_lectura_recupera_la_copia_manual_si_no_hay_automatica_valida(self):
        locations = {"nancy": {"label": "Oficina de prueba"}}
        status, _, body = self.response("/api/office", {"revision": 0, "locations": locations})
        self.assertEqual(status, 200, body)
        status, _, body = self.backup_request("backup")
        self.assertEqual(status, 200, body)

        path = Path(server.OFFICE_FILE)
        path.write_bytes(b"{")
        automatic = Path(f"{path}.bak")
        self.assertFalse(automatic.exists())
        for corrupt_backup in (False, True):
            with self.subTest(copia_automatica_invalida=corrupt_backup):
                if corrupt_backup:
                    automatic.write_bytes(b"{")
                status, _, body = self.response("/api/office")
                self.assertEqual(status, 200, body)
                self.assertEqual(json.loads(body)["locations"], locations)

    def test_restauracion_manual_usa_la_copia_automatica_si_falta_la_manual(self):
        path = Path(server.OFFICE_FILE)
        status, _, body = self.response("/api/office", {"revision": 0, "locations": {}})
        self.assertEqual(status, 200, body)
        status, _, body = self.response(
            "/api/office", {"revision": 1, "locations": {"nancy": {"label": "Oficina de prueba"}}},
        )
        self.assertEqual(status, 200, body)
        self.assertFalse(Path(f"{path}.manual.bak").exists())
        status, _, body = self.backup_request("restore", confirmed=True)
        self.assertEqual(status, 200, body)
        restored = json.loads(path.read_bytes())
        self.assertGreater(restored["revision"], 2)
        self.assertEqual(restored["locations"], {})

    def test_cabeceras_de_seguridad_en_tablero_y_estaticos(self):
        def headers_for(path):
            try:
                with urllib.request.urlopen(self.origin + path, timeout=10) as response:
                    response.read()
                    return response.status, response.headers
            except urllib.error.HTTPError as error:
                with error:
                    return error.code, error.headers

        for path in ("/", "/index.html", "/board.css"):
            with self.subTest(path=path):
                status, headers = headers_for(path)
                self.assertEqual(status, 200)
                self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
                self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        status, headers = headers_for("/server.py")
        self.assertEqual(status, 404)
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")  # También los rechazos.

    def test_registered_resources_respond_ok(self):
        public = sorted((server.STATIC_FILES | script_references()) - {"/", "/index.html"})
        failures = {path: code for path in public if (code := self.status(path)) != 200}
        self.assertEqual(failures, {})

    def test_modulos_3d_se_sirven_como_javascript(self):
        for path in sorted(module_references()):
            with self.subTest(path=path), urllib.request.urlopen(self.origin + path, timeout=10) as response:
                response.read()
                self.assertEqual(response.headers["Content-Type"].split(";")[0], "text/javascript")

    def test_un_recorte_nuevo_se_sirve_sin_registrarlo(self):
        with tempfile.TemporaryDirectory() as directory, mock.patch.object(server, "WEB_DIR", directory):
            root = Path(directory)
            for folder in FOLDERS_WITH_ASSETS:
                with self.subTest(folder=folder):
                    sprites = root / folder
                    sprites.mkdir()
                    (sprites / "prueba-nueva.png").write_bytes(b"Imagen de prueba")
                    (sprites / "local.json").write_text("{}", encoding="utf-8")
                    (sprites / "carpeta.png").mkdir()
                    status, headers, body = self.response(f"/{folder}/prueba-nueva.png")
                    self.assertEqual(status, 200)
                    self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
                    self.assertEqual(body, b"Imagen de prueba")
                    self.assertEqual(self.status(f"/{folder}/local.json"), 404)
                    self.assertEqual(self.status(f"/{folder}/carpeta.png"), 404)

    def test_operativo_files_respond_ok(self):
        failures = {path: code for path in sorted(operativo_api.FILES) if (code := self.status(path)) != 200}
        self.assertEqual(failures, {})

    def test_source_code_and_data_are_never_served(self):
        for path in (
            "/server.py", "/office_secrets.py", "/operativo_store.py", "/tests/test_nc_operativo.py",
            "/project_state.json", "/project_state.example.json", "/office_config.json",
            "/project_state.json.bak", "/office_config.json.bak", "/Marketing/reportes.json.bak",
            "/project_state.json.manual.bak", "/office_config.json.manual.bak", "/Marketing/reportes.json.manual.bak",
            "/.gitignore", "/.git/config", "/Datos%20NC/nancy.sqlite3", "/LAFRA/project_state.json",
            "/Escritorio/Oficina.cs", "/operativo_schema.sql",
            "/server/__init__.py", "/server/office_secrets.py", "/operativo/operativo_store.py",
            "/server/boards.py", "/server/config_store.py",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.status(path), 404)

    def test_path_traversal_is_refused(self):
        for path in ("/../server.py", "/sprites/../server.py", "/%2e%2e/server.py", "/sprites/%2e%2e/server.py"):
            with self.subTest(path=path):
                self.assertIn(self.status(path), (400, 403, 404))

    def test_unknown_host_header_is_refused(self):
        request = urllib.request.Request(self.origin + "/board.css", headers={"Host": "evil.example"})
        with self.assertRaises(urllib.error.HTTPError) as context:
            urllib.request.urlopen(request, timeout=10)
        with context.exception as error:
            self.assertEqual(error.code, 403)


if __name__ == "__main__":
    unittest.main()
