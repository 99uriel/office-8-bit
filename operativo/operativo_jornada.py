"""Planeación y seguimiento. No mueve dinero, no asigna personas y no envía mensajes."""
from collections import defaultdict
from datetime import datetime, timedelta

from . import operativo_cash as cash
from . import operativo_store as store
from .operativo_orders import folio
from .operativo_stations import BALANCE

# El encargado confirma los minutos y los costos. Nunca se infieren de los precios de venta.
DEFAULTS = {"minutes": 420, "saturday": 270, "hour_minor": None, "inactivity": 90, "closed": [],
            "costs": {}, "materials": {}, "commitments": [], "cancelled": {}, "matches": {}}


def local_date(timestamp):
    return datetime.fromisoformat(timestamp).astimezone(store.business_zone()).date()


def outstanding(db, today, settings):
    rows = store.rows(db, f"""SELECT o.id,o.version,o.state,o.total_minor,o.due_local,
        {BALANCE} AS balance,o.client_id,d.delivered_at,
        (SELECT MAX(a.occurred_at) FROM audit a WHERE a.entity='order' AND a.entity_id=o.id
            AND a.action='status' AND json_extract(a.detail,'$.state')='ready') AS ready_at,
        (SELECT MAX(m.sent_at) FROM client_messages m WHERE m.order_id=o.id) AS sent
        FROM orders o LEFT JOIN deliveries d ON d.order_id=o.id
        WHERE o.state='ready' OR (o.state='delivered' AND {BALANCE}>0)
          OR (o.state='cancelled' AND {BALANCE}<o.total_minor) ORDER BY o.due_at,o.id""")
    debts, pickup, deposits = [], [], []
    for item in rows:
        key = str(item["id"])
        row = {"id": item["id"], "folio": folio(item["id"]), "version": item["version"]}
        if item["state"] == "cancelled":
            choice = settings["cancelled"].get(key, {})
            resolved = choice.get("version") == item["version"] and choice.get("decision") == "retained"
            deposits.append(dict(row, amount_minor=item["total_minor"]-item["balance"],
                                 decision=choice.get("decision") if choice.get("version") == item["version"] else None,
                                 resolved=resolved))
            continue
        start = item["delivered_at"] or item["ready_at"]
        since = local_date(start) if start else store.business_day(item["due_local"][:10])
        days = max((today-since).days, 0)
        row.update(days=days, estimated=not start, amount_minor=item["balance"], state=item["state"],
                   last_contact=local_date(item["sent"]).isoformat() if item["sent"] else None)
        if item["balance"] > 0:
            debts.append(row)
        if item["state"] == "ready" and days >= 3:
            pickup.append(dict(row, threshold=max(n for n in (3, 7, 15, 30) if n <= days)))
    debts.sort(key=lambda r: (r["state"] != "delivered", -r["days"], -r["amount_minor"]))
    pickup.sort(key=lambda r: -r["days"])
    return debts, pickup, deposits


def workload(db, now, settings, extra=0):
    pending = store.rows(db, """SELECT o.id, o.due_local, i.catalog_id, u.id AS unit_id,
        u.garment_id, p.name AS worker, i.description
        FROM orders o JOIN order_items i ON o.id=i.order_id JOIN service_units u ON u.item_id=i.id
        LEFT JOIN users p ON p.id=u.assigned_to
        WHERE o.state NOT IN ('delivered','cancelled','ready') AND u.completed_at IS NULL
        ORDER BY o.due_at, o.id, u.id""")
    tasks = {}
    for item in pending:
        task = tasks.setdefault(item["id"], {"id": item["id"], "folio": folio(item["id"]),
            "due": item["due_local"], "minutes": 0, "unknown": 0, "units": 0, "unlinked": 0, "workers": []})
        task["units"] += 1
        task["unlinked"] += int(item["garment_id"] is None)
        name = item["worker"] or "Sin asignar"
        if name not in task["workers"]:
            task["workers"].append(name)
        cost = settings["costs"].get(str(item["catalog_id"]))
        if cost:
            task["minutes"] += cost["minutes"]
        else:
            task["unknown"] += 1
    # Un folio con trabajo terminado aún puede necesitar revisión, ubicación y salida del taller.
    for order in store.rows(db, """SELECT id,due_local FROM orders WHERE state NOT IN ('delivered','cancelled','ready')"""):
        tasks.setdefault(order["id"], {"id": order["id"], "folio": folio(order["id"]), "due": order["due_local"],
                                       "minutes": 0, "unknown": 0, "units": 0, "unlinked": 0, "workers": []})
    tasks = sorted(tasks.values(), key=lambda t: (t["due"], -t["minutes"], t["id"]))
    days = []
    free = 0
    work = 0
    missing = 0
    pos = 0
    for offset in range(31):
        date = now.date() + timedelta(days=offset)
        day = date.isoformat()
        sat = date.weekday() == 5
        capacity = settings["saturday" if sat else "minutes"]
        if date.weekday() == 6 or day in settings["closed"]:
            capacity = 0
        first = max(540, now.hour*60 + now.minute) if offset == 0 else 540
        end = 900 if sat else 1140
        today_work = 0
        margin = None
        while pos < len(tasks) and tasks[pos]["due"][:10] <= day:
            task = tasks[pos]
            due = datetime.fromisoformat(task["due"])
            today_work += task["minutes"]
            missing += task["unknown"]
            available = free + capacity * max(0, min(end, due.hour*60+due.minute)-first) // (end-540)
            delta = available - today_work
            margin = delta if margin is None else min(margin, delta)
            late = due < now.replace(tzinfo=None)
            task["risk"] = ("atrasado" if late else "sin cupo" if not capacity or today_work > available
                            else "por estimar" if missing else "revisar" if not task["units"] else "en tiempo")
            pos += 1
        hours = capacity * max(0, end-first) // (end-540)
        work += today_work
        free += hours - today_work
        days.append({"day": day, "capacity": hours, "load": today_work, "free": free, "deadline_margin": margin})
    for task in tasks[pos:]:
        task["risk"] = "fuera de horizonte"
    # Hacer sitio al nuevo pedido sin desplazar compromisos futuros.
    slack = float("inf")
    suggested = None
    for entry in reversed(days):
        slack = min(slack, entry["free"])
        if entry["capacity"] and slack >= extra and not missing:
            suggested = entry["day"]
        if entry["deadline_margin"] is not None:
            slack = min(slack, entry["deadline_margin"])
    return {"tasks": tasks, "days": days, "estimate_missing": missing, "planned": work,
            "suggested": suggested, "minutes_requested": extra}


def customers(db, today, settings):
    inactivity = settings["inactivity"]
    result = {"new": 0, "returning": 0, "inactive": 0, "eligible": []}
    for row in store.rows(db, """SELECT c.id,c.name,c.phone,s.promotions,COUNT(*) AS n,MAX(o.created_at) AS last,
           SUM(CASE WHEN o.state<>'delivered' THEN 1 ELSE 0 END) AS open_count,
           SUM(o.total_minor-COALESCE((SELECT SUM(amount_minor) FROM payments p
               WHERE p.order_id=o.id AND p.reversed_at IS NULL),0)) AS owed
           FROM clients c JOIN orders o ON c.id=o.client_id LEFT JOIN client_surveys s ON s.client_id=c.id
           WHERE o.state<>'cancelled' AND c.active=1 GROUP BY c.id ORDER BY last"""):
        days = (today-local_date(row["last"])).days
        group = "inactive" if days >= inactivity else "returning" if row["n"] > 1 else "new"
        result[group] += 1
        sent = settings["contacts"].get(str(row["id"]))
        if (group == "inactive" and row["promotions"] == 1 and not row["owed"] and not row["open_count"]
                and row["id"] not in settings["opted_out"] and row["phone"]
                and (not sent or (today-store.business_day(sent)).days >= inactivity)):
            result["eligible"].append({"id": row["id"], "name": row["name"], "phone": row["phone"], "days": days})
    return result


def forecast(db, today, settings):
    # Solo saldos abiertos con fecha futura o de hoy. Los vencidos se gestionan aparte.
    rows = store.rows(db, f"""SELECT o.due_local, {BALANCE} AS amount FROM orders o
                            WHERE o.state NOT IN ('cancelled','delivered') AND {BALANCE}>0""")
    result = []
    for n in (7, 15, 30):
        end = today + timedelta(days=n)
        possible = sum(o["amount"] for o in rows if today <= store.business_day(o["due_local"][:10]) < end)
        costs = sum(c["amount_minor"] for c in settings["commitments"]
                    if today <= store.business_day(c["day"]) < end)
        result.append({"days": n, "incoming_minor": possible, "expenses_minor": costs, "net_minor": possible-costs})
    return result


def services(db, today, settings, plan):
    start, end = store.day_bounds(today-timedelta(days=59), today+timedelta(days=1))
    catalog = store.rows(db, """SELECT c.id, c.name, p.unit_minor FROM catalog c
                             LEFT JOIN catalog_prices p ON p.catalog_id=c.id WHERE c.active=1 ORDER BY c.name""")
    sales = store.rows(db, """SELECT i.catalog_id, SUM(i.quantity) AS n, SUM(i.quantity*i.unit_minor) AS total
                            FROM orders o JOIN order_items i ON o.id=i.order_id
                            WHERE o.created_at>=? AND o.created_at<? AND o.state<>'cancelled'
                            GROUP BY i.catalog_id""", (start, end))
    by_id = {r["catalog_id"]: r for r in sales}
    top = []
    for service in catalog:
        rate = settings["costs"].get(str(service["id"]))
        r = by_id.get(service["id"])
        service.update(quantity=r["n"] if r else 0, cost=rate)
        if not rate or settings["hour_minor"] is None or service["unit_minor"] is None:
            continue
        mins = rate["minutes"]
        cost = rate["parts_minor"] + (settings["hour_minor"]*mins+30)//60
        margin = service["unit_minor"]-cost
        service.update(cost_minor=cost, margin_minor=margin, per_hour_minor=round(margin*60/mins))
        if r:
            service["historical_minor"] = r["total"]-cost*r["n"]
        if (r and service["historical_minor"] > 0 and margin > 0 and not plan["estimate_missing"]
                and plan["days"][6]["free"] >= mins
                and not any(t["risk"] in ("atrasado", "sin cupo") for t in plan["tasks"])):
            top.append(service)
    top.sort(key=lambda s: (-s["per_hour_minor"], -s["quantity"], s["name"]))
    return catalog, top[0]["name"] if top else None


def inventory(db, settings):
    items = []
    for material in settings["materials"].values():
        # Un conteo físico reemplaza el anterior. Una unidad reabierta no se duplica.
        units = store.one(db, """SELECT COUNT(*) AS n FROM service_units u JOIN order_items i ON i.id=u.item_id
                         WHERE i.catalog_id=? AND u.completed_at IS NOT NULL AND
                         COALESCE((SELECT MIN(a.occurred_at) FROM audit a WHERE a.entity='unit'
                                   AND a.action='complete' AND a.entity_id=u.id),u.completed_at)>?""",
                         (material["service"], material["as_of"]))["n"]
        left = material["count"] - units*material["use"]
        items.append(dict(material, used=units*material["use"], left=left,
                          buy=max(0, material["target"]-left) if left <= material["minimum"] else 0))
    return items


def report(db, actor, settings, extra=0):
    cash.require_admin(actor)
    now = store.local_now()
    today = now.date()
    debts, pickup, deposits = outstanding(db, today, settings)
    plan = workload(db, now, settings, extra)
    catalog, campaign = services(db, today, settings, plan)
    return {"day": today.isoformat(), "at": now.strftime("%H:%M"), "debts": debts, "pickup": pickup,
            "deposits": deposits, "plan": plan, "forecast": forecast(db, today, settings),
            "customers": customers(db, today, settings), "catalog": catalog,
            "campaign": campaign, "inventory": inventory(db, settings), "cash": cash.state(db, actor, today)}
