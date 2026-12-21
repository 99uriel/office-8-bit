"""Casos administrativos en la misma oficina efímera del recorrido de NC."""
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from operativo import operativo_store as store
from tests import test_nc_operativo as fixture


class Local(unittest.TestCase):
    def setUp(self):
        self.nc = fixture.OperativoTests()
        self.addCleanup(self.nc.doCleanups)
        self.nc.setUp()
        self.nc.bootstrap()
        self.today = store.local_now().date()
        self.payload = {
            "client": {"name": "Ensayo", "phone": "0000000000"},
            "garments": ["Pantalón", "Falda"],
            "items": [{"description": "Arreglo de ensayo", "quantity": 3, "unit_minor": 20000}],
            "due_local": (self.today + timedelta(days=2)).isoformat() + "T12:00",
            "schedule_reason": "Prueba", "garment_numbers": [1, 1, 2],
            "payment": {"kind": "advance", "amount_minor": 30000, "method": "transfer", "reference": "ABC-456"},
            "request_key": "caso-ficticio-600-300",
        }

    def call(self, path, data=None):
        return self.nc.success(self.nc.admin, path, data)

    def test_anticipo_y_entrega_excepcional(self):
        order = self.call("orders", self.payload)
        self.assertEqual([u["garment"] for u in order["units"]], ["Pantalón", "Pantalón", "Falda"])
        path = f"orders/{order['id']}/"
        delivered = self.call(path + "delivery", {"version": order["version"], "reason": "Ensayo"})
        desk = self.call("/api/stations")["recepcion"]
        self.assertEqual(desk["stats"]["owed"], 1)
        self.assertEqual(desk["delivered_debt"], {"count": 1, "amount_minor": 30000})
        self.assertEqual(desk["messengers"], {"ready": 0, "balance": 1, "review": 0})
        self.assertEqual(self.nc.admin.request("messages", {"kind": "review", "order_id": order["id"],
                                                              "request_key": "intento-resena-ficticia"})[0], 409)
        self.call(path + "payment", {"version": delivered["version"], "kind": "settlement",
                                    "amount_minor": 30000, "method": "cash", "request_key": "liquidar-ficticio-001"})
        desk = self.call("/api/stations")["recepcion"]
        self.assertEqual(desk["stats"]["owed"], 0)
        self.assertEqual(desk["messengers"], {"ready": 0, "balance": 0, "review": 1})

    def test_prendas_invalidas_no_guardan_el_folio(self):
        for invalid in [[1, 3, 1], [1], [1, True, 1], "1,1,2"]:
            status, _ = self.nc.admin.request("orders", dict(self.payload, garment_numbers=invalid))
            self.assertEqual(status, 400)
        self.assertEqual(self.call("/api/stations")["operativo"]["stats"]["in_process"], 0)

    def test_aviso_sabado_y_domingo(self):
        for day, hour, minute, due in [(12, 14, 29, False), (12, 14, 30, True), (13, 19, 30, False)]:
            moment = datetime(2026, 12, day, hour, minute, tzinfo=store.business_zone())
            with patch.object(store, "local_now", return_value=moment):
                self.assertEqual(any(x["kind"] == "cash" for x in self.call("home")["alerts"]), due)
                self.assertEqual(self.call("/api/stations")["recepcion"]["chest"]["after_reminder"], due)
