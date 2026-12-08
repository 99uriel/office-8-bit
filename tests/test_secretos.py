"""Pruebas de la lectura de secretos: la caché en memoria evita releer el almacén de Windows."""

import os
import unittest
from unittest import mock

from server import office_secrets


class ReadSecretCacheTests(unittest.TestCase):
    def setUp(self):
        office_secrets._SECRET_CACHE.clear()
        self.addCleanup(office_secrets._SECRET_CACHE.clear)

    def test_dos_lecturas_solo_leen_el_almacen_una_vez(self):
        calls = []

        def fake_read(name):
            calls.append(name)
            return "secreto-de-prueba"

        with mock.patch.object(os, "name", "nt"), \
                mock.patch.dict(os.environ, {}, clear=True), \
                mock.patch.object(office_secrets, "_read_windows_credential", fake_read):
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "secreto-de-prueba")
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "secreto-de-prueba")
        self.assertEqual(calls, ["NANCY_PRUEBA_SECRETO"])

    def test_el_valor_de_entorno_no_toca_el_almacen(self):
        with mock.patch.dict(os.environ, {"NANCY_PRUEBA_SECRETO": "desde-entorno"}), \
                mock.patch.object(office_secrets, "_read_windows_credential") as fake_read:
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "desde-entorno")
        fake_read.assert_not_called()

    def test_en_linux_no_toca_el_almacen_de_windows(self):
        with (
            mock.patch.object(office_secrets, "os") as platform,
            mock.patch.object(office_secrets, "_read_windows_credential") as fake_read,
        ):
            platform.name = "posix"
            platform.environ = {}
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "")
        fake_read.assert_not_called()


if __name__ == "__main__":
    unittest.main()
