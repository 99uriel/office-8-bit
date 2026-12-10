"""Encuesta breve a clientas nuevas: de dónde llegan y por qué nos eligen.

Se ofrece una sola vez, en el primer pedido de la clienta. Se puede declinar.
"""
from datetime import timedelta

from . import operativo_store as store

CHANNELS = {"facebook": "Facebook", "instagram": "Instagram", "google": "Google o Maps",
            "referral": "Recomendación", "walk_in": "Pasaba por aquí", "other": "Otro"}
REASONS = {"proximity": "Cercanía", "price": "Precio", "quality": "Calidad", "speed": "Rapidez", "other": "Otro"}
QUESTIONS = {"channel": "¿Cómo nos conociste?", "reason": "¿Qué te hizo elegirnos?",
             "promotions": "¿Te gustaría recibir promociones por WhatsApp?"}

FIRST_ORDER = """SELECT o.client_id FROM orders o WHERE o.id=? AND o.state<>'cancelled'
    AND o.id=(SELECT MIN(f.id) FROM orders f WHERE f.client_id=o.client_id)
    AND NOT EXISTS (SELECT 1 FROM client_surveys s WHERE s.client_id=o.client_id)"""


def due(db, order_id):
    """La encuesta toca si es el primer pedido de la clienta y nunca se contestó ni se declinó."""
    return store.one(db, FIRST_ORDER, (order_id,)) is not None


def record(db, actor, data):
    store.require(actor, "orders.create")
    key, digest = store.request_data(data)
    existing = store.one(db, "SELECT client_id,request_hash FROM client_surveys WHERE request_key=?", (key,))
    if existing:
        if existing["request_hash"] != digest:
            raise store.OperativoError(409, "La operación ya existe con otros datos.")
        return {"client_id": existing["client_id"]}
    order_id = store.number(data.get("order_id"), "pedido")
    found = store.one(db, FIRST_ORDER, (order_id,))
    if not found:
        raise store.OperativoError(409, "La encuesta ya se contestó o este no es el primer pedido de la clienta.")
    status = data.get("status")
    if status == "declined":
        values = (None, None, None)
    elif status == "answered":
        channel, reason, promotions = data.get("channel"), data.get("reason"), data.get("promotions")
        if channel not in CHANNELS or reason not in REASONS or promotions not in (True, False):
            raise store.OperativoError(400, "Contesta las tres preguntas o elige «Prefiere no contestar».")
        values = (channel, reason, int(promotions))
    else:
        raise store.OperativoError(400, "Indica si la clienta contestó la encuesta.")
    db.execute("""INSERT INTO client_surveys(client_id,order_id,status,channel,reason,promotions,actor_id,created_at,
                  request_key,request_hash) VALUES(?,?,?,?,?,?,?,?,?,?)""",
               (found["client_id"], order_id, status, *values, actor["id"], store.utc_stamp(), key, digest))
    store.audit(db, actor, "client", found["client_id"], "survey", {"status": status})
    return {"client_id": found["client_id"], "status": status}


def channel_report(db, start, end):
    """Pedidos del periodo agrupados por el canal que contestó la clienta en su primera visita."""
    lower, upper = store.day_bounds(start, end + timedelta(days=1))
    found = store.rows(db, """SELECT COALESCE(s.channel, CASE WHEN s.status='declined' THEN 'declined' ELSE 'none' END) AS channel,
        COUNT(DISTINCT o.client_id) AS clients, COUNT(*) AS orders, SUM(o.total_minor) AS sales_minor
        FROM orders o LEFT JOIN client_surveys s ON s.client_id=o.client_id
        WHERE o.created_at>=? AND o.created_at<? AND o.state<>'cancelled'
        GROUP BY 1 ORDER BY sales_minor DESC, channel""", (lower, upper))
    labels = {**CHANNELS, "declined": "Prefirió no contestar", "none": "Sin encuesta"}
    reasons = store.rows(db, """SELECT reason, COUNT(*) AS clients FROM client_surveys
        WHERE status='answered' AND created_at>=? AND created_at<? GROUP BY reason ORDER BY clients DESC, reason""",
                         (lower, upper))
    promotions = store.one(db, """SELECT COUNT(*) AS n FROM client_surveys WHERE promotions=1
        AND created_at>=? AND created_at<?""", (lower, upper))["n"]
    return {"channels": [dict(row, label=labels[row["channel"]]) for row in found],
            "reasons": [dict(row, label=REASONS[row["reason"]]) for row in reasons],
            "promotions_yes": promotions}
