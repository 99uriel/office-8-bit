"""Pruebas del estado de los tableros: validación, mutaciones y archivos de configuración."""

import copy
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

import server
from server import config_store

EXAMPLE = json.loads(Path(server.STATE_EXAMPLE).read_text(encoding="utf-8-sig"))


def fresh_state():
    return copy.deepcopy(EXAMPLE)


def lafra_state():
    state = fresh_state()
    state["project"] = "LAFRA"
    return state


def card(card_id="c1", title="Tarjeta", swimlane="Proyectos Pendientes", **extra):
    return {"id": card_id, "title": title, "swimlane": swimlane, **extra}


class ValidateStateTests(unittest.TestCase):
    def test_example_state_is_valid(self):
        server.validate_state(fresh_state())

    def test_project_name_must_match_business(self):
        with self.assertRaises(ValueError):
            server.validate_state(fresh_state(), "lafra")
        server.validate_state(lafra_state(), "lafra")

    def test_palette_must_be_preserved(self):
        state = fresh_state()
        state["theme"]["palette"]["highlights"] = "#000000"
        with self.assertRaises(ValueError):
            server.validate_state(state)

    def test_agent_roles_must_be_preserved(self):
        state = fresh_state()
        del state["agent_orquestation"]["Gemini"]
        with self.assertRaises(ValueError):
            server.validate_state(state)

    def test_swimlanes_keep_names_and_order(self):
        state = fresh_state()
        state["swimlanes"].reverse()
        with self.assertRaises(ValueError):
            server.validate_state(state)

    def test_departments_are_exactly_the_three_known(self):
        state = fresh_state()
        del state["departments"]["Marketing"]
        with self.assertRaises(ValueError):
            server.validate_state(state)
        state = fresh_state()
        state["departments"]["Otro"] = {"cards": []}
        with self.assertRaises(ValueError):
            server.validate_state(state)

    def test_card_ids_are_unique_across_departments(self):
        state = fresh_state()
        state["departments"]["Ventas"]["cards"].append(card("repetida"))
        state["departments"]["Marketing"]["cards"].append(card("repetida"))
        with self.assertRaises(ValueError):
            server.validate_state(state)

    def test_card_needs_title_and_known_swimlane(self):
        for broken in (card(title="  "), card(swimlane="Inventada"), card(card_id="")):
            state = fresh_state()
            state["departments"]["Ventas"]["cards"].append(broken)
            with self.subTest(broken=broken), self.assertRaises(ValueError):
                server.validate_state(state)

    def test_card_rejects_invalid_assignee_due_date_and_priority(self):
        invalid_fields = (
            {"assignee": 12}, {"assignee": "x" * 81},
            {"due_date": 20271209}, {"due_date": "2027-02-29"}, {"due_date": "20271209"},
            {"priority": []}, {"priority": "alta"},
        )
        for fields in invalid_fields:
            state = fresh_state()
            state["departments"]["Ventas"]["cards"].append(card(**fields))
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                server.validate_state(state)

    def test_lafra_sales_cards_validate_contact_data(self):
        valid = card(phone="81 1234 5678", email="cliente@example.com", notes="Seguimiento")
        state = lafra_state()
        state["departments"]["Ventas"]["cards"].append(valid)
        server.validate_state(state, "lafra")

        for bad in ({"email": "sin-arroba"}, {"phone": 8112345678}, {"notes": "x" * 1001}, {"phone": "9" * 65}):
            state = lafra_state()
            state["departments"]["Ventas"]["cards"].append(card(**bad))
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                server.validate_state(state, "lafra")


class ApplyMutationTests(unittest.TestCase):
    def setUp(self):
        self.state = fresh_state()

    def cards(self, department="Ventas"):
        return self.state["departments"][department]["cards"]

    def mutate(self, payload, business="nancy"):
        server.apply_mutation(self.state, payload, business)

    def assertRejected(self, payload, status, business="nancy"):
        with self.assertRaises(server.RequestError) as context:
            self.mutate(payload, business)
        self.assertEqual(context.exception.status, status)

    def create(self, card_id="c1", title="Tarjeta", business="nancy", **extra):
        self.mutate({"action": "create", "department": "Ventas", "id": card_id,
                     "title": title, "swimlane": "Proyectos Pendientes", **extra}, business)

    def test_create_adds_a_valid_card(self):
        self.create()
        self.assertEqual(self.cards(), [card()])
        server.validate_state(self.state)

    def test_create_without_title_is_caught_by_validate_state(self):
        self.mutate({"action": "create", "department": "Ventas", "id": "sin-titulo", "swimlane": "Proyectos Pendientes"})
        with self.assertRaises(ValueError):
            server.validate_state(self.state)

    def test_update_changes_only_title_and_swimlane(self):
        self.create()
        self.mutate({"action": "update", "department": "Ventas", "id": "c1",
                     "title": "Nuevo", "swimlane": "Cosas por Añadir", "intruso": "x"})
        self.assertEqual(self.cards(), [card(title="Nuevo", swimlane="Cosas por Añadir")])

    def test_update_with_stale_expected_values_is_a_conflict(self):
        self.create()
        self.assertRejected({"action": "update", "department": "Ventas", "id": "c1",
                             "title": "Otro", "expected": {"title": "Título viejo"}}, 409)
        self.assertEqual(self.cards()[0]["title"], "Tarjeta")

    def test_update_with_matching_expected_values_applies(self):
        self.create()
        self.mutate({"action": "update", "department": "Ventas", "id": "c1",
                     "title": "Otro", "expected": {"title": "Tarjeta"}})
        self.assertEqual(self.cards()[0]["title"], "Otro")

    def test_schedule_survives_create_update_and_move(self):
        initial = {"assignee": "Ana de prueba", "due_date": "2028-02-29", "priority": "urgent"}
        updated = {"assignee": "", "due_date": "", "priority": "normal"}
        self.create(**initial)
        self.assertEqual(self.cards(), [card(**initial)])
        server.validate_state(self.state)
        self.mutate({"action": "update", "department": "Ventas", "id": "c1",
                     "swimlane": "Cosas por Añadir", "expected": {"swimlane": "Proyectos Pendientes"}})
        self.assertEqual(self.cards(), [card(swimlane="Cosas por Añadir", **initial)])
        self.mutate({"action": "update", "department": "Ventas", "id": "c1",
                     **updated, "expected": initial})
        self.assertEqual(self.cards(), [card(swimlane="Cosas por Añadir", **updated)])
        server.validate_state(self.state)

    def test_schedule_fields_are_checked_against_concurrent_edits(self):
        initial = {"assignee": "Ana de prueba", "due_date": "2028-02-29", "priority": "urgent"}
        self.create(**initial)
        for field, value in (("assignee", "Otra persona"), ("due_date", "2028-02-28"), ("priority", "normal")):
            with self.subTest(field=field):
                self.assertRejected({"action": "update", "department": "Ventas", "id": "c1",
                                     field: value, "expected": {field: value}}, 409)
        self.assertEqual(self.cards(), [card(**initial)])

    def test_expected_rejects_fields_that_are_not_comparable(self):
        self.create()
        self.assertRejected({"action": "update", "department": "Ventas", "id": "c1",
                             "expected": {"id": "c1"}}, 400)

    def test_delete_removes_the_card(self):
        self.create()
        self.mutate({"action": "delete", "department": "Ventas", "id": "c1"})
        self.assertEqual(self.cards(), [])

    def test_missing_card_is_not_found(self):
        self.assertRejected({"action": "delete", "department": "Ventas", "id": "nada"}, 404)
        self.assertRejected({"action": "update", "department": "Ventas", "id": "nada", "title": "x"}, 404)

    def test_invalid_requests_are_rejected(self):
        self.assertRejected({"action": "mover", "department": "Ventas", "id": "c1"}, 400)
        self.assertRejected({"action": "create", "department": "Contabilidad", "id": "c1"}, 400)
        self.assertRejected({"action": "create", "department": ["Ventas"], "id": "c1"}, 400)
        self.assertRejected({"action": "create", "department": "Ventas", "id": "  "}, 400)
        self.assertRejected({"action": "create", "department": "Ventas"}, 400)

    def test_contact_data_belongs_only_to_lafra_sales(self):
        self.assertRejected({"action": "create", "department": "Ventas", "id": "c1", "title": "x",
                             "swimlane": "Proyectos Pendientes", "phone": "811"}, 400)
        self.assertRejected({"action": "create", "department": "Marketing", "id": "c1", "title": "x",
                             "swimlane": "Proyectos Pendientes", "email": "a@b.co"}, 400, business="lafra")
        self.assertEqual(self.cards("Marketing"), [])

    def test_lafra_sales_accepts_contact_data(self):
        self.state = lafra_state()
        self.create(business="lafra", phone="811", email="a@b.co", notes="Nota")
        self.mutate({"action": "update", "department": "Ventas", "id": "c1", "notes": "Otra nota"}, "lafra")
        self.assertEqual(self.cards()[0]["notes"], "Otra nota")
        server.validate_state(self.state, "lafra")


class ConfigFileTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)

    def test_read_config_rejects_non_finite_numbers(self):
        path = self.folder / "malo.json"
        path.write_text('{"revision": NaN}', encoding="utf-8")
        with self.assertRaises(ValueError):
            server.read_config(str(path), lambda config: None)

    def test_read_config_accepts_a_utf8_bom(self):
        path = self.folder / "bom.json"
        path.write_bytes(b"\xef\xbb\xbf" + json.dumps({"revision": 0}).encode())
        self.assertEqual(server.read_config(str(path), lambda config: None), {"revision": 0})

    def test_lafra_without_file_starts_empty_from_the_example(self):
        missing = str(self.folder / "LAFRA" / "project_state.json")
        with mock.patch.dict(server.STATE_FILES, {"lafra": missing}):
            state = server.read_state("lafra")
        self.assertEqual(state["project"], "LAFRA")
        self.assertTrue(all(not dept["cards"] for dept in state["departments"].values()))

    def test_nancy_without_file_is_an_error(self):
        missing = str(self.folder / "project_state.json")
        with mock.patch.dict(server.STATE_FILES, {"nancy": missing}), self.assertRaises(FileNotFoundError):
            server.read_state("nancy")

    def test_missing_office_and_marketing_files_start_empty(self):
        with mock.patch.object(server, "OFFICE_FILE", str(self.folder / "office_config.json")):
            self.assertEqual(server.read_office(), {"revision": 0, "locations": {}, "assets": {}})
        with mock.patch.dict(server.MARKETING_FILES, {"nancy": str(self.folder / "reportes.json")}):
            self.assertEqual(server.read_marketing("nancy"), {"revision": 0, "reports": []})

    def test_write_config_round_trip_leaves_no_temporary_files(self):
        path = self.folder / "estado.json"
        server.write_config({"revision": 1, "texto": "Añadir"}, str(path), lambda config: None)
        self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"revision": 1, "texto": "Añadir"})
        self.assertEqual([item.name for item in self.folder.iterdir()], ["estado.json"])

    def test_write_config_replaces_an_existing_file(self):
        path = self.folder / "estado.json"
        server.write_config({"revision": 1}, str(path), lambda config: None)
        previous = path.read_bytes()
        server.write_config({"revision": 2}, str(path), lambda config: None)
        self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"revision": 2})
        self.assertEqual((self.folder / "estado.json.bak").read_bytes(), previous)
        self.assertEqual({item.name for item in self.folder.iterdir()}, {"estado.json", "estado.json.bak"})

    def test_write_config_failure_keeps_the_original_file(self):
        path = self.folder / "estado.json"
        server.write_config({"revision": 1}, str(path), lambda config: None)
        with self.assertRaises(ValueError):
            server.write_config({"revision": float("nan")}, str(path), lambda config: None)
        self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"revision": 1})
        self.assertEqual([item.name for item in self.folder.iterdir()], ["estado.json"])

    def test_guardado_fallido_retira_solo_las_imagenes_nuevas(self):
        assets = self.folder / server.OFFICE_ASSET_DIR
        assets.mkdir()
        existing = "a" * 64
        new = "b" * 64
        (assets / f"{existing}.png").write_bytes(b"Imagen anterior")
        with (
            mock.patch.object(server, "BASE_DIR", str(self.folder)),
            mock.patch.object(server, "write_config", side_effect=OSError("falló la configuración")),
            self.assertRaisesRegex(OSError, "falló la configuración"),
        ):
            server.save_office(server.empty_office(), {existing: b"Anterior", new: b"Nueva"})
        self.assertEqual({image.name for image in assets.iterdir()}, {f"{existing}.png"})
        self.assertEqual((assets / f"{existing}.png").read_bytes(), b"Imagen anterior")

    def test_exclusive_lock_blocks_a_second_writer_and_cleans_up(self):
        lock = str(self.folder / "estado.json.lock")
        with server.exclusive_lock(lock):
            self.assertTrue(os.path.exists(lock))
            with self.assertRaises(server.RequestError) as context:
                server.acquire_lock(lock, timeout=0.1)
            self.assertEqual(context.exception.status, 423)
        self.assertFalse(os.path.exists(lock))

    def test_un_candado_abandonado_no_bloquea_para_siempre(self):
        lock = str(self.folder / "estado.json.lock")
        Path(lock).write_bytes(b"")  # el servidor se cerró a medio guardar
        old = time.time() - config_store.STALE_LOCK - 5
        os.utime(lock, (old, old))
        with server.exclusive_lock(lock):
            self.assertTrue(os.path.exists(lock))
        self.assertFalse(os.path.exists(lock))

    def test_exclusive_lock_no_tapa_el_error_original(self):
        lock = str(self.folder / "estado.json.lock")
        close = os.close

        def close_and_remove(fd):
            close(fd)
            os.remove(lock)

        with (
            mock.patch.object(server.os, "close", side_effect=close_and_remove),
            self.assertRaisesRegex(ValueError, "error original"),
        ):
            with server.exclusive_lock(lock):
                raise ValueError("error original")
        self.assertFalse(os.path.exists(lock))


class ReplaceFileTests(unittest.TestCase):
    def test_reemplaza_y_no_dana_el_archivo_si_esta_ocupado(self):
        with tempfile.TemporaryDirectory() as folder:
            target = os.path.join(folder, "estado.json")
            config_store.write_atomic(b"uno", target)
            config_store.write_atomic(b"dos", target)
            self.assertEqual(Path(target).read_bytes(), b"dos")
            if os.name == "nt":
                with open(target, "rb"), self.assertRaises(OSError):
                    config_store.write_atomic(b"tres", target)
                self.assertEqual(Path(target).read_bytes(), b"dos")
            self.assertEqual(os.listdir(folder), ["estado.json"])


if __name__ == "__main__":
    unittest.main()
