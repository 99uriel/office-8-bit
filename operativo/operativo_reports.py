"""Agenda, summaries and daily cash journal from the operational records."""
import json
import sqlite3
from datetime import datetime, timedelta

from . import operativo_cash as cash_control

from .operativo_messages import review_url
from .operativo_orders import OPEN, ORDER_LIST, assigned_scope, folio, summarize
from .operativo_store import (
    EXPENSE_CATEGORIES, EXPENSE_METHODS, OperativoError, audit, business_day, business_zone, clean_name, clean_phone,
    day_bounds, local_now, number, one, request_data, require, rows, text, user_access, utc_stamp,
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
    """Lista de avisos; quien la pide los actualiza antes con refresh_notices."""
    require(actor, "notifications.read")
    condition, args = assigned_scope(actor)
    return rows(db, f"""SELECT n.*,c.name,o.due_local,o.state,
               (SELECT group_concat(description,' · ') FROM order_items WHERE order_id=o.id) AS summary
               FROM notices n JOIN orders o ON o.id=n.order_id JOIN clients c ON c.id=o.client_id
               WHERE n.user_id=? AND {condition}
               ORDER BY n.resolved_at IS NOT NULL, n.read_at IS NOT NULL, n.created_at DESC LIMIT 100""",
               (actor["id"], *args))


def read_notice(db, actor, notice_id):
    require(actor, "notifications.read")
    if not db.execute("UPDATE notices SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?",
                      (utc_stamp(), notice_id, actor["id"])).rowcount:
        raise OperativoError(404, "El aviso no está disponible.")


def home(db, actor):
    stats = {"pending": 0, "today": 0, "tomorrow": 0, "overdue": 0, "ready": 0, "late": 0}
    permissions = user_access(actor)
    local = local_now()
    if "orders.read" in permissions:
        today = local.date().isoformat()
        tomorrow = (local.date() + timedelta(days=1)).isoformat()
        condition, args = assigned_scope(actor)
        stats.update(one(db, f"""SELECT COALESCE(SUM(o.state<>'ready'),0) AS pending,
            COALESCE(SUM(substr(o.due_local,1,10)=?),0) AS today,
            COALESCE(SUM(substr(o.due_local,1,10)=?),0) AS tomorrow,
            COALESCE(SUM(o.due_local<?),0) AS overdue,
            COALESCE(SUM(o.state='ready'),0) AS ready,
            COALESCE(SUM(o.due_at<?),0) AS late FROM orders o WHERE {condition} AND {OPEN}""",
            (today, tomorrow, today, utc_stamp(), *args)))
    if "notifications.read" in permissions:
        # Se cuenta aparte: la lista se corta en 100 y el contador debe ver todos los avisos.
        condition, args = assigned_scope(actor)
        stats["unread"] = one(db, f"""SELECT COUNT(*) AS n FROM notices n JOIN orders o ON o.id=n.order_id
            WHERE n.user_id=? AND n.resolved_at IS NULL AND n.read_at IS NULL AND {condition}""",
            (actor["id"], *args))["n"]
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


def week_goal(db, monday):
    """Meta de la semana: la parte que le toca de la meta mensual de ventas (Finanzas), en pesos cerrados.

    Si la semana cruza a un mes sin meta, sus días usan la del otro mes. Sin ninguna meta, None.
    """
    rates = []
    for offset in range(7):
        day = monday + timedelta(days=offset)
        first = day.replace(day=1)
        length = ((first + timedelta(days=32)).replace(day=1) - first).days
        saved = one(db, "SELECT sales_minor FROM monthly_budgets WHERE month=?", (day.isoformat()[:7],))
        rates.append(saved["sales_minor"] / length if saved and saved["sales_minor"] else None)
    known = [rate for rate in rates if rate is not None]
    return round(sum(known) * 7 / len(known) / 100) * 100 if known else None


def sales_period(db, actor, query):
    require(actor, "sales.read")
    period = query.get("period", "day")
    anchor = business_day(query.get("date", local_now().date().isoformat()))
    if period == "day":
        start_day = end_day = anchor
    elif period == "week":
        start_day = anchor - timedelta(days=anchor.weekday())
        end_day = start_day + timedelta(days=6)
    elif period == "month":
        start_day = anchor.replace(day=1)
        next_month = (start_day.replace(day=28) + timedelta(days=4)).replace(day=1)
        end_day = next_month - timedelta(days=1)
    elif period == "custom":
        start_day = business_day(query.get("from"))
        end_day = business_day(query.get("to"))
        if end_day < start_day:
            raise OperativoError(400, "La fecha final debe ser igual o posterior a la fecha inicial.")
    else:
        raise OperativoError(400, "Selecciona un periodo válido.")
    start, end = day_bounds(start_day, end_day + timedelta(days=1))
    zone = business_zone()
    totals = {}

    def day_totals(day):
        return totals.setdefault(day, {"day": day, "new_orders": 0, "contracted_minor": 0, "received_minor": 0,
                                       "expense_minor": 0})

    for row in db.execute("""SELECT created_at,total_minor FROM orders
                           WHERE created_at>=? AND created_at<? AND state<>'cancelled'""", (start, end)):
        day = datetime.fromisoformat(row["created_at"]).astimezone(zone).date().isoformat()
        item = day_totals(day)
        item["new_orders"] += 1
        item["contracted_minor"] += row["total_minor"]

    # Lo cobrado, como en Finanzas y el corte: pagos recibidos menos devoluciones, cada uno en su día.
    for row in db.execute("""SELECT received_at AS at,amount_minor FROM payments WHERE received_at>=? AND received_at<?
                           UNION ALL SELECT reversed_at,-amount_minor FROM payments
                           WHERE reversed_at>=? AND reversed_at<?""", (start, end, start, end)):
        day_totals(datetime.fromisoformat(row["at"]).astimezone(zone).date().isoformat())["received_minor"] += row["amount_minor"]

    categories = {}
    book = 0
    for row in book_expenses(db, start_day, end_day):
        day, amount = row["date"], row["amount_minor"]
        item = categories.setdefault(row["category"], {"category": row["category_label"], "amount_minor": 0,
                                                      "entries": []})
        item["amount_minor"] += amount
        item["entries"].append(row)
        day_totals(day)["expense_minor"] += amount
        book += amount

    # Los gastos pagados con el efectivo de la caja viven solo en el corte autorizado de cada día.
    cash_spent = 0
    for row in db.execute("""SELECT d.business_day,a.expenses_minor FROM cash_days d
                           JOIN cash_attempts a ON a.id=d.approved_attempt
                           WHERE d.business_day BETWEEN ? AND ? AND a.expenses_minor>0""",
                          (start_day.isoformat(), end_day.isoformat())):
        day_totals(row["business_day"])["expense_minor"] += row["expenses_minor"]
        cash_spent += row["expenses_minor"]

    days = [totals[day] for day in sorted(totals)]
    # Ganancia sobre lo cobrado (decisión de Uriel, 2026-12-17): lo vendido sin cobrar es cuenta por cobrar.
    for day in days:
        day["profit_minor"] = day["received_minor"] - day["expense_minor"]
    sales = sum(day["contracted_minor"] for day in days)
    received = sum(day["received_minor"] for day in days)
    expenses = book + cash_spent
    return {
        "period": period, "date": anchor.isoformat(), "from": start_day.isoformat(), "to": end_day.isoformat(),
        "new_orders": sum(day["new_orders"] for day in days), "contracted_minor": sales, "received_minor": received,
        "expense_minor": expenses, "book_expense_minor": book, "cash_expense_minor": cash_spent,
        "profit_minor": received - expenses, "days": days,
        "expenses": sorted(categories.values(), key=lambda group: group["category"]),
        "expense_categories": EXPENSE_CATEGORIES, "expense_methods": EXPENSE_METHODS,
        "goal_minor": week_goal(db, start_day) if period == "week" else None,
    }


def book_expenses(db, start_day, end_day, include_reversed=False):
    """Libro de egresos: todo lo que no se pagó con el efectivo de la caja."""
    condition = "" if include_reversed else " AND e.reversed_at IS NULL"
    return [{"id": row["id"], "date": row["expense_date"], "amount_minor": row["amount_minor"],
             "category": row["category"], "category_label": EXPENSE_CATEGORIES.get(row["category"], "Otros"),
             "concept": row["concept"], "method": row["method"],
             "method_label": EXPENSE_METHODS.get(row["method"], "Sin forma de pago"),
             "reversed": row["reversed_at"] is not None, "reverse_reason": row["reverse_reason"] or ""}
            for row in db.execute(f"""SELECT e.* FROM expenses e WHERE e.expense_date BETWEEN ? AND ?{condition}
                                    ORDER BY e.expense_date,e.id""", (start_day.isoformat(), end_day.isoformat()))]


def record_expense(db, actor, data):
    require(actor, "expenses.manage")
    key, digest = request_data(data)
    prior = one(db, "SELECT id,created_by,request_hash FROM expenses WHERE request_key=?", (key,))
    if prior:
        if (prior["created_by"], prior["request_hash"]) != (actor["id"], digest):
            raise OperativoError(409, "Ese intento ya corresponde a otro gasto.")
        return {"id": prior["id"]}
    category, method = data.get("category"), data.get("method")
    if category not in EXPENSE_CATEGORIES:
        raise OperativoError(400, "Elige una categoría del catálogo.")
    if method not in EXPENSE_METHODS:
        raise OperativoError(400, "Elige la forma de pago. Lo pagado con el efectivo de la caja se anota en el corte.")
    concept = " ".join(text(data.get("concept") or "", "concepto", 150, required=False).split())
    day = business_day(data.get("date")).isoformat()
    amount = number(data.get("amount_minor"), "monto")
    expense_id = db.execute("""INSERT INTO expenses(category,expense_date,amount_minor,created_by,created_at,
                              request_key,request_hash,method,concept) VALUES(?,?,?,?,?,?,?,?,?)""",
                            (category, day, amount, actor["id"], utc_stamp(), key, digest, method,
                             concept)).lastrowid
    audit(db, actor, "expense", expense_id, "create")
    return {"id": expense_id}


def reverse_expense(db, actor, data):
    """Un gasto no se borra: se anula con motivo y queda en la bitácora."""
    cash_control.require_admin(actor)
    expense_id = number(data.get("id"), "gasto")
    reason = text(data.get("reason"), "motivo", 500)
    if not db.execute("""UPDATE expenses SET reversed_at=?,reversed_by=?,reverse_reason=?
                         WHERE id=? AND reversed_at IS NULL""",
                      (utc_stamp(), actor["id"], reason, expense_id)).rowcount:
        raise OperativoError(409, "El gasto no existe o ya fue anulado.")
    audit(db, actor, "expense", expense_id, "reverse", {"reason": reason})
    return {"id": expense_id}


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


def client_profile(db, client_id):
    client = one(db, """SELECT c.id,c.name,c.phone,c.created_at,c.updated_at,c.active FROM clients c
                 WHERE c.id=?""", (client_id,))
    if not client:
        raise OperativoError(404, "El cliente no está disponible.")
    return client


def client_account(db, actor, client_id):
    require(actor, "reports.read")
    require(actor, "clients.search")
    client = client_profile(db, client_id)
    del client["active"]
    client["orders"] = rows(db, """SELECT o.id,o.state,o.total_minor,o.created_at,o.due_local,
                 COALESCE(SUM(p.amount_minor),0) AS paid_minor
                 FROM orders o LEFT JOIN payments p ON p.order_id=o.id AND p.reversed_at IS NULL
                 WHERE o.client_id=? GROUP BY o.id ORDER BY o.created_at DESC,o.id DESC""", (client_id,))
    for item in client["orders"]:
        item["folio"] = folio(item["id"])
        item["balance_minor"] = item["total_minor"] - item["paid_minor"]
    return client


def client_balances(db, actor):
    require(actor, "sales.read")
    balances = rows(db, """SELECT c.id AS client_id,c.name,o.id,
                  o.total_minor-COALESCE(SUM(p.amount_minor),0) AS balance_minor
                  FROM orders o JOIN clients c ON c.id=o.client_id
                  LEFT JOIN payments p ON p.order_id=o.id AND p.reversed_at IS NULL
                  WHERE o.state<>'cancelled' GROUP BY o.id HAVING balance_minor>0
                  ORDER BY c.name_normalized,c.id,o.id""")
    clients = {}
    for order in balances:
        client = clients.setdefault(order["client_id"], {
            "id": order["client_id"], "name": order["name"], "balance_minor": 0, "orders": [],
        })
        client["balance_minor"] += order["balance_minor"]
        client["orders"].append({
            "id": order["id"], "folio": folio(order["id"]), "balance_minor": order["balance_minor"],
        })
    return {"balance_minor": sum(client["balance_minor"] for client in clients.values()),
            "clients": list(clients.values())}


def order_audit(db, actor, page):
    require(actor, "reports.read")
    page = number(int(page), "página", maximum=100000)
    records = rows(db, """SELECT a.id,a.occurred_at,u.name AS actor,a.action,a.detail,
                         CASE WHEN a.entity='payment' THEN p.order_id ELSE a.entity_id END AS order_id
                         FROM audit a JOIN users u ON u.id=a.actor_id
                         LEFT JOIN payments p ON a.entity='payment' AND a.entity_id=p.id
                         WHERE (a.entity='order' AND a.action IN ('create','status','delivery'))
                            OR (a.entity='payment' AND a.action='receive' AND p.order_id IS NOT NULL)
                         ORDER BY a.id DESC LIMIT 51 OFFSET ?""", ((page - 1) * 50,))
    actions = {"create": "created", "status": "stage", "delivery": "stage", "receive": "paid"}
    for item in records[:50]:
        state = None
        detail = item.pop("detail")
        action = actions[item["action"]]
        if action == "stage":
            try:
                payload = json.loads(detail)
                state = payload.get("state") if isinstance(payload, dict) else None
            except ValueError:
                pass
        item.update(folio=folio(item["order_id"]), action=action, state=state)
    return {"entries": records[:50], "more": len(records) > 50}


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
    review = review_url(db) if include_inactive and "settings.manage" in permissions else None
    return {"review_url": review, "locations": rows(db, "SELECT id,code,label,kind,active FROM locations" + active + " ORDER BY code"),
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
