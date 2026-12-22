"""Persistence and permissions shared by NC Admin and NC Operativo."""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import unicodedata
from contextlib import closing, contextmanager, suppress
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "Datos NC" / "nancy.sqlite3"
SCHEMA = Path(__file__).with_name("operativo_schema.sql")
ZONE_NAME = os.environ.get("NC_OPERATIVO_TIMEZONE", "America/Monterrey")
ROLES = {
    "admin": "Administración",
    "nancy": "Dirección operativa",
    "planchado": "Planchado",
    "sin_acceso": "Sin funciones asignadas",
}
PERMISSIONS = {
    "office.admin": "Abrir NC ADMIN",
    "users.manage": "Administrar usuarios y permisos",
    "orders.read": "Consultar pedidos",
    "orders.create": "Registrar ventas",
    "orders.change": "Cambiar pedidos y estados",
    "orders.schedule": "Autorizar fechas de entrega",
    "orders.cancel": "Cancelar pedidos",
    "prices.authorize": "Autorizar precios y excepciones",
    "clients.search": "Consultar clientes",
    "clients.create": "Registrar clientes",
    "clients.update": "Editar clientes",
    "services.complete": "Registrar servicios realizados",
    "services.assign": "Asignar trabajo",
    "settings.manage": "Editar ubicaciones y servicios",
    "locations.move": "Registrar movimientos de prendas",
    "payments.create": "Registrar cobros",
    "payments.reverse": "Revertir cobros",
    "deliveries.confirm": "Entregar prendas",
    "deliveries.override": "Autorizar excepciones en entregas",
    "tickets.issue": "Emitir y compartir tickets",
    "agenda.read": "Consultar agenda",
    "sales.read": "Consultar ventas y cobros",
    "cash.close": "Registrar cortes de caja",
    "expenses.manage": "Registrar gastos del taller",
    "notifications.read": "Consultar notificaciones",
    "messages.send": "Enviar avisos por WhatsApp",
    "reports.read": "Consultar reportes administrativos",
}
BASE_PERMISSIONS = {
    "admin": set(PERMISSIONS),
    "nancy": set(PERMISSIONS) - {"office.admin", "users.manage", "reports.read"},
    "planchado": {"orders.read", "services.complete", "agenda.read", "notifications.read"},
    "sin_acceso": set(),
}
UNDELEGABLE = {"users.manage", "office.admin"}  # Uriel conserva la administración de accesos.
COOKIE = "nc_sesion"
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
REQUEST_KEY = re.compile(r"[A-Za-z0-9_-]{16,128}")
MAX_MONEY = 999_999_999

class OperativoError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def utc_stamp(moment=None):
    return (moment or datetime.now(UTC)).isoformat(timespec="microseconds")


def business_zone():
    try:
        return ZoneInfo(ZONE_NAME)
    except ZoneInfoNotFoundError:
        raise OperativoError(503, "La zona de NC Operativo no está disponible. Instala tzdata o revisa la configuración.") from None


def local_now():
    return datetime.now(business_zone())


def business_day(value):
    try:
        day = date.fromisoformat(value)
        if day.isoformat() == value:
            return day
    except (TypeError, ValueError):
        pass
    raise OperativoError(400, "Selecciona una fecha válida.")


def day_bounds(day, next_day=None):
    zone = business_zone()
    start = datetime.combine(day, datetime.min.time(), zone)
    end = datetime.combine(next_day or day + timedelta(days=1), datetime.min.time(), zone)
    return utc_stamp(start.astimezone(UTC)), utc_stamp(end.astimezone(UTC))


def due_date(value, exception=False):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d", value):
        raise OperativoError(400, "Indica la fecha y la hora de entrega.")
    try:
        moment = datetime.fromisoformat(value).replace(tzinfo=business_zone())
    except ValueError:
        raise OperativoError(400, "La fecha de entrega no es válida.") from None
    hour = moment.hour * 60 + moment.minute
    end = 15 * 60 if moment.weekday() == 5 else 19 * 60
    if moment < local_now().replace(second=0, microsecond=0):
        raise OperativoError(400, "La fecha de entrega ya pasó.")
    if not exception and (moment.weekday() == 6 or not 9 * 60 <= hour <= end):
        raise OperativoError(422, "La entrega queda fuera del horario del taller. Registra el motivo de la excepción.")
    return utc_stamp(moment.astimezone(UTC)), value


EXPENSE_CATEGORIES = {"materials": "Materiales", "rent": "Renta", "utilities": "Servicios", "payroll": "Personal",
                      "maintenance": "Mantenimiento", "marketing": "Publicidad", "transport": "Transporte",
                      "other": "Otros"}
EXPENSE_METHODS = {"transfer": "Transferencia", "card": "Tarjeta", "external_cash": "Efectivo que no salió de la caja"}
EXPENSE_COLUMNS = (
    ("method", "TEXT NOT NULL DEFAULT 'unspecified' "
               "CHECK(method IN ('transfer','card','external_cash','unspecified'))"),
    ("concept", "TEXT NOT NULL DEFAULT ''"),
    ("reversed_at", "TEXT"),
    ("reversed_by", "INTEGER REFERENCES users(id)"),
    ("reverse_reason", "TEXT"),
)


def migrate_expense_book(connection):
    """Versión 5: amplía la tabla de gastos sin borrar ni renombrar nada."""
    connection.execute("BEGIN IMMEDIATE")
    try:
        present = {row[1] for row in connection.execute("PRAGMA table_info(expenses)")}
        for name, definition in EXPENSE_COLUMNS:
            if name not in present:
                connection.execute(f"ALTER TABLE expenses ADD COLUMN {name} {definition}")
        # Las categorías anteriores eran texto libre: pasan a «Otros» y el texto se conserva como concepto.
        keys = tuple(EXPENSE_CATEGORIES)
        marks = ",".join("?" * len(keys))
        connection.execute(f"""UPDATE expenses SET concept=CASE WHEN concept='' THEN category ELSE concept END,
                               category='other' WHERE category NOT IN ({marks})""", keys)
        connection.execute("PRAGMA user_version=5")
        connection.commit()
    except BaseException:
        connection.rollback()
        raise


def retire_measurements(connection):
    """El taller hace arreglos, no confección: las medidas se retiraron el 2026-12-10.

    Los cajones de medidas se borran solo si están vacíos; si tienen datos, se conservan sin usarse.
    """
    for table in ("order_measurements", "client_measurements"):
        if connection.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone() \
                and not connection.execute(f"SELECT 1 FROM {table} LIMIT 1").fetchone():
            connection.execute(f"DROP TABLE {table}")
            connection.commit()


# Tarifario público de NC confirmado el 2026-12-08, en centavos MXN.
INITIAL_CATALOG = (
    ("Bastillas",10000),
    ("Cierres de pantalón o falda",10000),
    ("Ajuste de costados",10000),
    ("Elásticos",10000),
    ("Reducción de cintura",10000),
    ("Parches",7000),
    ("Cierres de chamarra",25000),
    ("Botones de ojillos",3000),
    ("Botones de presión",6000),
    ("Botones para jeans",6000),
)


def seed_catalog(connection):
    now = utc_stamp()
    for name, price in INITIAL_CATALOG:
        connection.execute("INSERT OR IGNORE INTO catalog(name,created_at,updated_at) VALUES(?,?,?)", (name,now,now))
        connection.execute("INSERT OR IGNORE INTO catalog_prices(catalog_id,unit_minor) SELECT id,? FROM catalog WHERE name=?", (price,name))


# Cajones agregados después de la versión 4; se crean al abrir si faltan.
ADDED_TABLES = ("client_messages", "monthly_budgets", "client_surveys", "app_settings", "review_requests")
ADDED_INDEXES = ("payments_order", "order_items_order", "garments_order", "service_units_item",
                 "orders_created", "orders_client", "audit_entity", "payments_reversed")
BACKUP_DAYS = 30


def backup_folder(path=None):
    return (DB_PATH if path is None else path).parent / "respaldos"


def copy_database(path, target):
    """Copia en caliente de SQLite, revisada antes de darla por buena."""
    with closing(sqlite3.connect(path, timeout=5)) as source, closing(sqlite3.connect(target)) as copy:
        source.backup(copy)
        # La copia queda en un solo archivo aunque la base use WAL.
        copy.execute("PRAGMA journal_mode=DELETE")
        if copy.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise sqlite3.DatabaseError("El respaldo no pasó la revisión de integridad.")


def daily_backup(path=None, day=None, refresh=False):
    """Copia diaria de la base en «Datos NC/respaldos»; conserva los últimos 30 días.

    Usa la copia en caliente de SQLite, revisa su integridad y solo entonces la deja con su nombre final.
    Con «refresh» renueva la copia del día: si algo falla, queda la que ya estaba.
    """
    path = DB_PATH if path is None else path
    if not path.is_file():
        return None
    day = local_now().date() if day is None else day
    folder = backup_folder(path)
    target = folder / f"{path.stem}-{day.isoformat()}.sqlite3"
    if target.is_file() and not refresh:
        return target
    folder.mkdir(parents=True, exist_ok=True)
    for leftover in folder.glob(f"{path.stem}-*.tmp"):  # De un cierre forzado a media copia.
        with suppress(OSError):
            leftover.unlink()
    partial = target.with_name(f"{target.name}.{os.getpid()}.tmp")
    try:
        copy_database(path, partial)
        os.replace(partial, target)
    finally:
        partial.unlink(missing_ok=True)
    for old in sorted(folder.glob(f"{path.stem}-????-??-??.sqlite3"))[:-BACKUP_DAYS]:
        old.unlink(missing_ok=True)
    return target


def latest_backup(path=None):
    path = DB_PATH if path is None else path
    found = sorted(backup_folder(path).glob(f"{path.stem}-????-??-??.sqlite3"))
    return found[-1].stem[len(path.stem) + 1:] if found else None


@contextmanager
def database(write=False, *, path=None):
    path = DB_PATH if path is None else path
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys=ON")
        # WAL: la oficina y el servidor del celular leen mientras el otro escribe, sin «base bloqueada».
        connection.execute("PRAGMA journal_mode=WAL")
        price_list_missing = not connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='catalog_prices'").fetchone()
        if connection.execute("PRAGMA user_version").fetchone()[0] < 4:
            connection.executescript("BEGIN IMMEDIATE;\n" + SCHEMA.read_text(encoding="utf-8") + "\nPRAGMA user_version=4;\nCOMMIT;")
        if connection.execute("PRAGMA user_version").fetchone()[0] < 5:
            migrate_expense_book(connection)
        retire_measurements(connection)
        present = {row[0] for row in connection.execute("SELECT name FROM sqlite_master")}
        if not present.issuperset(ADDED_TABLES + ADDED_INDEXES):
            # Cajones e índices nuevos: el esquema solo crea lo que falta, sin tocar lo existente.
            connection.executescript("BEGIN IMMEDIATE;\n" + SCHEMA.read_text(encoding="utf-8") + "\nCOMMIT;")
        if price_list_missing:
            # Tarifario: crea su cajón y carga los precios públicos una sola vez, sin tocar lo existente.
            connection.executescript("BEGIN IMMEDIATE;\n" + SCHEMA.read_text(encoding="utf-8"))
            seed_catalog(connection)
            connection.commit()
        connection.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        with connection:
            yield connection
    finally:
        connection.close()


def one(db, sql, params=()):
    found = db.execute(sql, params).fetchone()
    return dict(found) if found is not None else None


def rows(db, sql, params=()):
    return [dict(row) for row in db.execute(sql, params)]


def number(value, label, minimum=1, maximum=MAX_MONEY):
    if type(value) is not int or not minimum <= value <= maximum:
        raise OperativoError(400, f"El valor de {label} no es válido.")
    return value


def text(value, label, limit, required=True):
    if not isinstance(value, str) or len(value) > limit or "\x00" in value or (required and not value.strip()):
        raise OperativoError(400, f"Revisa el campo {label}.")
    return value.strip()


def clean_name(value):
    return "".join(ch for ch in unicodedata.normalize("NFD", " ".join(value.split()).casefold())
                   if not unicodedata.combining(ch))


def clean_phone(value):
    phone = re.sub(r"[\s()+.-]", "", text(value, "celular", 35))
    if len(phone) == 12 and phone.startswith("52"):
        phone = phone[2:]
    if not re.fullmatch(r"[0-9]{10}", phone):
        raise OperativoError(400, "El celular debe tener 10 dígitos.")
    return phone


def request_data(data):
    key = data.get("request_key")
    if not isinstance(key, str) or not REQUEST_KEY.fullmatch(key):
        raise OperativoError(400, "El identificador de la operación no es válido.")
    canonical = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    return key, hashlib.sha256(canonical).hexdigest()


def passhash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**15, r=8, p=1, maxmem=64 * 1024**2)
    return salt + ":" + digest.hex()


def verify_password(password, saved):
    if not isinstance(saved, str):
        return False
    parts = saved.split(":")
    if len(parts) != 2 or not parts[0] or not parts[1]:
        return False
    try:
        bytes.fromhex(parts[0])
        bytes.fromhex(parts[1])
    except ValueError:
        return False
    return hmac.compare_digest(passhash(password, parts[0]), saved)


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def initialized(db):
    return db.execute("SELECT EXISTS(SELECT 1 FROM users)").fetchone()[0] == 1


def user_access(user):
    options = set(BASE_PERMISSIONS[user["role"]])
    if user["role"] != "admin":
        for key, enabled in json.loads(user["overrides"]).items():
            if enabled:
                options.add(key)
            else:
                options.discard(key)
    return options


def public_user(user):
    access = user_access(user)
    return {
        "id": user["id"], "name": user["name"], "username": user["username"],
        "role": user["role"], "roleLabel": ROLES[user["role"]],
        "permissions": {key: PERMISSIONS[key] for key in sorted(access)},
        "notices": bool(user["notices"]),
    }


def lookup_session(db, token):
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        return None
    return one(db, """SELECT users.*, sessions.csrf, sessions.token_hash FROM sessions
                      JOIN users ON users.id=sessions.user_id
                      WHERE token_hash=? AND expires_at>? AND active=1""", (hash_token(token), utc_stamp()))


def new_session(db, user_id):
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    db.execute("DELETE FROM sessions WHERE expires_at<=?", (utc_stamp(),))
    db.execute("INSERT INTO sessions VALUES (?,?,?,?)",
               (hash_token(token), user_id, csrf, utc_stamp(datetime.now(UTC) + timedelta(hours=12))))
    return token, csrf


def audit(db, actor, entity, entity_id, event, detail=None):
    db.execute("INSERT INTO audit(actor_id,occurred_at,entity,entity_id,action,detail) VALUES (?,?,?,?,?,?)",
               (actor["id"], utc_stamp(), entity, entity_id, event,
                json.dumps(detail or {}, ensure_ascii=False)))


def require(user, permission):
    if permission not in user_access(user):
        raise OperativoError(403, "Tu usuario no tiene permiso para esta acción.")


def user_fields(data):
    username = text(data.get("username"), "usuario", 40).lower()
    if not re.fullmatch(r"[a-z0-9_.-]{3,40}", username):
        raise OperativoError(400, "El usuario debe tener al menos 3 caracteres. Usa letras, números, puntos o guiones.")
    return username, text(data.get("name"), "nombre", 100)


def password_value(data, key="password", new=False):
    value = data.get(key)
    if not isinstance(value, str) or not (12 if new else 1) <= len(value) <= 256:
        raise OperativoError(400, "La contraseña nueva debe tener entre 12 y 256 caracteres." if new
                             else "Escribe tu contraseña.")
    return value


def save_user(db, actor, data, user_id=None):
    require(actor, "users.manage")
    if user_id == actor["id"]:
        raise OperativoError(409, "Cambia tu contraseña desde tu perfil.")
    username, name = user_fields(data)
    role = data.get("role")
    if not isinstance(role, str) or role not in ("nancy", "planchado", "sin_acceso"):
        raise OperativoError(400, "Selecciona un rol válido.")
    active = data.get("active", True)
    overrides = data.get("overrides", {})
    if type(active) is not bool or not isinstance(overrides, dict) or any(
        key not in PERMISSIONS or key in UNDELEGABLE or type(enabled) is not bool
        for key, enabled in overrides.items()
    ):
        raise OperativoError(400, "Los permisos no son válidos.")
    if one(db, "SELECT id FROM users WHERE username=? AND id<>?", (username, user_id or 0)):
        raise OperativoError(409, "Ya existe ese nombre de usuario.")
    saved_password = data.get("password")
    encoded = passhash(password_value(data, new=True)) if saved_password or user_id is None else None
    now = utc_stamp()
    if user_id is None:
        user_id = db.execute("""INSERT INTO users(username,name,password,role,overrides,active,created_at,updated_at)
             VALUES(?,?,?,?,?,?,?,?)""", (username, name, encoded, role, json.dumps(overrides), active, now, now)).lastrowid
    elif not db.execute("""UPDATE users SET username=?,name=?,password=COALESCE(?,password),role=?,overrides=?,
                    active=?,updated_at=? WHERE id=? AND role<>'admin'""",
                    (username, name, encoded, role, json.dumps(overrides), active, now, user_id)).rowcount:
        raise OperativoError(404, "El usuario no está disponible.")
    if not active or encoded:
        db.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
    audit(db, actor, "user", user_id, "save", {"role": role, "active": active, "permissions": overrides})
    return user_id
