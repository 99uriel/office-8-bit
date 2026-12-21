"""Resumen de pedidos para las estaciones Operativo y Recepción de la oficina.

Solo lee y solo devuelve conteos, folios, servicios e importes: nunca nombres ni teléfonos de clientas.
"""
from datetime import date, timedelta

from .operativo_orders import OPEN, folio
from .operativo_store import local_now, rows, utc_stamp

STAGES = {"pending": "Recibido", "work": "En costura", "ironing": "Planchado", "review": "En revisión", "ready": "Listo"}
LIMIT = 5
UPCOMING_DAYS = 5

BALANCE = """o.total_minor-COALESCE((SELECT SUM(p.amount_minor) FROM payments p
    WHERE p.order_id=o.id AND p.reversed_at IS NULL),0)"""


WAITING_DAYS = 3  # Un pedido listo que pasó su entrega por 3 días o más: la clienta no ha venido.


def _waiting(order, today):
    days = (today - date.fromisoformat(order["due_local"][:10])).days
    return days if order["state"] == "ready" and days >= WAITING_DAYS else 0


def _label(order, today):
    due = order["due_local"][:10]
    if order["due_at"] < utc_stamp() and order["state"] != "ready":
        days = max((today - date.fromisoformat(due)).days, 0)
        return "Atrasado" + (f" {days} día{'s' if days != 1 else ''}" if days else " hoy")
    if _waiting(order, today):
        return f"Esperando hace {_waiting(order, today)} días"
    return STAGES.get(order["state"], "")


def _item(order, today, **extra):
    return {"id": order["id"], "balance_minor": max(order["balance"], 0), "folio": folio(order["id"]), "summary": order["summary"] or "Pedido", "state": order["state"],
            "due_local": order["due_local"], "label": _label(order, today), "late": order["due_at"] < utc_stamp()
            and order["state"] != "ready", "waiting": _waiting(order, today) > 0, **extra}


def summary(db):
    now = local_now()
    today = now.date()
    day = today.isoformat()
    base = f"""SELECT o.id,o.state,o.due_local,o.due_at,{BALANCE} AS balance,
        (SELECT group_concat(description,' · ') FROM order_items WHERE order_id=o.id) AS summary
        FROM orders o WHERE {OPEN}"""
    orders = rows(db, base + " ORDER BY o.due_at,o.id")
    in_process = [o for o in orders if o["state"] != "ready"]
    due_today = [o for o in orders if o["due_local"][:10] == day]
    late = [o for o in orders if o["due_at"] < utc_stamp() and o["state"] != "ready"]
    ready = [o for o in orders if o["state"] == "ready"]
    owed = [o for o in orders if o["balance"] > 0 and (o["state"] == "ready" or o["due_local"][:10] <= day)]
    delivered = rows(db, f"""SELECT o.id, {BALANCE} AS balance FROM orders o
                        WHERE o.state='delivered' AND {BALANCE}>0""")
    focus = {o["id"]: o for o in late + due_today if o["state"] != "ready"}.values()
    # Entregas que vienen: pedidos aún en el taller por día de entrega, de hoy a cuatro días.
    days = [(today + timedelta(days=n)).isoformat() for n in range(UPCOMING_DAYS)]
    upcoming = [{"day": d, "count": sum(o["due_local"][:10] == d for o in in_process)} for d in days]
    # Misiones del mostrador: pedidos listos. Los que vencen hoy y siguen en el taller solo se cuentan.
    attend = [_item(o, today, action="Cobrar saldo") for o in ready if o["balance"] > 0]
    attend += [_item(o, today, action="Entregar") for o in ready if o["balance"] <= 0]
    return {
        "day": day,
        "operativo": {
            "stats": {"in_process": len(in_process), "due_today": len(due_today), "late": len(late)},
            "stages": {s: sum(o["state"] == s for o in in_process) for s in ("pending", "work", "ironing", "review")},
            "items": [_item(o, today) for o in sorted(focus, key=lambda o: o["due_at"])][:LIMIT],
            "upcoming": upcoming},
        "recepcion": {
            "stats": {"ready": len(ready), "due_today": len(due_today), "owed": len(owed) + len(delivered),
                      "in_workshop_today": sum(o["state"] != "ready" for o in due_today)},
            "delivered_debt": {"count": len(delivered), "amount_minor": sum(o["balance"] for o in delivered)},
            "due_minor": sum(max(o["balance"], 0) for o in ready),
            "more": max(len(attend) - LIMIT, 0),
            "items": attend[:LIMIT]},
    }
