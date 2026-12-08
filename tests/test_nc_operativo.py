import csv
import io
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta
from http.cookiejar import CookieJar
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import server
from operativo import operativo_orders
from operativo import operativo_api
from operativo import operativo_store as store


class QuietHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass


class Session:
    def __init__(self, root):
        self.root = root
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))
        self.csrf = ""

    def request(self, path, data=None):
        if not path.startswith("/"):
            path = "/api/operativo/" + path
        headers = {"Origin": self.root, "X-NC-CSRF": self.csrf, "Content-Type": "application/json"}
        payload = None if data is None else json.dumps(data).encode()
        request = urllib.request.Request(self.root + path, data=payload, headers=headers)
        try:
            response = self.client.open(request, timeout=10)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            value = response.read()
            if response.headers.get_content_type() == "application/json":
                value = json.loads(value)
                if isinstance(value, dict) and value.get("csrf"):
                    self.csrf = value["csrf"]
            return response.status, value


class OperativoTests(unittest.TestCase):
    def setUp(self):
        # Each test uses a fresh server/database; isolate process-wide rate limits too.
        limiter = mock.patch.object(operativo_api, "_attempts", {})
        limiter.start()
        self.addCleanup(limiter.stop)
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        private = Path(self.temp.name)
        self.original_database = store.DB_PATH
        store.DB_PATH = private / "test.sqlite3"
        self.addCleanup(setattr, store, "DB_PATH", self.original_database)
        self.original_state = server.STATE_FILES["nancy"]
        snapshot = private / "project_state.json"
        snapshot.write_bytes(Path(server.STATE_EXAMPLE).read_bytes())
        server.STATE_FILES["nancy"] = str(snapshot)
        self.addCleanup(server.STATE_FILES.__setitem__, "nancy", self.original_state)
        listener = ThreadingHTTPServer(("127.0.0.1", 0), QuietHandler)
        thread = threading.Thread(target=listener.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(listener.server_close)
        self.addCleanup(listener.shutdown)
        self.origin = f"http://127.0.0.1:{listener.server_port}"
        self.admin = Session(self.origin)

    def success(self, client, path, data=None):
        status, value = client.request(path, data)
        self.assertEqual(status, 200, value)
        return value

    def bootstrap(self):
        self.success(self.admin, "/api/state")
        password = "Caso de prueba Uriel 2026"
        self.success(self.admin, "setup", {"username": "uriel", "name": "Uriel", "password": password})
        self.success(self.admin, "/api/state")
        self.assertFalse(self.success(self.admin, "me")["setup"])

    def test_catalog_prices(self):
        self.bootstrap()
        catalog=self.success(self.admin,"config")["catalog"]
        self.assertEqual({v["name"]:v["unit_minor"] for v in catalog},dict(store.INITIAL_CATALOG))
        service=next(v for v in catalog if v["name"]=="Bastillas")
        tomorrow=datetime.combine(store.local_now().date()+timedelta(days=1),datetime.min.time()).replace(hour=16)
        payload={"client":{"name":"Cliente ficticio","phone":"8100000001"},"garments":["Prenda ficticia"],"items":[{"catalog_id":service["id"],"description":service["name"],"quantity":1,"unit_minor":10000}],"due_local":tomorrow.isoformat(timespec="minutes"),"schedule_reason":"Prueba","payment":{"kind":"complete","method":"cash","amount_minor":10000},"request_key":"catalog-price-test-001"}
        order=self.success(self.admin,"orders",payload)
        self.success(self.admin,"catalog/"+str(service["id"]),{"name":service["name"],"active":True,"unit_minor":11000})
        updated=self.success(self.admin,"config")["catalog"]
        self.assertEqual(next(v for v in updated if v["id"]==service["id"])["unit_minor"],11000)
        self.assertEqual(self.success(self.admin,"orders/"+str(order["id"]))["total_minor"],10000)
        discounted={**payload,"client":{"id":order["client_id"]},"request_key":"catalog-discount-test-001","items":[{"catalog_id":service["id"],"description":service["name"],"quantity":1,"unit_minor":9000}],"payment":{"kind":"complete","method":"cash","amount_minor":9000}}
        self.assertEqual(self.admin.request("orders",discounted)[0],400)
        discounted["items"][0]["price_reason"]="Descuento ficticio"
        discount_order=self.success(self.admin,"orders",discounted)
        self.assertEqual(discount_order["total_minor"],9000)
        custom={**discounted,"request_key":"custom-service-test-001","items":[{"description":"Reparación especial ficticia","quantity":1,"unit_minor":18000,"price_reason":"Trabajo complejo"}],"payment":{"kind":"complete","method":"cash","amount_minor":18000}}
        self.assertEqual(self.success(self.admin,"orders",custom)["total_minor"],18000)
        with store.database() as db:
            detail=store.one(db,"SELECT detail FROM audit WHERE entity='order' AND entity_id=? AND action='create'",(discount_order["id"],))
            adjustment=json.loads(detail["detail"])["price_details"][0]
            self.assertEqual((adjustment["base_unit_minor"],adjustment["final_unit_minor"],adjustment["adjustment_minor"],adjustment["type"]),(11000,9000,-2000,"descuento"))
        with store.database(write=True) as db:
            store.seed_catalog(db)
        self.assertEqual(next(v for v in self.success(self.admin,"config")["catalog"] if v["id"]==service["id"])["unit_minor"],11000)

    def test_finance_indicators(self):
        self.bootstrap()
        day=store.local_now().date()
        query="finance?from="+day.isoformat()+"&date="+day.isoformat()
        empty=self.success(self.admin,query)["indicators"]
        self.assertEqual(empty["orders_count"],0)
        self.assertIsNone(empty["average_ticket_minor"])
        tomorrow=datetime.combine(day+timedelta(days=1),datetime.min.time()).replace(hour=16)
        payload={"client":{"name":"Cliente ficticio","phone":"8100000001"},"garments":["Prenda ficticia"],"items":[{"description":"Trabajo ficticio","quantity":1,"unit_minor":15000}],"due_local":tomorrow.isoformat(timespec="minutes"),"schedule_reason":"Prueba","payment":{"kind":"complete","method":"cash","amount_minor":15000},"request_key":"indicators-order-001"}
        first=self.success(self.admin,"orders",payload)
        self.success(self.admin,"orders",{**payload,"client":{"id":first["client_id"]},"request_key":"indicators-order-002"})
        report=self.success(self.admin,query)
        metrics=report["indicators"]
        self.assertEqual((metrics["orders_count"],metrics["clients_count"],metrics["repeat_clients_count"]),(2,1,1))
        self.assertEqual(metrics["average_ticket_minor"],15000)
        self.assertEqual(metrics["average_daily_sales_minor"],30000)
        self.assertEqual(metrics["active_sales_days"],1)
        self.assertIn("Ticket promedio MXN,150.00",report["csv"])
        self.assertEqual(report["services_breakdown"],[{"catalog_id":None,"description":"Trabajo ficticio","quantity":2,"sales_minor":30000}])
        self.assertIn("Trabajo ficticio,2,300.00",report["csv"])

    def test_monthly_budget(self):
        from operativo import operativo_finance as finance
        self.bootstrap()
        day=store.local_now().date()
        month=day.strftime("%Y-%m")
        categories={k:0 for k in finance.CATEGORIES}
        categories["materials"]=10000
        payload={"month":month,"version":0,"sales_minor":500000,"cash_expenses_minor":20000,"external_categories":categories}
        self.assertEqual(self.success(self.admin,"finance/budget",payload)["version"],1)
        self.assertEqual(self.admin.request("finance/budget",payload)[0],409)
        report=self.success(self.admin,"finance?from="+month+"-01&date="+day.isoformat())
        self.assertEqual(report["budget"]["lines"][0]["variance_minor"],-500000)
        self.assertEqual(report["budget"]["external_categories"]["materials"],10000)
        self.assertIn("Presupuesto mensual",report["csv"])
        self.assertEqual(self.admin.request("finance/budget",{**payload,"version":1,"sales_minor":-1})[0],400)
        self.success(self.admin,"users",{"name":"Operadora ficticia","username":"operadora","password":"Clave ficticia taller 123","role":"nancy","overrides":{}})
        operator=Session(self.origin)
        self.success(operator,"login",{"username":"operadora","password":"Clave ficticia taller 123"})
        self.assertEqual(operator.request("finance/budget",payload)[0],403)

    def test_finance_summary(self):
        self.bootstrap()
        day=store.local_now().date().isoformat()
        self.success(self.admin,"cash/configure",{"day":day,"opening_minor":10000,"withdrawals_minor":0})
        cut=self.success(self.admin,"cash",{"day":day,"counted_minor":7500,
            "expenses":[{"concept":"Hilos","amount_minor":2500}]})
        pending=self.success(self.admin,"finance?from="+day+"&date="+day)
        self.assertEqual(pending["pending_expenses_minor"],2500)
        self.assertEqual(pending["confirmed_expenses_minor"],0)
        pending_rows=list(csv.reader(io.StringIO(pending["csv"])))
        daily=next(row for row in pending_rows if len(row)>9 and row[0]==day)
        self.assertEqual(daily[6],"")
        self.assertEqual(daily[7],"25.00")
        self.success(self.admin,"cash/approve",{"day":day,"attempt_id":cut["history"][-1]["id"],"expected_minor":7500})
        report=self.success(self.admin,"finance?from="+day+"&date="+day)
        rows=list(csv.reader(io.StringIO(report["csv"])))
        self.assertIn(["Hilos","25.00","1"],rows)
        from operativo import operativo_finance
        malicious={**report,"concepts":[{"concept":"=1+1","amount_minor":1,"count":1}]}
        self.assertIn(["'=1+1","0.01","1"],list(csv.reader(io.StringIO(operativo_finance.export_csv(malicious)))))
        self.assertEqual(report["confirmed_expenses_minor"],2500)
        self.assertEqual(report["pending_expenses_minor"],0)
        self.assertEqual(report["net_recorded_minor"],-2500)
        self.assertEqual(report["concepts"][0]["concept"],"Hilos")
        self.success(self.admin,"users",{"name":"Operadora ficticia","username":"operadora",
            "password":"Clave ficticia taller 123","role":"nancy","overrides":{}})
        operator=Session(self.origin)
        self.success(operator,"login",{"username":"operadora","password":"Clave ficticia taller 123"})
        self.assertEqual(operator.request("finance")[0],403)
        expense={"day":day,"category":"materials","concept":"Compra ficticia","amount_minor":1200,"method":"card","outside_cash":True,"request_key":"test-external-expense-001"}
        self.assertEqual(operator.request("finance/expense",expense)[0],403)
        self.assertEqual(self.admin.request("finance/expense",{**expense,"outside_cash":False})[0],400)
        created=self.success(self.admin,"finance/expense",expense)
        self.assertEqual(self.success(self.admin,"finance/expense",expense),created)
        self.assertEqual(self.admin.request("finance/expense",{**expense,"amount_minor":1500})[0],409)
        report=self.success(self.admin,"finance?from="+day+"&date="+day)
        self.assertEqual(report["external_expenses_minor"],1200)
        self.assertEqual(report["net_recorded_minor"],-3700)
        self.assertEqual(report["category_totals"],[{"category":"Materiales","amount_minor":1200}])
        self.assertEqual(self.success(self.admin,"cash?date="+day)["status"],"approved")
        self.assertEqual(operator.request("finance/reverse",{"id":created["id"],"reason":"Prueba"})[0],403)
        self.success(self.admin,"finance/reverse",{"id":created["id"],"reason":"Prueba de anulación"})
        report=self.success(self.admin,"finance?from="+day+"&date="+day)
        self.assertEqual(report["external_expenses_minor"],0)
        self.assertEqual(report["net_recorded_minor"],-2500)
        self.assertTrue(report["external_expenses"][0]["reversed_at"])

    def test_blind_cash(self):
        self.bootstrap()
        self.success(self.admin,"users",{"name":"Operadora ficticia","username":"operadora",
            "password":"Clave ficticia taller 123","role":"nancy","overrides":{}})
        operator=Session(self.origin)
        self.success(operator,"login",{"username":"operadora","password":"Clave ficticia taller 123"})
        day=store.local_now().date().isoformat()
        self.success(self.admin,"cash/configure",{"day":day,"opening_minor":127500,"withdrawals_minor":0})
        self.assertNotIn("cash_minor",self.success(operator,"sales"))
        payload={"day":day,"counted_minor":100000}
        first=self.success(operator,"cash",payload)
        self.assertEqual(first["status"],"mismatch")
        self.assertNotIn("expected_minor",first)
        self.assertNotIn("history",first)
        self.assertEqual(operator.request("cash/approve",payload)[0],403)
        cut=self.success(operator,"cash",{**payload,"expenses":[{"concept":"Ejemplo","amount_minor":26500}]})
        self.assertEqual(cut["status"],"review")
        private=self.success(self.admin,"cash?date="+day)
        self.assertEqual(private["expected_minor"],101000)
        self.assertEqual(len(private["history"]),2)
        self.assertEqual(private["history"][-1]["difference_minor"],-1000)
        self.success(self.admin,"cash/approve",{"day":day,"attempt_id":private["history"][-1]["id"],"expected_minor":101000})
        self.assertEqual(self.success(operator,"cash?date="+day)["status"],"approved")

    def test_las_imagenes_privadas_se_leen_fuera_de_web_con_acceso_admin(self):
        self.bootstrap()
        private = Path(self.temp.name)
        assets = private / server.OFFICE_ASSET_DIR
        assets.mkdir()
        image = "a" * 64 + ".png"
        (assets / image).write_bytes(b"Imagen de prueba")
        route = f"/{server.OFFICE_ASSET_DIR}/{image}"
        with mock.patch.object(server, "BASE_DIR", str(private)):
            self.assertEqual(Session(self.origin).request(route)[0], 403)
            self.assertEqual(self.success(self.admin, route), b"Imagen de prueba")

    def test_workflow_and_shared_data(self):
        self.bootstrap()
        created = self.success(self.admin, "locations", {"code":"A-01", "label":"Rack A — 01", "kind":"pending"})
        original_location = created["locations"][0]["id"]
        configured = self.success(self.admin, "locations", {"code":"B-03", "label":"Rack B — 03", "kind":"ready"})
        ready_location = configured["locations"][1]["id"]
        person = self.success(self.admin, "users", {"name":"Pruebas Planchado", "username":"planchado",
            "password":"Clave ficticia taller 123", "role":"planchado", "overrides":{}})["id"]
        operator = Session(self.origin)
        self.success(operator, "login", {"username":"planchado", "password":"Clave ficticia taller 123"})
        self.assertEqual(operator.request("sales")[0],403)
        self.assertEqual(operator.request("/api/state")[0],403)
        self.assertEqual(operator.request("users")[0],403)
        today=store.local_now().date()
        tomorrow=datetime.combine(today+timedelta(days=1), datetime.min.time()).replace(hour=16)
        payload = {"client":{"name":"Juan Pérez", "phone":"8110000001"}, "garments":["Pantalón negro","Pantalón azul"],
            "items":[{"description":"Bastillas","quantity":2,"unit_minor":5000,"price_reason":"Descuento ficticio de prueba"}], "location_id":original_location,
            "due_local":tomorrow.isoformat(timespec="minutes"), "schedule_reason":"Fixture fuera de horario si aplica",
            "payment":{"kind":"advance","amount_minor":5000,"method":"cash"}, "request_key":"request-order-test-2026"}
        order = self.success(self.admin,"orders",payload)
        key = "orders/"+str(order["id"])
        self.assertEqual(order["total_minor"],10000)
        self.assertEqual(order["balance_minor"],5000)
        self.assertEqual(self.success(self.admin,"orders",payload)["id"],order["id"])
        changed={**payload,"notes":"Diferente"}
        self.assertEqual(self.admin.request("orders",changed)[0],409)
        self.assertEqual(self.success(self.admin,"clients/search?q=Juan")[0]["name"],"Juan Pérez")
        self.assertEqual(self.success(self.admin,"clients/search?q=811")[0]["id"],order["client_id"])
        self.assertEqual(operator.request(key)[0],404)
        ticket=self.success(self.admin,key+"/tickets",{"kind":"order"})
        self.assertEqual(ticket["balance_minor"],5000)
        self.assertEqual(self.success(self.admin,key+"/tickets",{"kind":"order"})["token"],ticket["token"])
        anonymous=Session(self.origin)
        self.assertEqual(anonymous.request("qr",{"token":ticket["token"]})[0],401)
        self.assertEqual(operator.request("qr",{"token":ticket["token"]})[0],404)

        # Move only test timestamps to the previous business day.
        prior=store.local_now()-timedelta(days=1)
        with store.database(write=True) as db:
            previous=store.utc_stamp(prior.astimezone(store.UTC))
            db.execute("UPDATE orders SET created_at=?, due_at=?, due_local=? WHERE id=?",
                       (previous,previous,prior.replace(tzinfo=None).isoformat(timespec="minutes"),order["id"]))
            db.execute("UPDATE payments SET received_at=? WHERE order_id=?",(previous,order["id"]))
        notices=self.success(self.admin,"notifications")
        self.assertEqual([n["kind"] for n in notices if not n["resolved_at"]],["late"])
        self.assertEqual(len(self.success(self.admin,"notifications")),1)
        order=self.success(self.admin,key+"/schedule",{"version":order["version"],"due_local":payload["due_local"],
                                                       "reason":"Fecha confirmada","exception":True})
        self.assertTrue(self.success(self.admin,"notifications")[-1]["resolved_at"])
        self.assertEqual(self.admin.request(key+"/status",{"version":order["version"],"state":"ready"})[0],409)
        first,second=(unit["id"] for unit in order["units"])
        order=self.success(self.admin,key+"/unit/"+str(first),{"version":order["version"],"action":"assign",
            "user_id":person,"garment_id":order["garments"][0]["id"]})
        restricted=self.success(operator,key)
        self.assertEqual(len(restricted["units"]),1)
        self.assertNotIn("total_minor",restricted)
        self.assertNotIn("phone",restricted)
        self.assertEqual(operator.request(key+"/payment",{})[0],403)
        self.assertEqual(operator.request(key+"/unit/"+str(second),{"version":order["version"],"action":"complete"})[0],404)
        order=self.success(operator,key+"/unit/"+str(first),{"version":order["version"],"action":"complete"})
        self.assertEqual(self.success(operator,"services")["completed"],1)
        stale=order["version"]-1
        self.assertEqual(self.admin.request(key+"/status",{"version":stale,"state":"review"})[0],409)
        order=self.success(self.admin,key+"/unit/"+str(second),{"version":order["version"],"action":"complete"})
        result=self.success(self.admin,"services")
        self.assertEqual((result["completed"],result["value_minor"]),(2,10000))
        order=self.success(self.admin,key+"/status",{"version":order["version"],"state":"review"})
        order=self.success(self.admin,key+"/status",{"version":order["version"],"state":"ready","location_id":ready_location})
        self.assertEqual({g["code"] for g in order["garments"]},{"B-03"})
        self.assertEqual(self.admin.request(key+"/delivery",{"version":order["version"]})[0],422)
        pay={"version":order["version"],"kind":"settlement","amount_minor":5000,"method":"transfer",
             "request_key":"settlement-request-test-2026"}
        order=self.success(self.admin,key+"/payment",pay)
        self.assertEqual(self.success(self.admin,key+"/payment",pay)["paid_minor"],10000)
        self.assertEqual(self.success(self.admin,"qr",{"token":ticket["token"]})["id"],order["id"])
        new=self.success(self.admin,key+"/tickets",{"kind":"payment"})
        self.assertEqual((new["version"],new["balance_minor"]),(2,0))
        self.assertEqual(self.admin.request(key+"/delivery",{"version":order["version"],"garment_ids":[order["garments"][0]["id"]]})[0],422)
        once=self.success(self.admin,key+"/delivery",{"version":order["version"]})
        twice=self.success(self.admin,key+"/delivery",{"version":order["version"]})
        self.assertEqual(once,twice)
        self.assertEqual(once["state"],"delivered")
        self.assertTrue(all(g["delivered_at"] and g["location_id"] is None for g in once["garments"]))
        earlier=self.success(self.admin,"sales?date="+prior.date().isoformat())
        current=self.success(self.admin,"sales?date="+today.isoformat())
        self.assertEqual((earlier["contracted_minor"],earlier["cash_minor"]),(10000,5000))
        self.assertEqual((current["contracted_minor"],current["transfer_minor"]),(0,5000))
        self.assertEqual(self.success(self.admin,"admin")["balance_minor"],0)
        self.assertEqual(self.success(self.admin,"clients/"+str(order["client_id"]))["orders"][0]["folio"],once["folio"])
        cut=self.success(self.admin,"cash",{"day":today.isoformat(),"counted_minor":0})
        self.assertEqual(cut["status"],"review")
        self.assertEqual((cut["expected_minor"],cut["transfer_minor"]),(0,5000))
        self.success(self.admin,"cash/approve",{"day":today.isoformat(),"attempt_id":cut["history"][-1]["id"],"expected_minor":0})
        with store.database() as db:
            restored=Path(self.temp.name)/"restored.sqlite3"
            import sqlite3
            with closing(sqlite3.connect(restored)) as target:
                db.backup(target)
                self.assertEqual(target.execute("PRAGMA integrity_check").fetchone()[0],"ok")
                self.assertEqual(target.execute("SELECT COUNT(*) FROM deliveries").fetchone()[0],1)

    def test_login_con_hash_corrupto_responde_401(self):
        self.assertFalse(store.verify_password("lo que sea", "sin-formato"))
        self.assertFalse(store.verify_password("lo que sea", "zz:zz"))
        self.assertFalse(store.verify_password("lo que sea", ""))
        self.bootstrap()
        visitor = Session(self.origin)
        status, value = visitor.request("login", {"username": "uriel", "password": "Clave incorrecta 123"})
        self.assertEqual(status, 401, value)
        with store.database(write=True) as db:
            db.execute("UPDATE users SET password='sin-formato' WHERE username='uriel'")
        status, value = visitor.request(
            "login", {"username": "uriel", "password": "Caso de prueba Uriel 2026"})
        self.assertEqual(status, 401, value)

    def test_duplicate_submission_shared_phone_and_permission_revocation(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        data = {
            "client": {"name": "Cliente de prueba", "phone": "8120000023"}, "garments": ["Vestido"],
            "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 12345}],
            "due_local": due, "schedule_reason": "Horario de prueba",
            "payment": {"kind": "pending", "amount_minor": 0}, "request_key": "case-two-same-write-1234",
        }
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda _: self.admin.request("orders",data), range(2)))
        self.assertEqual([status for status,_ in outcomes],[200,200])
        self.assertEqual({order["id"] for _,order in outcomes},{1})
        self.assertEqual(outcomes[0][1]["payments"],[])
        other = {**data, "request_key":"case-two-another-person-1234",
                 "client":{"name":"Otra persona","phone":"8120000023"}}
        self.assertEqual(self.admin.request("orders",other)[0],409)
        other["client"]["confirm_new"]=True
        saved = self.success(self.admin,"orders",other)
        self.assertNotEqual(saved["client_id"],outcomes[0][1]["client_id"])
        self.assertEqual(len(self.success(self.admin,"clients/search?q=8120000023")),2)
        form = {"name":"Cuenta de prueba","username":"testrole","password":"Clave ficticia taller 456",
                "role":"nancy","overrides":{}}
        person = self.success(self.admin,"users",form)["id"]
        operator = Session(self.origin)
        self.success(operator,"login",{"username":form["username"],"password":form["password"]})
        self.success(operator,"sales")
        self.success(self.admin,"users/"+str(person),{**form,"password":"","overrides":{"sales.read":False}})
        self.assertEqual(operator.request("sales")[0],403)
        self.assertEqual(operator.request("/Datos%20NC/nancy.sqlite3")[0],404)



    def test_buscar_pedidos_llama_una_vez_al_alcance(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        data = {
            "client": {"name": "Cliente de prueba", "phone": "8120000023"}, "garments": ["Vestido"],
            "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 12345}],
            "due_local": due, "schedule_reason": "Horario de prueba",
            "payment": {"kind": "pending", "amount_minor": 0}, "request_key": "case-scope-test-1234",
        }
        order = self.success(self.admin, "orders", data)
        person = self.success(self.admin, "users", {"name": "Cuenta de prueba", "username": "planchado",
            "password": "Clave ficticia taller 123", "role": "planchado", "overrides": {}})["id"]
        operator = Session(self.origin)
        self.success(operator, "login", {"username": "planchado", "password": "Clave ficticia taller 123"})
        calls = []
        original = operativo_orders.assigned_scope

        def counting(user):
            calls.append(user["username"])
            return original(user)

        with mock.patch.object(operativo_orders, "assigned_scope", counting):
            found = self.success(self.admin, "orders?q=Cliente")
            self.assertEqual([item["id"] for item in found["orders"]], [order["id"]])
            self.assertEqual(calls, ["uriel"])
            found = self.success(operator, "orders?q=Cliente")
            self.assertEqual(found["orders"], [])
            self.assertEqual(calls, ["uriel", "planchado"])


if __name__ == "__main__":
    unittest.main()
