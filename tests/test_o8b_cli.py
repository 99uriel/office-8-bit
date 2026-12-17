"""Pruebas del comando o8b: cifras, ver y proponer, con datos inventados en una carpeta temporal."""

import contextlib
import io
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

import server
from operativo import operativo_api
from server import o8b_cli

NOW = datetime(2026, 12, 17, 10, 0, tzinfo=timezone(timedelta(hours=-6)))
SIGNALS = {"services": [{"name": "Ajuste de vestido", "quantity": 14, "previous": 10}],
           "channels": [{"channel": "facebook", "clients": 6}], "reasons": [{"reason": "quality", "clients": 4}],
           "weekdays": [9, 4, 8, 7, 10, 12, 0]}
TEXT = "Tu vestido, a tu medida.\n\nEn Nancy Couture lo ajustamos con cuidado. Escríbenos para apartar tu lugar."


class CommandTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = os.path.join(folder.name, "Marketing", "campana.json")
        for patch in (mock.patch.dict(server.CAMPAIGN_FILES, {"nancy": self.path}),
                      mock.patch.object(o8b_cli, "now", return_value=NOW),
                      mock.patch.object(operativo_api, "marketing_signals", return_value=SIGNALS),
                      mock.patch.object(operativo_api, "mentions_client", side_effect=lambda text: "Ana López" in text)):
            patch.start()
            self.addCleanup(patch.stop)

    def run_cli(self, *args, stdin=""):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err), \
                mock.patch("sys.stdin", io.StringIO(stdin)):
            code = o8b_cli.main(list(args))
        return code, out.getvalue(), err.getvalue()

    def test_cifras_shows_only_aggregates_and_rules(self):
        code, out, _ = self.run_cli("campana", "cifras")
        self.assertEqual(code, 0)
        self.assertIn("Ajuste de vestido: 14 / 10", out)
        self.assertIn("Facebook 6", out)
        self.assertIn("Sin precios", out)
        code, out, _ = self.run_cli("campana", "cifras", "--json")
        self.assertEqual(json.loads(out)["recommendation"]["suggestedAt"], "2026-12-21T19:00")

    def test_proponer_creates_a_claude_draft(self):
        code, out, _ = self.run_cli("campana", "proponer", "--texto", "-", "--servicio", "Vestido de fiesta",
                                    "--cuando", "2026-12-22T18:30", stdin=TEXT)
        self.assertEqual(code, 0, out)
        active = server.read_campaigns("nancy")["active"]
        self.assertEqual((active["writer"], active["status"], active["text"]), ("claude", "draft", TEXT))
        self.assertEqual((active["service"], active["suggestedAt"]), ("Vestido de fiesta", "2026-12-22T18:30"))
        code, out, _ = self.run_cli("campana", "ver")
        self.assertIn("escrita por claude", out)

    def test_proponer_replaces_draft_but_not_an_approved_one(self):
        self.run_cli("campana", "proponer", "--texto", TEXT)
        first = server.read_campaigns("nancy")["active"]
        self.run_cli("campana", "proponer", "--texto", "Otra versión. Escríbenos.")
        second = server.read_campaigns("nancy")
        self.assertEqual((second["revision"], second["active"]["id"]), (2, first["id"]))
        approved = dict(second, active=dict(second["active"], status="approved", approvedBy="Uriel",
                                            approvedAt=NOW.isoformat(timespec="seconds")))
        server.write_config(approved, self.path, server.validate_campaigns)
        code, _, err = self.run_cli("campana", "proponer", "--texto", TEXT)
        self.assertEqual(code, 1)
        self.assertIn("aprobada", err)
        self.assertEqual(server.read_campaigns("nancy")["active"]["text"], "Otra versión. Escríbenos.")

    def test_proponer_refuses_text_against_the_rules(self):
        for text in ("Ajuste por solo $150", "20 % menos", "Llama al 81 1234 5678", "Gracias, Ana López", "  "):
            with self.subTest(text=text):
                code, _, err = self.run_cli("campana", "proponer", "--texto", text)
                self.assertEqual(code, 1)
                self.assertIn("No se pudo", err)
        self.assertFalse(os.path.exists(self.path))
        code, _, err = self.run_cli("campana", "proponer", "--texto", TEXT, "--cuando", "mañana")
        self.assertEqual(code, 1)

    def test_proponer_reads_a_file(self):
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as source:
            source.write(TEXT)
        self.addCleanup(os.remove, source.name)
        self.assertEqual(self.run_cli("campana", "proponer", "--archivo", source.name)[0], 0)
        self.assertEqual(self.run_cli("campana", "proponer", "--archivo", source.name + ".no")[0], 1)


if __name__ == "__main__":
    unittest.main()
