"""Campaña de Marketing en tres pasos: recomendación, aprobación y publicación en Facebook.

El módulo no lee archivos ni llama a internet: recibe las cifras agregadas de NC Operativo, quien
redacta (Ollama o la plantilla) y quien publica, para que las pruebas usen versiones inventadas.
"""

import re
import secrets
from datetime import datetime, timedelta


MAX_SAFE = 2**53 - 1
MAX_TEXT = 1500
MAX_WRITER_TEXT = 700
HISTORY_LIMIT = 30
PUBLISH_HOUR = "19:00"
MIN_SCHEDULE = timedelta(minutes=10)
MAX_SCHEDULE = timedelta(days=30)

CAMPAIGN_ID = re.compile(r"c-[0-9a-f]{12}")
LOCAL_MINUTE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}")
PHOTO_NAME = re.compile(r"[0-9a-f]{64}\.(?:jpg|png)")
POST_ID = re.compile(r"[0-9]{1,40}(?:_[0-9]{1,40})?")
CONTROL = re.compile(r"[\x00-\x09\x0b-\x1f\x7f]")
# Precios, descuentos y cifras de dinero: la publicación no los promete (los decide el taller).
MONEY = re.compile(r"\$|%|\bgratis\b|descuento|rebaja|\bpesos\b|\bmxn\b|\b\d+\s*x\s*\d+\b", re.IGNORECASE)

WEEKDAYS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
REASON_LABELS = {"proximity": "Cercanía", "price": "Precio", "quality": "Calidad", "speed": "Rapidez"}
STATUSES = ("draft", "approved")
WRITERS = ("ollama", "plantilla", "claude")
DEFAULT_SERVICE = "Arreglos y ajustes de ropa"
CLOSING = "Trae tu prenda esta semana y te decimos cuándo queda lista. Escríbenos para apartar tu lugar."
TEMPLATES = {
    "quality": "{service}, con acabado de taller. En Nancy Couture cuidamos cada puntada para que tu prenda quede "
               "como la imaginas.",
    "speed": "¿Lo necesitas pronto? {service} en Nancy Couture, con el cuidado de siempre.",
    "proximity": "Tu taller de costura de confianza, cerca de ti. {service} con el cuidado de Nancy Couture.",
    "price": "{service} con trabajo bien hecho y un trato justo. En Nancy Couture cuidamos cada detalle de tu prenda.",
}
ANGLE_WORDS = {"quality": "la calidad del acabado", "speed": "la rapidez", "proximity": "la cercanía",
               "price": "el trato justo"}


class CampaignError(ValueError):
    """Un error que la oficina puede mostrar tal cual, con su código HTTP."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def empty_campaigns():
    return {"revision": 0, "active": None, "history": []}


# --- Validación del archivo -------------------------------------------------------------------

def _is_text(value, limit):
    return isinstance(value, str) and 0 < len(value) <= limit


def _is_stamp(value):
    if not _is_text(value, 40):
        return False
    try:
        datetime.fromisoformat(value)
    except ValueError:
        return False
    return True


def _is_local_minute(value):
    if not isinstance(value, str) or not LOCAL_MINUTE.fullmatch(value):
        return False
    try:
        datetime.fromisoformat(value)
    except ValueError:
        return False
    return True


def _valid_reasons(reasons):
    return isinstance(reasons, list) and len(reasons) <= 6 and all(
        isinstance(item, dict) and item.keys() == {"figure", "text"}
        and _is_text(item["figure"], 24) and _is_text(item["text"], 200) for item in reasons)


ACTIVE_FIELDS = {"id", "createdAt", "status", "service", "reasons", "suggestedAt", "writer", "text", "photo",
                 "approvedBy", "approvedAt"}
HISTORY_FIELDS = {"id", "text", "postId", "publishedAt", "scheduledFor", "approvedBy", "photo"}


def validate_active(active):
    if active is None:
        return
    if (
        not isinstance(active, dict) or active.keys() != ACTIVE_FIELDS
        or not isinstance(active["id"], str) or not CAMPAIGN_ID.fullmatch(active["id"])
        or not _is_stamp(active["createdAt"])
        or active["status"] not in STATUSES
        or not _is_text(active["service"], 120)
        or not _valid_reasons(active["reasons"])
        or not _is_local_minute(active["suggestedAt"])
        or active["writer"] not in WRITERS
        or not _is_text(active["text"], MAX_TEXT)
        or not (active["photo"] is None or (isinstance(active["photo"], str) and PHOTO_NAME.fullmatch(active["photo"])))
    ):
        raise ValueError("La campaña activa no es válida.")
    approved = active["status"] == "approved"
    if approved != _is_text(active["approvedBy"], 80) or approved != _is_stamp(active["approvedAt"]):
        raise ValueError("La aprobación de la campaña no es válida.")
    if not approved and (active["approvedBy"] is not None or active["approvedAt"] is not None):
        raise ValueError("La aprobación de la campaña no es válida.")


def validate_history(entry):
    if (
        not isinstance(entry, dict) or entry.keys() != HISTORY_FIELDS
        or not isinstance(entry["id"], str) or not CAMPAIGN_ID.fullmatch(entry["id"])
        or not _is_text(entry["text"], MAX_TEXT)
        or not isinstance(entry["postId"], str) or not POST_ID.fullmatch(entry["postId"])
        or not _is_stamp(entry["publishedAt"])
        or not (entry["scheduledFor"] is None or _is_local_minute(entry["scheduledFor"]))
        or not _is_text(entry["approvedBy"], 80)
        or type(entry["photo"]) is not bool
    ):
        raise ValueError("El historial de campañas no es válido.")


def validate_campaigns(config):
    if (
        not isinstance(config, dict) or config.keys() != {"revision", "active", "history"}
        or type(config["revision"]) is not int or not 0 <= config["revision"] <= MAX_SAFE
        or not isinstance(config["history"], list) or len(config["history"]) > HISTORY_LIMIT
    ):
        raise ValueError("El archivo de campañas de Marketing no es válido.")
    validate_active(config["active"])
    for entry in config["history"]:
        validate_history(entry)


# --- Textos --------------------------------------------------------------------------------------

def clean_text(value):
    """Ordena el texto de una publicación; devuelve "" si no hay nada que publicar."""
    if not isinstance(value, str):
        return ""
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    text = CONTROL.sub("", text).strip().strip('"“”«»').strip()
    text = re.sub(r"[ \t]+\n", "\n", text)
    return re.sub(r"\n{3,}", "\n\n", text)


def validate_text(value):
    text = clean_text(value)
    if not text:
        raise CampaignError(400, "Escribe la descripción de la publicación.")
    if len(text) > MAX_TEXT:
        raise CampaignError(400, f"La descripción debe tener como máximo {MAX_TEXT} caracteres.")
    return text


def mentions_money(text):
    return bool(MONEY.search(text))


def mentions_phone(text):
    return bool(re.search(r"(?:\d[\s.-]?){7,}", text))


# --- Recomendación -------------------------------------------------------------------------------

def _service_reason(services):
    named = [item for item in services if _is_text(item.get("name"), 120) and item.get("quantity", 0) > 0]
    growing = [item for item in named if item["quantity"] >= 2 and item["quantity"] > item.get("previous", 0)]
    if growing:
        best = max(growing, key=lambda item: (item["quantity"] - item["previous"], item["quantity"]))
        previous = best["previous"]
        figure = f"+{round((best['quantity'] - previous) * 100 / previous)}\u00a0%" if previous else "Nuevo"
        text = (f"Es el servicio que más creció ({best['quantity']} contra {previous} pedidos)." if previous
                else f"Pasó de 0 a {best['quantity']} pedidos: es el que más creció.")
        return best["name"], {"figure": figure, "text": text}
    if named:
        best = max(named, key=lambda item: item["quantity"])
        return best["name"], {"figure": str(best["quantity"]),
                              "text": "pedidos: es el servicio más pedido de los últimos 60 días."}
    return DEFAULT_SERVICE, {"figure": "Taller",
                             "text": "Todavía hay pocas ventas registradas: se recomienda presentar el taller."}


def _channel_reason(channels):
    answered = [item for item in channels if item.get("channel") not in ("declined", "none")]
    total = sum(item.get("clients", 0) for item in answered)
    if not total:
        return None
    facebook = sum(item.get("clients", 0) for item in answered if item.get("channel") == "facebook")
    return {"figure": f"{round(facebook * 10 / total)} de 10",
            "text": "clientas que contestaron la encuesta llegaron por Facebook."}


def _angle(reasons):
    for item in reasons:
        if item.get("reason") in REASON_LABELS and item.get("clients", 0) > 0:
            return item["reason"], {"figure": REASON_LABELS[item["reason"]],
                                    "text": "es lo que más dicen que las hizo elegirlas."}
    return "quality", None


def _publish_day(weekdays, now):
    """Día sugerido: la víspera del día (lunes a sábado) con menos pedidos nuevos, a las 7 p. m."""
    reason = None
    target = (now.weekday() + 1) % 7
    if isinstance(weekdays, list) and len(weekdays) == 7 and sum(weekdays[:6]) > 0:
        quiet = min(range(6), key=lambda day: weekdays[day])
        target = (quiet - 1) % 7
        reason = {"figure": WEEKDAYS[quiet].capitalize(),
                  "text": f"es el día con menos pedidos nuevos: publicar el {WEEKDAYS[target]} en la noche."}
    days = (target - now.weekday()) % 7
    if days == 0 and now.hour >= 18:
        days = 7
    day = now.date() + timedelta(days=days)
    return f"{day.isoformat()}T{PUBLISH_HOUR}", reason


def recommend(signals, now):
    """Qué promover y por qué, solo con cifras agregadas (sin nombres de clientas)."""
    signals = signals or {}
    service, service_reason = _service_reason(signals.get("services") or [])
    angle, angle_reason = _angle(signals.get("reasons") or [])
    suggested, day_reason = _publish_day(signals.get("weekdays"), now)
    reasons = [service_reason, _channel_reason(signals.get("channels") or []), angle_reason, day_reason]
    if not signals:
        reasons.append({"figure": "Sin datos", "text": "NC Operativo no tiene cifras todavía: es una sugerencia general."})
    return {"service": service, "angle": angle, "reasons": [item for item in reasons if item], "suggestedAt": suggested}


def template_text(recommendation):
    service = recommendation["service"]
    opening = TEMPLATES.get(recommendation["angle"], TEMPLATES["quality"]).format(service=service[:1].upper() + service[1:])
    return f"{opening}\n\n{CLOSING}"


def writer_prompt(recommendation):
    return (
        "Escribe la descripción de una publicación de Facebook para Nancy Couture, un taller de arreglos y ajustes "
        "de ropa en México.\n"
        f"Servicio a promover: {recommendation['service']}.\n"
        f"Lo que más valoran las clientas: {ANGLE_WORDS.get(recommendation['angle'], ANGLE_WORDS['quality'])}.\n"
        "Reglas: español de México, tono cálido y profesional, máximo 450 caracteres, uno o dos párrafos. "
        "Termina invitando a escribir para apartar su lugar. No menciones precios, descuentos, promociones, "
        "cifras, fechas ni nombres de personas. No inventes servicios. Sin hashtags ni emojis. "
        "Responde solo con el texto de la publicación."
    )


def write_text(recommendation, writer):
    """Ollama redacta si está disponible; si falla o rompe las reglas, se usa la plantilla."""
    if writer:
        try:
            draft = clean_text(writer(writer_prompt(recommendation)))
        except Exception:  # Ollama es opcional: cualquier falla deja la plantilla
            draft = ""
        if draft and len(draft) <= MAX_WRITER_TEXT and not mentions_money(draft) and not mentions_phone(draft):
            return draft, "ollama"
    return template_text(recommendation), "plantilla"


# --- Misión de la semana -------------------------------------------------------------------------

def _week(day):
    return day.isocalendar()[:2]


def history_day(entry):
    # Cuenta la semana en que se mandó a Facebook, aunque se haya programado para después.
    return datetime.fromisoformat(entry["publishedAt"]).date()


def mission(config, today):
    """Racha de semanas seguidas con una campaña mandada a Facebook y en qué paso va la de esta semana."""
    weeks = {_week(history_day(entry)) for entry in config["history"]}
    done = _week(today) in weeks
    cursor = today if done else today - timedelta(days=7)
    streak = 0
    while _week(cursor) in weeks:
        streak += 1
        cursor -= timedelta(days=7)
    active = config["active"]
    step = 1 if active is None else 2 if active["status"] == "draft" else 3
    return {"done": done, "streak": streak, "step": step}


# --- Acciones ------------------------------------------------------------------------------------

def _require(active, status, message):
    if active is None or active["status"] != status:
        raise CampaignError(409, message)


def check_text(text, mentions_client=lambda text: False):
    """Las mismas reglas que la aprobación, para avisar antes de dejar un texto en la tarjeta 1."""
    text = validate_text(text)
    if mentions_money(text):
        raise CampaignError(400, "El texto trae precios, descuentos, porcentajes o cifras de dinero: quítalos.")
    if mentions_phone(text) or mentions_client(text):
        raise CampaignError(400, "El texto menciona un teléfono o el nombre de una clienta: quítalo.")
    return text


def propose(current, text, recommendation, now, *, writer="claude", service=None, suggested_at=None):
    """Deja un texto ya revisado en la tarjeta 1: crea la campaña o cambia el borrador abierto."""
    active = current["active"]
    if active is not None and active["status"] == "approved":
        raise CampaignError(409, "Ya hay una publicación aprobada: publícala o pide cambios en la oficina antes.")
    if service is not None and not _is_text(service.strip(), 120):
        raise CampaignError(400, "El servicio debe tener entre 1 y 120 caracteres.")
    if suggested_at is not None and not _is_local_minute(suggested_at):
        raise CampaignError(400, "La fecha sugerida debe ir como AAAA-MM-DDTHH:MM.")
    updated = dict(active) if active else new_campaign(current, recommendation, text, writer, now)
    updated.update(text=text, writer=writer)
    if service is not None:
        updated["service"] = service.strip()
    if suggested_at is not None:
        updated["suggestedAt"] = suggested_at
    result = {"revision": current["revision"] + 1, "active": updated, "history": current["history"]}
    validate_campaigns(result)
    return result


def new_campaign(current, recommendation, text, writer, now):
    active = current["active"]
    if active is not None and active["status"] == "approved":
        raise CampaignError(409, "Ya hay una publicación aprobada: publícala o pide cambios antes de otra idea.")
    return {
        "id": "c-" + secrets.token_hex(6),
        "createdAt": now.isoformat(timespec="seconds"),
        "status": "draft",
        "service": recommendation["service"],
        "reasons": recommendation["reasons"],
        "suggestedAt": recommendation["suggestedAt"],
        "writer": writer,
        "text": text,
        "photo": active["photo"] if active else None,  # «Otra idea» conserva la foto elegida
        "approvedBy": None,
        "approvedAt": None,
    }


def schedule_time(when, now):
    """None para publicar ahora; si no, la hora local convertida a segundos Unix (lo pide Facebook)."""
    if when == "now":
        return None, None
    if not _is_local_minute(when):
        raise CampaignError(400, "Elige un día y una hora válidos.")
    moment = datetime.fromisoformat(when).replace(tzinfo=now.tzinfo)
    if moment - now < MIN_SCHEDULE:
        raise CampaignError(400, "Programa la publicación al menos 10 minutos después de ahora, o publícala ya.")
    if moment - now > MAX_SCHEDULE:
        raise CampaignError(400, "Facebook solo programa publicaciones hasta 30 días adelante.")
    return when, int(moment.timestamp())


def apply_action(current, payload, *, now, actor, mentions_client=lambda text: False, publisher=None):
    """Aplica una acción de la tarjeta y devuelve el archivo nuevo. «recommend» y «photo» se arman fuera."""
    action = payload.get("action")
    updated = {"revision": current["revision"] + 1, "active": current["active"], "history": current["history"]}
    active = dict(current["active"]) if current["active"] else None

    if action == "edit":
        _require(active, "draft", "Solo se edita el texto antes de aprobarlo.")
        active["text"] = validate_text(payload.get("text"))
    elif action == "approve":
        _require(active, "draft", "No hay una publicación por aprobar.")
        if payload.get("read") is not True:
            raise CampaignError(400, "Marca que leíste el texto completo antes de aprobar.")
        if active["photo"] and payload.get("photoOk") is not True:
            raise CampaignError(400, "Confirma que la foto es del taller antes de aprobar.")
        if mentions_money(active["text"]):
            raise CampaignError(400, "Quita precios, descuentos o cifras de dinero del texto antes de aprobar.")
        if mentions_phone(active["text"]) or mentions_client(active["text"]):
            raise CampaignError(400, "El texto menciona a una clienta o un teléfono: quítalo antes de aprobar.")
        active.update(status="approved", approvedBy=actor, approvedAt=now.isoformat(timespec="seconds"))
    elif action == "reopen":
        _require(active, "approved", "La publicación no está aprobada.")
        active.update(status="draft", approvedBy=None, approvedAt=None)
    elif action == "discard":
        if active is None:
            raise CampaignError(409, "No hay una campaña abierta.")
        active = None
    elif action == "publish":
        _require(active, "approved", "Aprueba la publicación antes de mandarla a Facebook.")
        scheduled_for, unix = schedule_time(payload.get("when"), now)
        post_id = publisher(active["text"], active["photo"], unix)
        if not isinstance(post_id, str) or not POST_ID.fullmatch(post_id):
            raise CampaignError(502, "Facebook devolvió una respuesta inesperada. Revisa la página antes de reintentar.")
        entry = {"id": active["id"], "text": active["text"], "postId": post_id,
                 "publishedAt": now.isoformat(timespec="seconds"), "scheduledFor": scheduled_for,
                 "approvedBy": active["approvedBy"], "photo": bool(active["photo"])}
        updated["history"] = [entry, *current["history"]][:HISTORY_LIMIT]
        active = None
    else:
        raise CampaignError(400, "Acción de campaña desconocida.")

    if not 0 <= updated["revision"] <= MAX_SAFE:
        raise CampaignError(400, "La revisión de la campaña excede el rango admitido.")
    updated["active"] = active
    validate_campaigns(updated)
    return updated
