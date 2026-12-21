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

    def save(self, action, **data):
        return self.call("control", dict(data, action=action, version=self.call("control")["settings"]["version"]))

    def test_banco_revalida_sin_mover_dinero(self):
        order = self.call("orders", self.payload)
        header = "Fecha,Importe,Referencia\n"
        line = f"{self.today},300.00,abc-456\n"
        preview = lambda text: self.call("control", {"action":"preview", "csv":header+text})["rows"]
        self.assertEqual(preview(line+line)[0]["status"], "Ambigua")
        self.assertEqual(preview(line.replace("abc-456", ""))[0]["status"], "Sin referencia")
        self.assertEqual(preview(line.replace("300.00","300.01"))[0]["status"], "Sin coincidencia")
        row = preview(line)[0]
        self.assertEqual(row["status"], "Por confirmar")
        self.assertEqual(self.nc.admin.request("control", {"action":"match","csv":header+line,
                         "version":0, "links":{row["fingerprint"]:500}})[0], 409)
        self.save("match", csv=header+line, links={row["fingerprint"]:row["payment"]})
        self.assertEqual(preview(line)[0]["status"], "Conciliada")
        self.assertEqual(self.call("control")["daily"]["received_minor"], 30000)
        self.call(f"orders/{order['id']}/reverse/{row['payment']}", {"version":order["version"], "reason":"Ensayo"})
        self.assertEqual(preview(line)[0]["status"], "Revisar reversión")
        self.save("unlink", fingerprint=row["fingerprint"])
        self.assertEqual(preview(line)[0]["status"], "Sin coincidencia")

    def test_formato_excel_y_tabla_pegada(self):
        import base64
        from io import BytesIO
        from zipfile import ZipFile
        text = f"Fecha\tImporte\tReferencia\n{self.today}\t100\tPrueba"
        buf = BytesIO()
        with ZipFile(buf, "w") as book:
            book.writestr("xl/workbook.xml","<workbook/>")
            rows = "".join("<row>"+"".join(f'<c r="{col}{i}" t="inlineStr"><is><t>{value}</t></is></c>'
                            for col,value in zip("ABC", line.split("\t")))+"</row>"
                           for i,line in enumerate(text.splitlines(),1))
            book.writestr("xl/worksheets/sheet1.xml",f"<worksheet><sheetData>{rows}</sheetData></worksheet>")
        self.assertEqual(self.call("control",{"action":"preview","csv":text}),
                         self.call("control",{"action":"preview","xlsx":base64.b64encode(buf.getvalue()).decode()}))
        for invalid in ["", "correo,edad,nombre", text.replace("100", "-1"), text.replace("100","=1+2")]:
            self.assertEqual(self.nc.admin.request("control",{"action":"preview","csv":invalid})[0],400)
        self.assertEqual(self.nc.admin.request("control",{"action":"preview","xlsx":"X123"})[0],400)

    def test_excel_acepta_residuos_binarios_sin_redondear_fracciones_de_centavo(self):
        from base64 import b64encode
        from io import BytesIO
        from zipfile import ZipFile
        def preview(value):
            buf=BytesIO()
            with ZipFile(buf,"w") as book:
                book.writestr("xl/workbook.xml","<workbook/>")
                book.writestr("xl/worksheets/sheet1.xml",
                    '<worksheet><row><c r="A1"><v>Fecha</v></c><c r="B1"><v>Importe</v></c>'
                    '<c r="C1"><v>Referencia</v></c></row>'
                    f'<row><c r="A2"><v>{self.today}</v></c><c r="B2"><v>{value}</v></c>'
                    '<c r="C2"><v>Prueba</v></c></row></worksheet>')
            return self.nc.admin.request("control",{"action":"preview","xlsx":b64encode(buf.getvalue()).decode()})
        status,response=preview("300.10000000000002")
        self.assertEqual(status,200)
        self.assertEqual(response["rows"][0]["amount_minor"],30010)
        self.assertEqual(preview("300.105")[0],400)

    def test_cuenta_operativa_no_ve_ni_escribe_control(self):
        import secrets
        login = {"username":"ensayo", "password":secrets.token_urlsafe(20)}
        self.call("users",dict(login, name="Ficticia",role="nancy"))
        op = fixture.Session(self.nc.origin)
        self.nc.success(op,"login",login)
        for data in (None, {"action":"preview","csv":"x"}, {"action":"count","version":0}):
            self.assertEqual(op.request("control",data)[0],403)
        self.assertEqual(fixture.Session(self.nc.origin).request("control")[0],401)
        service = self.call("control")["catalog"][0]
        self.assertEqual(self.nc.success(op, "capacity", {"items":[{"id":service["id"],"quantity":1}]}), {"missing":True})

    def test_proyeccion_y_cancelacion(self):
        o = self.call("orders",self.payload)
        self.save("commitment",label="Insumos",amount_minor=10000,day=str(self.today+timedelta(days=8)))
        before = self.call("control")
        self.assertEqual([x["net_minor"] for x in before["forecast"]],[30000,20000,20000])
        self.assertEqual(before["net_minor"],30000)
        self.assertIsNone(before["plan"]["suggested"])
        canceled = self.call(f"orders/{o['id']}/cancel",{"version":o["version"],"reason":"Prueba"})
        self.assertEqual(self.call("control")["deposits"][0]["amount_minor"],30000)
        self.save("deposit",id=o["id"],order_version=canceled["version"],decision="refund",reason="Verificar")
        self.assertFalse(self.call("control")["deposits"][0]["resolved"])
        self.call(f"orders/{o['id']}/reverse/{o['payments'][0]['id']}",{"version":canceled["version"],"reason":"Ensayo"})
        self.assertEqual(self.call("control")["deposits"],[])
        self.assertEqual(self.call("control")["net_minor"],0)
        self.save("settled",id=before["settings"]["commitments"][0]["id"])
        self.assertEqual(self.call("control")["settings"]["commitments"],[])

    def test_taller_costos_y_material(self):
        c = next(c for c in self.call("control")["catalog"] if c["unit_minor"] and c["unit_minor"]>3000)
        self.payload["items"] = [{"description":c["name"], "catalog_id":c["id"],"quantity":3,
                                  "unit_minor":20000, "price_reason":"Ensayo"}]
        o = self.call("orders",self.payload)
        self.save("preferences",minutes=400,saturday=0,hour_minor=6000,inactivity=45,closed=[],
                  reminder_regular="16:40",reminder_saturday="12:15")
        self.save("cost",service=c["id"],minutes=20,parts_minor=300)
        self.save("count",service=c["id"],name="Cierre",use=2,count=3,minimum=1,target=10)
        suggestion = self.call("capacity", {"items":[{"id":c["id"], "quantity":3}]})
        self.assertEqual(set(suggestion), {"day","minutes","missing"})
        self.assertEqual(suggestion["minutes"],60)
        report = self.call("control?minutes=60")
        self.assertEqual(suggestion["day"], report["plan"]["suggested"])
        self.assertEqual(report["plan"]["tasks"][0]["minutes"],60)
        self.assertIsNotNone(report["plan"]["suggested"])
        svc = next(r for r in report["catalog"] if r["id"]==c["id"])
        self.assertEqual(svc["cost_minor"],2300)
        self.assertEqual(svc["margin_minor"],c["unit_minor"]-2300)
        self.assertEqual(report["inventory"][0]["buy"],0)
        self.call(f"orders/{o['id']}/unit/{o['units'][0]['id']}", {"action":"complete","version":o["version"]})
        self.assertEqual(self.call("control")["inventory"][0]["buy"],9)
        self.assertEqual(self.nc.admin.request("control", {"version":0,"action":"withdraw","name":"Cierre"})[0],409)
        self.save("withdraw",name="Cierre")
        self.assertEqual(self.call("control")["inventory"],[])

    def test_seguimiento_exige_permiso_y_no_repite(self):
        self.payload["payment"]={"method":"cash","kind":"complete","amount_minor":60000}
        o=self.call("orders",self.payload)
        self.call(f"orders/{o['id']}/delivery",{"version":o["version"],"reason":"Ensayo"})
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET created_at=?", (store.utc_stamp(datetime.now(store.UTC)-timedelta(days=120)),))
        self.assertEqual(self.call("control")["customers"]["eligible"],[])
        self.call("surveys", {"order_id":o["id"],"channel":"google","reason":"quality","status":"answered",
                              "promotions":True,"request_key":"encuesta-prueba-jornada"})
        self.assertEqual(len(self.call("control")["customers"]["eligible"]),1)
        self.save("contact",id=o["client_id"])
        self.assertEqual(self.call("control")["customers"]["eligible"],[])


    def test_baja_de_promociones_conserva_una_encuesta_y_bloquea_contacto(self):
        self.payload["payment"]={"method":"cash","kind":"complete","amount_minor":60000}
        o=self.call("orders",self.payload)
        self.call(f"orders/{o['id']}/delivery",{"version":o["version"],"reason":"Ensayo"})
        answers={"order_id":o["id"],"channel":"google","reason":"quality","status":"answered",
                 "promotions":True,"request_key":"permiso-original-jornada"}
        self.call("surveys",answers)
        duplicate=dict(answers, promotions=False, request_key="permiso-duplicado-jornada")
        self.assertEqual(self.nc.admin.request("surveys",duplicate)[0],409)
        self.assertEqual(self.call("control")["customers"]["new"],1)
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET created_at=?", (store.utc_stamp(datetime.now(store.UTC)-timedelta(days=120)),))
        old=self.call("control")
        self.assertEqual(len(old["customers"]["eligible"]),1)
        stale={"action":"contact","id":o["client_id"],"version":old["settings"]["version"]}
        folio=f"NC-{o['id']:06d}"
        bad={"action":"optout","folio":folio,"phone":"0000000001","version":old["settings"]["version"]}
        self.assertEqual(self.nc.admin.request("control",bad)[0],400)
        self.save("optout",folio=folio,phone="+52 000 000 0000")
        fresh=self.call("control")
        self.assertEqual(fresh["customers"]["eligible"],[])
        self.assertEqual(self.nc.admin.request("control",stale)[0],409)
        stale["version"]=fresh["settings"]["version"]
        self.assertEqual(self.nc.admin.request("control",stale)[0],409)
        with store.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM client_surveys").fetchone()[0],1)
            self.assertEqual(db.execute("SELECT detail FROM audit WHERE action='optout'").fetchone()[0],"{}")

    def test_jornada_de_pc_sin_datos_de_clientas(self):
        import json
        from server import o8b_cli
        self.call("orders", self.payload)
        self.save("commitment",label="Ensayo privado",amount_minor=9900,day=str(self.today))
        summary = o8b_cli.jornada(True)
        self.assertEqual(summary["transfers"],1)
        self.assertEqual(summary["net_minor"],30000)
        self.assertEqual(len(summary["periods"]),3)
        self.assertIn("Transferencias".lower(),o8b_cli.jornada(False))
        for private in ("Ensayo","0000000000","ABC-456","Falda","Arreglo de ensayo"):
            self.assertNotIn(private,json.dumps(summary))

    def test_feriado_sin_corte_y_sin_cupo(self):
        day = self.today+timedelta(days=(1-self.today.weekday())%7)
        self.save("preferences",minutes=400,saturday=240,hour_minor=None,inactivity=45,closed=[str(day)],
                  reminder_regular="16:40",reminder_saturday="12:15")
        stamp = datetime.combine(day,datetime.min.time(),tzinfo=store.business_zone()).replace(hour=17)
        with patch.object(store,"local_now",return_value=stamp):
            self.assertEqual(self.call("control")["routine"],[])
            self.assertNotIn("cash",[a["kind"] for a in self.call("home")["alerts"]])
            self.assertNotEqual(self.call("control?minutes=1")["plan"]["suggested"],str(day))

    def test_cambio_a_listo_y_sin_recoger(self):
        order = self.call("orders", self.payload)
        import json
        with store.database(write=True) as db:
            db.execute("UPDATE orders SET state='ready' WHERE id=?", (order["id"],))
            stamp = store.utc_stamp(datetime.now(store.UTC)-timedelta(days=16))
            db.execute("INSERT INTO audit(actor_id,occurred_at,entity,entity_id,action,detail) VALUES(1,?,'order',?,'status',?)",
                       (stamp, order["id"],json.dumps({"state":"ready"})))
        pickup = self.call("control")["pickup"]
        self.assertEqual([p["threshold"] for p in pickup], [15])
        self.assertFalse(pickup[0]["estimated"])
