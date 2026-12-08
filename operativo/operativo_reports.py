"""Agenda, summaries and daily cash journal from the operational records."""
import sqlite3
from . import operativo_cash as cash_control
from datetime import timedelta

from .operativo_orders import OPEN, ORDER_LIST, assigned_scope, folio, summarize
from .operativo_store import (
    OperativoError, audit, business_day, clean_name, clean_phone, day_bounds, local_now, number, one,
    require, rows, text, user_access, utc_stamp,
)


def schedule(db, actor, query):
    require(actor, "agenda.read")
    start = business_day(query.get("from", local_now().date().isoformat()))
    end = business_day(query.get("to", (start + timedelta(days=7)).isoformat()))
    if not 1 <= (end - start).days <= 31:
        raise OperativoError(400, "Consulta entre 1 y 31 días de agenda.")
    condition, args = assigned_scope(actor)
    return [summarize(order) for order in rows(db, ORDER_LIST + f""" WHERE {condition} AND o.state<>'cancelled'
                AND o.due_local>=? AND o.due_local<? ORDER BY o.due_local,o.id""", (*args, start.isoformat(), end.isoformat()))]


def refresh_notices(db, actor):
    require(actor, "notifications.read")
    local = local_now()
    today = local.date().isoformat()
    tomorrow = (local.date() + timedelta(days=1)).isoformat()
    now = utc_stamp()
    condition, args = assigned_scope(actor)
    orders = rows(db, f"""SELECT o.id,o.due_at,substr(o.due_local,1,10) AS day
                  FROM orders o WHERE {condition} AND {OPEN} AND o.state<>'ready'
                    AND (o.due_at<? OR substr(o.due_local,1,10) IN (?,?))""", (*args, now, today, tomorrow))
    active = set()
    if actor["notices"]:
        for order in orders:
            kind = "late" if order["due_at"] < now else "today" if order["day"] == today else "tomorrow"
            if kind == "tomorrow" and local.hour < 9:
                continue
            key = actor["id"], order["id"], kind, order["due_at"]
            active.add(key[1:])
            db.execute("""INSERT INTO notices(user_id,order_id,kind,due_at,created_at) VALUES(?,?,?,?,?)
                       ON CONFLICT(user_id,order_id,kind,due_at) DO UPDATE SET
                       resolved_at=NULL, read_at=NULL, created_at=excluded.created_at WHERE resolved_at IS NOT NULL""",
                       (*key, now))
    for notice in rows(db, "SELECT id,order_id,kind,due_at FROM notices WHERE user_id=? AND resolved_at IS NULL",
                       (actor["id"],)):
        if (notice["order_id"], notice["kind"], notice["due_at"]) not in active:
            db.execute("UPDATE notices SET resolved_at=? WHERE id=?", (now, notice["id"]))


def notifications(db, actor):
    refresh_notices(db, actor)
    condition, args = assigned_scope(actor)
    return rows(db, f"""SELECT n.*,c.name,o.due_local,o.state,
               (SELECT group_concat(description,' · ') FROM order_items WHERE order_id=o.id) AS summary
               FROM notices n JOIN orders o ON o.id=n.order_id JOIN clients c ON c.id=o.client_id
               WHERE n.user_id=? AND {condition} ORDER BY n.resolved_at IS NOT NULL, n.created_at DESC LIMIT 100""",
               (actor["id"], *args))


def read_notice(db, actor, notice_id):
    require(actor, "notifications.read")
    if not db.execute("UPDATE notices SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?",
                      (utc_stamp(), notice_id, actor["id"])).rowcount:
        raise OperativoError(404, "El aviso no está disponible.")


def home(db, actor):
    stats = {"pending": 0, "today": 0, "ready": 0, "late": 0}
    permissions = user_access(actor)
    local = local_now()
    if "orders.read" in permissions:
        condition, args = assigned_scope(actor)
        stats.update(one(db, f"""SELECT COALESCE(SUM(o.state<>'ready'),0) AS pending,
            COALESCE(SUM(substr(o.due_local,1,10)=?),0) AS today,COALESCE(SUM(o.state='ready'),0) AS ready,
            COALESCE(SUM(o.due_at<?),0) AS late FROM orders o WHERE {condition} AND {OPEN}""",
            (local.date().isoformat(), utc_stamp(), *args)))
    if "notifications.read" in permissions:
        all_notices = notifications(db, actor)
        stats["unread"] = sum(not row["resolved_at"] and not row["read_at"] for row in all_notices)
    return {"metrics": stats, "day": local.date().isoformat(), "timezone": str(local.tzinfo)}


def daily(db, actor, day):
    require(actor, "sales.read")
    if not cash_control.is_admin(actor):
        return {"day": day.isoformat(), "blind": True, "cash": cash_control.state(db, actor, day) if "cash.close" in user_access(actor) else None}
    start, end = day_bounds(day)
    contracted = rows(db, """SELECT o.id AS order_id,o.created_at AS occurred_at,c.name,o.total_minor,
           o.source, o.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.order_id=o.id
             AND p.received_at<? AND (p.reversed_at IS NULL OR p.reversed_at>=?)),0) AS balance_minor
           FROM orders o JOIN clients c ON c.id=o.client_id
           WHERE o.created_at>=? AND o.created_at<? AND o.state<>'cancelled' ORDER BY o.created_at,o.id""",
           (end, end, start, end))
    payments = rows(db, """SELECT p.order_id,p.received_at AS occurred_at,c.name,p.kind,p.method,p.amount_minor,p.id
           FROM payments p JOIN orders o ON o.id=p.order_id JOIN clients c ON c.id=o.client_id
           WHERE p.received_at>=? AND p.received_at<?
           UNION ALL SELECT p.order_id,p.reversed_at,c.name,'reversal',p.method,-p.amount_minor,p.id
           FROM payments p JOIN orders o ON o.id=p.order_id JOIN clients c ON c.id=o.client_id
           WHERE p.reversed_at>=? AND p.reversed_at<?""", (start, end, start, end))
    cash = sum(payment["amount_minor"] for payment in payments if payment["method"] == "cash")
    transfer = sum(payment["amount_minor"] for payment in payments if payment["method"] == "transfer")
    movements = [dict(item, kind="order", amount_minor=None, method=None) for item in contracted] + payments
    for movement in movements:
        movement["folio"] = folio(movement["order_id"])
    movements.sort(key=lambda item: (item["occurred_at"], item["order_id"], item.get("id", 0)))
    return {
        "day": day.isoformat(), "new_orders": len(contracted),
        "contracted_minor": sum(order["total_minor"] for order in contracted),
        "new_balance_minor": sum(order["balance_minor"] for order in contracted),
        "received_minor": cash + transfer, "cash_minor": cash, "transfer_minor": transfer, "movements": movements,
        "closure": one(db, """SELECT c.*,u.name AS actor FROM cash_closures c JOIN users u ON u.id=c.actor_id
                             WHERE business_day=?""", (day.isoformat(),)),
        "updated_at": utc_stamp(), "cash": cash_control.state(db, actor, day),
    }


def production(db, actor, day, worker=None):
    require(actor, "services.complete")
    start, end = day_bounds(day)
    condition, args = assigned_scope(actor)
    worker_condition = ""
    if worker is not None:
        require(actor, "reports.read")
        worker_condition = " AND u.completed_by=?"
        args = (*args, worker)
    completed = rows(db, f"""SELECT i.description,u.completed_at,i.unit_minor,a.name
              FROM service_units u JOIN order_items i ON i.id=u.item_id JOIN orders o ON o.id=i.order_id
              JOIN users a ON a.id=u.completed_by WHERE u.completed_at>=? AND u.completed_at<?
                AND o.state<>'cancelled' AND {condition}{worker_condition}
                AND (? IS NULL OR u.assigned_to=?) ORDER BY u.completed_at DESC,u.id DESC""",
              (start, end, *args, actor["id"] if actor["role"] == "planchado" else None,
               actor["id"] if actor["role"] == "planchado" else None))
    pending = db.execute(f"""SELECT COUNT(*) FROM service_units u JOIN order_items i ON i.id=u.item_id
                JOIN orders o ON o.id=i.order_id WHERE {OPEN} AND u.completed_at IS NULL
                AND (? IS NULL OR u.assigned_to=?)""",
                (actor["id"] if actor["role"] == "planchado" else worker,
                 actor["id"] if actor["role"] == "planchado" else worker)).fetchone()[0]
    tally = {}
    for unit in completed:
        description = unit["description"]
        name = clean_name(description)
        bucket = tally.setdefault(name, {"description": description, "quantity": 0})
        bucket["quantity"] += 1
    return {"day": day.isoformat(), "completed": len(completed), "pending": pending,
            "services": sorted(tally.values(), key=lambda row: (-row["quantity"], row["description"].casefold())),
            "activity": [{key: unit[key] for key in ("description", "completed_at", "name")} for unit in completed[:40]],
            **({"value_minor": sum(unit["unit_minor"] for unit in completed)} if "reports.read" in user_access(actor) else {})}


def close_cash(db, actor, data):
    return cash_control.submit(db, actor, data)


def client_account(db, actor, client_id):
    require(actor, "reports.read")
    require(actor, "clients.search")
    client = one(db, "SELECT id,name,phone,created_at,updated_at FROM clients WHERE id=?", (client_id,))
    if not client:
        raise OperativoError(404, "El cliente no está disponible.")
    client["orders"] = rows(db, """SELECT o.id,o.state,o.total_minor,o.created_at,o.due_local,
                 COALESCE(SUM(p.amount_minor),0) AS paid_minor
                 FROM orders o LEFT JOIN payments p ON p.order_id=o.id AND p.reversed_at IS NULL
                 WHERE o.client_id=? GROUP BY o.id ORDER BY o.created_at DESC,o.id DESC""", (client_id,))
    for item in client["orders"]:
        item["folio"] = folio(item["id"])
        item["balance_minor"] = item["total_minor"] - item["paid_minor"]
    return client


def overview(db, actor):
    require(actor, "reports.read")
    return one(db, """SELECT COALESCE(SUM(o.total_minor-COALESCE((
       SELECT SUM(p.amount_minor) FROM payments p WHERE p.order_id=o.id AND p.reversed_at IS NULL
       ),0)),0) AS balance_minor FROM orders o WHERE o.state<>'cancelled'""")


def edit_client(db, actor, client_id, data):
    require(actor, "clients.update")
    name = text(data.get("name"), "cliente", 120)
    phone = clean_phone(data.get("phone"))
    if not db.execute("UPDATE clients SET name=?,name_normalized=?,phone=?,updated_at=? WHERE id=? AND updated_at=?",
                      (name, clean_name(name), phone, utc_stamp(), client_id, data.get("updated_at"))).rowcount:
        raise OperativoError(409, "El cliente cambió. Actualiza su ficha.")
    audit(db, actor, "client", client_id, "update")
    return one(db, "SELECT id,name,phone,updated_at FROM clients WHERE id=?", (client_id,))


def configuration(db, actor, include_inactive=False):
    permissions = user_access(actor)
    if not permissions & {"orders.read", "orders.create", "settings.manage"}:
        return {"locations": [], "catalog": [], "workers": []}
    active = "" if include_inactive and "settings.manage" in permissions else " WHERE active=1"
    return {"locations": rows(db, "SELECT id,code,label,kind,active FROM locations" + active + " ORDER BY code"),
            "catalog": rows(db, "SELECT catalog.id,name,active,unit_minor FROM catalog LEFT JOIN catalog_prices ON catalog_prices.catalog_id=catalog.id" + active + " ORDER BY name"),
            "workers": rows(db, "SELECT id,name,role FROM users WHERE active=1 AND role<>'sin_acceso' ORDER BY name")
                       if "services.assign" in permissions else []}


def configure(db, actor, kind, data, config_id=None):
    require(actor, "settings.manage")
    active = data.get("active", True)
    if type(active) is not bool:
        raise OperativoError(400, "El estado de la opción no es válido.")
    if kind == "locations":
        code = text(data.get("code"), "código", 24)
        label = text(data.get("label"), "ubicación", 120)
        location_kind = data.get("kind")
        if location_kind not in ("pending", "ready", "other"):
            raise OperativoError(400, "Selecciona un tipo de ubicación.")
        if not active and one(db, """SELECT id FROM garments WHERE location_id=? AND delivered_at IS NULL LIMIT 1""",
                              (config_id,)):
            raise OperativoError(409, "Mueve las prendas a otra ubicación antes de desactivarla.")
        fields, values = ("code", "label", "kind", "active"), (code, label, location_kind, active)
    else:
        fields, values = ("name", "active"), (text(data.get("name"), "nombre del servicio", 160), active)
    try:
        now = utc_stamp()
        if config_id is None:
            values_sql = ",".join("?" for _ in range(len(values) + 2))
            config_id = db.execute(f"INSERT INTO {kind}({','.join(fields)},created_at,updated_at) VALUES({values_sql})",
                                   (*values, now, now)).lastrowid
        else:
            columns = ",".join(f"{column}=?" for column in fields)
            if not db.execute(f"UPDATE {kind} SET {columns},updated_at=? WHERE id=?", (*values, now, config_id)).rowcount:
                raise OperativoError(404, "La opción ya no está disponible.")
    except sqlite3.IntegrityError:
        raise OperativoError(409, "Ya existe una opción con ese código o nombre.") from None
    detail = {"active": active}
    if kind == "catalog" and "unit_minor" in data:
        require(actor, "prices.authorize")
        price = data["unit_minor"]
        old = one(db, "SELECT unit_minor FROM catalog_prices WHERE catalog_id=?", (config_id,))
        if price is None:
            db.execute("DELETE FROM catalog_prices WHERE catalog_id=?", (config_id,))
        else:
            price = number(price, "precio unitario", minimum=0)
            db.execute("INSERT INTO catalog_prices(catalog_id,unit_minor) VALUES(?,?) ON CONFLICT(catalog_id) DO UPDATE SET unit_minor=excluded.unit_minor", (config_id,price))
        detail.update({"previous_unit_minor":old["unit_minor"] if old else None,"unit_minor":price})
    audit(db, actor, kind, config_id, "save", detail)
    return configuration(db, actor, include_inactive=True)
