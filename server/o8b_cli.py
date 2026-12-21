"""Comando de la oficina en la PC: `python o8b.py resumen`, `llave NOMBRE` y `campana cifras | ver | proponer`.

Lo usan Uriel o un agente (Claude Code en la PC). `resumen` cuenta en pocas líneas lo que muestran
las estaciones, para que el agente conteste «¿cómo vamos?» sin leer archivos grandes. `campana`
escribe la publicidad sin pasar por el navegador. Todo lee cifras, folios y servicios (nunca nombres
ni teléfonos) y guarda con el mismo candado que la oficina. No aprueba ni publica: eso se hace en la oficina.
"""

import argparse
import getpass
import json
import os
import re
import sys
from datetime import date, timedelta

from operativo import operativo_api, operativo_messages, operativo_stations, operativo_store, operativo_surveys

from . import marketing_campaigns as campaigns
from .office_secrets import write_secret

DAYS = ("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
MONTHS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
          "octubre", "noviembre", "diciembre")
# Lo que dice el cofre del día en Recepción, según el corte de caja de hoy.
CHEST = {"new": "falta el corte", "review": "corte enviado, falta autorizarlo", "mismatch": "el corte no cuadró",
         "locked": "corte bloqueado", "approved": "corte autorizado"}
PROPOSAL_LANES = ("Proyectos Pendientes", "Cosas por Modificar")  # las mismas que «Misiones de la semana»
RULES = [
    "Sin precios, descuentos, porcentajes ni cifras de dinero.",
    "Sin teléfonos ni nombres de clientas.",
    f"Máximo {campaigns.MAX_TEXT} caracteres; mejor de 300 a 500, en uno o dos párrafos.",
    "Español de México, tono cálido y profesional; termina invitando a escribir para apartar lugar.",
    "Solo servicios que el taller hace (arreglos y ajustes de ropa); sin promesas de fechas.",
]


def now():
    return operativo_store.local_now().replace(second=0, microsecond=0)


def office():
    # Se importa aquí para que las pruebas puedan cambiar la carpeta de datos.
    import server
    return server


def pesos(minor):
    return ("-" if minor < 0 else "") + operativo_messages.money(abs(minor))


def count(n, one, many):
    return f"{n} {one if n == 1 else many}"


def proposals_due(today):
    """Propuestas abiertas que vencen en 7 días o ya vencieron: solo cuántas (los títulos pueden traer nombres)."""
    cards = office().read_state("nancy")["departments"]["Propuestas"]["cards"]
    limit = (today + timedelta(days=7)).isoformat()
    due = [card["due_date"][:10] for card in cards if card["swimlane"] in PROPOSAL_LANES and card.get("due_date")]
    return {"week": sum(day <= limit for day in due), "overdue": sum(day < today.isoformat() for day in due)}


def admin_lines(admin, today):
    month = MONTHS[int(admin["month"][5:]) - 1]
    sales_goal, expenses_goal = admin["sales_goal_minor"], admin["expenses_budget_minor"]
    goal = sales_goal - expenses_goal if sales_goal is not None and expenses_goal is not None else 0
    cash = (f"Caja del mes: {pesos(admin['net_minor'])} (cobrado {pesos(admin['received_minor'])}"
            f" − gastos {pesos(admin['expenses_minor'])}).")
    if goal > 0:
        left = goal - admin["net_minor"]
        lines = [f"Meta de {month}: {pesos(goal)} de caja (ventas {pesos(sales_goal)} − gastos presupuestados "
                 f"{pesos(expenses_goal)}).",
                 f"  {cash} " + (f"Faltan {pesos(left)} en {count(admin['days_left'], 'día', 'días')}."
                                 if left > 0 else "Meta cumplida.")]
    else:
        lines = [f"Meta de {month}: sin definir (falta el presupuesto en NC Operativo → Finanzas).", f"  {cash}"]
    lines.append(f"  Vendido del mes: {pesos(admin['sales_minor'])} · por cobrar: {pesos(admin['balance_minor'])}"
                 f" de {count(admin['owing_clients'], 'clienta', 'clientas')}.")
    lines.append("Eventos: " + ("ninguno, todo en orden." if not admin["events"] else ""))
    lines += [f"  - {event['text']}" for event in admin["events"]]
    copy = admin["second_copy"]
    backup = "de hoy" if admin["backup"] == today.isoformat() else (f"último del {admin['backup']}"
                                                                    if admin["backup"] else "todavía no hay")
    lines.append(f"Respaldo: {backup} · segunda copia: "
                 + ("sin carpeta" if copy is None else "no se encuentra la carpeta" if copy == "" else f"del {copy}") + ".")
    return lines


def station_lines(data, today):
    work, desk = data["operativo"], data["recepcion"]
    stages = ", ".join(f"{operativo_stations.STAGES[key]} {n}" for key, n in work["stages"].items() if n)
    stats = work["stats"]
    lines = [f"Taller: {stats['in_process']} en proceso" + (f" ({stages})" if stages else "")
             + f" · {stats['late']} atrasados · {stats['due_today']} para hoy."]
    lines += [f"  - {item['folio']} {item['summary']}: {item['label']}" for item in work["items"]]
    days = [("hoy" if day == today else f"{DAYS[day.weekday()]} {day.day}", entry["count"])
            for entry in work["upcoming"] for day in [date.fromisoformat(entry["day"])]]
    lines.append("Entregas que vienen: " + ", ".join(f"{label}: {n}" for label, n in days) + ".")
    stats = desk["stats"]
    lines.append(f"Mostrador: {stats['ready']} listos (saldo {pesos(desk['due_minor'])}) · "
                 f"{stats['owed']} con saldo ya por cobrar.")
    lines += [f"  - {item['folio']} {item['summary']}: {item['action']}"
              + (f" {pesos(item['balance_minor'])}" if item["balance_minor"] else "")
              + (f" ({item['label'].lower()})" if item["waiting"] else "") for item in desk["items"]]
    debt = desk.get("delivered_debt")
    if debt and debt["count"]:
        lines.append(f"Ya entregados con saldo: {debt['count']} · {pesos(debt['amount_minor'])}.")
    if desk["more"]:
        lines.append(f"  Y {desk['more']} más.")
    if "chest" in desk:
        chest = desk["chest"]
        lines.append(f"Cofre de hoy: {pesos(chest['cash_minor'])} efectivo · {pesos(chest['transfer_minor'])} "
                     f"transferencia · {CHEST.get(chest['status'], chest['status'])}.")
    if "messengers" in desk:
        sent = desk["messengers"]
        lines.append(f"WhatsApp por mandar: {sent['ready']} «ya está listo» · {sent['balance']} de saldo · "
                     f"{sent['review']} reseñas por pedir.")
    return lines


def resumen(as_json):
    """Lo de las estaciones de Nancy Couture en pocas líneas, para contestar sin leer archivos grandes."""
    today = now().date()
    data = operativo_api.stations_summary(pc=True)
    proposals = proposals_due(today)
    mission = campaigns.mission(office().read_campaigns("nancy"), today)
    if as_json:
        return {"stations": data, "proposals": proposals, "campaign": mission}
    lines = [f"Nancy Couture al {now():%d/%m/%Y %H:%M} (sin nombres ni teléfonos de clientas)."]
    if data is None:
        lines.append("NC Operativo todavía no tiene datos.")
    else:
        lines += admin_lines(data["admin"], today) if "admin" in data else []
        lines += station_lines(data, today)
    lines.append(f"Propuestas que vencen en 7 días: {proposals['week']}"
                 + (f" ({proposals['overdue']} ya vencidas)" if proposals["overdue"] else "") + ".")
    lines.append(f"Campaña de la semana: paso {mission['step']} de 3 · "
                 + ("cumplida" if mission["done"] else "pendiente") + f" · racha {mission['streak']}.")
    lines.append("LAFRA: su app todavía no existe (ver docs/lafra-necesidades.md).")
    return "\n".join(lines)


def jornada(as_json):
    """Solo conteos e importes. Nunca imprime contactos, referencias, notas ni nombres."""
    if not operativo_store.DB_PATH.is_file():
        return {"initialized": False} if as_json else "Todavía no hay registros de NC."
    with operativo_store.database() as db:
        actor = operativo_store.one(db, "SELECT * FROM users WHERE active=1 AND role='admin' ORDER BY id LIMIT 1")
        if not actor:
            raise operativo_store.OperativoError(403, "Se necesita una cuenta administradora activa.")
        data = operativo_api.control.dispatch(db, actor, False, {}, {})
    summary = {"day":data["day"], "at":data["at"], "cash":data["cash"]["status"], **data["daily"],
               "net_minor":data["net_minor"], "periods":data["periods"], "forecast":data["forecast"],
               "delivered_minor":sum(x["amount_minor"] for x in data["debts"] if x["state"]=="delivered"),
               "waiting":len(data["pickup"]), "risk":sum(t["risk"] in ("atrasado","sin cupo") for t in data["plan"]["tasks"]),
               "unknown":data["plan"]["estimate_missing"], "materials":sum(x["buy"]>0 for x in data["inventory"]),
               "deposits":sum(not x["resolved"] for x in data["deposits"]),
               "transfers":sum(bool(x["reversed"] or not x["fingerprint"]) for x in data["links"])}
    if as_json:
        return summary
    return "\n".join([
        f"Jornada {summary['day']} · {summary['at']} · {CHEST[summary['cash']]}",
        f"Contratado {pesos(summary['contracted_minor'])} · cobrado {pesos(summary['received_minor'])} · flujo {pesos(summary['net_minor'])}",
        f"Ya entregado por cobrar {pesos(summary['delivered_minor'])} · sin recoger {summary['waiting']}",
        f"Con riesgo {summary['risk']} · sin tiempo estimado {summary['unknown']} · insumos por comprar {summary['materials']}",
        f"Anticipos por resolver {summary['deposits']} · transferencias por revisar {summary['transfers']}",
    ])


def cifras(as_json):
    signals = operativo_api.marketing_signals()
    suggestion = campaigns.recommend(signals, now())
    if as_json:
        return {"signals": signals, "recommendation": suggestion, "rules": RULES}
    lines = ["Cifras de Nancy Couture, últimos 60 días (sin nombres ni teléfonos)."]
    if not signals:
        lines.append("NC Operativo todavía no tiene cifras: la sugerencia es general.")
    else:
        lines.append("Servicios (pedidos ahora / 60 días antes):")
        lines += [f"  - {item['name']}: {item['quantity']} / {item['previous']}" for item in signals["services"]] or ["  (ninguno)"]
        labels = {**operativo_surveys.CHANNELS, "declined": "Prefirió no contestar", "none": "Sin encuesta"}
        lines.append("Cómo llegaron (clientas): " + (", ".join(
            f"{labels.get(item['channel'], item['channel'])} {item['clients']}" for item in signals["channels"]) or "sin datos"))
        lines.append("Qué valoran: " + (", ".join(
            f"{campaigns.REASON_LABELS.get(item['reason'], 'Otro')} {item['clients']}" for item in signals["reasons"]) or "sin datos"))
        lines.append("Pedidos nuevos por día (8 semanas): " + ", ".join(
            f"{day} {count}" for day, count in zip(DAYS, signals["weekdays"])))
    lines.append(f"Sugerencia de la oficina: promover «{suggestion['service']}» y publicar el "
                 f"{suggestion['suggestedAt'].replace('T', ' a las ')}.")
    lines += [f"  · {item['figure']}: {item['text']}" for item in suggestion["reasons"]]
    lines.append("Reglas del texto:")
    lines += [f"  · {rule}" for rule in RULES]
    return "\n".join(lines)


def ver(as_json):
    config = office().read_campaigns("nancy")
    state = campaigns.mission(config, now().date())
    if as_json:
        return {**config, "mission": state}
    lines = [f"Misión: paso {state['step']} de 3 · racha {state['streak']} · "
             + ("cumplida esta semana" if state["done"] else "pendiente esta semana")]
    active = config["active"]
    if active:
        status = f"aprobada por {active['approvedBy']}" if active["status"] == "approved" else "por aprobar"
        lines += [f"Campaña abierta ({status}), escrita por {active['writer']}:",
                  f"  Servicio: {active['service']}", f"  Fecha sugerida: {active['suggestedAt'].replace('T', ' ')}",
                  f"  Foto: {'sí' if active['photo'] else 'no'}", "  Texto:"]
        lines += [f"    {line}" for line in active["text"].splitlines()]
    else:
        lines.append("No hay campaña abierta.")
    if config["history"]:
        last = config["history"][0]
        lines.append(f"Última enviada a Facebook: {last['publishedAt'][:16].replace('T', ' ')}"
                     + (f", programada para {last['scheduledFor'].replace('T', ' ')}" if last["scheduledFor"] else ""))
    return "\n".join(lines)


def proponer(text, service, when, as_json):
    text = campaigns.check_text(text, operativo_api.mentions_client)
    moment = now()
    suggestion = campaigns.recommend(operativo_api.marketing_signals(), moment)
    server = office()
    path = server.CAMPAIGN_FILES["nancy"]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with server.exclusive_lock(path + ".lock"):
        current = server.read_campaigns("nancy")
        updated = campaigns.propose(current, text, suggestion, moment, service=service, suggested_at=when)
        server.write_config(updated, path, campaigns.validate_campaigns)
    if as_json:
        return updated
    return ("Listo: el texto quedó en la tarjeta 1 con la etiqueta «Escrito por Claude».\n"
            "Falta que Uriel lo revise y lo apruebe en Administración → Marketing → Campaña.")


def llave(name):
    """Guarda una llave de las cuentas (Facebook, Google) sin mostrarla en pantalla ni dejarla en el historial."""
    if not re.fullmatch(r"NANCY_[A-Z0-9_]{1,60}", name):
        raise ValueError("El nombre debe ser uno de la tabla del README, por ejemplo NANCY_FACEBOOK_TOKEN_NANCY_COUTURE.")
    value = getpass.getpass(f"Pega el valor de {name} (no se verá) y pulsa Enter: ").strip()
    write_secret(name, value)
    return f"Listo: {name} quedó guardada en el Administrador de credenciales ({len(value)} caracteres)."


def read_text(args):
    if args.archivo:
        with open(args.archivo, encoding="utf-8") as source:
            return source.read()
    if args.texto == "-":
        return sys.stdin.read()
    return args.texto


def parser():
    main = argparse.ArgumentParser(prog="o8b", description="Comandos de Office 8-Bit en esta PC.")
    areas = main.add_subparsers(dest="area", required=True)
    summary = areas.add_parser("resumen", help="Meta, taller, mostrador, eventos y campaña en pocas líneas.")
    summary.add_argument("--json", action="store_true", help="Salida en JSON.")
    schedule = areas.add_parser("jornada", help="Excepciones del taller, cobranza y caja sin datos personales.")
    schedule.add_argument("--json", action="store_true", help="Salida en JSON.")
    key = areas.add_parser("llave", help="Guarda en Windows la llave de una cuenta (Facebook, Google).")
    key.add_argument("nombre", type=str.upper, help="Nombre de la tabla del README, p. ej. NANCY_FACEBOOK_TOKEN_NANCY_COUTURE.")
    campaign = areas.add_parser("campana", help="Campaña de Marketing de Nancy Couture.")
    actions = campaign.add_subparsers(dest="accion", required=True)
    for name, text in (("cifras", "Cifras agregadas y sugerencia para la publicidad."),
                       ("ver", "Paso, racha y campaña abierta.")):
        action = actions.add_parser(name, help=text)
        action.add_argument("--json", action="store_true", help="Salida en JSON.")
    propose = actions.add_parser("proponer", help="Deja un texto en la tarjeta 1 para aprobarlo en la oficina.")
    source = propose.add_mutually_exclusive_group(required=True)
    source.add_argument("--texto", help="Texto de la publicación («-» lo lee de la entrada estándar).")
    source.add_argument("--archivo", help="Archivo UTF-8 con el texto.")
    propose.add_argument("--servicio", help="Servicio que se promueve, si no es el que sugiere la oficina.")
    propose.add_argument("--cuando", help="Día y hora sugeridos, AAAA-MM-DDTHH:MM.")
    propose.add_argument("--json", action="store_true", help="Salida en JSON.")
    return main


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # la consola de Windows no siempre usa UTF-8
        sys.stderr.reconfigure(encoding="utf-8")
    args = parser().parse_args(argv)
    try:
        if args.area == "resumen":
            result = resumen(args.json)
        elif args.area == "jornada":
            result = jornada(args.json)
        elif args.area == "llave":
            result = llave(args.nombre)
        elif args.accion == "cifras":
            result = cifras(args.json)
        elif args.accion == "ver":
            result = ver(args.json)
        else:
            result = proponer(read_text(args), args.servicio, args.cuando, args.json)
    except (campaigns.CampaignError, operativo_store.OperativoError, ValueError) as error:
        print(f"No se pudo: {error}", file=sys.stderr)
        return 1
    except office().RequestError as error:
        print(f"No se pudo: {error}", file=sys.stderr)
        return 1
    except OSError as error:
        print(f"No se pudo leer o guardar: {error.strerror or error}", file=sys.stderr)
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2) if isinstance(result, dict) else result)
    return 0
