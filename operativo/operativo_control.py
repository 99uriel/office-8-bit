"""Decisiones de administración. Cada operación se registra una vez en la bitácora existente."""
import copy
import json
from datetime import timedelta

from . import operativo_cash as cash
from . import operativo_conciliacion as bank
from . import operativo_jornada as day
from . import operativo_reports as reports
from . import operativo_store as store
from .operativo_orders import paid_total

ENTITY = "nc_control"
ERROR = store.OperativoError


def settings(db):
    """Reproducir decisiones, no los archivos bancarios ni datos de contacto."""
    state = copy.deepcopy(day.DEFAULTS)
    state.update(version=0, contacts={}, opted_out=set(), commitments={}, reminders={"regular": "18:30", "saturday": "14:30"})
    for row in db.execute("SELECT id,action,entity_id,detail FROM audit WHERE entity=? ORDER BY id", (ENTITY,)):
        action = row["action"]
        record = json.loads(row["detail"])
        key = str(row["entity_id"])
        state["version"] = row["id"]
        if action == "preferences":
            state.update(record)
        elif action == "cost":
            state["costs"][key] = record
        elif action == "count":
            state["materials"][record["name"].casefold()] = record
        elif action == "withdraw":
            state["materials"].pop(record["name"].casefold(), None)
        elif action == "commitment":
            state["commitments"][str(row["id"])] = dict(record, id=row["id"])
        elif action == "settled":
            state["commitments"].pop(key, None)
        elif action == "deposit":
            state["cancelled"][key] = record
        elif action == "match":
            state["matches"].update(record["links"])
        elif action == "unlink":
            state["matches"].pop(record["fingerprint"], None)
        elif action == "contact":
            state["contacts"][key] = record["day"]
        elif action == "optout":
            state["opted_out"].add(row["entity_id"])
    state["commitments"] = list(state["commitments"].values())
    return state


def configuration(db):
    row = store.one(db, "SELECT detail FROM audit WHERE entity=? AND action='preferences' ORDER BY id DESC LIMIT 1",
                    (ENTITY,))
    return json.loads(row["detail"]) if row else {}


def parse_settings(data):
    values = {key: store.number(data.get(key), key, low, high) for key, low, high in (
        ("minutes", 1, 6000), ("saturday", 0, 3600), ("inactivity", 1, 730))}
    values["hour_minor"] = (None if data.get("hour_minor") is None else
                            store.number(data.get("hour_minor"), "costo por hora", 0, 10000000))
    closed = data.get("closed")
    if not isinstance(closed, list) or len(closed) > 100:
        raise ERROR(400, "Revisa las fechas de descanso.")
    values["closed"] = sorted({store.business_day(x).isoformat() for x in closed})
    values["reminders"] = {}
    for key in ("regular", "saturday"):
        value = store.text(data.get("reminder_" + key), "hora del aviso", 5)
        if (len(value) != 5 or value[2] != ":" or not value.replace(":", "", 1).isdecimal()
                or int(value[:2]) > 23 or int(value[3:]) > 59):
            raise ERROR(400, "Usa una hora válida.")
        values["reminders"][key] = value
    return values


def save(db, actor, data, state):
    kind = data.get("action")
    if store.number(data.get("version"), "versión", 0, 2**63-1) != state["version"]:
        raise ERROR(409, "Otra sesión guardó cambios. Actualiza antes de continuar.")
    entity = actor["id"]
    today = store.local_now().date()
    if kind == "preferences":
        detail = parse_settings(data)
    elif kind in ("cost", "count"):
        entity = store.number(data.get("service"), "servicio")
        if not store.one(db, "SELECT id FROM catalog WHERE id=? AND active=1", (entity,)):
            raise ERROR(400, "Selecciona un servicio activo.")
        if kind == "cost":
            detail = {"minutes": store.number(data.get("minutes"), "duración", 1, 6000),
                      "parts_minor": store.number(data.get("parts_minor"), "materiales", 0)}
        else:
            detail = {"service": entity, "name": store.text(data.get("name"), "material", 80),
                      "as_of": store.utc_stamp(), "use": store.number(data.get("use"), "consumo", 1, 10000),
                      "count": store.number(data.get("count"), "existencias", 0, 1000000),
                      "minimum": store.number(data.get("minimum"), "mínimo", 0, 1000000)}
            detail["target"] = store.number(data.get("target"), "objetivo", detail["minimum"]+1, 1000000)
    elif kind == "withdraw":
        detail = {"name": store.text(data.get("name"), "material", 80)}
        if detail["name"].casefold() not in state["materials"]:
            raise ERROR(404, "Ese material ya no está activo.")
    elif kind == "commitment":
        date = store.business_day(data.get("day"))
        if not today <= date <= today+timedelta(days=365):
            raise ERROR(400, "Selecciona una fecha de hoy al próximo año.")
        detail = {"day": date.isoformat(), "label": store.text(data.get("label"), "concepto", 90),
                  "amount_minor": store.number(data.get("amount_minor"), "monto")}
    elif kind == "settled":
        entity = store.number(data.get("id"), "compromiso")
        if not any(c["id"] == entity for c in state["commitments"]):
            raise ERROR(409, "El compromiso ya no está activo.")
        detail = {}
    elif kind == "deposit":
        entity = store.number(data.get("id"), "folio")
        order = store.one(db, "SELECT state,version FROM orders WHERE id=?", (entity,))
        if (not order or order["state"] != "cancelled" or not paid_total(db, entity)
                or order["version"] != data.get("order_version")):
            raise ERROR(409, "El anticipo cambió. Revisa el pedido.")
        decision = data.get("decision")
        if decision not in ("refund", "credit", "retained", "pending"):
            raise ERROR(400, "Selecciona una decisión.")
        detail = {"version": order["version"], "decision": decision, "reason":store.text(data.get("reason"), "motivo", 250)}
    elif kind == "match":
        links = {r["fingerprint"]:r["payment"] for r in bank.reconcile(db, data, state["matches"]) if r["payment"]}
        if not links or links != data.get("links"):
            raise ERROR(409, "Las coincidencias cambiaron o están vacías. Compara de nuevo.")
        detail = {"links":links}
    elif kind == "unlink":
        fp = store.text(data.get("fingerprint"), "movimiento", 64)
        if fp not in state["matches"]:
            raise ERROR(409, "Movimiento sin vínculo.")
        detail = {"fingerprint":fp}
    elif kind == "optout":
        folio = store.text(data.get("folio"), "folio", 20).upper().removeprefix("NC-")
        if not folio.isdecimal() or len(folio) > 15:
            raise ERROR(400, "Escribe el folio de un pedido de la clienta.")
        phone = store.clean_phone(data.get("phone"))
        customer = store.one(db, """SELECT c.id FROM clients c JOIN orders o ON o.client_id=c.id
                                 WHERE o.id=? AND c.phone=?""", (int(folio), phone))
        if not customer:
            raise ERROR(400, "El folio y el celular no corresponden a la misma clienta.")
        entity = customer["id"]
        if entity in state["opted_out"]:
            raise ERROR(409, "La clienta ya está excluida de las promociones.")
        detail = {}
    elif kind == "contact":
        entity = store.number(data.get("id"), "contacto")
        eligible = day.customers(db, today, state)["eligible"]
        if not any(c["id"] == entity for c in eligible):
            raise ERROR(409, "Actualiza la lista de seguimiento.")
        detail = {"day":today.isoformat()}
    else:
        raise ERROR(400, "Acción de administración desconocida.")
    store.audit(db, actor, ENTITY, entity, kind, detail)
    return {"ok":True}


def dispatch(db, actor, write, data, query):
    cash.require_admin(actor)
    state = settings(db)
    if write:
        if data.get("action") == "preview":
            return {"rows":bank.reconcile(db, data, state["matches"])}
        return save(db, actor, data, state)
    extra = query.get("minutes", "0")
    if not extra.isdecimal() or len(extra) > 5:
        raise ERROR(400, "Revisa los minutos del nuevo trabajo.")
    result = day.report(db, actor, state, int(extra))
    today = store.business_day(result["day"])
    daily = reports.daily(db, actor, today)
    result["daily"] = {key: daily[key] for key in ("new_orders","contracted_minor","received_minor")}
    result["book_minor"] = sum(item["amount_minor"] for item in reports.book_expenses(db, today, today))
    c = result["cash"]
    confirmed = sum(e["amount_minor"] for e in c.get("expenses", [])) if c["status"] == "approved" else 0
    result["net_minor"] = daily["received_minor"] - confirmed - result["book_minor"]
    result["routine"] = routine(today, state)
    first = today.replace(day=1)
    last = first - timedelta(days=1)
    monday = today - timedelta(days=today.weekday())
    result["periods"] = []
    for title, start, end in (("Semana anterior", monday-timedelta(days=7), monday-timedelta(days=1)),
                              ("Mes anterior", last.replace(day=1), last), ("Mes en curso", first, today)):
        period = reports.sales_period(db, actor, {"period":"custom", "from":start.isoformat(), "to":end.isoformat()})
        result["periods"].append(dict(title=title, **{k:period[k] for k in
            ("from","to","new_orders","contracted_minor","received_minor","expense_minor","profit_minor")}))
    # El corte no se autoriza desde aquí. Los movimientos posteriores requieren nueva revisión.
    links = {p:f for f,p in state.pop("matches").items()}
    result["links"] = []
    for row in db.execute("""SELECT p.id,p.order_id,p.amount_minor,p.reversed_at,p.received_at
                         FROM payments p WHERE p.method='transfer' ORDER BY p.received_at DESC"""):
        stamp = day.local_date(row["received_at"])
        if row["id"] in links or (not row["reversed_at"] and (today-stamp).days <= 30):
            result["links"].append({"id":row["id"], "order":row["order_id"], "day":stamp.isoformat(),
                                    "amount_minor":row["amount_minor"], "reversed":bool(row["reversed_at"]),
                                    "fingerprint":links.get(row["id"])})
    result["settings"] = {k:state[k] for k in ("version","hour_minor","minutes","saturday","inactivity","closed",
                                                "reminders","commitments")}
    return result


def routine(today, state):
    if today.weekday() == 6 or today.isoformat() in state["closed"]:
        return []
    sat = today.weekday() == 5
    times = [("08:45", "Apertura y pendientes"), ("09:00", "Orden de trabajo"), ("12:00", "Revisión de atrasos"),
             ("13:00" if sat else "15:00", "Cobros y recolección"), ("14:00" if sat else "17:00", "Próxima jornada"),
             (state["reminders"]["saturday" if sat else "regular"], "Revisar el corte"),
             ("15:00" if sat else "19:00", "Resumen de cierre y respaldos")]
    if today.weekday() == 0:
        times.append(("09:00", "Revisar la semana anterior"))
    next_day = today + timedelta(days=1)
    while next_day.weekday() == 6 or next_day.isoformat() in state["closed"]:
        next_day += timedelta(days=1)
    if next_day.month != today.month:
        times.append(("14:00" if sat else "17:00", "Preparar el cierre mensual"))
    return [{"time":t, "label":label} for t,label in sorted(times)]


def capacity(db, actor, data):
    """En mostrador solo se comparte la fecha propuesta, nunca el informe administrativo."""
    store.require(actor, "orders.schedule")
    items = data.get("items")
    if not isinstance(items, list) or not 1 <= len(items) <= 50:
        raise ERROR(400, "Agrega servicios al pedido.")
    state = settings(db)
    minutes = 0
    count = 0
    for entry in items:
        if not isinstance(entry, dict):
            raise ERROR(400, "Revisa los servicios.")
        quantity = store.number(entry.get("quantity"), "cantidad", 1, 100)
        count += quantity
        service = store.number(entry.get("id"), "servicio")
        rate = state["costs"].get(str(service))
        if not rate or not store.one(db,"SELECT id FROM catalog WHERE active=1 AND id=?", (service,)):
            return {"missing":True}
        minutes += rate["minutes"] * quantity
    if count > 200:
        raise ERROR(400, "El pedido admite hasta 200 arreglos.")
    plan = day.workload(db, store.local_now(), state, minutes)
    return {"minutes":minutes, "day":plan["suggested"], "missing":bool(plan["estimate_missing"])}
