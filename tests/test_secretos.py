"""Pruebas de los secretos: la caché evita releer el almacén de Windows y `o8b llave` los guarda bien."""

import contextlib
import io
import os
import subprocess
import unittest
from unittest import mock

from server import o8b_cli, office_secrets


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

    def test_el_vacio_no_se_guarda_en_cache(self):
        with mock.patch.object(os, "name", "nt"), mock.patch.dict(os.environ, {}, clear=True), \
                mock.patch.object(office_secrets, "_read_windows_credential", side_effect=["", "llave-nueva"]):
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "")
            self.assertEqual(office_secrets.read_secret("NANCY_PRUEBA_SECRETO"), "llave-nueva")


@unittest.skipUnless(os.name == "nt", "usa el Administrador de credenciales de Windows")
class WriteSecretTests(unittest.TestCase):
    NAME = "NANCY_PRUEBA_O8B_BORRAR"

    def setUp(self):
        office_secrets._SECRET_CACHE.clear()
        self.addCleanup(office_secrets._SECRET_CACHE.clear)
        self.addCleanup(subprocess.run, ["cmdkey", f"/delete:{self.NAME}"], capture_output=True)

    def test_guarda_y_lee_un_token_largo_igual(self):
        # 200 caracteres: múltiplo de 4, la longitud que el formulario de Windows corrompe.
        token = "EAAG" + "aB3_" * 49
        office_secrets.write_secret(self.NAME, token)
        self.assertEqual(office_secrets._read_windows_credential(self.NAME), token)

    def test_el_comando_lo_pide_sin_mostrarlo(self):
        out = io.StringIO()
        with mock.patch.object(o8b_cli.getpass, "getpass", return_value="  llave-de-prueba \n"), \
                contextlib.redirect_stdout(out):
            self.assertEqual(o8b_cli.main(["llave", self.NAME.lower()]), 0)
        self.assertNotIn("llave-de-prueba", out.getvalue())
        self.assertEqual(office_secrets._read_windows_credential(self.NAME), "llave-de-prueba")

    def test_rechaza_nombres_fuera_de_la_tabla_y_el_vacio(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(o8b_cli.main(["llave", "OTRA_COSA"]), 1)
            with mock.patch.object(o8b_cli.getpass, "getpass", return_value="   "):
                self.assertEqual(o8b_cli.main(["llave", self.NAME]), 1)
        self.assertEqual(office_secrets._read_windows_credential(self.NAME), "")


if __name__ == "__main__":
    unittest.main()
