"""Una conexión sirve para varias peticiones sin confundir los datos de una con la siguiente."""

import http.client
import json
import socket
import tempfile
import threading
import time
import unittest
from pathlib import Path

import server
from operativo import operativo_store as store


class QuietHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass


class ConexionesTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(setattr, store, "DB_PATH", store.DB_PATH)
        store.DB_PATH = Path(temp.name) / "prueba.sqlite3"
        self.office = server.OfficeServer(("127.0.0.1", 0), QuietHandler)
        self.port = self.office.server_port
        threading.Thread(target=self.office.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        self.addCleanup(self.office.server_close)
        self.addCleanup(self.office.shutdown)

    def raw(self, text):
        """Manda el texto tal cual y devuelve todo lo que conteste el servidor hasta que cierre."""
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as conn:
            conn.sendall(text.replace("HOST", f"Host: 127.0.0.1:{self.port}").encode())
            answer = b""
            try:
                while data := conn.recv(65536):
                    answer += data
            except ConnectionError:
                pass  # cerró con datos sin leer
        return answer

    def test_la_misma_conexion_sirve_para_leer_y_guardar(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(conn.close)
        conn.connect()
        used = conn.sock
        origin = {"Origin": f"http://127.0.0.1:{self.port}", "Content-Type": "application/json"}
        wrong = json.dumps({"username": "nadie", "password": "Clave ficticia taller 123"})
        for method, path, body, status in (("GET", "/operativo/views.js", None, 200),
                                           ("GET", "/api/operativo/me", None, 200),
                                           ("HEAD", "/operativo", None, 200),
                                           ("GET", "/", None, 200),
                                           ("POST", "/api/operativo/login", wrong, 401),
                                           ("GET", "/api/operativo/me", None, 200)):
            with self.subTest(method=method, path=path):
                conn.request(method, path, body, origin if body else {})
                answer = conn.getresponse()
                answer.read()
                self.assertEqual(answer.status, status)
                self.assertIs(conn.sock, used)

    def test_un_envio_rechazado_sin_leerse_cierra_la_conexion(self):
        hidden = "GET /operativo/icon.svg HTTP/1.1\r\nHOST\r\nConnection: close\r\n\r\n"
        size = f"Content-Length: {len(hidden) + len(str(self.port)) + 12}"
        for head in ("POST /no-existe HTTP/1.1\r\nHOST\r\n" + size,
                     "POST /api/state HTTP/1.1\r\nHost: otro.example\r\n" + size,
                     "POST /api/operativo/login HTTP/1.1\r\nHOST\r\nOrigin: http://otro.example\r\n" + size,
                     "POST /api/office HTTP/1.1\r\nHOST\r\nContent-Type: text/plain\r\n" + size,
                     "GET /operativo/app.js HTTP/1.1\r\nHOST\r\n" + size,
                     "GET /operativo/app.js HTTP/1.1\r\nHOST\r\nTransfer-Encoding: chunked"):
            with self.subTest(head=head.split("\r\n")[0]):
                answer = self.raw(head + "\r\n\r\n" + hidden)
                self.assertLess(answer.count(b"HTTP/1.1 "), 2, "Los datos se tomaron como otra petición.")

    def test_una_peticion_ilegible_recibe_un_error(self):
        self.assertIn(b"400", self.raw("hola\r\n\r\n"))  # antes el servidor fallaba y no contestaba nada

    def test_el_cierre_no_espera_una_conexion_que_ya_recibio_su_respuesta(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(conn.close)
        conn.request("GET", "/operativo/icon.svg")
        self.assertEqual(conn.getresponse().read()[:4], b"<svg")
        start = time.monotonic()
        self.office.shutdown()
        self.office.server_close()
        self.assertLess(time.monotonic() - start, 2)


if __name__ == "__main__":
    unittest.main()
