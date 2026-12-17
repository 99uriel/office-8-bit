"""Comando de la oficina en la PC: `python o8b.py campana cifras | ver | proponer`.

Lo usan Uriel o un agente (Claude Code en la PC) para escribir la publicidad sin pasar por el
navegador. Lee las mismas cifras agregadas que la tarjeta 1 (nunca nombres ni teléfonos) y guarda
con el mismo candado que la oficina. No aprueba ni publica: eso se hace en la oficina.
"""

import argparse
import json
import os
import sys

from operativo import operativo_api, operativo_store, operativo_surveys

from . import marketing_campaigns as campaigns

DAYS = ("lun", "mar", "mié", "jue", "vie", "sáb", "dom")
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
        if args.accion == "cifras":
            result = cifras(args.json)
        elif args.accion == "ver":
            result = ver(args.json)
        else:
            result = proponer(read_text(args), args.servicio, args.cuando, args.json)
    except (campaigns.CampaignError, operativo_store.OperativoError) as error:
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
