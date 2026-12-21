"""HTTP routes for the integrated NC workflow."""
import hmac
import json
import os
import re
import sqlite3
import threading
import time
from datetime import datetime, timedelta
from http.cookies import CookieError, SimpleCookie
from urllib.parse import parse_qs

from . import operativo_backup as backups
from . import operativo_control as control
from . import operativo_orders as orders
from . import operativo_cash as cash_control
from . import operativo_finance as finance
from . import operativo_messages as messages
from . import operativo_reports as reports
from . import operativo_stations as stations
from . import operativo_store as store
from . import operativo_surveys as surveys
from .operativo_demo import demo_user
from .operativo_xlsx import sales_workbook

API = "/api/operativo/"
DEMO_API = "/api/operativo-demo/"
DEMO_COOKIE = "nc_demo"
RESOURCE = re.compile(r"(orders|clients|users|locations|catalog|notifications)/([1-9][0-9]{0,11})(?:/([a-z]+)(?:/([1-9][0-9]{0,11}))?)?")
SHELL = re.compile(r"/operativo(?:/demo)?(?:/(?:ventas(?:/(?:nueva|reportes|saldos))?|pedidos(?:/[1-9][0-9]{0,11})?|escanear|entregas/[1-9][0-9]{0,11}|agenda|listos|avisos|servicios|notificaciones|perfil|admin(?:/bitacora)?|finanzas|jornada))?")
FILES = {
    "/operativo/jornada.js", "/operativo/styles.css", "/operativo/app.js", "/operativo/views.js", "/operativo/ticket.js", "/operativo/icons.js",
    "/operativo/vendor/qrcode.js", "/operativo/vendor/jsQR.js", "/operativo/manifest.webmanifest",
    "/operativo/service-worker.js", "/operativo/icon.svg",
}
_attempts = {}
_limit_lock = threading.Lock()
_dummy_hash = store.passhash("Contraseña de comprobación local")


def throttle(category, key, limit, seconds):
    now = time.monotonic()
    with _limit_lock:
        for bucket, (_, expires) in tuple(_attempts.items()):
            if expires <= now:
                del _attempts[bucket]
        bucket = category, key
        count, deadline = _attempts.get(bucket, (0, now + seconds))
        if count >= limit:
            raise store.OperativoError(429, "Espera un momento antes de volver a intentar.")
        _attempts[bucket] = (count + 1, deadline)


def require_same_origin(handler):
    allowed = getattr(handler.server, "operativo_origin", None) or "http://" + handler.headers.get("Host", "")
    if handler.headers.get("Origin") != allowed or handler.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site"):
        raise store.OperativoError(403, "Abre NC Operativo en la dirección local de la oficina.")


def read_cookie(handler, name=store.COOKIE):
    cookie = SimpleCookie()
    try:
        cookie.load(handler.headers.get("Cookie", ""))
    except CookieError:
        return None
    return cookie[name].value if name in cookie else None


def session_result(db, actor, token=None, csrf=None, clear=False, *, demo=False):
    cookie, cookie_path = (DEMO_COOKIE, DEMO_API) if demo else (store.COOKIE, "/")
    if token is not None:
        flags = f"{cookie}={token}; Path={cookie_path}; HttpOnly; SameSite=Strict; Max-Age=43200"
    elif clear:
        flags = f"{cookie}=; Path={cookie_path}; HttpOnly; SameSite=Strict; Max-Age=0"
    else:
        flags = None
    result = {"setup": not demo and not store.initialized(db), "timezone": str(store.business_zone()),
              "day": store.local_now().date().isoformat()}
    if demo:
        result["demo"] = True
    if actor:
        result.update({"user": store.public_user(actor), "csrf": csrf or actor.get("csrf")})
    return result, flags


def start_session(handler, db, endpoint, data):
    throttle(endpoint, handler.client_address[0], 15 if endpoint == "login" else 6, 60)
    if endpoint == "setup":
        if getattr(handler.server, "operativo_origin", None):
            raise store.OperativoError(403, "Crea la primera cuenta desde la oficina local de la PC.")
        if store.initialized(db):
            raise store.OperativoError(409, "La cuenta administradora ya existe.")
        username, name = store.user_fields(data)
        password = store.password_value(data, new=True)
        now = store.utc_stamp()
        user_id = db.execute("INSERT INTO users(username,name,password,role,created_at,updated_at) VALUES(?,?,?,'admin',?,?)",
                             (username, name, store.passhash(password), now, now)).lastrowid
        actor = store.one(db, "SELECT * FROM users WHERE id=?", (user_id,))
        store.audit(db, actor, "user", user_id, "setup")
    else:
        # Los usuarios se guardan en minúsculas; "Ope_NC" y "ope_nc" son la misma cuenta.
        username = store.text(data.get("username"), "usuario", 40).lower()
        password = store.password_value(data)
        actor = store.one(db, "SELECT * FROM users WHERE username=? AND active=1", (username,))
        if not store.verify_password(password, actor["password"] if actor else _dummy_hash) or not actor:
            raise store.OperativoError(401, "Usuario o contraseña incorrectos.")
    token, csrf = store.new_session(db, actor["id"])
    return session_result(db, actor, token, csrf)


def office_administrator(handler):
    """True si puede abrir la oficina, False si su usuario no tiene permiso y None si no hay sesión vigente."""
    if not store.DB_PATH.is_file():
        return True
    with store.database() as db:
        if not store.initialized(db):
            return True
        actor = store.lookup_session(db, read_cookie(handler))
        return None if not actor else "office.admin" in store.user_access(actor)


BRIDGE_EVERY = 60  # segundos entre escrituras del archivo del puente
_bridge = {}
_bridge_lock = threading.Lock()


def bridge_file():
    return store.DB_PATH.parent / "puente-celular.json"


QUEUE_HEADERS = {"pending": "X-NC-Pendientes", "review": "X-NC-Revisar"}
QUEUE_LIMIT = 10000


def _queue(value):
    if not isinstance(value, dict):
        return None
    counts = {key: value.get(key) for key in QUEUE_HEADERS}
    valid = all(type(n) is int and 0 <= n <= QUEUE_LIMIT for n in counts.values())
    return counts if valid else None


def phone_queue(handler):
    """Lo que el celular dice tener sin subir («pending») y rechazado por revisar («review»).
    None si no lo manda (versión anterior de la app) o si no son números válidos."""
    try:
        return _queue({key: int(handler.headers.get(name, "")) for key, name in QUEUE_HEADERS.items()})
    except ValueError:
        return None


def read_bridge():
    """Horas del servidor del celular: «server» (sigue encendido) y «phone» (último contacto remoto),
    y «queue», el último conteo de envíos pendientes que mandó el celular."""
    try:
        data = json.loads(bridge_file().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    result = {key: data.get(key) if isinstance(data.get(key), str) else None for key in ("server", "phone")}
    result["queue"] = _queue(data.get("queue"))
    return result


def note_bridge(kind, queue=None):
    """Solo lo llama el servidor HTTPS del celular; la oficina lee el archivo para avisar si el puente falla.
    Escribe a lo más una vez por minuto, salvo que el celular mande un conteo de pendientes distinto."""
    now = time.monotonic()
    with _bridge_lock:
        if "server" not in _bridge:
            _bridge.update(read_bridge() or {"server": None, "phone": None, "queue": None})
        changed = queue is not None and queue != _bridge.get("queue")
        if not changed and now - _bridge.get(kind + "_at", -BRIDGE_EVERY) < BRIDGE_EVERY:
            return
        _bridge[kind + "_at"] = now
        _bridge[kind] = store.utc_stamp()
        if queue is not None:
            _bridge["queue"] = queue
        target = bridge_file()
        partial = target.with_name(target.name + ".tmp")
        try:
            partial.write_text(json.dumps({key: _bridge.get(key) for key in ("server", "phone", "queue")}), encoding="utf-8")
            os.replace(partial, target)
        except OSError:
            pass  # el aviso es informativo: no detiene al servidor


def stations_summary(handler=None, *, pc=False):
    """Resumen para la oficina; sin base inicializada devuelve None (la oficina oculta esos números).

    pc=True es el comando o8b en esta PC: quien lo corre ya tiene la base en sus manos, así que ve lo
    mismo que administración. El servidor nunca lo usa: por la red siempre hace falta la sesión."""
    if not store.DB_PATH.is_file():
        return None
    with store.database() as db:
        if not store.initialized(db):
            return None
        result = stations.summary(db)
        if pc:
            actor = store.one(db, "SELECT * FROM users WHERE role='admin' AND active=1 ORDER BY id LIMIT 1")
        else:
            actor = store.lookup_session(db, read_cookie(handler)) if handler else None
        if actor:
            result["recepcion"].update(counter_extras(db, actor))
            if cash_control.is_admin(actor):
                result["admin"] = admin_summary(db, actor)
    result["bridge"] = read_bridge()  # la oficina muestra la señal del celular sobre el mapa
    return result



def office_actor_name(handler):
    """Nombre de quien tiene abierta la oficina, para anotar quién aprobó una publicación."""
    if not store.DB_PATH.is_file():
        return "Administración"
    with store.database() as db:
        if not store.initialized(db):
            return "Administración"
        actor = store.lookup_session(db, read_cookie(handler))
    return (actor or {}).get("name") or "Administración"


def marketing_signals():
    """Cifras agregadas para recomendar publicidad: servicios, canales, motivos y días. Nunca nombres."""
    if not store.DB_PATH.is_file():
        return None
    with store.database() as db:
        if not store.initialized(db):
            return None
        today = store.local_now().date()
        start = today - timedelta(days=59)
        current = finance.commercial_breakdown(db, start, today)
        before = finance.commercial_breakdown(db, start - timedelta(days=60), start - timedelta(days=1))
        names = {row["id"]: row["name"] for row in store.rows(db, "SELECT id, name FROM catalog")}
        previous = {row["catalog_id"]: row["quantity"] for row in before if row["catalog_id"] is not None}
        services = [{"name": names[row["catalog_id"]], "quantity": row["quantity"],
                     "previous": previous.get(row["catalog_id"], 0)}
                    for row in current if row["catalog_id"] in names]
        survey = surveys.channel_report(db, start, today)
        lower, upper = store.day_bounds(today - timedelta(days=55), today + timedelta(days=1))
        weekdays = [0] * 7
        zone = store.business_zone()
        for row in store.rows(db, """SELECT created_at FROM orders
                                     WHERE created_at>=? AND created_at<? AND state<>'cancelled'""", (lower, upper)):
            weekdays[datetime.fromisoformat(row["created_at"]).astimezone(zone).weekday()] += 1
    return {"services": services[:12],
            "channels": [{"channel": row["channel"], "clients": row["clients"]} for row in survey["channels"]],
            "reasons": [{"reason": row["reason"], "clients": row["clients"]} for row in survey["reasons"]],
            "weekdays": weekdays}


def mentions_client(text):
    """True si el texto trae el nombre completo de alguna clienta registrada (se revisa en la PC)."""
    if not store.DB_PATH.is_file():
        return False
    folded = " ".join(text.casefold().split())
    with store.database() as db:
        if not store.initialized(db):
            return False
        for row in store.rows(db, "SELECT name FROM clients"):
            name = " ".join(row["name"].casefold().split())
            if len(name) >= 5 and " " in name and name in folded:
                return True
    return False

def admin_summary(db, actor):
    """Administración: caja del mes contra su meta, eventos y escudos (respaldos). Solo administración."""
    today = store.local_now().date()
    start = today.replace(day=1)
    report = finance.summary(db, actor, start, today)
    budget = report["budget"] or {}
    planned = budget.get("configured", False)
    expenses_budget = budget["cash_expenses_minor"] + sum(budget["book_categories"].values()) if planned else None
    next_month = (start + timedelta(days=32)).replace(day=1)
    owing = store.one(db, f"""SELECT COUNT(DISTINCT o.client_id) AS n FROM orders o
        WHERE o.state<>'cancelled' AND ({stations.BALANCE})>0""")["n"]
    return {"month": start.isoformat()[:7], "days_left": (next_month - today).days - 1,
            "received_minor": report["received_minor"],
            "expenses_minor": report["confirmed_expenses_minor"] + report["book_expenses_minor"],
            "net_minor": report["net_recorded_minor"], "sales_minor": report["sales_minor"],
            "sales_goal_minor": budget["sales_minor"] if planned else None, "expenses_budget_minor": expenses_budget,
            "balance_minor": report["balance_minor"], "owing_clients": owing,
            "events": home_alerts(db, actor, report["budget"]), "backup": store.latest_backup(), "second_copy": backups.external_status()}


def counter_extras(db, actor):
    """Cofre del día (corte de caja) y mensajeros (avisos de WhatsApp): solo importes y conteos."""
    extra = {}
    today = store.local_now().date()
    access = store.user_access(actor)
    if cash_control.is_admin(actor) or "cash.close" in access:
        money = cash_control.totals(db, today)
        extra["chest"] = {"cash_minor": money["cash"], "transfer_minor": money["transfer"],
                          "status": cash_control.state(db, actor, today)["status"],
                          "after_reminder": cash_due(db, store.local_now())}
    if "messages.send" in access:
        found = messages.queue(db, actor)
        extra["messengers"] = {kind: len(found[kind]) for kind in ("ready", "balance", "review")}
    return extra


def route(handler, write, path, query):
    demo = path.startswith(DEMO_API)
    endpoint = path.removeprefix(DEMO_API if demo else API).rstrip("/")
    try:
        demo_path = getattr(handler.server, "demo_db_path", None) if demo else None
        if demo and demo_path is None:
            raise store.OperativoError(503, "El modo demo no está disponible.")
        args = {key: items[0] for key, items in parse_qs(query, max_num_fields=15).items()}
        if write:
            require_same_origin(handler)
            data = handler.read_payload()
        else:
            data = {}
        token = read_cookie(handler, DEMO_COOKIE if demo else store.COOKIE)
        if not write and endpoint in ("home", "notifications"):
            # Los avisos se actualizan en una escritura corta; las cifras se leen después sin apartar la base,
            # para que un cobro guardado al mismo tiempo no tenga que esperar.
            with store.database(write=True, path=demo_path) as db:
                actor = store.lookup_session(db, token)
                if actor and "notifications.read" in store.user_access(actor):
                    reports.refresh_notices(db, actor)
        with store.database(write=write, path=demo_path) as db:
            actor = store.lookup_session(db, token)
            cookie = None
            if demo and write and endpoint == "start":
                throttle("demo", handler.client_address[0], 15, 60)
                actor = demo_user(db)
                token, csrf = store.new_session(db, actor["id"])
                response, cookie = session_result(db, actor, token, csrf, demo=True)
            elif not demo and write and endpoint in ("setup", "login"):
                response, cookie = start_session(handler, db, endpoint, data)
            elif not write and endpoint == "me":
                response, cookie = session_result(db, actor, demo=demo)
            else:
                if not actor:
                    raise store.OperativoError(401, "Inicia sesión para continuar.")
                if write and not hmac.compare_digest(handler.headers.get("X-NC-CSRF", ""), actor["csrf"]):
                    raise store.OperativoError(403, "Vuelve a cargar la oficina antes de guardar.")
                if write and endpoint == "logout":
                    db.execute("DELETE FROM sessions WHERE token_hash=?", (actor["token_hash"],))
                    response, cookie = session_result(db, None, clear=True, demo=demo)
                else:
                    response = operate(db, actor, write, endpoint, data, args)
                    if not demo and getattr(handler.server, "operativo_origin", None):
                        note_bridge("phone", phone_queue(handler))
        if endpoint == "sales/period.xlsx":
            workbook = sales_workbook(response)
            prefix = "demo-" if demo else ""
            filename = f"{prefix}ventas-{response['from']}-a-{response['to']}.xlsx"
            handler.send_response(200)
            handler.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            handler.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            handler.send_header("Content-Length", str(len(workbook)))
            handler.send_header("Cache-Control", "no-store")
            handler.end_headers()
            if handler.command != "HEAD":
                handler.wfile.write(workbook)
        else:
            handler.send_json(200, response, cookie)
    except store.OperativoError as error:
        handler.send_json(error.status, {"error": str(error)})
    except sqlite3.OperationalError as error:
        handler.log_error("NC Operativo SQLite: %s", type(error).__name__)
        handler.send_json(503, {"error": "La base está ocupada o no está disponible. Intenta de nuevo."})
    except (ValueError, TypeError, UnicodeError, OverflowError) as error:
        handler.log_error("NC Operativo: %s", type(error).__name__)
        handler.send_json(400, {"error": "La solicitud no contiene datos válidos."})


def cash_due(db, now):
    preferences = control.configuration(db)
    if now.weekday() == 6 or now.date().isoformat() in preferences.get("closed", []):
        return False
    times = preferences.get("reminders", {"regular":"18:30", "saturday":"14:30"})
    return now.strftime("%H:%M") >= times["saturday" if now.weekday() == 5 else "regular"]



LATE_CASH_DAYS = 7  # El aviso de efectivo fuera del corte dura una semana.


def home_alerts(db, actor, budget=None):
    """Recordatorios de Inicio: corte pendiente, efectivo fuera de un corte y presupuesto por agotarse."""
    alerts = []
    now = store.local_now()
    admin = cash_control.is_admin(actor)
    if ((admin or "cash.close" in store.user_access(actor)) and cash_due(db, now)
            and cash_control.state(db, actor, now.date())["status"] == "new"):
        alerts.append({"kind": "cash", "text": "Falta el corte de caja de hoy."})
    if admin:
        for offset in range(LATE_CASH_DAYS):
            day = now.date() - timedelta(days=offset)
            amount = cash_control.late_cash(db, day)
            if amount:
                alerts.append({"kind": "late", "day": day.isoformat(), "amount_minor": amount,
                               "text": f"Hubo efectivo después del corte del {day:%d/%m}: no está en ese corte."})
        for line in finance.budget_alerts(db, actor, now.date(), budget):
            word = "ya pasó" if line["percent"] > 100 else "lleva el " + str(line["percent"]) + " % de"
            alerts.append({"kind": "budget", "text": f"{line['label']} {word} su presupuesto del mes.",
                           "planned_minor": line["planned_minor"], "actual_minor": line["actual_minor"]})
    return alerts


def operate(db, actor, write, endpoint, data, args):
    day = lambda: store.business_day(args.get("date", store.local_now().date().isoformat()))
    if write and endpoint == "capacity":
        return control.capacity(db, actor, data)
    if endpoint == "control":
        return control.dispatch(db, actor, write, data, args)
    if not write and endpoint == "home":
        result = reports.home(db, actor)
        if "messages.send" in store.user_access(actor):
            result["metrics"]["messages"] = messages.pending_count(db, actor)
        if cash_control.is_admin(actor):
            result["backup"] = store.latest_backup()
            result["external_backup"] = backups.external_status()
            result["bridge"] = read_bridge()
        result["alerts"] = home_alerts(db, actor)
        return result
    if write and endpoint == "settings/review":
        return messages.save_review_url(db, actor, data)
    if write and endpoint == "surveys":
        return surveys.record(db, actor, data)
    if endpoint == "messages":
        return messages.record(db, actor, data) if write else messages.queue(db, actor)
    if not write and endpoint == "config":
        return reports.configuration(db, actor, args.get("all") == "1")
    if not write and endpoint == "clients/search":
        throttle("clients", actor["id"], 60, 30)
        return orders.search_clients(db, actor, args.get("q", ""))
    if endpoint == "orders":
        return orders.create_order(db, actor, data) if write else orders.search_orders(db, actor, args)
    if not write and endpoint == "ready":
        return orders.ready_orders(db, actor)
    if not write and endpoint == "agenda":
        return reports.schedule(db, actor, args)
    if not write and endpoint == "sales":
        return reports.daily(db, actor, day())
    if write and endpoint == "finance/budget":
        return finance.save_budget(db, actor, data)
    if not write and endpoint == "finance":
        cash_control.require_admin(actor)
        end = day()
        start = store.business_day(args.get("from", end.replace(day=1).isoformat()))
        return finance.summary(db, actor, start, end)
    if not write and endpoint == "sales/balances":
        return reports.client_balances(db, actor)
    if write and endpoint == "sales/expenses":
        return reports.record_expense(db, actor, data)
    if write and endpoint == "sales/expenses/reverse":
        return reports.reverse_expense(db, actor, data)
    if not write and endpoint in ("sales/period", "sales/period.xlsx"):
        return reports.sales_period(db, actor, args)
    if not write and endpoint == "admin":
        return reports.overview(db, actor)
    if not write and endpoint == "audit":
        return reports.order_audit(db, actor, args.get("page", "1"))
    if not write and endpoint == "services":
        worker = args.get("worker")
        worker = store.number(int(worker), "responsable") if worker else None
        return reports.production(db, actor, day(), worker)
    if not write and endpoint == "notifications":
        return reports.notifications(db, actor)
    if endpoint == "cash":
        return reports.close_cash(db, actor, data) if write else cash_control.state(db, actor, day())
    if write and endpoint == "cash/configure":
        return cash_control.configure(db, actor, data)
    if write and endpoint == "cash/approve":
        return cash_control.approve(db, actor, data)
    if write and endpoint == "qr":
        store.require(actor, "orders.read")
        token = data.get("token")
        if not isinstance(token, str) or not store.TOKEN.fullmatch(token):
            raise store.OperativoError(400, "Usa un QR válido de Nancy Couture.")
        ticket = store.one(db, "SELECT order_id FROM tickets WHERE id=?", (token,))
        if not ticket:
            raise store.OperativoError(404, "No encontré ese ticket.")
        return {"id": orders.get_order(db, actor, ticket["order_id"])["id"]}
    if endpoint == "users":
        store.require(actor, "users.manage")
        if write:
            return {"id": store.save_user(db, actor, data)}
        people = store.rows(db, "SELECT id,name,username,role,active,overrides FROM users ORDER BY id")
        return {"users": people, "roles": store.ROLES,
                "permissions": {key: label for key, label in store.PERMISSIONS.items() if key not in store.UNDELEGABLE}}
    if write and endpoint in ("locations", "catalog"):
        return reports.configure(db, actor, endpoint, data)
    if write and endpoint == "preferences":
        pref = data.get("notices")
        if type(pref) is not bool:
            raise store.OperativoError(400, "La preferencia no es válida.")
        db.execute("UPDATE users SET notices=?,updated_at=? WHERE id=?", (pref, store.utc_stamp(), actor["id"]))
        return store.public_user({**actor, "notices": pref})
    if write and endpoint == "password":
        throttle("password", actor["id"], 10, 60)
        if not store.verify_password(store.password_value(data, "current"), actor["password"]):
            raise store.OperativoError(400, "La contraseña actual no coincide.")
        new_hash = store.passhash(store.password_value(data, new=True))
        db.execute("UPDATE users SET password=?,updated_at=? WHERE id=?", (new_hash, store.utc_stamp(), actor["id"]))
        db.execute("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", (actor["id"], actor["token_hash"]))
        store.audit(db, actor, "user", actor["id"], "password")
        return {"saved": True}
    match = RESOURCE.fullmatch(endpoint)
    if match:
        group, identifier, action, item_id = match.groups()
        identifier = int(identifier)
        if group == "orders":
            if not write and not action:
                return orders.read_order(db, actor, identifier)
            if write and action in ("status", "unit", "schedule", "payment", "move", "delivery", "cancel", "reverse", "tickets"):
                return orders.order_action(db, actor, identifier, action, data, int(item_id) if item_id else None)
        if group == "clients" and not action:
            return reports.edit_client(db, actor, identifier, data) if write else reports.client_account(db, actor, identifier)
        if group == "users" and write and not action:
            return {"id": store.save_user(db, actor, data, identifier)}
        if group in ("locations", "catalog") and write and not action:
            return reports.configure(db, actor, group, data, identifier)
        if group == "notifications" and write and action == "read":
            reports.read_notice(db, actor, identifier)
            return {"read": True}
    raise store.OperativoError(404, "No encontré esa sección de NC Operativo.")
