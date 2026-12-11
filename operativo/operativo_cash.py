"""Blind cash reconciliation. Monetary amounts are integer cents."""
import json
from . import operativo_store as store

TOLERANCE = 1000
MAX_ATTEMPTS = 3

def is_admin(actor):
    return actor["role"] == "admin"

def require_admin(actor):
    if not is_admin(actor):
        raise store.OperativoError(403, "Solo administración puede realizar esta acción.")

def day_value(data):
    day = store.business_day(data.get("day"))
    if day > store.local_now().date():
        raise store.OperativoError(400, "Selecciona un día transcurrido o el día actual.")
    return day

def totals(db, day):
    start, end = store.day_bounds(day)
    return store.one(db, """SELECT
        COALESCE(SUM(CASE WHEN method='cash' THEN amount ELSE 0 END),0) AS cash,
        COALESCE(SUM(CASE WHEN method='transfer' THEN amount ELSE 0 END),0) AS transfer
        FROM (SELECT method,amount_minor AS amount FROM payments WHERE received_at>=? AND received_at<?
        UNION ALL SELECT method,-amount_minor FROM payments WHERE reversed_at>=? AND reversed_at<?)""",
        (start,end,start,end))

def get_day(db, day):
    return store.one(db,"SELECT * FROM cash_days WHERE business_day=?", (day.isoformat(),))

def attempts(db, day):
    return store.rows(db,"SELECT a.*,u.name AS actor FROM cash_attempts a JOIN users u ON u.id=a.actor_id WHERE business_day=? ORDER BY a.id",(day.isoformat(),))

def late_cash(db, day):
    """Efectivo cobrado (menos revertido) después de autorizar el corte: no está en ese corte."""
    closure = store.one(db,"SELECT closed_at FROM cash_closures WHERE business_day=?", (day.isoformat(),))
    if not closure:
        return 0
    since, end = closure["closed_at"], store.day_bounds(day)[1]
    return store.one(db, """SELECT
        COALESCE((SELECT SUM(amount_minor) FROM payments WHERE method='cash' AND received_at>? AND received_at<?),0)
        -COALESCE((SELECT SUM(amount_minor) FROM payments WHERE method='cash' AND reversed_at>? AND reversed_at<?),0)
        AS amount""", (since,end,since,end))["amount"]

def state(db, actor, day):
    if not is_admin(actor):
        store.require(actor,"cash.close")
    config = get_day(db,day)
    history = attempts(db,day)
    last = history[-1] if history else None
    legacy = store.one(db,"SELECT business_day FROM cash_closures WHERE business_day=?", (day.isoformat(),))
    if config and config["approved_at"] or legacy:
        status = "approved"
    elif not last:
        status = "new"
    elif last["status"] == "review":
        status = "review"
    elif len(history) >= MAX_ATTEMPTS:
        status = "locked"
    else:
        status = "mismatch"
    result = {"day":day.isoformat(),"status":status}
    if last:
        result.update({"counted_minor":last["counted_minor"],"expenses":json.loads(last["expenses"]),"notes":last["notes"]})
    if is_admin(actor):
        current = totals(db,day)
        opening = config["opening_minor"] if config else 0
        withdrawals = config["withdrawals_minor"] if config else 0
        result.update({"opening_minor":opening,"withdrawals_minor":withdrawals,"configured":bool(config and config["configured_by"]),
            "cash_minor":current["cash"],"transfer_minor":current["transfer"],"history":history,
            "expected_minor":opening+current["cash"]-withdrawals-(last["expenses_minor"] if last else 0),
            "approval":config if status=="approved" else None,"late_cash_minor":late_cash(db,day)})
        for item in history:
            item["expenses"]=json.loads(item["expenses"])
            item["difference_minor"]=item["counted_minor"]-item["expected_minor"]
    return result

def configure(db, actor, data):
    require_admin(actor)
    day=day_value(data)
    if state(db,actor,day)["status"]=="approved":
        raise store.OperativoError(409,"El corte ya fue autorizado.")
    opening=store.number(data.get("opening_minor"),"fondo inicial",minimum=0)
    withdrawals=store.number(data.get("withdrawals_minor"),"retiros",minimum=0)
    db.execute("""INSERT INTO cash_days(business_day,opening_minor,withdrawals_minor,configured_by) VALUES(?,?,?,?)
        ON CONFLICT(business_day) DO UPDATE SET opening_minor=excluded.opening_minor,
        withdrawals_minor=excluded.withdrawals_minor,configured_by=excluded.configured_by""",
        (day.isoformat(),opening,withdrawals,actor["id"]))
    store.audit(db,actor,"cash",int(day.strftime("%Y%m%d")),"configure",{"opening_minor":opening,"withdrawals_minor":withdrawals})
    return state(db,actor,day)

def submit(db,actor,data):
    store.require(actor,"cash.close")
    day=day_value(data)
    before=state(db,actor,day)
    if before["status"] in ("approved","review","locked"):
        raise store.OperativoError(409,"Corte pendiente de administración o ya autorizado.")
    counted=store.number(data.get("counted_minor"),"efectivo contado",minimum=0)
    notes=store.text(data.get("notes",""),"observaciones",500,required=False)
    raw=data.get("expenses",[])
    if not isinstance(raw,list) or len(raw)>50:
        raise store.OperativoError(400,"Revisa los gastos.")
    expenses=[]
    for item in raw:
        if not isinstance(item,dict):
            raise store.OperativoError(400,"Revisa los gastos.")
        expenses.append({"concept":store.text(item.get("concept"),"concepto",150),
                         "amount_minor":store.number(item.get("amount_minor"),"gasto")})
    expense_total=sum(x["amount_minor"] for x in expenses)
    store.number(expense_total,"total de gastos",minimum=0)
    db.execute("INSERT OR IGNORE INTO cash_days(business_day) VALUES(?)",(day.isoformat(),))
    config=get_day(db,day)
    current=totals(db,day)
    expected=config["opening_minor"]+current["cash"]-config["withdrawals_minor"]-expense_total
    status="review" if abs(counted-expected)<=TOLERANCE else "mismatch"
    identifier=db.execute("""INSERT INTO cash_attempts(business_day,actor_id,counted_minor,expected_minor,expenses_minor,
        transfer_minor,expenses,notes,status,sent_at) VALUES(?,?,?,?,?,?,?,?,?,?)""",
        (day.isoformat(),actor["id"],counted,expected,expense_total,current["transfer"],json.dumps(expenses,ensure_ascii=False),
         notes,status,store.utc_stamp())).lastrowid
    store.audit(db,actor,"cash",identifier,"submit")
    return state(db,actor,day)

def approve(db,actor,data):
    require_admin(actor)
    day=day_value(data)
    current=state(db,actor,day)
    if current["status"]=="approved" or not current["history"]:
        raise store.OperativoError(409,"No hay un corte pendiente.")
    last=current["history"][-1]
    if data.get("attempt_id")!=last["id"] or data.get("expected_minor")!=current["expected_minor"]:
        raise store.OperativoError(409,"El corte cambió. Actualiza la pantalla.")
    difference=last["counted_minor"]-current["expected_minor"]
    reason=store.text(data.get("reason",""),"motivo",500,required=abs(difference)>TOLERANCE)
    now=store.utc_stamp()
    db.execute("""UPDATE cash_days SET approved_attempt=?,approved_by=?,approved_at=?,approval_reason=?
        WHERE business_day=?""",(last["id"],actor["id"],now,reason,day.isoformat()))
    db.execute("""INSERT INTO cash_closures(business_day,actor_id,expected_minor,counted_minor,transfer_minor,notes,closed_at)
        VALUES(?,?,?,?,?,?,?)""",(day.isoformat(),actor["id"],current["expected_minor"],last["counted_minor"],
        current["transfer_minor"],reason,now))
    store.audit(db,actor,"cash",last["id"],"approve",{"difference_minor":difference,"reason":reason})
    return state(db,actor,day)
