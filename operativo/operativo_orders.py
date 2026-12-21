"""Orders, work, garments, payments and tickets use the same record in both modules."""
import json
import re
import secrets
from datetime import UTC, datetime, timedelta

from .operativo_store import (
    MAX_MONEY, OperativoError, audit, clean_name, clean_phone, due_date, local_now, number,
    one, request_data, require, rows, text, user_access, utc_stamp,
)

OPEN = "o.state NOT IN ('delivered','cancelled')"
# Margen de «since»: una escritura que empezó antes de la consulta y terminó después no se pierde.
SINCE_OVERLAP = timedelta(minutes=2)
STAMP = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}\+00:00")
ORDER_LIST = """SELECT o.id, o.state, o.due_local, o.due_at, o.created_at, o.version, c.name,
    (SELECT group_concat(description, ' · ') FROM order_items WHERE order_id=o.id) AS summary,
    (SELECT group_concat(DISTINCT l.code) FROM garments g JOIN locations l ON g.location_id=l.id
        WHERE g.order_id=o.id AND g.delivered_at IS NULL) AS locations
    FROM orders o JOIN clients c ON c.id=o.client_id"""
PRODUCTION_STATES = {
    "received": ("pending",),
    "sewing": ("work", "ironing", "review"),
    "ready": ("ready",),
    "delivered": ("delivered",),
}
PRODUCTION_STAGE = {state: stage for stage, states in PRODUCTION_STATES.items() for state in states}
ORDER_VERSION = "El pedido cambió. Abre su versión actual antes de continuar."


def folio(order_id):
    return f"NC-{order_id:06d}"


def assigned_scope(user):
    if user["role"] == "planchado":
        return ("EXISTS(SELECT 1 FROM service_units su JOIN order_items oi ON oi.id=su.item_id "
                "WHERE oi.order_id=o.id AND su.assigned_to=?)"), (user["id"],)
    return "1", ()


def search_orders(db, user, query):
    require(user, "orders.read")
    search = text(query.get("q", ""), "búsqueda", 100, required=False)
    state = query.get("state", "all")
    if state not in PRODUCTION_STATES and state not in {"all", "pending", "late", "today", "tomorrow", "overdue"}:
        raise OperativoError(400, "El filtro de pedidos no es válido.")
    next_since = utc_stamp(datetime.now(UTC) - SINCE_OVERLAP)
    scope_clause, scope_args = assigned_scope(user)
    conditions = [scope_clause]
    params = list(scope_args)
    since = query.get("since")
    if since is not None:
        # Solo lo que cambió (pedido o clienta), en cualquier estado: así el celular ve también entregas y cancelaciones.
        if not isinstance(since, str) or not STAMP.fullmatch(since) or state != "all" or search:
            raise OperativoError(400, "El filtro de cambios no es válido.")
        conditions.append("(o.updated_at>? OR c.updated_at>?)")
        params.extend((since, since))
    if search:
        match = re.fullmatch(r"(?:NC-)?(\d{1,12})", search, re.IGNORECASE)
        name = clean_name(search)
        search_terms = ["instr(c.name_normalized, ?) > 0"]
        params.append(name)
        if user["role"] != "planchado":
            search_terms.append("instr(c.phone, ?) > 0")
            params.append(search)
        if match:
            search_terms.append("o.id=?")
            params.append(int(match[1]))
        conditions.append("(" + " OR ".join(search_terms) + ")")
    if state == "pending":
        conditions.append(f"{OPEN} AND o.state<>'ready'")
    elif state in PRODUCTION_STATES:
        matching = PRODUCTION_STATES[state]
        placeholders = ",".join("?" for _ in matching)
        conditions.append(f"o.state IN ({placeholders})")
        params.extend(matching)
    elif state == "late":
        conditions.append(f"{OPEN} AND o.due_at<?")
        params.append(utc_stamp())
    elif state in ("today", "tomorrow"):
        day = local_now().date()
        if state == "tomorrow":
            day += timedelta(days=1)
        conditions.append(f"{OPEN} AND substr(o.due_local,1,10)=?")
        params.append(day.isoformat())
    elif state == "overdue":
        conditions.append(f"{OPEN} AND o.due_local<?")
        params.append(local_now().date().isoformat())
    page = query.get("page", "1")
    if not re.fullmatch(r"[0-9]{1,5}", page) or int(page) < 1:
        raise OperativoError(400, "La página no es válida.")
    found = rows(db, ORDER_LIST + " WHERE " + " AND ".join(conditions) + """
        ORDER BY CASE WHEN o.state IN ('delivered','cancelled') THEN 2 WHEN o.due_at<? THEN 0 ELSE 1 END,
          CASE WHEN o.state IN ('delivered','cancelled') THEN o.created_at END DESC, o.due_at, o.id
        LIMIT 51 OFFSET ?""", (*params, utc_stamp(), (int(page) - 1) * 50))
    return {"orders": [summarize(row) for row in found[:50]], "more": len(found) > 50, "next_since": next_since}


def ready_orders(db, actor):
    require(actor, "orders.read")
    condition, args = assigned_scope(actor)
    ready = rows(db, f"""SELECT o.id,c.name FROM orders o JOIN clients c ON c.id=o.client_id
                       WHERE o.state='ready' AND {condition} ORDER BY o.due_at,o.id""", args)
    return {"orders": [dict(order, folio=folio(order["id"])) for order in ready]}


def summarize(order):
    order["folio"] = folio(order["id"])
    order["production_stage"] = PRODUCTION_STAGE.get(order["state"])
    order["late"] = order["state"] not in ("cancelled", "delivered") and order["due_at"] < utc_stamp()
    return order


def search_clients(db, user, term):
    require(user, "clients.search")
    term = text(term, "búsqueda", 100, required=False)
    digits = re.sub(r"\D", "", term)
    if len(term) < 2 or (term[0].isdigit() and len(digits) < 3):
        return []
    return rows(db, """SELECT id,name,phone FROM clients WHERE active=1 AND
        (instr(name_normalized, ?) > 0 OR (? <> '' AND instr(phone, ?) > 0)) ORDER BY name_normalized,id LIMIT 10""",
        (clean_name(term), digits if len(digits) >= 3 else "", digits))


def active_location(db, value):
    if value is None:
        return None
    spot = one(db, "SELECT * FROM locations WHERE id=? AND active=1", (number(value, "ubicación"),))
    if not spot:
        raise OperativoError(400, "La ubicación seleccionada no está activa.")
    return spot["id"]


def get_order(db, actor, order_id):
    require(actor, "orders.read")
    clause, args = assigned_scope(actor)
    order = one(db, f"""SELECT o.*, c.name, c.phone FROM orders o JOIN clients c ON o.client_id=c.id
                    WHERE o.id=? AND {clause}""", (order_id, *args))
    if not order:
        raise OperativoError(404, "No encontré el pedido.")
    return order


def paid_total(db, order_id):
    return db.execute("SELECT COALESCE(SUM(amount_minor),0) FROM payments WHERE order_id=? AND reversed_at IS NULL",
                      (order_id,)).fetchone()[0]


def read_order(db, actor, order_id):
    order = summarize(get_order(db, actor, order_id))
    for key in ("request_key", "request_hash"):
        del order[key]
    permissions = user_access(actor)
    order["garments"] = rows(db, """SELECT g.id,g.label,g.location_id,g.delivered_at,l.label AS location,l.code
                   FROM garments g LEFT JOIN locations l ON g.location_id=l.id WHERE g.order_id=? ORDER BY g.id""", (order_id,))
    units = """SELECT u.id,u.garment_id,u.assigned_to,u.started_at,u.completed_at,
                i.description,i.notes,g.label AS garment,a.name AS worker,p.name AS completed_name
               FROM service_units u JOIN order_items i ON i.id=u.item_id
               LEFT JOIN garments g ON g.id=u.garment_id LEFT JOIN users a ON a.id=u.assigned_to
               LEFT JOIN users p ON p.id=u.completed_by WHERE i.order_id=?"""
    scoped = actor["role"] == "planchado"
    order["units"] = rows(db, units + (" AND u.assigned_to=?" if scoped else "") + " ORDER BY u.id",
                          (order_id, actor["id"]) if scoped else (order_id,))
    if permissions & {"payments.create", "sales.read", "reports.read", "tickets.issue"}:
        order["paid_minor"] = paid_total(db, order_id)
        order["balance_minor"] = order["total_minor"] - order["paid_minor"]
        order["payments"] = rows(db, """SELECT id,amount_minor,method,kind,received_at,reference,reversed_at
                             FROM payments WHERE order_id=? ORDER BY id""", (order_id,))
    else:
        del order["total_minor"]
    if "messages.send" in permissions:
        order["messages"] = [dict(row, label={"ready": "Pedido listo", "balance": "Saldo pendiente"}[row["kind"]])
                             for row in rows(db, """SELECT m.kind,m.sent_at,u.name AS actor FROM client_messages m
                                 JOIN users u ON u.id=m.actor_id WHERE m.order_id=? ORDER BY m.sent_at,m.id""",
                                             (order_id,))]
    if "orders.create" in permissions:
        # Encuesta a clientas nuevas: solo en su primer pedido y si nunca se contestó ni se declinó.
        order["survey_due"] = one(db, """SELECT 1 FROM orders o WHERE o.id=? AND o.state<>'cancelled'
            AND o.id=(SELECT MIN(f.id) FROM orders f WHERE f.client_id=o.client_id)
            AND NOT EXISTS (SELECT 1 FROM client_surveys s WHERE s.client_id=o.client_id)""", (order_id,)) is not None
    if "clients.search" not in permissions:
        del order["phone"]
    if "orders.change" in permissions or "reports.read" in permissions:
        order["movements"] = rows(db, """SELECT g.label AS garment,m.event,m.occurred_at,m.reason,u.name AS actor,
            f.label AS previous,l.label AS destination FROM movements m JOIN garments g ON g.id=m.garment_id
            JOIN users u ON u.id=m.actor_id LEFT JOIN locations f ON f.id=m.from_id
            LEFT JOIN locations l ON l.id=m.to_id WHERE g.order_id=? ORDER BY m.id DESC LIMIT 100""", (order_id,))
    return order


def resolve_client(db, actor, value, now):
    if not isinstance(value, dict):
        raise OperativoError(400, "Completa los datos del cliente.")
    if value.get("id") is not None:
        client = one(db, "SELECT id FROM clients WHERE id=? AND active=1", (number(value["id"], "cliente"),))
        if client:
            return client["id"]
        raise OperativoError(404, "El cliente seleccionado no está disponible.")
    require(actor, "clients.create")
    name = text(value.get("name"), "nombre del cliente", 120)
    normalized = clean_name(name)
    phone = clean_phone(value.get("phone"))
    if value.get("confirm_new") is not True and one(
        db, "SELECT id FROM clients WHERE active=1 AND (name_normalized=? OR phone=?) LIMIT 1", (normalized, phone)
    ):
        raise OperativoError(409, "Ya hay un cliente con ese nombre o celular. Selecciónalo o confirma que es una persona distinta.")
    client_id = db.execute("""INSERT INTO clients(name,name_normalized,phone,created_by,created_at,updated_at)
                 VALUES(?,?,?,?,?,?)""", (name, normalized, phone, actor["id"], now, now)).lastrowid
    audit(db, actor, "client", client_id, "create")
    return client_id


def payment_values(value, total, initial=False):
    if not isinstance(value, dict):
        raise OperativoError(400, "El cobro no es válido.")
    kind = value.get("kind")
    if initial and kind == "pending":
        if value.get("amount_minor", 0) != 0:
            raise OperativoError(400, "Un pago pendiente debe tener importe cero.")
        return None
    if kind not in (("advance", "complete") if initial else ("partial", "settlement")):
        raise OperativoError(400, "Selecciona un tipo de cobro válido.")
    method = value.get("method")
    if method not in ("cash", "transfer"):
        raise OperativoError(400, "Selecciona efectivo o transferencia.")
    amount = number(value.get("amount_minor"), "importe")
    if amount > total or ((kind in ("complete", "settlement")) != (amount == total)):
        raise OperativoError(422, "El importe debe corresponder al tipo de cobro y no exceder el saldo.")
    ref = text(value.get("reference", ""), "referencia", 120, required=False)
    return amount, method, kind, ref


def insert_payment(db, order_id, actor, amounts, key, digest, now):
    amount, method, kind, ref = amounts
    payment = db.execute("""INSERT INTO payments(order_id, amount_minor, method, kind, received_at,received_by,
                         reference,request_key,request_hash) VALUES(?,?,?,?,?,?,?,?,?)""",
                         (order_id, amount, method, kind, now, actor["id"], ref, key, digest)).lastrowid
    audit(db, actor, "payment", payment, "receive", {"order": order_id, "amount_minor": amount, "method": method})


def create_order(db, actor, data):
    for permission in ("orders.create", "orders.schedule", "prices.authorize"):
        require(actor, permission)
    key, digest = request_data(data)
    prior = one(db, "SELECT id,created_by,request_hash FROM orders WHERE request_key=?", (key,))
    if prior:
        if prior["created_by"] != actor["id"] or prior["request_hash"] != digest:
            raise OperativoError(409, "Ese intento ya corresponde a otro pedido.")
        return read_order(db, actor, prior["id"])
    items, garments = data.get("items"), data.get("garments")
    if not isinstance(items, list) or not 1 <= len(items) <= 50 or any(not isinstance(item, dict) for item in items):
        raise OperativoError(400, "Agrega al menos un servicio válido.")
    if not isinstance(garments, list) or not 1 <= len(garments) <= 100:
        raise OperativoError(400, "Indica entre 1 y 100 prendas.")
    garments = [text(label, "prenda", 120) for label in garments]
    lines = []
    price_details = []
    for item in items:
        catalog_id = item.get("catalog_id")
        description = text(item.get("description"), "descripción", 160)
        quantity = number(item.get("quantity"), "cantidad", maximum=100)
        price = number(item.get("unit_minor"), "precio unitario", minimum=0)
        # Resolve an exact catalog name even when a caller omits its ID.
        if catalog_id is None:
            match = one(db, "SELECT id FROM catalog WHERE name=? AND active=1", (description,))
            if match:
                catalog_id = match["id"]
        standard = None
        if catalog_id is not None:
            service = one(db, "SELECT c.id,c.name,p.unit_minor FROM catalog c LEFT JOIN catalog_prices p ON p.catalog_id=c.id WHERE c.id=? AND c.active=1", (number(catalog_id, "servicio"),))
            if not service:
                raise OperativoError(400, "El servicio del catálogo no está activo.")
            standard = service["unit_minor"]
        adjustment = "personalizado" if standard is None else "descuento" if price < standard else "recargo" if price > standard else "tarifa"
        explanation = text(item.get("price_reason", ""), "motivo del precio", 300, required=standard is not None and price != standard)
        price_details.append({"catalog_id":catalog_id,"description":description,"quantity":quantity,"base_unit_minor":standard,"final_unit_minor":price,"adjustment_minor":(price-standard)*quantity if standard is not None else None,"type":adjustment,"reason":explanation})
        lines.append((catalog_id, description, quantity, price,
                      text(item.get("notes", ""), "instrucciones del servicio", 500, required=False)))
    total = number(sum(quantity * price for _, _, quantity, price, _ in lines), "total del pedido", maximum=MAX_MONEY)
    if sum(line[2] for line in lines) > 200:
        raise OperativoError(400, "El pedido permite hasta 200 unidades de servicio.")
    reason = text(data.get("schedule_reason", ""), "motivo", 300, required=False)
    moment, local = due_date(data.get("due_local"), bool(reason))
    location_id = active_location(db, data.get("location_id"))
    if location_id is not None:
        require(actor, "locations.move")
    notes = text(data.get("notes", ""), "observaciones", 1000, required=False)
    payment = payment_values(data.get("payment"), total, initial=True)
    if payment:
        require(actor, "payments.create")
    now = utc_stamp()
    client_id = resolve_client(db, actor, data.get("client"), now)
    order_id = db.execute("""INSERT INTO orders(client_id,created_by,created_at,updated_at,due_at,due_local,total_minor,
              state,notes,request_key,request_hash) VALUES(?,?,?,?,?,?,?,'pending',?,?,?)""",
              (client_id, actor["id"], now, now, moment, local, total, notes, key, digest)).lastrowid
    garment_ids = []
    for label in garments:
        garment_id = db.execute("INSERT INTO garments(order_id,label,location_id,created_at,updated_at) VALUES(?,?,?,?,?)",
                                (order_id, label, location_id, now, now)).lastrowid
        garment_ids.append(garment_id)
        db.execute("INSERT INTO movements(garment_id,to_id,event,occurred_at,actor_id,reason) VALUES(?,?,'receive',?,?,?)",
                   (garment_id, location_id, now, actor["id"], "Recepción"))
    # Las versiones anteriores no envían el reparto y pueden completarlo en el detalle.
    mapping = data.get("garment_numbers")
    if mapping is not None:
        if (not isinstance(mapping, list) or len(mapping) != sum(line[2] for line in lines)
                or any(type(i) is not int or i < 1 or i > len(garment_ids) for i in mapping)):
            raise OperativoError(400, "Relaciona cada arreglo con una prenda de este folio.")
    match_one = len(garment_ids) == 1
    match_all = sum(line[2] for line in lines) == len(garment_ids)
    position = 0
    for catalog_id, description, quantity, price, instructions in lines:
        item_id = db.execute("""INSERT INTO order_items(order_id,catalog_id,description,quantity,unit_minor,notes,created_at)
                              VALUES(?,?,?,?,?,?,?)""", (order_id, catalog_id, description, quantity, price, instructions, now)).lastrowid
        for _ in range(quantity):
            garment_id = garment_ids[0] if match_one else garment_ids[position] if match_all else None
            if mapping is not None:
                garment_id = garment_ids[mapping[position] - 1]
            db.execute("INSERT INTO service_units(item_id,garment_id,created_at,updated_at) VALUES(?,?,?,?)",
                       (item_id, garment_id, now, now))
            position += 1
    if payment:
        insert_payment(db, order_id, actor, payment, key, digest, now)
    audit(db, actor, "order", order_id, "create", {"folio": folio(order_id), "schedule_reason": reason, "price_details": price_details})
    return read_order(db, actor, order_id)


def bump(db, order_id, state=None):
    db.execute("UPDATE orders SET version=version+1,updated_at=?,state=COALESCE(?,state) WHERE id=?",
               (utc_stamp(), state, order_id))


def check_version(order, data):
    if number(data.get("version"), "versión") != order["version"]:
        raise OperativoError(409, ORDER_VERSION)


def check_open(order):
    if order["state"] in ("delivered", "cancelled"):
        raise OperativoError(409, "El pedido ya está cerrado.")


def move_garments(db, actor, order_id, location, garment_id=None, event="move", reason=""):
    params = [order_id]
    sql = "SELECT id,location_id FROM garments WHERE order_id=? AND delivered_at IS NULL"
    if garment_id is not None:
        sql += " AND id=?"
        params.append(number(garment_id, "prenda"))
    garments = rows(db, sql, params)
    if not garments:
        raise OperativoError(404, "No hay prendas para este movimiento.")
    now = utc_stamp()
    for garment in garments:
        if event == "move" and garment["location_id"] == location:
            continue
        db.execute("UPDATE garments SET location_id=?, updated_at=?, delivered_at=? WHERE id=?",
                   (location, now, now if event == "deliver" else None, garment["id"]))
        db.execute("""INSERT INTO movements(garment_id,from_id,to_id,event,occurred_at,actor_id,reason)
                   VALUES(?,?,?,?,?,?,?)""", (garment["id"], garment["location_id"], location, event, now, actor["id"], reason))


def change_unit(db, actor, order, unit_id, data):
    unit = one(db, """SELECT u.* FROM service_units u JOIN order_items i ON u.item_id=i.id
                      WHERE i.order_id=? AND u.id=?""", (order["id"], unit_id))
    if not unit or (actor["role"] == "planchado" and unit["assigned_to"] != actor["id"]):
        raise OperativoError(404, "No encontré esa unidad de servicio.")
    now = utc_stamp()
    action = data.get("action")
    if action == "assign":
        require(actor, "services.assign")
        check_version(order, data)
        assignment = data.get("user_id")
        if assignment is not None and not one(db, "SELECT id FROM users WHERE id=? AND active=1",
                                               (number(assignment, "responsable"),)):
            raise OperativoError(400, "El usuario seleccionado no está activo.")
        garment = data.get("garment_id")
        if garment is not None and not one(db, "SELECT id FROM garments WHERE id=? AND order_id=?",
                                            (number(garment, "prenda"), order["id"])):
            raise OperativoError(400, "La prenda no pertenece al pedido.")
        db.execute("UPDATE service_units SET assigned_to=?,garment_id=?,updated_at=? WHERE id=?",
                   (assignment, garment, now, unit_id))
    elif action in ("complete", "reopen"):
        require(actor, "services.complete" if action == "complete" else "orders.change")
        complete = action == "complete"
        if complete == bool(unit["completed_at"]):
            return
        check_version(order, data)
        if complete and order["state"] in ("ready", "review"):
            raise OperativoError(409, "Devuelve el pedido a producción antes de modificar el avance.")
        db.execute("""UPDATE service_units SET started_at=COALESCE(started_at,?),completed_at=?,completed_by=?,updated_at=?
                   WHERE id=?""", (now, now if complete else None, actor["id"] if complete else None, now, unit_id))
        stage = "work" if order["state"] == "pending" or not complete else order["state"]
        bump(db, order["id"], stage)
        if stage != order["state"]:
            audit(db, actor, "order", order["id"], "status", {"previous_state": order["state"], "state": stage})
        audit(db, actor, "unit", unit_id, action, {"order": order["id"]})
        return
    else:
        raise OperativoError(400, "La operación de trabajo no es válida.")
    bump(db, order["id"])
    audit(db, actor, "unit", unit_id, action, {"order": order["id"], "assigned_to": assignment, "garment_id": garment})


def order_action(db, actor, order_id, action, data, item_id=None):
    order = get_order(db, actor, order_id)
    if action == "payment":
        require(actor, "payments.create")
        key, digest = request_data(data)
        prior = one(db, "SELECT order_id,received_by,request_hash FROM payments WHERE request_key=?", (key,))
        if prior:
            if (prior["order_id"], prior["received_by"], prior["request_hash"]) != (order_id, actor["id"], digest):
                raise OperativoError(409, "Ese intento ya corresponde a otro cobro.")
            return read_order(db, actor, order_id)
        if order["state"] == "cancelled":
            raise OperativoError(409, "El pedido fue cancelado.")
        check_version(order, data)
        insert_payment(db, order_id, actor, payment_values(data, order["total_minor"] - paid_total(db, order_id)),
                       key, digest, utc_stamp())
        bump(db, order_id)
        return read_order(db, actor, order_id)
    if action == "tickets":
        return issue_ticket(db, actor, order, data)
    if action == "delivery" and order["state"] == "delivered":
        require(actor, "deliveries.confirm")
        return read_order(db, actor, order_id)
    if action != "reverse":
        check_open(order)
    if action == "unit":
        change_unit(db, actor, order, item_id, data)
        return read_order(db, actor, order_id)
    check_version(order, data)
    details = {}
    stage = None
    if action == "schedule":
        require(actor, "orders.schedule")
        reason = text(data.get("reason"), "motivo de reprogramación", 300)
        exception = data.get("exception") is True
        if exception:
            require(actor, "prices.authorize")
        moment, local = due_date(data.get("due_local"), exception)
        db.execute("UPDATE orders SET due_at=?,due_local=? WHERE id=?", (moment, local, order_id))
        db.execute("UPDATE notices SET resolved_at=? WHERE order_id=? AND resolved_at IS NULL", (utc_stamp(), order_id))
        details = {"previous": order["due_local"], "due": local, "reason": reason}
    elif action == "move":
        require(actor, "locations.move")
        location = active_location(db, data.get("location_id"))
        if location is None:
            raise OperativoError(400, "Selecciona una ubicación física.")
        move_garments(db, actor, order_id, location, data.get("garment_id"))
        details = {"location": location, "garment_id": data.get("garment_id")}
    elif action == "status":
        require(actor, "orders.change")
        stage = data.get("state")
        if stage not in ("work", "ironing", "review", "ready"):
            raise OperativoError(400, "Selecciona un estado de trabajo válido.")
        if stage in ("review", "ready") and one(db, """SELECT u.id FROM service_units u JOIN order_items i ON i.id=u.item_id
                WHERE i.order_id=? AND u.completed_at IS NULL LIMIT 1""", (order_id,)):
            raise OperativoError(409, "Completa todos los servicios antes de la revisión.")
        if stage == "ready":
            require(actor, "locations.move")
            if order["state"] != "review":
                raise OperativoError(409, "Confirma primero la revisión de calidad.")
            if data.get("location_id") is not None:
                move_garments(db, actor, order_id, active_location(db, data["location_id"]), reason="Listo para recoger")
            elif data.get("confirm_location") is not True or one(db, """SELECT g.id FROM garments g
                  LEFT JOIN locations l ON l.id=g.location_id WHERE g.order_id=? AND (l.id IS NULL OR l.active=0)""", (order_id,)):
                raise OperativoError(422, "Confirma dónde están todas las prendas antes de marcar el pedido listo.")
    elif action == "delivery":
        require(actor, "deliveries.confirm")
        if data.get("garment_ids") is not None:
            raise OperativoError(422, "Esta versión registra la entrega de todas las prendas del folio.")
        reason = text(data.get("reason", ""), "motivo", 300, required=False)
        if order["state"] != "ready" or paid_total(db, order_id) != order["total_minor"]:
            require(actor, "deliveries.override")
            if not reason:
                raise OperativoError(422, "Falta terminar o liquidar el pedido. Registra el motivo para autorizar la entrega.")
        if not reason and one(db, """SELECT g.id FROM garments g LEFT JOIN locations l ON l.id=g.location_id
                WHERE g.order_id=? AND (l.id IS NULL OR l.active=0)""", (order_id,)):
            raise OperativoError(422, "Confirma la ubicación física de las prendas antes de registrar la salida.")
        if reason:
            require(actor, "deliveries.override")
        move_garments(db, actor, order_id, None, event="deliver", reason=reason or "Entrega confirmada")
        db.execute("INSERT INTO deliveries VALUES(?,?,?,?)", (order_id, utc_stamp(), actor["id"], reason))
        stage = "delivered"
        details = {"reason": reason}
    elif action == "cancel":
        require(actor, "orders.cancel")
        details = {"reason": text(data.get("reason"), "motivo de cancelación", 300)}
        stage = "cancelled"
    elif action == "reverse":
        require(actor, "payments.reverse")
        reason = text(data.get("reason"), "motivo de reversión", 300)
        if not db.execute("""UPDATE payments SET reversed_at=?,reversed_by=?,reverse_reason=?
                             WHERE order_id=? AND id=? AND reversed_at IS NULL""",
                           (utc_stamp(), actor["id"], reason, order_id, item_id)).rowcount:
            raise OperativoError(404, "El cobro ya no está disponible para revertir.")
        details = {"reason": reason, "payment": item_id}
    else:
        raise OperativoError(404, "No encontré esa acción.")
    bump(db, order_id, stage)
    if stage in ("ready", "delivered", "cancelled"):
        db.execute("UPDATE notices SET resolved_at=? WHERE order_id=? AND resolved_at IS NULL", (utc_stamp(), order_id))
    audit(db, actor, "order", order_id, action, {**details, "previous_state": order["state"], "state": stage or order["state"]})
    return read_order(db, actor, order_id)


def issue_ticket(db, actor, order, data):
    require(actor, "tickets.issue")
    if order["state"] == "cancelled":
        raise OperativoError(409, "El pedido fue cancelado.")
    order_id = order["id"]
    kind = data.get("kind", "order")
    if kind not in ("order", "payment"):
        raise OperativoError(400, "El tipo de ticket no es válido.")
    items = rows(db, "SELECT description,quantity,unit_minor,notes FROM order_items WHERE order_id=? ORDER BY id",
                 (order_id,))
    payments = rows(db, "SELECT amount_minor,method,received_at FROM payments WHERE order_id=? AND reversed_at IS NULL ORDER BY id", (order_id,))
    paid = sum(item["amount_minor"] for item in payments)
    snapshot = {
        "folio": folio(order_id), "name": order["name"], "phone": order["phone"], "received_at": order["created_at"],
        "due_local": order["due_local"], "total_minor": order["total_minor"], "paid_minor": paid,
        "balance_minor": order["total_minor"] - paid, "items": items, "payments": payments,
        "garments": db.execute("SELECT COUNT(*) FROM garments WHERE order_id=?", (order_id,)).fetchone()[0],
    }
    if kind == "payment" and not payments:
        raise OperativoError(422, "Registra un cobro antes de emitir su comprobante.")
    latest = one(db, "SELECT * FROM tickets WHERE order_id=? ORDER BY version DESC LIMIT 1", (order_id,))
    if latest and latest["kind"] == kind and json.loads(latest["snapshot"]) == snapshot:
        return ticket_data(latest)
    issued = utc_stamp()
    token = secrets.token_urlsafe(32)
    version = latest["version"] + 1 if latest else 1
    db.execute("INSERT INTO tickets VALUES(?,?,?,?,?,?,?)", (token, order_id, version, kind, issued, actor["id"],
                                                            json.dumps(snapshot, ensure_ascii=False)))
    audit(db, actor, "order", order_id, "ticket", {"version": version, "kind": kind})
    return {"token": token, "order_id": order_id, "version": version, "kind": kind, "issued_at": issued, **snapshot}


def ticket_data(ticket):
    return {"token": ticket["id"], "order_id": ticket["order_id"], "version": ticket["version"],
            "kind": ticket["kind"], "issued_at": ticket["issued_at"], **json.loads(ticket["snapshot"])}
