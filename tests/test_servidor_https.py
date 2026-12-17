"""El servidor HTTPS del celular sigue respondiendo aunque una conexión no termine de saludar."""

import os
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

import server


class QuietHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass


@unittest.skipUnless(shutil.which("openssl"), "Hace falta openssl para crear un certificado de prueba.")
class ServidorHttpsTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        cert, key = Path(folder.name) / "c.pem", Path(folder.name) / "k.pem"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=127.0.0.1", "-keyout", str(key), "-out", str(cert)],
                       check=True, capture_output=True, env={**os.environ, "MSYS_NO_PATHCONV": "1"})  # Git Bash
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(cert, key)
        self.server = server.OfficeServer(("127.0.0.1", 0), QuietHandler)
        self.port = self.server.server_port
        self.server.operativo_origin = f"https://127.0.0.1:{self.port}"
        server.use_tls(self.server, tls)
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def test_una_conexion_muda_no_congela_al_servidor(self):
        mute = socket.create_connection(("127.0.0.1", self.port))  # se conecta y nunca saluda
        self.addCleanup(mute.close)
        client = ssl.create_default_context()
        client.check_hostname = False
        client.verify_mode = ssl.CERT_NONE
        with socket.create_connection(("127.0.0.1", self.port), timeout=5) as raw, \
                client.wrap_socket(raw) as conn:
            conn.sendall(f"GET /operativo/icon.svg HTTP/1.0\r\nHost: 127.0.0.1:{self.port}\r\n\r\n".encode())
            self.assertTrue(conn.recv(64).startswith(b"HTTP/1.0 200"))


if __name__ == "__main__":
    unittest.main()
