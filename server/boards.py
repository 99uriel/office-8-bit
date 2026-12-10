import re
from datetime import date

from .config_store import RequestError


PROJECT_NAMES = {"nancy": "Nancy Couture", "lafra": "LAFRA"}
DEPARTMENTS = {"Ventas", "Marketing", "Propuestas"}
SWIMLANES = [
    "Infraestructura Actual",
    "Proyectos Pendientes",
    "Cosas por Modificar",
    "Cosas por Añadir",
]
PLANNING_FIELDS = {"assignee", "due_date", "priority"}
CARD_FIELDS = {"title", "swimlane"} | PLANNING_FIELDS
CONTACT_FIELDS = {"phone": ("teléfono", 64), "email": ("correo electrónico", 254), "notes": ("notas", 1000)}
CONTACT_EMAIL = re.compile(r"[^@\s,<>]+@[^@\s.,<>]+(?:\.[^@\s.,<>]+)+")
PALETTE = {
    "primary_background": "#F7F3EB",
    "secondary_background": "#EAE0CE",
    "text_and_accents": "#392B24",
    "highlights": "#C5AC81",
}
AGENTS = {"Codex", "Gemini", "Claude"}


def nonempty_text(value):
    return isinstance(value, str) and bool(value.strip())


def validate_state(state, business="nancy"):
    project = PROJECT_NAMES[business]
    if not isinstance(state, dict) or state.get("project") != project:
        raise ValueError(f"El estado debe corresponder a {project}.")
    theme = state.get("theme")
    if not isinstance(theme, dict) or theme.get("palette") != PALETTE:
        raise ValueError("El estado debe conservar la paleta Couture Luxury.")
    agents = state.get("agent_orquestation")
    if not isinstance(agents, dict) or not all(nonempty_text(agents.get(name)) for name in AGENTS):
        raise ValueError("El estado debe conservar los roles de Codex, Gemini y Claude.")
    if state.get("swimlanes") != SWIMLANES:
        raise ValueError("El estado debe conservar los cuatro carriles en su orden.")

    departments = state.get("departments")
    if not isinstance(departments, dict) or set(departments) != DEPARTMENTS:
        raise ValueError("El estado debe conservar Ventas, Marketing y Propuestas.")

    seen_ids = set()
    for name, department in departments.items():
        if not isinstance(department, dict) or not isinstance(department.get("cards"), list):
            raise ValueError(f"Las tarjetas de {name} deben estar en una lista.")
        for card in department["cards"]:
            if not isinstance(card, dict):
                raise ValueError(f"Cada tarjeta de {name} debe ser un objeto.")
            card_id = card.get("id")
            if not nonempty_text(card_id) or card_id in seen_ids:
                raise ValueError(f"ID inválido o duplicado en {name}.")
            if not nonempty_text(card.get("title")) or card.get("swimlane") not in SWIMLANES:
                raise ValueError(f"Título o carril inválido en la tarjeta {card_id}.")
            validate_planning(card)
            if business == "lafra" and name == "Ventas":
                validate_contact(card)
            seen_ids.add(card_id)


def validate_planning(card):
    assignee = card.get("assignee", "")
    if not isinstance(assignee, str) or len(assignee) > 80 or any(ch in assignee for ch in "\r\n\x00"):
        raise ValueError("El responsable debe escribirse en una línea de hasta 80 caracteres.")
    if card.get("priority", "normal") not in ("normal", "urgent"):
        raise ValueError("Selecciona una prioridad válida.")
    due_date = card.get("due_date", "")
    if due_date != "":
        try:
            if date.fromisoformat(due_date).isoformat() == due_date:
                return
        except (TypeError, ValueError):
            pass
        raise ValueError("Escribe una fecha límite válida.")


def validate_contact(card):
    for field, (label, limit) in CONTACT_FIELDS.items():
        if field in card and (not isinstance(card[field], str) or len(card[field]) > limit):
            raise ValueError(f"El campo «{label}» debe contener texto de hasta {limit} caracteres.")
    if card.get("email") and not CONTACT_EMAIL.fullmatch(card["email"]):
        raise ValueError("Escribe un correo electrónico válido.")


def apply_mutation(state, payload, business="nancy"):
    action = payload.get("action")
    department = payload.get("department")
    card_id = payload.get("id")
    if action not in ("create", "update", "delete"):
        raise RequestError(400, "Acción no soportada.")
    if not isinstance(department, str) or department not in DEPARTMENTS:
        raise RequestError(400, "Departamento inválido.")
    if not nonempty_text(card_id):
        raise RequestError(400, "ID de tarjeta inválido.")

    allowed_fields = CARD_FIELDS
    if business == "lafra" and department == "Ventas":
        allowed_fields = CARD_FIELDS | CONTACT_FIELDS.keys()
    contact_fields = CONTACT_FIELDS.keys() & payload.keys()
    if contact_fields - allowed_fields:
        raise RequestError(400, "Los datos de contacto pertenecen al CRM de LAFRA.")

    cards = state["departments"][department]["cards"]
    if action == "create":
        cards.append({
            "id": card_id,
            "title": payload.get("title"),
            "swimlane": payload.get("swimlane"),
            **{field: payload[field] for field in (PLANNING_FIELDS | contact_fields) if field in payload},
        })
        return

    target = next((card for card in cards if card["id"] == card_id), None)
    if target is None:
        raise RequestError(404, "Tarjeta no encontrada.")

    expected = payload.get("expected", {})
    if not isinstance(expected, dict) or expected.keys() - allowed_fields:
        raise RequestError(400, "Los campos de comparación de la tarjeta son inválidos.")
    if any(target.get(key) != value for key, value in expected.items()):
        raise RequestError(409, "La tarjeta cambió desde la última consulta. Revisa su estado actual.")

    if action == "delete":
        cards.remove(target)
    else:
        target.update({key: payload[key] for key in allowed_fields if key in payload})
