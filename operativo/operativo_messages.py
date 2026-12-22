"""Avisos por WhatsApp a las clientas: la app arma la lista y una persona los envía."""
from datetime import UTC, datetime, timedelta
from urllib.parse import urlsplit

from .operativo_orders import folio
from .operativo_store import OperativoError, audit, number, one, request_data, require, rows, utc_stamp

REMINDER_DAYS = 7  # Días entre recordatorios de saldo.
REVIEW_DAYS = 30  # Durante cuántos días después de la entrega se sugiere pedir la reseña.
KINDS = {"ready": "Pedido listo", "balance": "Saldo pendiente", "review": "Reseña en Google"}
# Enlace «Pedir reseñas» del Perfil de Empresa de Nancy Couture. Es público: Google lo da para compartirlo.
DEFAULT_REVIEW_URL = "https://g.page/r/CZTbO_M88IY5EBE/review"
REVIEW_HOSTS = {"g.page", "maps.app.goo.gl", "goo.gl", "google.com", "www.google.com", "maps.google.com",
                "search.google.com", "google.com.mx", "www.google.com.mx"}
# Una sola vez por clienta: su entrega más reciente, si nunca se le pidió reseña.
# CROSS JOIN fija el orden: primero las entregas del plazo y solo para esas se revisa el resto del historial.
REVIEWS = """SELECT o.id,c.name,c.phone,d.delivered_at FROM deliveries d CROSS JOIN orders o ON o.id=d.order_id
    CROSS JOIN clients c ON c.id=o.client_id WHERE o.state='delivered' AND d.delivered_at>=?
    AND o.id=(SELECT y.id FROM orders y JOIN deliveries z ON z.order_id=y.id WHERE y.client_id=o.client_id
              AND y.state='delivered' ORDER BY z.delivered_at DESC,y.id DESC LIMIT 1)
    AND NOT EXISTS (SELECT 1 FROM orders debt WHERE debt.client_id=o.client_id
        AND debt.state IN ('ready','delivered') AND debt.total_minor >
        COALESCE((SELECT SUM(p.amount_minor) FROM payments p WHERE p.order_id=debt.id AND p.reversed_at IS NULL),0))
    AND NOT EXISTS (SELECT 1 FROM review_requests r JOIN orders x ON x.id=r.order_id WHERE x.client_id=o.client_id)"""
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
    if kind == "review":
        return (greeting + "Gracias por confiar en Nancy Couture. Si te gustó tu arreglo, ¿nos ayudas con una reseña "
                f"en Google? Nos toma un minuto y ayuda mucho al taller: {order['url']}")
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


def review_url(db):
    """El enlace guardado en Perfil; si nadie lo ha cambiado, el del taller. Vacío significa no pedir reseñas."""
    found = one(db, "SELECT value FROM app_settings WHERE key='google_review_url'")
    return (found["value"] or None) if found else DEFAULT_REVIEW_URL


def review_cutoff():
    return utc_stamp(datetime.now(UTC) - timedelta(days=REVIEW_DAYS))


def save_review_url(db, actor, data):
    """Guarda el enlace de reseñas del perfil de Google del taller. Vacío lo quita."""
    require(actor, "settings.manage")
    value = data.get("url")
    if not isinstance(value, str) or len(value) > 300:
        raise OperativoError(400, "Pega el enlace de reseñas de Google.")
    value = value.strip()
    if value:
        parts = urlsplit(value)
        if parts.scheme != "https" or (parts.hostname or "") not in REVIEW_HOSTS or any(ch.isspace() for ch in value):
            raise OperativoError(400, "Usa el enlace https que da Google para pedir reseñas (g.page o google.com).")
    # Se guarda también vacío, para que el enlace del taller no regrese solo.
    db.execute("""INSERT INTO app_settings(key,value,updated_at,actor_id) VALUES('google_review_url',?,?,?)
                  ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at,
                  actor_id=excluded.actor_id""", (value, utc_stamp(), actor["id"]))
    audit(db, actor, "settings", 1, "review_url", {"configured": bool(value)})
    return {"review_url": value or None}


def queue(db, actor):
    require(actor, "messages.send")
    cutoff = reminder_cutoff()
    url = review_url(db)
    result = {"ready": [], "balance": [], "review": [], "reminder_days": REMINDER_DAYS,
              "review_days": REVIEW_DAYS, "review_url": url}
    if url:
        for order in rows(db, REVIEWS + " ORDER BY d.delivered_at,o.id", (review_cutoff(),)):
            item = {"id": order["id"], "name": order["name"], "phone": order["phone"], "balance_minor": 0,
                    "last_sent": None, "folio": folio(order["id"]), "kind": "review", "url": url}
            item["text"] = text_for("review", item)
            del item["url"]
            result["review"].append(item)
    # Un pedido entregado y liquidado ya no lleva ningún aviso: no hace falta traerlo.
    for order in rows(db, PENDING + " AND (o.state='ready' OR balance_minor>0) ORDER BY o.due_at,o.id"):
        kind = kind_due(order, cutoff)
        if kind:
            item = {key: order[key] for key in ("id", "name", "phone", "balance_minor", "last_sent")}
            item.update(folio=folio(order["id"]), kind=kind)
            item["text"] = text_for(kind, item)
            result[kind].append(item)
    return result


def pending_count(db, actor):
    found = queue(db, actor)
    return len(found["ready"]) + len(found["balance"]) + len(found["review"])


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
    if kind == "review":
        earlier = one(db, "SELECT order_id,actor_id,request_hash FROM review_requests WHERE request_key=?", (key,))
        if earlier:
            if (earlier["actor_id"], earlier["request_hash"]) != (actor["id"], digest):
                raise OperativoError(409, "Ese intento ya corresponde a otro aviso.")
            return {"id": earlier["order_id"]}
        if not review_url(db) or not one(db, REVIEWS + " AND o.id=?", (review_cutoff(), order_id)):
            raise OperativoError(409, "Ese aviso ya se registró o ya no corresponde. Vuelve a cargar la lista.")
        db.execute("INSERT INTO review_requests(order_id,sent_at,actor_id,request_key,request_hash) VALUES(?,?,?,?,?)",
                   (order_id, utc_stamp(), actor["id"], key, digest))
        audit(db, actor, "order", order_id, "message", {"kind": kind})
        return {"id": order_id}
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

