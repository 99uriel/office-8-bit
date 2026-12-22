"""Cerrar la ventana de la oficina espera a las peticiones en curso, no a las conexiones sin usar."""

import socket
import threading
import time
import unittest

import server


class SlowHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        time.sleep(0.5)  # Como un cobro o un respaldo que tarda.
        super().do_GET()


class CierreServidorTest(unittest.TestCase):
    def test_el_cierre_espera_la_peticion_en_curso_y_no_la_conexion_muda(self):
        for kind in (server.OfficeServer, server.LocalOfficeServer):  # la del celular y la de la PC
            with self.subTest(kind=kind.__name__):
                self.check_close(kind)

    def check_close(self, kind):
        office = kind(("127.0.0.1", 0), SlowHandler)
        threading.Thread(target=office.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        port = office.server_port
        base = threading.active_count()
        idle = socket.create_connection(("127.0.0.1", port))  # El navegador la abre y nunca la usa.
        self.addCleanup(idle.close)
        answer = []

        def request():
            with socket.create_connection(("127.0.0.1", port), timeout=5) as used:
                used.sendall(f"GET /operativo/icon.svg HTTP/1.0\r\nHost: 127.0.0.1:{port}\r\n\r\n".encode())
                answer.append(used.recv(64))

        client = threading.Thread(target=request)
        client.start()
        deadline = time.monotonic() + 2
        while (not office.busy or threading.active_count() < base + 3) and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertEqual(len(office.busy), 1)
        start = time.monotonic()
        office.shutdown()
        office.server_close()
        self.assertLess(time.monotonic() - start, 2)
        client.join(5)
        self.assertTrue(answer and answer[0].startswith(b"HTTP/1.1 200"))


if __name__ == "__main__":
    unittest.main()
