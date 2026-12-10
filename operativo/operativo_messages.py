"""Avisos por WhatsApp a las clientas: la app arma la lista y una persona los envía."""
from datetime import UTC, datetime, timedelta

from .operativo_orders import folio
from .operativo_store import OperativoError, audit, number, one, request_data, require, rows, utc_stamp

REMINDER_DAYS = 7  # Días entre recordatorios de saldo.
KINDS = {"ready": "Pedido listo", "balance": "Saldo pendiente"}
PENDING = """SELECT o.id,o.state,o.total_minor,c.name,c.phone,
    o.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM payments p
                            WHERE p.order_id=o.id AND p.reversed_at IS NULL),0) AS balance_minor,
    (SELECT MAX(m.sent_at) FROM client_messages m WHERE m.order_id=o.id) AS last_sent,
    EXISTS(SELECT 1 FROM client_messages m WHERE m.order_id=o.id AND m.kind='ready') AS ready_sent
    FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.state IN ('ready','delivered')"""


def money(value):
    return f"${value // 100:,}.{value % 100:02d}"


def text_for(kind, order):
    greeting = f"Hola, {order['name']}. "
    if kind == "ready":
        owed = f" Saldo por liquidar: {money(order['balance_minor'])} MXN." if order["balance_minor"] > 0 else ""
        return (greeting + f"Tu pedido {order['folio']} de Nancy Couture ya está listo para recoger.{owed} "
                "Te esperamos en el taller.")
    return (greeting + f"Te recordamos que tu pedido {order['folio']} de Nancy Couture tiene un saldo pendiente de "
            f"{money(order['balance_minor'])} MXN. Si ya lo liquidaste, por favor ignora este mensaje. ¡Gracias!")


def reminder_cutoff():
    # sent_at se guarda en UTC; el corte se calcula en UTC para comparar textos del mismo formato.
    return utc_stamp(datetime.now(UTC) - timedelta(days=REMINDER_DAYS))


def kind_due(order, cutoff):
    """Qué aviso toca a un pedido, o None si no toca ninguno."""
    if order["state"] == "ready" and not order["ready_sent"]:
        return "ready"
    if order["balance_minor"] > 0 and (order["last_sent"] is None or order["last_sent"] <= cutoff):
        return "balance"
    return None


def queue(db, actor):
    require(actor, "messages.send")
    cutoff = reminder_cutoff()
    result = {"ready": [], "balance": [], "reminder_days": REMINDER_DAYS}
    for order in rows(db, PENDING + " ORDER BY o.due_at,o.id"):
        kind = kind_due(order, cutoff)
        if kind:
            item = {key: order[key] for key in ("id", "name", "phone", "balance_minor", "last_sent")}
            item.update(folio=folio(order["id"]), kind=kind)
            item["text"] = text_for(kind, item)
            result[kind].append(item)
    return result


def pending_count(db, actor):
    found = queue(db, actor)
    return len(found["ready"]) + len(found["balance"])


def record(db, actor, data):
    """Anota que una persona envió el aviso. No lo envía: WhatsApp lo abre la persona."""
    require(actor, "messages.send")
    key, digest = request_data(data)
    prior = one(db, "SELECT id,actor_id,request_hash FROM client_messages WHERE request_key=?", (key,))
    if prior:
        if (prior["actor_id"], prior["request_hash"]) != (actor["id"], digest):
            raise OperativoError(409, "Ese intento ya corresponde a otro aviso.")
        return {"id": prior["id"]}
    kind = data.get("kind")
    if kind not in KINDS:
        raise OperativoError(400, "Indica el tipo de aviso.")
    order_id = number(data.get("order_id"), "pedido")
    order = one(db, PENDING + " AND o.id=?", (order_id,))
    cutoff = reminder_cutoff()
    if not order or kind_due(order, cutoff) != kind:
        raise OperativoError(409, "Ese aviso ya se registró o ya no corresponde. Vuelve a cargar la lista.")
    message_id = db.execute("""INSERT INTO client_messages(order_id,kind,balance_minor,sent_at,actor_id,
                               request_key,request_hash) VALUES(?,?,?,?,?,?,?)""",
                            (order_id, kind, max(order["balance_minor"], 0), utc_stamp(), actor["id"],
                             key, digest)).lastrowid
    audit(db, actor, "order", order_id, "message", {"kind": kind})
    return {"id": message_id}

