import contextlib
import csv
import http.client
import io
import json
import shutil
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from http.cookiejar import CookieJar
from http.server import ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from unittest import mock
from xml.etree import ElementTree
from zipfile import ZipFile

import server
from operativo import operativo_api, operativo_backup, operativo_messages, operativo_orders, operativo_reports
from operativo import operativo_store as store
from server import o8b_cli


class QuietHandler(server.CoutureHandler):
    def log_message(self, *_):
        pass


class Session:
    def __init__(self, root):
        self.root = root
        self.jar = CookieJar()
        self.client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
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
        self.enterContext(mock.patch.object(operativo_api, "_attempts", {}))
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
        listener.demo_db_path = private / "demo.sqlite3"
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

    def test_inicio_cuenta_todos_los_avisos_aunque_la_lista_muestre_100(self):
        with store.database(write=True, path=Path(self.temp.name) / "avisos.sqlite3") as db:
            ayer = store.local_now() - timedelta(days=1)
            stamp = store.utc_stamp(ayer)
            db.execute("INSERT INTO users(id,username,name,password,role,created_at,updated_at) "
                       "VALUES(1,'test','Prueba','disabled','admin',?,?)", (stamp, stamp))
            actor = store.one(db, "SELECT * FROM users WHERE id=1")
            db.execute("INSERT INTO clients(id,name,name_normalized,phone,created_by,created_at,updated_at) "
                       "VALUES(1,'Demo','demo','0000000000',1,?,?)", (stamp, stamp))
            db.executemany("INSERT INTO orders(id,client_id,created_by,created_at,updated_at,due_at,due_local,"
                           "total_minor,state,request_key,request_hash) VALUES(?,1,1,?,?,?,?,10000,'pending',?,'h')",
                           ((i, stamp, stamp, stamp, ayer.strftime("%Y-%m-%dT%H:%M"), str(i)) for i in range(1, 121)))
            operativo_reports.refresh_notices(db, actor)
            self.assertEqual(operativo_reports.home(db, actor)["metrics"]["unread"], 120)
            primeros = operativo_reports.notifications(db, actor)
            self.assertEqual(len(primeros), 100)
            for aviso in primeros:
                operativo_reports.read_notice(db, actor, aviso["id"])
            self.assertEqual(operativo_reports.home(db, actor)["metrics"]["unread"], 20)
            # Los 20 sin leer aparecen primero en la lista, no detrás de los ya leídos.
            self.assertFalse(any(aviso["read_at"] for aviso in operativo_reports.notifications(db, actor)[:20]))

    def test_inicio_no_aparta_la_base_mientras_calcula_las_cifras(self):
        self.bootstrap()
        original = operativo_reports.home

        def home_con_un_cobro_al_mismo_tiempo(db, actor):
            # Otra sesión que guarda un cobro: no debe esperar a que Inicio termine.
            with closing(sqlite3.connect(store.DB_PATH, timeout=0)) as other:
                other.execute("BEGIN IMMEDIATE")
                other.rollback()
            return original(db, actor)

        with mock.patch.object(operativo_api.reports, "home", home_con_un_cobro_al_mismo_tiempo):
            self.success(self.admin, "home")

    def test_o8b_resumen_cuenta_lo_de_las_estaciones_sin_nombres(self):
        self.enterContext(mock.patch.dict(server.CAMPAIGN_FILES, {"nancy": str(Path(self.temp.name) / "campana.json")}))

        def resumen():
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(o8b_cli.main(["resumen"]), 0)
            return out.getvalue()

        self.assertIn("NC Operativo todavía no tiene datos.", resumen())
        self.bootstrap()
        service = next(v for v in self.success(self.admin, "config")["catalog"] if v["name"] == "Bastillas")
        tomorrow = datetime.combine(store.local_now().date() + timedelta(days=1), datetime.min.time()).replace(hour=16)
        self.success(self.admin, "orders", {
            "client": {"name": "Clienta Secreta Ficticia", "phone": "8100000009"}, "garments": ["Prenda ficticia"],
            "items": [{"catalog_id": service["id"], "description": service["name"], "quantity": 1, "unit_minor": 10000}],
            "due_local": tomorrow.isoformat(timespec="minutes"), "schedule_reason": "Prueba",
            "payment": {"kind": "advance", "method": "cash", "amount_minor": 3000}, "request_key": "o8b-resumen-test-001"})
        text = resumen()
        self.assertIn("sin definir", text)  # sin presupuesto no hay meta
        self.assertIn("Caja del mes: $30.00 (cobrado $30.00 − gastos $0.00).", text)
        self.assertIn("por cobrar: $70.00 de 1 clienta.", text)
        self.assertIn("Taller: 1 en proceso (Recibido 1) · 0 atrasados · 0 para hoy.", text)
        self.assertIn("Cofre de hoy: $30.00 efectivo · $0.00 transferencia · falta el corte.", text)
        self.assertIn("Campaña de la semana: paso 1 de 3", text)
        self.assertNotIn("Secreta", text)
        self.assertNotIn("8100000009", text)

    def test_el_resumen_de_estaciones_cuenta_pedidos_sin_nombres_de_clientas(self):
        self.assertIsNone(self.success(self.admin, "/api/stations"))
        self.bootstrap()
        service = next(v for v in self.success(self.admin, "config")["catalog"] if v["name"] == "Bastillas")
        tomorrow = datetime.combine(store.local_now().date() + timedelta(days=1), datetime.min.time()).replace(hour=16)
        payload = {"client": {"name": "Clienta Secreta Ficticia", "phone": "8100000009"}, "garments": ["Prenda ficticia"],
                   "items": [{"catalog_id": service["id"], "description": service["name"], "quantity": 1, "unit_minor": 10000}],
                   "due_local": tomorrow.isoformat(timespec="minutes"), "schedule_reason": "Prueba",
                   "payment": {"kind": "advance", "method": "cash", "amount_minor": 3000}, "request_key": "estaciones-test-001"}
        order = self.success(self.admin, "orders", payload)
        summary = self.success(self.admin, "/api/stations")
        self.assertEqual(summary["operativo"]["stats"], {"in_process": 1, "due_today": 0, "late": 0})
        self.assertEqual(summary["recepcion"]["stats"], {"ready": 0, "due_today": 0, "owed": 0, "in_workshop_today": 0})
        # Cofre del día y mensajeros: importes y conteos, sin nombres.
        self.assertEqual({k: summary["recepcion"]["chest"][k] for k in ("cash_minor", "transfer_minor", "status")},
                         {"cash_minor": 3000, "transfer_minor": 0, "status": "new"})
        self.assertEqual(summary["recepcion"]["messengers"]["ready"], 0)
        admin = summary["admin"]  # Administración: caja del mes, eventos y escudos.
        self.assertEqual((admin["received_minor"], admin["net_minor"], admin["sales_minor"]), (3000, 3000, 10000))
        self.assertEqual((admin["balance_minor"], admin["owing_clients"]), (7000, 1))
        self.assertIsNone(admin["sales_goal_minor"])  # Sin presupuesto no hay meta.
        self.assertTrue({"events", "backup", "second_copy", "days_left"} <= set(admin))
        categories = {key: 0 for key in store.EXPENSE_CATEGORIES} | {"materials": 500}
        self.success(self.admin, "finance/budget", {"month": store.local_now().strftime("%Y-%m"), "sales_minor": 20000,
                                                    "cash_expenses_minor": 1000, "book_categories": categories, "version": 0})
        with mock.patch.object(operativo_api.finance, "summary", wraps=operativo_api.finance.summary) as month:
            admin = self.success(self.admin, "/api/stations")["admin"]
        self.assertEqual(month.call_count, 1)  # Los avisos de presupuesto reutilizan el resumen del mes.
        self.assertEqual((admin["sales_goal_minor"], admin["expenses_budget_minor"]), (20000, 1500))
        self.assertNotIn("Secreta", json.dumps(summary))
        self.assertEqual(summary["operativo"]["stages"], {"pending": 1, "work": 0, "ironing": 0, "review": 0})
        self.assertEqual(summary["recepcion"]["due_minor"], 0)
        upcoming = summary["operativo"]["upcoming"]
        self.assertEqual([d["day"] for d in upcoming][:2], [store.local_now().date().isoformat(), tomorrow.date().isoformat()])
        self.assertEqual([d["count"] for d in upcoming], [0, 1, 0, 0, 0])
        past = store.utc_stamp(datetime.now(store.UTC) - timedelta(days=1))
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET due_at=?, due_local=? WHERE id=?",
                       (past, (store.local_now().date() - timedelta(days=1)).isoformat() + "T12:00", order["id"]))
        summary = self.success(self.admin, "/api/stations")
        self.assertEqual(summary["operativo"]["stats"], {"in_process": 1, "due_today": 0, "late": 1})
        self.assertEqual(summary["operativo"]["items"][0]["label"], "Atrasado 1 día")
        self.assertEqual(summary["recepcion"]["stats"]["owed"], 1)
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET state='ready' WHERE id=?", (order["id"],))
        summary = self.success(self.admin, "/api/stations")
        self.assertEqual(summary["operativo"]["stats"]["in_process"], 0)
        self.assertEqual(summary["recepcion"]["stats"], {"ready": 1, "due_today": 0, "owed": 1, "in_workshop_today": 0})
        self.assertEqual(summary["recepcion"]["messengers"]["ready"], 1)
        self.assertFalse(summary["recepcion"]["items"][0]["waiting"])
        self.assertEqual(summary["recepcion"]["items"][0]["action"], "Cobrar saldo")
        self.assertEqual(summary["recepcion"]["items"][0]["id"], order["id"])
        self.assertEqual(summary["recepcion"]["items"][0]["balance_minor"], 7000)
        self.assertEqual((summary["recepcion"]["due_minor"], summary["recepcion"]["more"]), (7000, 0))
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET due_local=? WHERE id=?", (store.local_now().date().isoformat() + "T12:00", order["id"]))
        self.assertEqual(self.success(self.admin, "/api/stations")["operativo"]["items"], [])
        with store.database(write=True) as db:  # Listo desde hace 5 días: la clienta no ha venido.
            db.execute("UPDATE orders SET due_local=?, due_at=? WHERE id=?",
                       ((store.local_now().date() - timedelta(days=5)).isoformat() + "T12:00", past, order["id"]))
        waiting = self.success(self.admin, "/api/stations")["recepcion"]["items"][0]
        self.assertEqual((waiting["label"], waiting["waiting"]), ("Esperando hace 5 días", True))
        with store.database(write=True) as db:  # Vence hoy y sigue en el taller: no es misión del mostrador.
            db.execute("UPDATE orders SET state='work', due_local=? WHERE id=?",
                       (store.local_now().date().isoformat() + "T23:00", order["id"]))
        counter = self.success(self.admin, "/api/stations")["recepcion"]
        self.assertEqual((counter["stats"]["in_workshop_today"], counter["items"]), (1, []))
        self.assertEqual(Session(self.origin).request("/api/stations")[0], 401)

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

    def test_el_tarifario_llega_a_una_base_existente_sin_borrar_servicios(self):
        path = Path(self.temp.name) / "base-existente.sqlite3"
        with store.database(write=True, path=path) as db:
            db.execute("DROP TABLE catalog_prices")
            db.execute("INSERT INTO catalog(name,created_at,updated_at) VALUES('Servicio propio','x','x')")
        for _ in range(2):  # Al abrir otra vez no vuelve a cargar ni duplica precios.
            with store.database(path=path) as db:
                prices = dict(db.execute("""SELECT name,unit_minor FROM catalog
                                            LEFT JOIN catalog_prices ON catalog_id=catalog.id""").fetchall())
            self.assertEqual(prices, {**dict(store.INITIAL_CATALOG), "Servicio propio": None})

    def test_el_presupuesto_mensual_compara_contra_el_libro_de_egresos(self):
        self.bootstrap()
        day=store.local_now().date()
        month=day.strftime("%Y-%m")
        categories={k:0 for k in store.EXPENSE_CATEGORIES}
        categories["rent"]=40000
        payload={"month":month,"version":0,"sales_minor":500000,"cash_expenses_minor":20000,"book_categories":categories}
        self.assertEqual(self.success(self.admin,"finance/budget",payload)["version"],1)
        self.assertEqual(self.admin.request("finance/budget",payload)[0],409)
        self.success(self.admin,"sales/expenses",{"category":"rent","concept":"Renta","method":"transfer",
                                                  "date":day.isoformat(),"amount_minor":30000,"request_key":"presupuesto-renta"})
        report=self.success(self.admin,"finance?from="+month+"-01&date="+day.isoformat())
        lines={line["label"]:line for line in report["budget"]["lines"]}
        self.assertEqual(lines["Ventas contratadas"]["variance_minor"],-500000)
        self.assertEqual((lines["Renta"]["planned_minor"],lines["Renta"]["actual_minor"],lines["Renta"]["variance_minor"]),
                         (40000,30000,-10000))
        self.assertIn("Presupuesto mensual",report["csv"])
        self.assertEqual(self.admin.request("finance/budget",{**payload,"version":1,"sales_minor":-1})[0],400)
        self.assertEqual(self.admin.request("finance/budget",{**payload,"version":1,"book_categories":{"rent":1}})[0],400)
        self.success(self.admin,"users",{"name":"Operadora ficticia","username":"operadora","password":"Clave ficticia taller 123","role":"nancy","overrides":{}})
        operator=Session(self.origin)
        self.success(operator,"login",{"username":"operadora","password":"Clave ficticia taller 123"})
        self.assertEqual(operator.request("finance/budget",payload)[0],403)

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
        self.success(self.admin,"sales/expenses",{"category":"rent","concept":"Renta","method":"transfer",
                                                  "date":day.isoformat(),"amount_minor":30000,"request_key":"indicadores-renta"})
        report=self.success(self.admin,query)
        metrics=report["indicators"]
        self.assertEqual((metrics["orders_count"],metrics["clients_count"],metrics["repeat_clients_count"]),(2,1,1))
        self.assertEqual(metrics["average_ticket_minor"],15000)
        self.assertEqual(metrics["average_daily_sales_minor"],30000)
        self.assertEqual(metrics["active_sales_days"],1)
        self.assertEqual(metrics["recorded_expenses_minor"],30000)
        self.assertIn("Ticket promedio MXN,150.00",report["csv"])
        self.assertEqual(report["services_breakdown"],[{"catalog_id":None,"description":"Trabajo ficticio","quantity":2,"sales_minor":30000}])
        self.assertIn("Trabajo ficticio,2,300.00",report["csv"])

    def test_como_va_el_negocio_mide_cobro_clientas_que_repiten_y_puntualidad(self):
        self.bootstrap()
        day=store.local_now().date()
        tomorrow=datetime.combine(day+timedelta(days=1),datetime.min.time()).replace(hour=16)
        base={"client":{"name":"Cliente ficticio","phone":"8100000001"},"garments":["Prenda ficticia"],
              "items":[{"description":"Trabajo ficticio","quantity":1,"unit_minor":15000}],
              "due_local":tomorrow.isoformat(timespec="minutes"),"schedule_reason":"Prueba"}
        first=self.success(self.admin,"orders",{**base,"payment":{"kind":"complete","method":"cash","amount_minor":15000},
                                                "request_key":"gestion-pedido-001"})
        second=self.success(self.admin,"orders",{**base,"client":{"id":first["client_id"]},
                                                 "payment":{"kind":"advance","method":"cash","amount_minor":5000},
                                                 "request_key":"gestion-pedido-002"})
        self.success(self.admin,"orders",{**base,"client":{"name":"Otra clienta ficticia","phone":"8100000002"},
                                          "items":[{"description":"Bastilla ficticia","quantity":1,"unit_minor":8000}],
                                          "payment":{"kind":"complete","method":"cash","amount_minor":8000},
                                          "request_key":"gestion-pedido-003"})
        now=datetime.now(UTC)
        with store.database(write=True) as db:
            # El primero se recibió ayer y se pagó hoy; quedó listo antes de lo prometido.
            db.execute("UPDATE orders SET created_at=?,due_at=? WHERE id=?",
                       (store.utc_stamp(now-timedelta(days=1)),store.utc_stamp(now-timedelta(hours=2)),first["id"]))
            # El segundo se reprogramó y aun así quedó listo 4 horas tarde.
            db.execute("UPDATE orders SET due_at=? WHERE id=?",(store.utc_stamp(now-timedelta(hours=5)),second["id"]))
            for order_id,moment,action,state in ((first["id"],now-timedelta(hours=3),"status","ready"),
                                                 (second["id"],now-timedelta(hours=1),"status","ready"),
                                                 (second["id"],now-timedelta(hours=6),"schedule","pending")):
                db.execute("INSERT INTO audit(actor_id,occurred_at,entity,entity_id,action,detail) VALUES(1,?,'order',?,?,?)",
                           (store.utc_stamp(moment),order_id,action,json.dumps({"state":state})))
        report=self.success(self.admin,"finance?from="+(day-timedelta(days=1)).isoformat()+"&date="+day.isoformat())
        plan=report["management"]
        self.assertEqual(plan["collection"],{"orders":3,"paid_orders":2,"average_days":0.5,"same_day":1,
                                             "pending_orders":1,"pending_minor":10000})
        self.assertEqual(plan["loyalty"],{"clients":2,"repeat":1,"percent":50})
        self.assertEqual(plan["punctuality"],{"finished":2,"on_time":1,"late":1,"percent":50,
                                              "average_late_hours":4,"rescheduled":1})
        self.assertEqual([(v["description"],v["percent"],v["average_minor"]) for v in plan["earnings"]],
                         [("Trabajo ficticio",79,15000),("Bastilla ficticia",21,8000)])
        self.assertIn("Días promedio de cobro (pedidos liquidados),0.5",report["csv"])
        self.assertIn("Trabajo ficticio,2,300.00,150.00,79",report["csv"])

    def test_el_respaldo_diario_se_crea_una_vez_y_conserva_30_dias(self):
        self.assertIsNone(store.daily_backup())  # Sin base todavía, no hay nada que respaldar.
        self.bootstrap()
        self.assertIsNone(self.success(self.admin, "home").get("backup"))
        start = store.local_now().date() - timedelta(days=34)
        for offset in range(35):
            store.daily_backup(day=start + timedelta(days=offset))
        folder = store.backup_folder()
        copies = sorted(folder.glob(store.DB_PATH.stem + "-*.sqlite3"))
        self.assertEqual(len(copies), store.BACKUP_DAYS)
        today = store.local_now().date().isoformat()
        self.assertEqual(copies[-1].name, f"{store.DB_PATH.stem}-{today}.sqlite3")
        self.assertEqual(list(folder.glob("*.tmp")), [])
        stamp = copies[-1].stat().st_mtime_ns
        store.daily_backup()  # El mismo día no se vuelve a copiar.
        self.assertEqual(copies[-1].stat().st_mtime_ns, stamp)
        with closing(sqlite3.connect(copies[-1])) as db:
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(db.execute("SELECT COUNT(*) FROM users").fetchone()[0], 1)
            self.assertEqual(db.execute("PRAGMA journal_mode").fetchone()[0], "delete")  # un solo archivo
        self.assertEqual(self.success(self.admin, "home")["backup"], today)

    def test_al_cerrar_la_oficina_el_respaldo_lleva_lo_vendido_en_el_dia(self):
        self.bootstrap()
        copy = store.daily_backup()  # La copia que se hace al abrir.
        with store.database(write=True) as db:
            db.execute("UPDATE users SET name='Venta de la tarde'")

        def saved():
            with closing(sqlite3.connect(copy)) as db:
                return db.execute("SELECT name FROM users").fetchone()[0]

        class Closing:
            waits = iter((False, True))  # Media hora con la oficina abierta y luego el cierre.

            def wait(self, _seconds):
                seen.append(saved())
                return next(self.waits)

        seen = []
        self.enterContext(mock.patch.object(operativo_api.backups, "external_backup"))
        server.keep_daily_backup(Closing())
        self.assertNotIn("Venta de la tarde", seen)  # Abierta, la copia del día no se vuelve a hacer.
        self.assertEqual(saved(), "Venta de la tarde")
        copy.with_name(copy.name + ".1.tmp").write_bytes(b"a medias")  # Quedó de un cierre forzado.
        # Si la copia nueva falla, se conserva la que ya estaba.
        with mock.patch.object(store, "copy_database", side_effect=sqlite3.DatabaseError("dañada")):
            with self.assertRaises(sqlite3.DatabaseError):
                store.daily_backup(refresh=True)
        self.assertEqual(saved(), "Venta de la tarde")
        self.assertEqual(list(store.backup_folder().glob("*.tmp")), [])

    def test_inicio_muestra_el_puente_con_el_celular(self):
        self.enterContext(mock.patch.dict(operativo_api._bridge, clear=True))
        self.bootstrap()
        self.assertIsNone(self.success(self.admin, "home")["bridge"])  # Sin servidor del celular, no hay aviso.
        self.assertIsNone(self.success(self.admin, "/api/stations")["bridge"])
        operativo_api.note_bridge("server")
        operativo_api.note_bridge("phone")
        first = operativo_api.read_bridge()
        self.assertTrue(first["server"] and first["phone"])
        operativo_api.note_bridge("phone")  # Menos de un minuto después no vuelve a escribir.
        self.assertEqual(operativo_api.read_bridge(), first)
        operativo_api._bridge.clear()  # Al reiniciar el servidor conserva el último contacto del celular.
        operativo_api.note_bridge("server")
        self.assertEqual(operativo_api.read_bridge()["phone"], first["phone"])
        self.assertEqual(self.success(self.admin, "home")["bridge"]["phone"], first["phone"])
        self.assertEqual(self.success(self.admin, "/api/stations")["bridge"], operativo_api.read_bridge())
        # El celular manda cuántos envíos tiene sin subir: si cambia, se anota aunque no pase el minuto.
        self.assertIsNone(first["queue"])
        operativo_api.note_bridge("phone", {"pending": 2, "review": 1})
        self.assertEqual(operativo_api.read_bridge()["queue"], {"pending": 2, "review": 1})
        operativo_api.note_bridge("phone", {"pending": 0, "review": 1})
        self.assertEqual(operativo_api.read_bridge()["queue"], {"pending": 0, "review": 1})
        operativo_api.note_bridge("phone")  # Sin conteo (app anterior) se conserva el último.
        self.assertEqual(operativo_api.read_bridge()["queue"], {"pending": 0, "review": 1})

    def test_el_conteo_del_celular_solo_acepta_numeros(self):
        def queue(**headers):
            return operativo_api.phone_queue(mock.Mock(headers=headers))
        self.assertEqual(queue(**{"X-NC-Pendientes": "3", "X-NC-Revisar": "0"}), {"pending": 3, "review": 0})
        self.assertIsNone(queue())
        self.assertIsNone(queue(**{"X-NC-Pendientes": "3"}))
        self.assertIsNone(queue(**{"X-NC-Pendientes": "-1", "X-NC-Revisar": "0"}))
        self.assertIsNone(queue(**{"X-NC-Pendientes": "99999", "X-NC-Revisar": "0"}))
        self.assertIsNone(queue(**{"X-NC-Pendientes": "dos", "X-NC-Revisar": "0"}))

    def test_el_celular_baja_solo_los_pedidos_que_cambiaron(self):
        self.bootstrap()
        service = next(v for v in self.success(self.admin, "config")["catalog"] if v["name"] == "Bastillas")
        tomorrow = datetime.combine(store.local_now().date() + timedelta(days=1), datetime.min.time()).replace(hour=16)
        before = store.utc_stamp()
        order = self.success(self.admin, "orders", {
            "client": {"name": "Clienta Cambios", "phone": "8100000077"}, "garments": ["Prenda ficticia"],
            "items": [{"catalog_id": service["id"], "description": service["name"], "quantity": 1, "unit_minor": 10000}],
            "due_local": tomorrow.isoformat(timespec="minutes"), "schedule_reason": "Prueba", "request_key": "cambios-test-001",
            "payment": {"kind": "advance", "method": "cash", "amount_minor": 3000}})
        since = lambda stamp: "orders?" + urllib.parse.urlencode({"since": stamp})
        listed = self.success(self.admin, since(before))
        self.assertEqual([o["id"] for o in listed["orders"]], [order["id"]])
        self.assertEqual(listed["orders"][0]["version"], order["version"])
        self.assertLess(listed["next_since"], store.utc_stamp())  # deja un margen para no perder escrituras
        quiet = store.utc_stamp()
        self.assertEqual(self.success(self.admin, since(quiet))["orders"], [])
        with store.database(write=True) as db:  # La clienta cambió de nombre: el pedido vuelve a bajar.
            db.execute("UPDATE clients SET name='Clienta Renombrada', updated_at=? WHERE id=?", (store.utc_stamp(), order["client_id"]))
        self.assertEqual(self.success(self.admin, since(quiet))["orders"][0]["name"], "Clienta Renombrada")
        later = store.utc_stamp()
        self.success(self.admin, f"orders/{order['id']}/cancel", {"version": order["version"], "reason": "Prueba de cambios"})
        changed = self.success(self.admin, since(later))["orders"]  # También llega lo cancelado.
        self.assertEqual([(o["id"], o["state"]) for o in changed], [(order["id"], "cancelled")])
        for bad in ("ayer", before.replace("+00:00", "")):
            self.assertEqual(self.admin.request(since(bad))[0], 400)
        self.assertEqual(self.admin.request(since(before) + "&state=pending")[0], 400)

    def test_la_oficina_de_la_pc_usa_el_proceso_del_servidor_del_celular(self):
        self.enterContext(mock.patch("builtins.print"))
        local = server.open_local_office(None, port=0)
        self.addCleanup(local.server_close)
        self.addCleanup(local.shutdown)
        office = Session(f"http://127.0.0.1:{local.server_port}")
        status, manifest = office.request("/operativo/manifest.webmanifest")
        self.assertEqual(status, 200)
        self.assertIn("Nancy Couture", manifest.decode("utf-8"))  # la app de Windows lo reconoce por esto
        self.assertEqual(office.request("/api/operativo/me")[0], 200)
        # Con el puerto tomado no abre otro encima: la app de Windows arranca su propio servidor.
        self.assertIsNone(server.open_local_office(None, port=local.server_port))

    def test_dos_servidores_leen_mientras_otro_escribe(self):
        # La app de Windows y el servidor del celular abren la misma base.
        self.bootstrap()
        with store.database(write=True) as db:
            db.execute("UPDATE users SET name=name")
            with store.database() as other:
                self.assertEqual(other.execute("PRAGMA journal_mode").fetchone()[0], "wal")
                self.assertEqual(other.execute("SELECT COUNT(*) FROM users").fetchone()[0], 1)

    def test_inicio_recuerda_el_corte_y_el_presupuesto(self):
        at = lambda day, hour, minute: mock.patch.object(
            store, "local_now", return_value=datetime(2026, 12, day, hour, minute, tzinfo=store.business_zone()))
        with at(9, 18, 0):  # Miércoles antes de las 6:30 p. m.
            self.bootstrap()
            self.assertEqual(self.success(self.admin, "home")["alerts"], [])
        with at(9, 18, 30):
            alerts = self.success(self.admin, "home")["alerts"]
            self.assertEqual([a["kind"] for a in alerts], ["cash"])
            categories = {k: 0 for k in store.EXPENSE_CATEGORIES}
            categories["rent"] = 10000
            self.success(self.admin, "finance/budget", {"month": "2026-12", "version": 0, "sales_minor": 0,
                                                        "cash_expenses_minor": 0, "book_categories": categories})
            self.success(self.admin, "sales/expenses", {"category": "rent", "concept": "Renta", "method": "transfer",
                                                        "date": "2026-12-09", "amount_minor": 7900, "request_key": "alerta-presupuesto-079"})
            self.assertEqual([a["kind"] for a in self.success(self.admin, "home")["alerts"]], ["cash"])
            self.success(self.admin, "sales/expenses", {"category": "rent", "concept": "Renta, complemento", "method": "card",
                                                        "date": "2026-12-09", "amount_minor": 600, "request_key": "alerta-presupuesto-085"})
            budget = [a for a in self.success(self.admin, "home")["alerts"] if a["kind"] == "budget"]
            self.assertEqual([(a["text"], a["actual_minor"]) for a in budget],
                             [("Renta lleva el 85 % de su presupuesto del mes.", 8500)])
            self.success(self.admin, "users", {"name": "Operadora ficticia", "username": "operadora",
                                               "password": "Clave ficticia taller 123", "role": "nancy", "overrides": {}})
            operator = Session(self.origin)
            self.success(operator, "login", {"username": "operadora", "password": "Clave ficticia taller 123"})
            self.assertEqual([a["kind"] for a in self.success(operator, "home")["alerts"]], ["cash"])
        with at(13, 19, 0):  # Domingo: el taller no abre.
            self.assertEqual([a["kind"] for a in self.success(self.admin, "home")["alerts"]], ["budget"])

    def test_avisa_del_efectivo_cobrado_despues_del_corte(self):
        self.bootstrap()
        day = store.local_now().date().isoformat()
        due = datetime.combine(store.local_now().date() + timedelta(days=2), datetime.min.time()).replace(hour=12)
        order = self.success(self.admin, "orders", {
            "client": {"name": "Clienta ficticia", "phone": "8100000008"}, "garments": ["Prenda"],
            "items": [{"description": "Arreglo", "quantity": 1, "unit_minor": 100000}],
            "due_local": due.isoformat(timespec="minutes"), "schedule_reason": "Prueba",
            "payment": {"kind": "advance", "method": "cash", "amount_minor": 30000}, "request_key": "despues-corte-001"})
        cut = self.success(self.admin, "cash", {"day": day, "counted_minor": 30000, "expenses": []})
        self.success(self.admin, "cash/approve", {"day": day, "attempt_id": cut["history"][-1]["id"], "expected_minor": 30000})
        late = lambda: [a for a in self.success(self.admin, "home")["alerts"] if a["kind"] == "late"]
        self.assertEqual(late(), [])
        order = self.success(self.admin, f"orders/{order['id']}/payment", {
            "version": order["version"], "kind": "partial", "method": "cash", "amount_minor": 50000,
            "request_key": "despues-corte-002"})
        self.assertEqual([(a["day"], a["amount_minor"]) for a in late()], [(day, 50000)])
        self.assertEqual(self.success(self.admin, "cash?date=" + day)["late_cash_minor"], 50000)
        report = self.success(self.admin, f"finance?from={day}&date={day}")
        self.assertEqual(report["days"][0]["late_cash_minor"], 50000)
        row = next(r for r in csv.reader(io.StringIO(report["csv"])) if len(r) > 9 and r[0] == day)
        self.assertEqual(row[-1], "500.00")
        latest = max(p["id"] for p in order["payments"])
        self.success(self.admin, f"orders/{order['id']}/reverse/{latest}", {"version": order["version"], "reason": "Prueba"})
        self.assertEqual(late(), [])

    def test_el_total_del_pedido_no_depende_del_permiso_de_avisos(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        order = self.success(self.admin, "orders", {
            "client": {"name": "Cliente de Prueba", "phone": "8120000023"}, "garments": ["Vestido"],
            "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 12345}], "due_local": due,
            "schedule_reason": "Horario de prueba", "payment": {"kind": "pending", "amount_minor": 0},
            "request_key": "total-sin-avisos-001"})
        user = {"name": "Operadora ficticia", "username": "operadora", "password": "Clave ficticia taller 123",
                "role": "nancy", "overrides": {"messages.send": False}}
        user_id = self.success(self.admin, "users", user)["id"]
        operator = Session(self.origin)
        self.success(operator, "login", {"username": user["username"], "password": user["password"]})
        seen = self.success(operator, f"orders/{order['id']}")
        self.assertEqual((seen["total_minor"], seen["balance_minor"]), (12345, 12345))
        self.assertNotIn("messages", seen)
        self.success(self.admin, f"users/{user_id}", {**user, "password": "", "overrides": {
            "messages.send": True, "payments.create": False, "sales.read": False, "tickets.issue": False}})
        seen = self.success(operator, f"orders/{order['id']}")
        self.assertNotIn("total_minor", seen)
        self.assertIn("messages", seen)

    def test_la_encuesta_se_ofrece_una_vez_a_clientas_nuevas_y_se_puede_declinar(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        base = {"garments": ["Vestido"], "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 20000}],
                "due_local": due, "schedule_reason": "Horario de prueba", "payment": {"kind": "pending", "amount_minor": 0}}
        first = self.success(self.admin, "orders", {**base, "client": {"name": "Clienta Uno", "phone": "8120000031"},
                                                    "request_key": "encuesta-pedido-0001"})
        self.assertTrue(first["survey_due"])
        second = self.success(self.admin, "orders", {**base, "client": {"id": first["client_id"]},
                                                     "request_key": "encuesta-pedido-0002"})
        self.assertFalse(second["survey_due"])  # Solo en el primer pedido.
        answers = {"order_id": first["id"], "status": "answered", "channel": "facebook", "reason": "price",
                   "promotions": True, "request_key": "encuesta-respuesta-01"}
        self.assertEqual(self.admin.request("surveys", {**answers, "reason": None, "request_key": "encuesta-incompleta-1"})[0], 400)
        self.assertEqual(self.admin.request("surveys", {**answers, "order_id": second["id"], "request_key": "encuesta-segundo-01"})[0], 409)
        self.success(self.admin, "surveys", answers)
        self.success(self.admin, "surveys", answers)  # Repetir la misma operación no duplica.
        self.assertEqual(self.admin.request("surveys", {**answers, "request_key": "encuesta-respuesta-02"})[0], 409)
        self.assertFalse(self.success(self.admin, f"orders/{first['id']}")["survey_due"])

        other = self.success(self.admin, "orders", {**base, "client": {"name": "Clienta Dos", "phone": "8120000032"},
                                                    "request_key": "encuesta-pedido-0003"})
        self.success(self.admin, "surveys", {"order_id": other["id"], "status": "declined", "request_key": "encuesta-declina-01"})
        self.assertFalse(self.success(self.admin, f"orders/{other['id']}")["survey_due"])
        self.success(self.admin, "orders", {**base, "client": {"name": "Clienta Tres", "phone": "8120000033"},
                                            "request_key": "encuesta-pedido-0004"})

        day = store.local_now().date().isoformat()
        report = self.success(self.admin, f"finance?from={day}&date={day}")["channels"]
        self.assertEqual({row["label"]: (row["clients"], row["orders"], row["sales_minor"]) for row in report["channels"]},
                         {"Facebook": (1, 2, 40000), "Prefirió no contestar": (1, 1, 20000), "Sin encuesta": (1, 1, 20000)})
        self.assertEqual(report["reasons"], [{"reason": "price", "clients": 1, "label": "Precio"}])
        self.assertEqual(report["promotions_yes"], 1)
        with store.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM audit WHERE action='survey'").fetchone()[0], 2)

    def test_los_cajones_nuevos_llegan_a_una_base_existente(self):
        path = Path(self.temp.name) / "base-anterior.sqlite3"
        with store.database(write=True, path=path) as db:
            for index in store.ADDED_INDEXES:
                db.execute(f"DROP INDEX {index}")
            for table in store.ADDED_TABLES:
                db.execute(f"DROP TABLE {table}")
            db.execute("INSERT INTO catalog(name,created_at,updated_at) VALUES('Servicio propio','x','x')")
        with store.database(path=path) as db:
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertTrue(tables.issuperset(store.ADDED_TABLES))
            indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
            self.assertTrue(indexes.issuperset(store.ADDED_INDEXES))
            self.assertEqual(db.execute("SELECT COUNT(*) FROM catalog WHERE name='Servicio propio'").fetchone()[0], 1)

    def test_la_segunda_copia_guarda_base_y_tableros_en_otra_carpeta(self):
        root, usb = Path(self.temp.name) / "oficina", Path(self.temp.name) / "usb"
        (root / "LAFRA").mkdir(parents=True)
        usb.mkdir()
        (root / "project_state.json").write_text("{}", encoding="utf-8")
        (root / "LAFRA" / "project_state.json").write_text("{}", encoding="utf-8")
        (root / "LAFRA" / "estado.lock").write_text("", encoding="utf-8")
        (root / "server.py").write_text("# código: no es un dato", encoding="utf-8")
        self.assertIsNone(operativo_backup.external_backup(root))  # Sin carpeta elegida no hace nada.
        self.assertIsNone(operativo_backup.external_status())
        operativo_backup.settings_file().write_text(str(usb), encoding="utf-8")
        self.assertEqual(operativo_backup.external_status(), "")
        with store.database(write=True):
            pass
        start = date(2026, 1, 1)
        for offset in range(store.BACKUP_DAYS + 2):
            target = operativo_backup.external_backup(root, start + timedelta(days=offset))
        self.assertEqual(len(list(usb.iterdir())), store.BACKUP_DAYS)
        with ZipFile(target) as archive:
            self.assertEqual(sorted(archive.namelist()),
                             ["Datos NC/test.sqlite3", "LAFRA/project_state.json", "project_state.json"])
        last = (start + timedelta(days=store.BACKUP_DAYS + 1)).isoformat()
        self.assertEqual(operativo_backup.external_status(), last)
        shutil.rmtree(usb)  # La USB desconectada se nota: error al copiar y aviso en Inicio.
        with self.assertRaises(OSError):
            operativo_backup.external_backup(root)
        self.assertEqual(operativo_backup.external_status(), "")

    def test_el_navegador_recibe_candados_y_la_oficina_rechaza_ordenes_de_otra_pagina(self):
        self.bootstrap()
        for path in ("/", "/operativo", "/app.js", "/api/operativo/me", "/no-existe"):
            connection = http.client.HTTPConnection(self.origin.removeprefix("http://"), timeout=10)
            self.addCleanup(connection.close)
            connection.request("GET", path)
            reply = connection.getresponse()
            reply.read()
            self.assertIn("script-src 'self';", reply.headers["Content-Security-Policy"], path)
            self.assertEqual(reply.headers["X-Frame-Options"], "DENY", path)
            self.assertNotIn("Python", reply.headers["Server"], path)
        cookie = "; ".join(f"{c.name}={c.value}" for c in self.admin.jar)
        for path in ("/api/state", "/api/office", "/api/marketing", "/api/office/connections"):
            for origin, expected in (("http://malo.example", 403), ("null", 403), (self.origin, 400), (None, 400)):
                connection = http.client.HTTPConnection(self.origin.removeprefix("http://"), timeout=10)
                self.addCleanup(connection.close)
                headers = {"Content-Type": "application/json", "Cookie": cookie, **({"Origin": origin} if origin else {})}
                connection.request("POST", path, body="{}", headers=headers)
                reply = connection.getresponse()
                reply.read()
                self.assertEqual(reply.status, expected, (path, origin))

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

    def test_el_modo_demo_aisla_datos_y_sesion_de_la_oficina(self):
        demo = "/api/operativo-demo/"
        self.success(self.admin, "/operativo/demo/pedidos")
        visitor = self.success(self.admin, demo + "me")
        self.assertTrue(visitor["demo"])
        self.assertFalse(visitor["setup"])
        self.assertNotIn("user", visitor)
        self.assertEqual(self.admin.request(demo + "orders")[0], 401)

        practice = self.success(self.admin, demo + "start", {})
        self.assertTrue(practice["demo"])
        self.assertIn("user", practice)
        demo_csrf = practice["csrf"]
        example_orders = self.success(self.admin, demo + "orders")["orders"]
        self.assertTrue(example_orders)
        examples = [self.success(self.admin, demo + f"orders/{order['id']}") for order in example_orders]
        self.assertTrue(any(unit["notes"] for order in examples for unit in order["units"]))
        self.assertFalse(store.DB_PATH.exists())
        self.assertEqual(self.admin.request("orders")[0], 401)

        self.bootstrap()
        real_csrf = self.admin.csrf
        self.assertNotEqual(real_csrf, demo_csrf)
        self.assertEqual(Session(self.origin).request(demo + "orders")[0], 401)
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        payload = {
            "client": {"name": "Clienta de control", "phone": "8120000071"}, "garments": ["Vestido"],
            "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 12345}],
            "due_local": due, "schedule_reason": "Horario de prueba",
            "payment": {"kind": "pending", "amount_minor": 0}, "request_key": "pedido-control-aislamiento",
        }
        original = self.success(self.admin, "orders", payload)
        sandbox_payload = {**payload, "client": {"name": "Clienta nueva de práctica", "phone": "8120000072"}}
        self.assertEqual(self.admin.request(demo + "orders", sandbox_payload)[0], 403)
        self.admin.csrf = demo_csrf
        self.assertEqual(self.admin.request("orders", sandbox_payload)[0], 403)
        sandbox_order = self.success(self.admin, demo + "orders", sandbox_payload)
        self.assertEqual(sandbox_order["name"], "Clienta nueva de práctica")
        real_orders = self.success(self.admin, "orders")["orders"]
        self.assertEqual([order["name"] for order in real_orders], [original["name"]])

        self.success(self.admin, demo + "logout", {})
        self.assertEqual(self.admin.request(demo + "orders")[0], 401)
        self.assertEqual(self.success(self.admin, "me")["user"]["username"], "uriel")
        self.assertEqual(self.success(self.admin, f"orders/{original['id']}"), original)

    def test_la_bitacora_muestra_quien_creo_cambio_y_cobro_un_pedido(self):
        self.bootstrap()
        name, username = "Operadora de bitácora", "operadora-bitacora"
        password = "Clave ficticia para bitácora 123"
        self.success(self.admin, "users", {"name": name, "username": username, "password": password,
                                           "role": "nancy", "overrides": {}})
        operator = Session(self.origin)
        self.success(operator, "login", {"username": username, "password": password})
        self.assertEqual(operator.request("audit")[0], 403)
        self.assertEqual(Session(self.origin).request("audit")[0], 401)
        self.assertEqual(self.admin.request("audit?page=0")[0], 400)
        self.assertEqual(self.success(self.admin, "audit?page=1"), {"entries": [], "more": False})

        before = datetime.now(store.UTC)
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        order = self.success(operator, "orders", {
            "client": {"name": "Clienta de prueba", "phone": "8120000073"}, "garments": ["Vestido"],
            "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 18000}],
            "due_local": due, "schedule_reason": "Horario de prueba",
            "payment": {"kind": "pending", "amount_minor": 0}, "request_key": "pedido-prueba-bitacora",
        })
        path = f"orders/{order['id']}"
        order = self.success(operator, path + "/status", {"version": order["version"], "state": "work"})
        self.success(operator, path + "/payment", {"version": order["version"], "kind": "settlement",
                                                    "amount_minor": 18000, "method": "cash",
                                                    "request_key": "pago-prueba-bitacora"})

        result = self.success(self.admin, "audit?page=1")
        entries = result["entries"]
        self.assertFalse(result["more"])
        self.assertEqual([entry["action"] for entry in entries], ["paid", "stage", "created"])
        self.assertEqual(entries[1]["state"], "work")
        self.assertEqual({(entry["actor"], entry["folio"], entry["order_id"]) for entry in entries},
                         {(name, order["folio"], order["id"])})
        identifiers = [entry["id"] for entry in entries]
        self.assertEqual(identifiers, sorted(set(identifiers), reverse=True))
        timestamps = [datetime.fromisoformat(entry["occurred_at"]) for entry in entries]
        self.assertEqual(timestamps, sorted(timestamps, reverse=True))
        self.assertTrue(all(before <= timestamp <= datetime.now(store.UTC) for timestamp in timestamps))

    def test_blind_cash(self):
        self.bootstrap()
        with store.database(write=True) as db:
            db.execute("DROP TABLE cash_attempts")
            db.execute("DROP TABLE cash_days")
            db.execute("PRAGMA user_version=3")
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
            self.assertEqual(Session(self.origin).request(route)[0], 401)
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

        def check_stage(detail, stage, excluded):
            self.assertEqual(detail["production_stage"], stage)
            current = self.success(self.admin, f"orders?state={stage}")["orders"]
            self.assertEqual([(o["id"], o["production_stage"]) for o in current], [(detail["id"], stage)])
            self.assertEqual(self.success(self.admin, f"orders?state={excluded}")["orders"], [])
            agenda = self.success(
                self.admin, f"agenda?from={tomorrow.date()}&to={tomorrow.date() + timedelta(days=1)}")
            self.assertEqual([(o["id"], o["production_stage"], o["due_local"]) for o in agenda],
                             [(detail["id"], stage, payload["due_local"])])

        check_stage(order, "received", "sewing")
        self.assertEqual(self.success(self.admin, "ready")["orders"], [])
        self.assertEqual(self.success(self.admin, "orders?state=today")["orders"], [])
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
        self.assertEqual(anonymous.request("ready")[0], 401)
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
        order = self.success(self.admin, key + "/status", {"version": order["version"], "state": "work"})
        check_stage(order, "sewing", "received")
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
        check_stage(order, "ready", "sewing")
        pickup = [{"id": order["id"], "folio": order["folio"], "name": order["name"]}]
        self.assertEqual(self.success(self.admin, "ready")["orders"], pickup)
        self.assertEqual(self.success(operator, "ready")["orders"], pickup)
        unassigned = Session(self.origin)
        credentials = {"username": "otro-planchado", "password": "Clave ficticia otro planchado 123"}
        self.success(self.admin, "users", {**credentials, "name": "Planchado sin asignación", "role": "planchado"})
        self.success(unassigned, "login", credentials)
        self.assertEqual(self.success(unassigned, "ready")["orders"], [])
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
        check_stage(once, "delivered", "ready")
        self.assertEqual(self.success(self.admin, "ready")["orders"], [])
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

    def test_los_recordatorios_distinguen_hoy_manana_y_fechas_atrasadas(self):
        self.bootstrap()
        now = datetime(2026, 12, 10, 12, tzinfo=store.business_zone())
        created = store.utc_stamp((now - timedelta(days=4)).astimezone(store.UTC))
        deliveries = {
            "pasado": (-1, 16, "work"),
            "hoy_listo": (0, 9, "ready"),
            "hoy_pendiente": (0, 16, "pending"),
            "manana": (1, 10, "pending"),
            "despues": (2, 10, "pending"),
            "cancelado": (0, 9, "cancelled"),
            "entregado": (-1, 9, "delivered"),
        }
        orders = {}
        with store.database(write=True) as db:
            actor = db.execute("SELECT id FROM users WHERE role='admin'").fetchone()["id"]
            client = db.execute(
                """INSERT INTO clients(name,name_normalized,phone,created_by,created_at,updated_at)
                   VALUES('Cliente de prueba','cliente de prueba','5500000000',?,?,?)""",
                (actor, created, created),
            ).lastrowid
            for label, (offset, hour, state) in deliveries.items():
                due = (now + timedelta(days=offset)).replace(hour=hour)
                orders[label] = db.execute(
                    """INSERT INTO orders(client_id,created_by,created_at,updated_at,due_at,due_local,
                       total_minor,state,request_key,request_hash) VALUES(?,?,?,?,?,?,1000,?,?,?)""",
                    (client, actor, created, created, store.utc_stamp(due.astimezone(store.UTC)),
                     due.replace(tzinfo=None).isoformat(timespec="minutes"), state, label, "prueba"),
                ).lastrowid

        with (mock.patch.object(operativo_reports, "local_now", return_value=now),
              mock.patch.object(operativo_orders, "local_now", return_value=now)):
            home = self.success(self.admin, "home")
            self.assertEqual(home["day"], "2026-12-10")
            expected = {"today": ("hoy_listo", "hoy_pendiente"), "tomorrow": ("manana",), "overdue": ("pasado",)}
            for filter_name, labels in expected.items():
                with self.subTest(filter_name=filter_name):
                    self.assertEqual(home["metrics"][filter_name], len(labels))
                    filtered = self.success(self.admin, f"orders?state={filter_name}")["orders"]
                    self.assertCountEqual([order["id"] for order in filtered], [orders[label] for label in labels])

    def test_los_saldos_pendientes_agrupan_folios_por_cliente(self):
        self.bootstrap()
        endpoint = "sales/balances"
        self.assertEqual(self.success(self.admin, endpoint), {"balance_minor": 0, "clients": []})
        self.assertEqual(Session(self.origin).request(endpoint)[0], 401)
        day = (store.local_now().date() + timedelta(days=2)).isoformat()

        def create_order(key, client, price, kind="pending", paid=0):
            return self.success(self.admin, "orders", {
                "client": client, "garments": ["Pantalón de prueba"],
                "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": price}],
                "due_local": day + "T16:00", "schedule_reason": "Horario de prueba",
                "payment": {"kind": kind, "amount_minor": paid, "method": "cash"},
                "request_key": f"saldo-clientes-{key}",
            })

        phone = "8120000023"
        first = create_order("primero", {"name": "Clienta Uno", "phone": phone}, 10000, "advance", 3000)
        billed = self.success(self.admin, f"orders/{first['id']}/payment", {
            "version": first["version"], "kind": "partial", "amount_minor": 1500,
            "method": "transfer", "request_key": "saldo-pago-ficticio",
        })
        payment_id = next(payment["id"] for payment in billed["payments"] if payment["amount_minor"] == 1500)
        self.success(self.admin, f"orders/{first['id']}/reverse/{payment_id}", {
            "version": billed["version"], "reason": "Reversión ficticia",
        })

        first_client = {"id": first["client_id"]}
        delivered = create_order("entregado", first_client, 4500)
        delivery = self.success(self.admin, f"orders/{delivered['id']}/delivery", {
            "version": delivered["version"], "reason": "Entrega de prueba con saldo",
        })
        self.assertEqual(delivery["state"], "delivered")
        cancelled = create_order("cancelado", first_client, 8000)
        self.success(self.admin, f"orders/{cancelled['id']}/cancel", {
            "version": cancelled["version"], "reason": "Cancelación ficticia",
        })

        second = create_order("otro", {"name": "Clienta Dos", "phone": phone, "confirm_new": True},
                              6000, "advance", 1000)
        create_order("liquidado", {"id": second["client_id"]}, 2100, "complete", 2100)
        create_order("sin-deuda", {"name": "Clienta Tres", "phone": "8120000024"}, 3600, "complete", 3600)

        report = self.success(self.admin, endpoint)
        self.assertEqual(report["balance_minor"], 16500)
        clients = {client["id"]: client for client in report["clients"]}
        self.assertEqual(set(clients), {first["client_id"], second["client_id"]})
        for order, name, total, balances in (
            (first, "Clienta Uno", 11500, [(first, 7000), (delivered, 4500)]),
            (second, "Clienta Dos", 5000, [(second, 5000)]),
        ):
            group = clients[order["client_id"]]
            self.assertEqual((group["name"], group["balance_minor"]), (name, total))
            self.assertCountEqual(
                [(item["id"], item["folio"], item["balance_minor"]) for item in group["orders"]],
                [(item["id"], item["folio"], balance) for item, balance in balances],
            )

        username, password = "planchado", "Clave ficticia taller 123"
        self.success(self.admin, "users", {"name": "Pruebas", "username": username, "password": password,
                                           "role": "planchado", "overrides": {}})
        operator = Session(self.origin)
        self.success(operator, "login", {"username": username, "password": password})
        self.assertEqual(operator.request(endpoint)[0], 403)

    def test_las_ventas_por_periodo_coinciden_con_el_excel(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        client = {"name": "Cliente de prueba", "phone": "8120000023"}
        # Fechas del taller, con pedidos a ambos lados de la semana y en sus límites.
        cases = (
            ("2026-12-06T23:59:59", 44444),
            ("2026-12-07T00:00:00", 12345),
            ("2026-12-09T13:00:00", 77777),
            ("2026-12-13T23:59:59", 5006),
            ("2026-12-14T00:00:00", 66666),
        )
        for index, (local, amount) in enumerate(cases):
            order = self.success(self.admin, "orders", {
                "client": client, "garments": ["Vestido"],
                "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": amount}],
                "due_local": due, "schedule_reason": "Horario de prueba",
                # Un solo anticipo de $20: la ganancia es sobre lo cobrado, no sobre lo vendido.
                "payment": {"kind": "advance", "method": "cash", "amount_minor": 2000} if index == 1
                else {"kind": "pending", "amount_minor": 0}, "request_key": f"reporte-periodo-{index}",
            })
            client = {"id": order["client_id"]}
            if index == 2:
                self.success(self.admin, f"orders/{order['id']}/cancel",
                             {"version": order["version"], "reason": "Cancelación ficticia"})
            instant = datetime.fromisoformat(local).replace(tzinfo=store.business_zone()).astimezone(store.UTC)
            with store.database(write=True) as db:
                db.execute("UPDATE orders SET created_at=? WHERE id=?", (store.utc_stamp(instant), order["id"]))
                db.execute("UPDATE payments SET received_at=? WHERE order_id=?", (store.utc_stamp(instant), order["id"]))

        query = "?period=week&date=2026-12-09"
        report = self.success(self.admin, "sales/period" + query)
        self.assertEqual((report["period"], report["from"], report["to"]), ("week", "2026-12-07", "2026-12-13"))
        self.assertEqual((report["new_orders"], report["contracted_minor"], report["received_minor"]), (2, 17351, 2000))
        nonzero = [day for day in report["days"] if day["new_orders"]]
        self.assertEqual(nonzero, [
            {"day": "2026-12-07", "new_orders": 1, "contracted_minor": 12345, "received_minor": 2000,
             "expense_minor": 0, "profit_minor": 2000},
            {"day": "2026-12-13", "new_orders": 1, "contracted_minor": 5006, "received_minor": 0,
             "expense_minor": 0, "profit_minor": 0},
        ])

        variants = (
            ("?period=day&date=2026-12-13", "2026-12-13", "2026-12-13", 1, 5006),
            ("?period=month&date=2026-12-09", "2026-12-01", "2026-12-31", 4, 128461),
            ("?period=custom&from=2026-12-09&to=2026-12-13", "2026-12-09", "2026-12-13", 1, 5006),
        )
        for suffix, start, end, count, amount in variants:
            with self.subTest(query=suffix):
                result = self.success(self.admin, "sales/period" + suffix)
                self.assertEqual((result["from"], result["to"], result["new_orders"], result["contracted_minor"]),
                                 (start, end, count, amount))

        self.success(self.admin, "sales/expenses", {
            "category": "materials", "concept": "Hilos", "method": "card", "date": "2026-12-10",
            "amount_minor": 1010, "request_key": "gasto-reporte-excel",
        })
        report = self.success(self.admin, "sales/period" + query)
        self.assertEqual((report["expense_minor"], report["profit_minor"]), (1010, 990))
        self.assertIn({"day": "2026-12-10", "new_orders": 0, "contracted_minor": 0, "received_minor": 0,
                       "expense_minor": 1010, "profit_minor": -1010}, report["days"])

        export = "sales/period.xlsx" + query
        with self.admin.client.open(f"{self.origin}/api/operativo/{export}", timeout=10) as response:
            self.assertEqual(response.status, 200)
            self.assertEqual(response.headers.get_content_type(),
                             "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            self.assertIn(".xlsx", response.headers.get("Content-Disposition", ""))
            workbook = response.read()

        ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        with ZipFile(BytesIO(workbook)) as archive:
            metadata = ElementTree.fromstring(archive.read("xl/workbook.xml"))
            self.assertEqual([sheet.get("name") for sheet in metadata.findall("s:sheets/s:sheet", ns)], ["Ventas"])
            worksheet = ElementTree.fromstring(archive.read("xl/worksheets/sheet1.xml"))

        cells = {cell.get("r"): cell for cell in worksheet.findall("s:sheetData/s:row/s:c", ns)}

        def cell_text(tag):
            cell = cells[tag]
            return cell.findtext("s:is/s:t" if cell.get("t") == "inlineStr" else "s:v", namespaces=ns)

        self.assertEqual((cell_text("B2"), cell_text("D2")), (report["from"], report["to"]))
        self.assertEqual(int(cell_text("B3")), report["new_orders"])
        self.assertIn(cells["C3"].get("t"), (None, "n"))
        self.assertEqual(Decimal(cell_text("C3")) * 100, report["contracted_minor"])
        for column in "DEF":
            self.assertIn(cells[f"{column}3"].get("t"), (None, "n"))
        self.assertEqual(Decimal(cell_text("D3")) * 100, report["received_minor"])
        self.assertEqual(Decimal(cell_text("E3")) * 100, report["expense_minor"])
        self.assertEqual(Decimal(cell_text("F3")) * 100, report["profit_minor"])
        for row, day in enumerate(report["days"], 5):
            self.assertEqual(cell_text(f"A{row}"), day["day"])
            self.assertEqual(int(cell_text(f"B{row}")), day["new_orders"])
            self.assertEqual(Decimal(cell_text(f"C{row}")) * 100, day["contracted_minor"])
            self.assertEqual(Decimal(cell_text(f"D{row}")) * 100, day["received_minor"])
            self.assertEqual(Decimal(cell_text(f"E{row}")) * 100, day["expense_minor"])
            self.assertEqual(Decimal(cell_text(f"F{row}")) * 100, day["profit_minor"])

        for invalid in ("?period=year", "?period=week&date=2026-02-30",
                        "?period=custom&from=2026-12-13&to=2026-12-09"):
            self.assertEqual(self.admin.request("sales/period" + invalid)[0], 400)
        self.assertEqual(Session(self.origin).request(export)[0], 401)
        username, password = "planchado", "Clave ficticia taller 123"
        self.success(self.admin, "users", {"name": "Pruebas", "username": username, "password": password,
                                           "role": "planchado", "overrides": {}})
        operator = Session(self.origin)
        self.success(operator, "login", {"username": username, "password": password})
        self.assertEqual(operator.request("sales/period" + query)[0], 403)
        self.assertEqual(operator.request(export)[0], 403)

    def test_weekly_goal_follows_the_monthly_budget(self):
        self.bootstrap()
        week = "sales/period?period=week&date="
        self.assertIsNone(self.success(self.admin, week + "2026-12-09")["goal_minor"])
        budget = {"version": 0, "cash_expenses_minor": 0,
                  "book_categories": {key: 0 for key in store.EXPENSE_CATEGORIES}}
        self.success(self.admin, "finance/budget", {**budget, "month": "2026-12", "sales_minor": 3100000})
        report = self.success(self.admin, week + "2026-12-09")
        self.assertEqual(report["goal_minor"], 700000)  # $31,000 entre 31 días, por 7
        # Del 28 de diciembre al 3 de enero: enero todavía no tiene meta y usa la de diciembre.
        self.assertEqual(self.success(self.admin, week + "2026-12-29")["goal_minor"], 700000)
        self.success(self.admin, "finance/budget", {**budget, "month": "2027-01", "sales_minor": 6200000})
        self.assertEqual(self.success(self.admin, week + "2026-12-29")["goal_minor"], 1000000)  # 4 días y 3 días
        self.assertIsNone(self.success(self.admin, "sales/period?period=day&date=2026-12-09")["goal_minor"])

    def test_los_gastos_del_periodo_se_agrupan_sin_duplicar_el_registro(self):
        self.bootstrap()
        username, password = "nancy", "Clave ficticia taller 456"
        user_id = self.success(self.admin, "users", {"name": "Operadora de prueba", "username": username,
                                                    "password": password, "role": "nancy", "overrides": {}})["id"]
        operator = Session(self.origin)
        self.success(operator, "login", {"username": username, "password": password})
        endpoint = "sales/expenses"
        data = {"category": "materials", "concept": "Tela", "method": "transfer", "date": "2026-12-10",
                "amount_minor": 12345, "request_key": "gasto-tela-primero"}
        with store.database(write=True) as db:
            db.execute("DROP TABLE expenses")
            db.execute("PRAGMA user_version=2")
        self.assertEqual(Session(self.origin).request(endpoint, data)[0], 401)
        first = self.success(operator, endpoint, data)
        self.assertEqual(self.success(operator, endpoint, data)["id"], first["id"])
        self.assertEqual(operator.request(endpoint, {**data, "amount_minor": 12346})[0], 409)
        for fields in ({"amount_minor": 0}, {"date": "2026-02-29"}, {"category": " "}, {"category": "Tela"},
                       {"method": "cash"}, {"method": "unspecified"}, {"concept": "x" * 151}):
            self.assertEqual(operator.request(endpoint, {
                **data, "request_key": "gasto-datos-invalidos", **fields,
            })[0], 400)

        for index, (category, day, amount) in enumerate((
            ("materials", "2026-12-11", 200), ("transport", "2026-12-11", 1500),
            ("materials", "2026-12-09", 9000), ("materials", "2026-12-12", 9500),
        )):
            self.success(operator, endpoint, {"category": category, "method": "card", "date": day,
                                              "amount_minor": amount, "request_key": f"gasto-periodo-{index:03}"})

        report = self.success(operator, "sales/period?period=custom&from=2026-12-10&to=2026-12-11")
        self.assertEqual((report["contracted_minor"], report["expense_minor"], report["profit_minor"]),
                         (0, 14045, -14045))
        expenses = {group["category"]: group for group in report["expenses"]}
        self.assertEqual({category: group["amount_minor"] for category, group in expenses.items()},
                         {"Materiales": 12545, "Transporte": 1500})
        self.assertEqual(sorted((entry["date"], entry["amount_minor"])
                                for entry in expenses["Materiales"]["entries"]),
                         [("2026-12-10", 12345), ("2026-12-11", 200)])
        self.assertIn(first["id"], {entry["id"] for entry in expenses["Materiales"]["entries"]})

        self.success(self.admin, f"users/{user_id}",
                     {"name": "Operadora de prueba", "username": username, "password": "", "role": "nancy",
                      "overrides": {"expenses.manage": False}})
        self.assertEqual(operator.request(endpoint, {**data, "request_key": "gasto-permiso-revocado"})[0], 403)

    def test_la_especificacion_del_servicio_llega_al_trabajo_y_al_ticket(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        payload = {
            "client": {"name": "Cliente de Prueba", "phone": "8120000023"}, "garments": ["Pantalón"],
            "items": [{"description": "Bastilla", "quantity": 1, "unit_minor": 12000, "notes": "Subir 3 cm"},
                      {"description": "Ajuste de ancho", "quantity": 1, "unit_minor": 15000, "notes": "2 dedos"}],
            "due_local": due, "schedule_reason": "Horario de prueba",
            "payment": {"kind": "pending", "amount_minor": 0}, "request_key": "especificacion-servicio",
        }
        too_long = {**payload, "items": [{**payload["items"][0], "notes": "x" * 501}], "request_key": "especificacion-larga"}
        self.assertEqual(self.admin.request("orders", too_long)[0], 400)
        order = self.success(self.admin, "orders", payload)
        detail = self.success(self.admin, f"orders/{order['id']}")
        self.assertEqual(sorted(unit["notes"] for unit in detail["units"]), ["2 dedos", "Subir 3 cm"])
        self.assertNotIn("measurements", detail)
        ticket = self.success(self.admin, f"orders/{order['id']}/tickets", {"kind": "order"})
        self.assertEqual([(item["description"], item["notes"]) for item in ticket["items"]],
                         [("Bastilla", "Subir 3 cm"), ("Ajuste de ancho", "2 dedos")])
        self.assertEqual(self.admin.request(f"clients/{order['client_id']}/measurements")[0], 404)

    def test_los_cajones_de_medidas_se_retiran_solo_si_estan_vacios(self):
        self.bootstrap()
        tables = "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE '%measurements'"
        with store.database() as db:
            self.assertEqual(db.execute(tables).fetchall(), [])
        with store.database(write=True) as db:
            db.execute("CREATE TABLE client_measurements(client_id INTEGER PRIMARY KEY, measurements TEXT)")
            db.execute("CREATE TABLE order_measurements(order_id INTEGER PRIMARY KEY, measurements TEXT)")
            db.execute("INSERT INTO client_measurements VALUES(1,'Dato de prueba')")
        with store.database() as db:
            self.assertEqual(sorted(row[0] for row in db.execute(tables)), ["client_measurements"])
            self.assertEqual(db.execute("SELECT measurements FROM client_measurements").fetchone()[0], "Dato de prueba")

    def test_los_avisos_por_whatsapp_se_arman_y_se_registran_una_vez(self):
        self.bootstrap()
        due = datetime.combine(store.local_now().date() + timedelta(days=1), datetime.min.time()).replace(hour=16)
        base = {"garments": ["Vestido"], "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 10000}],
                "due_local": due.isoformat(timespec="minutes"), "schedule_reason": "Horario de prueba"}
        order = self.success(self.admin, "orders", {
            **base, "client": {"name": "Clienta de Prueba", "phone": "8120000099"},
            "payment": {"kind": "advance", "amount_minor": 4000, "method": "cash"}, "request_key": "aviso-pedido-001"})
        empty = {"ready": [], "balance": [], "review": [], "reminder_days": 7, "review_days": 30,
                 "review_url": operativo_messages.DEFAULT_REVIEW_URL}
        self.assertEqual(self.success(self.admin, "messages"), empty)

        def set_state(order_id, state):
            with store.database(write=True) as db:
                db.execute("UPDATE orders SET state=? WHERE id=?", (state, order_id))

        set_state(order["id"], "ready")
        queue = self.success(self.admin, "messages")
        self.assertEqual([(m["id"], m["kind"], m["phone"], m["balance_minor"]) for m in queue["ready"]],
                         [(order["id"], "ready", "8120000099", 6000)])
        self.assertEqual(queue["ready"][0]["text"],
                         f"Hola, Clienta de Prueba. Tu pedido {order['folio']} de Nancy Couture ya está listo para "
                         "recoger. Saldo por liquidar: $60.00 MXN. Te esperamos en el taller.")
        self.assertEqual(self.success(self.admin, "home")["metrics"]["messages"], 1)

        self.success(self.admin, "users", {"name": "Planchado de prueba", "username": "planchado",
                                           "password": "Clave ficticia taller 123", "role": "planchado",
                                           "overrides": {}})
        operator = Session(self.origin)
        self.success(operator, "login", {"username": "planchado", "password": "Clave ficticia taller 123"})
        self.assertEqual(operator.request("messages")[0], 403)
        self.assertNotIn("messages", self.success(operator, "home")["metrics"])

        sent = {"order_id": order["id"], "kind": "ready", "request_key": "aviso-listo-0001"}
        self.assertEqual(operator.request("messages", sent)[0], 403)
        first = self.success(self.admin, "messages", sent)
        self.assertEqual(self.success(self.admin, "messages", sent)["id"], first["id"])
        self.assertEqual(self.admin.request("messages", {**sent, "request_key": "aviso-listo-0002"})[0], 409)
        self.assertEqual(self.admin.request("messages", {**sent, "kind": "balance",
                                                         "request_key": "aviso-saldo-0001"})[0], 409)
        self.assertEqual(self.success(self.admin, "messages"), empty)
        detail = self.success(self.admin, f"orders/{order['id']}")
        self.assertEqual([(m["label"], m["actor"]) for m in detail["messages"]], [("Pedido listo", "Uriel")])

        # Entregado con saldo: el recordatorio llega cuando pasan 7 días desde el último aviso.
        set_state(order["id"], "delivered")
        self.assertEqual(self.success(self.admin, "messages"), empty)
        with store.database(write=True) as db:
            db.execute("UPDATE client_messages SET sent_at=?",
                       (store.utc_stamp(datetime.now(store.UTC) - timedelta(days=8)),))
        queue = self.success(self.admin, "messages")
        self.assertEqual([(m["id"], m["kind"]) for m in queue["balance"]], [(order["id"], "balance")])
        self.assertIn("tiene un saldo pendiente de $60.00 MXN", queue["balance"][0]["text"])
        self.success(self.admin, "messages", {"order_id": order["id"], "kind": "balance",
                                              "request_key": "aviso-saldo-0002"})
        self.assertEqual(self.success(self.admin, "messages"), empty)

        # Un pedido entregado con adeudo que nunca recibió aviso aparece de inmediato; uno liquidado no.
        second = self.success(self.admin, "orders", {
            **base, "client": {"id": order["client_id"]}, "payment": {"kind": "pending", "amount_minor": 0},
            "request_key": "aviso-pedido-002"})
        set_state(second["id"], "delivered")
        self.assertEqual([m["id"] for m in self.success(self.admin, "messages")["balance"]], [second["id"]])
        with store.database(write=True) as db:
            db.execute("""INSERT INTO payments(order_id,amount_minor,method,kind,received_at,received_by,
                          request_key,request_hash) VALUES(?,10000,'cash','settlement',?,1,'pago-aviso-0001','x')""",
                       (second["id"], store.utc_stamp()))
        self.assertEqual(self.success(self.admin, "messages"), empty)

        # Una base de datos anterior, sin el cajón de avisos, lo recibe sin perder los pedidos.
        with store.database(write=True) as db:
            db.execute("DROP TABLE client_messages")
        self.assertEqual([m["id"] for m in self.success(self.admin, "messages")["balance"]], [order["id"]])

    def test_la_resena_de_google_se_pide_una_vez_por_clienta(self):
        self.bootstrap()
        due = (store.local_now().date() + timedelta(days=2)).isoformat() + "T16:00"
        base = {"garments": ["Vestido"], "items": [{"description": "Ajuste", "quantity": 1, "unit_minor": 10000}],
                "due_local": due, "schedule_reason": "Horario de prueba",
                "payment": {"kind": "complete", "amount_minor": 10000, "method": "cash"}}
        first = self.success(self.admin, "orders", {**base, "client": {"name": "Clienta Reseña", "phone": "8120000041"},
                                                    "request_key": "resena-pedido-00001"})
        second = self.success(self.admin, "orders", {**base, "client": {"id": first["client_id"]},
                                                     "request_key": "resena-pedido-00002"})
        old = self.success(self.admin, "orders", {**base, "client": {"name": "Clienta Antigua", "phone": "8120000042"},
                                                  "request_key": "resena-pedido-00003"})

        def deliver(order_id, days_ago):
            with store.database(write=True) as db:
                db.execute("UPDATE orders SET state='delivered' WHERE id=?", (order_id,))
                db.execute("INSERT INTO deliveries(order_id,delivered_at,actor_id,override_reason) VALUES(?,?,1,'')",
                           (order_id, store.utc_stamp(datetime.now(store.UTC) - timedelta(days=days_ago))))

        for order_id, days in ((first["id"], 3), (second["id"], 1), (old["id"], 40)):
            deliver(order_id, days)
        # Viene cargado el enlace del taller; si se deja vacío, no se arma la lista ni regresa solo.
        self.assertEqual(self.success(self.admin, "config?all=1")["review_url"], operativo_messages.DEFAULT_REVIEW_URL)
        self.assertEqual([m["id"] for m in self.success(self.admin, "messages")["review"]], [second["id"]])
        self.assertIsNone(self.success(self.admin, "settings/review", {"url": " "})["review_url"])
        self.assertEqual(self.success(self.admin, "messages")["review"], [])
        self.assertIsNone(self.success(self.admin, "config?all=1")["review_url"])

        for bad in ("http://g.page/r/abc", "https://ejemplo.com/resena", "https://g.page/r/a b", 5):
            self.assertEqual(self.admin.request("settings/review", {"url": bad})[0], 400)
        link = "https://g.page/r/ficticio-taller/review"
        self.assertEqual(self.success(self.admin, "settings/review", {"url": "  " + link + " "})["review_url"], link)
        self.assertEqual(self.success(self.admin, "config?all=1")["review_url"], link)

        # Una sola vez por clienta, su entrega más reciente y dentro de 30 días.
        queue = self.success(self.admin, "messages")
        self.assertEqual([(m["id"], m["kind"]) for m in queue["review"]], [(second["id"], "review")])
        self.assertTrue(queue["review"][0]["text"].endswith(link))
        self.assertEqual(self.success(self.admin, "home")["metrics"]["messages"], 1)

        sent = {"order_id": second["id"], "kind": "review", "request_key": "resena-enviada-0001"}
        self.assertEqual(self.admin.request("messages", {**sent, "order_id": first["id"],
                                                         "request_key": "resena-vieja-00001"})[0], 409)
        self.assertEqual(self.success(self.admin, "messages", sent)["id"], second["id"])
        self.assertEqual(self.success(self.admin, "messages", sent)["id"], second["id"])  # Repetir no duplica.
        self.assertEqual(self.admin.request("messages", {**sent, "request_key": "resena-enviada-0002"})[0], 409)
        self.assertEqual(self.success(self.admin, "messages")["review"], [])

        # Un pedido nuevo de la misma clienta ya no vuelve a pedir reseña.
        third = self.success(self.admin, "orders", {**base, "client": {"id": first["client_id"]},
                                                    "request_key": "resena-pedido-00004"})
        deliver(third["id"], 0)
        self.assertEqual(self.success(self.admin, "messages")["review"], [])

        self.assertIsNone(self.success(self.admin, "settings/review", {"url": ""})["review_url"])
        self.assertIsNone(self.success(self.admin, "messages")["review_url"])
        with store.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM audit WHERE action='review_url'").fetchone()[0], 3)

    def test_el_libro_de_egresos_no_cuenta_dos_veces_y_se_anula_con_motivo(self):
        self.bootstrap()
        day = store.local_now().date().isoformat()
        self.success(self.admin, "cash/configure", {"day": day, "opening_minor": 10000, "withdrawals_minor": 0})
        cut = self.success(self.admin, "cash", {"day": day, "counted_minor": 7500,
                                                "expenses": [{"concept": "Hilos", "amount_minor": 2500}]})
        self.success(self.admin, "cash/approve", {"day": day, "attempt_id": cut["history"][-1]["id"],
                                                  "expected_minor": 7500})
        expense = self.success(self.admin, "sales/expenses", {
            "category": "rent", "concept": "Renta del local", "method": "transfer", "date": day,
            "amount_minor": 30000, "request_key": "libro-egresos-renta"})

        # La ganancia resta una sola vez cada gasto: el de caja desde el corte y la renta desde el libro.
        report = self.success(self.admin, f"sales/period?period=day&date={day}")
        self.assertEqual((report["cash_expense_minor"], report["book_expense_minor"], report["expense_minor"],
                          report["profit_minor"]), (2500, 30000, 32500, -32500))
        finance = self.success(self.admin, f"finance?from={day}&date={day}")
        self.assertEqual((finance["confirmed_expenses_minor"], finance["book_expenses_minor"],
                          finance["net_recorded_minor"]), (2500, 30000, -32500))
        self.assertEqual(finance["category_totals"], [{"category": "Renta", "amount_minor": 30000}])
        self.assertIn([day, "Renta", "Renta del local", "300.00", "Transferencia", "Vigente"],
                      list(csv.reader(io.StringIO(finance["csv"]))))

        self.success(self.admin, "users", {"name": "Operadora ficticia", "username": "operadora",
                                           "password": "Clave ficticia taller 123", "role": "nancy",
                                           "overrides": {}})
        operator = Session(self.origin)
        self.success(operator, "login", {"username": "operadora", "password": "Clave ficticia taller 123"})
        endpoint = "sales/expenses/reverse"
        self.assertEqual(operator.request(endpoint, {"id": expense["id"], "reason": "Prueba"})[0], 403)
        self.assertEqual(self.admin.request(endpoint, {"id": expense["id"], "reason": " "})[0], 400)
        self.success(self.admin, endpoint, {"id": expense["id"], "reason": "Se capturó dos veces"})
        self.assertEqual(self.admin.request(endpoint, {"id": expense["id"], "reason": "Otra vez"})[0], 409)

        report = self.success(self.admin, f"sales/period?period=day&date={day}")
        self.assertEqual((report["book_expense_minor"], report["expense_minor"]), (0, 2500))
        finance = self.success(self.admin, f"finance?from={day}&date={day}")
        self.assertEqual((finance["book_expenses_minor"], finance["net_recorded_minor"]), (0, -2500))
        self.assertIn([day, "Renta", "Renta del local", "300.00", "Transferencia", "Anulado"],
                      list(csv.reader(io.StringIO(finance["csv"]))))
        with store.database() as db:
            saved = db.execute("SELECT amount_minor,reverse_reason FROM expenses WHERE id=?",
                               (expense["id"],)).fetchone()
            self.assertEqual(tuple(saved), (30000, "Se capturó dos veces"))
            self.assertEqual(db.execute("""SELECT COUNT(*) FROM audit WHERE entity='expense' AND entity_id=?
                                           AND action='reverse'""", (expense["id"],)).fetchone()[0], 1)

    def test_la_migracion_del_libro_de_egresos_conserva_los_gastos_anteriores(self):
        schema = store.SCHEMA.read_text(encoding="utf-8")
        start = schema.index(",\n    -- Libro único de egresos")
        end = schema.index("reverse_reason TEXT", start) + len("reverse_reason TEXT")
        previous = schema[:start] + schema[end:]
        path = Path(self.temp.name) / "version-4.sqlite3"
        with closing(sqlite3.connect(path)) as db:
            db.executescript(previous)
            db.execute("""INSERT INTO users(id,username,name,password,role,created_at,updated_at)
                          VALUES(1,'prueba','Cuenta de prueba','x','admin','2026-12-01T00:00:00Z','2026-12-01T00:00:00Z')""")
            db.execute("""INSERT INTO expenses(category,expense_date,amount_minor,created_by,created_at,request_key,
                          request_hash) VALUES('Tela fina','2026-12-05',4500,1,'2026-12-05T18:00:00Z',
                          'gasto-anterior-0001','x')""")
            db.execute("PRAGMA user_version=4")
            db.commit()
        for _ in range(2):  # La migración se puede repetir sin cambiar el resultado.
            with store.database(path=path) as db:
                self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 5)
                row = db.execute("""SELECT category,concept,method,amount_minor,expense_date,reversed_at
                                    FROM expenses""").fetchall()
                self.assertEqual([tuple(item) for item in row],
                                 [("other", "Tela fina", "unspecified", 4500, "2026-12-05", None)])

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

    def test_login_ignora_mayusculas_del_usuario(self):
        self.bootstrap()
        status, value = Session(self.origin).request(
            "login", {"username": "URIEL", "password": "Caso de prueba Uriel 2026"})
        self.assertEqual(status, 200, value)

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
