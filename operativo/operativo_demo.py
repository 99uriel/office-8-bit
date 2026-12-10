"""Sample records for the separate NC Operativo demo database."""

from datetime import timedelta
from secrets import token_urlsafe

from .operativo_orders import create_order
from .operativo_store import local_now, one, passhash, utc_stamp


def demo_user(db):
    user = one(db, "SELECT * FROM users WHERE username='demo'")
    if user:
        return user

    now = utc_stamp()
    user_id = db.execute(
        """INSERT INTO users(username,name,password,role,created_at,updated_at)
           VALUES('demo','Práctica del taller',?,'nancy',?,?)""",
        (passhash(token_urlsafe(32)), now, now),
    ).lastrowid
    user = one(db, "SELECT * FROM users WHERE id=?", (user_id,))
    location_id = db.execute(
        """INSERT INTO locations(code,label,kind,created_at,updated_at)
           VALUES('DEMO-01','Mesa de práctica','pending',?,?)""",
        (now, now),
    ).lastrowid
    db.execute(
        """INSERT INTO locations(code,label,kind,created_at,updated_at)
           VALUES('DEMO-02','Mostrador de práctica','ready',?,?)""",
        (now, now),
    )

    today = local_now().date()
    examples = (
        ("Clienta de práctica A", "0000000001", "Cintura: 70 cm", "Vestido", "Ajuste de cintura", 45000),
        ("Clienta de práctica B", "0000000002", "Largo: 96 cm", "Pantalón", "Ajuste de bastilla", 26000),
    )
    for index, (name, phone, measurements, garment, description, price) in enumerate(examples, start=1):
        due = today + timedelta(days=index)
        create_order(db, user, {
            "client": {"name": name, "phone": phone, "measurements": measurements},
            "garments": [garment],
            "items": [{"description": description, "quantity": 1, "unit_minor": price}],
            "location_id": location_id,
            "due_local": f"{due.isoformat()}T12:00",
            "schedule_reason": "Pedido ficticio de práctica.",
            "payment": {"kind": "advance", "method": "cash", "amount_minor": price // 2},
            "request_key": f"pedido-demo-simulacion-{index}",
        })
    return user
