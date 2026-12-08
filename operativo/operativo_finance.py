"""Administrative cash-flow summary; not an accrual profit statement."""
import csv
import io
import json
from datetime import timedelta
from . import operativo_store as store
from . import operativo_cash as cash
from . import operativo_reports as reports

CATEGORIES = {"materials":"Materiales", "rent":"Renta", "utilities":"Servicios", "payroll":"Personal", "maintenance":"Mantenimiento", "marketing":"Publicidad", "transport":"Transporte", "other":"Otros"}
METHODS = {"transfer":"Transferencia", "card":"Tarjeta", "external_cash":"Efectivo externo al taller"}


def add_expense(db, actor, data):
    cash.require_admin(actor)
    key, digest = store.request_data(data)
    existing = store.one(db,"SELECT id,request_hash FROM external_expenses WHERE request_key=?", (key,))
    if existing:
        if existing["request_hash"] != digest:
            raise store.OperativoError(409,"La operación ya existe con otros datos.")
        return {"id":existing["id"]}
    day = cash.day_value(data)
    category, method = data.get("category"), data.get("method")
    if category not in CATEGORIES or method not in METHODS or data.get("outside_cash") is not True:
        raise store.OperativoError(400,"Confirma que el gasto se pagó fuera de la caja del taller y revisa la clasificación.")
    concept = store.text(data.get("concept"),"concepto",150)
    amount = store.number(data.get("amount_minor"),"importe")
    identifier = db.execute("INSERT INTO external_expenses(business_day,category,concept,amount_minor,method,actor_id,created_at,request_key,request_hash) VALUES(?,?,?,?,?,?,?,?,?)", (day.isoformat(),category,concept,amount,method,actor["id"],store.utc_stamp(),key,digest)).lastrowid
    store.audit(db,actor,"external_expense",identifier,"create")
    return {"id":identifier}


def reverse_expense(db, actor, data):
    cash.require_admin(actor)
    identifier = store.number(data.get("id"),"egreso")
    reason = store.text(data.get("reason"),"motivo",500)
    if not db.execute("UPDATE external_expenses SET reversed_at=?,reversed_by=?,reverse_reason=? WHERE id=? AND reversed_at IS NULL",(store.utc_stamp(),actor["id"],reason,identifier)).rowcount:
        raise store.OperativoError(409,"El egreso no existe o ya fue anulado.")
    store.audit(db,actor,"external_expense",identifier,"reverse",{"reason":reason})
    return {"id":identifier}


def save_budget(db, actor, data):
    cash.require_admin(actor)
    month = data.get("month")
    if not isinstance(month,str) or len(month)!=7:
        raise store.OperativoError(400,"Selecciona un mes válido.")
    store.business_day(month+"-01")
    sales=store.number(data.get("sales_minor"),"meta de ventas",minimum=0)
    cash_expenses=store.number(data.get("cash_expenses_minor"),"presupuesto de caja",minimum=0)
    raw=data.get("external_categories")
    if not isinstance(raw,dict) or set(raw)!=set(CATEGORIES):
        raise store.OperativoError(400,"Completa las categorías del presupuesto.")
    categories={k:store.number(v,CATEGORIES[k],minimum=0) for k,v in raw.items()}
    version=store.number(data.get("version"),"versión",minimum=0)
    previous=store.one(db,"SELECT * FROM monthly_budgets WHERE month=?", (month,))
    if version!=(previous["version"] if previous else 0):
        raise store.OperativoError(409,"El presupuesto cambió. Actualiza antes de guardar.")
    db.execute("INSERT INTO monthly_budgets(month,sales_minor,cash_expenses_minor,external_categories,updated_at,actor_id,version) VALUES(?,?,?,?,?,?,?) ON CONFLICT(month) DO UPDATE SET sales_minor=excluded.sales_minor,cash_expenses_minor=excluded.cash_expenses_minor,external_categories=excluded.external_categories,updated_at=excluded.updated_at,actor_id=excluded.actor_id,version=excluded.version",(month,sales,cash_expenses,json.dumps(categories),store.utc_stamp(),actor["id"],version+1))
    store.audit(db,actor,"budget",int(month.replace("-","")),"save",{"previous":previous,"sales_minor":sales,"cash_expenses_minor":cash_expenses,"external_categories":categories,"version":version+1})
    return {"saved":True,"version":version+1}


def budget_comparison(db, report, start, end):
    # Only compare month-to-date/full months, never arbitrary partial periods.
    if start.day!=1 or start.strftime("%Y-%m")!=end.strftime("%Y-%m"):
        return None
    month=start.strftime("%Y-%m")
    saved=store.one(db,"SELECT * FROM monthly_budgets WHERE month=?", (month,))
    if not saved:
        return {"month":month,"version":0,"configured":False}
    categories=json.loads(saved["external_categories"])
    actual={v["category"]:v["amount_minor"] for v in report["category_totals"]}
    lines=[{"label":"Ventas contratadas","planned_minor":saved["sales_minor"],"actual_minor":report["sales_minor"]},{"label":"Gastos autorizados de caja","planned_minor":saved["cash_expenses_minor"],"actual_minor":report["confirmed_expenses_minor"]}]
    lines += [{"label":CATEGORIES[k],"planned_minor":v,"actual_minor":actual.get(CATEGORIES[k],0)} for k,v in categories.items()]
    for line in lines:
        line["variance_minor"]=line["actual_minor"]-line["planned_minor"]
    return {"month":month,"version":saved["version"],"configured":True,"sales_minor":saved["sales_minor"],"cash_expenses_minor":saved["cash_expenses_minor"],"external_categories":categories,"lines":lines}


def indicators(db, report, start, end):
    """Recorded activity only; no imputed costs or historical imports."""
    lower, upper = store.day_bounds(start,end+timedelta(days=1))
    clients=store.rows(db,"SELECT client_id,COUNT(*) AS n FROM orders WHERE created_at>=? AND created_at<? AND state<>'cancelled' GROUP BY client_id",(lower,upper))
    count=sum(v["n"] for v in clients)
    days=report["days"]
    sales=report["sales_minor"]
    active=sum(d["orders_count"]>0 for d in days)
    costs=report["confirmed_expenses_minor"]+report["external_expenses_minor"]
    # Rounded integer cents; denominators absent are null, not zero.
    return {"orders_count":count,"clients_count":len(clients),
            "repeat_clients_count":sum(v["n"]>1 for v in clients),
            "average_ticket_minor":(sales+count//2)//count if count else None,
            "average_daily_sales_minor":(sales+len(days)//2)//len(days),
            "active_sales_days":active,"calendar_days":len(days),
            "recorded_expenses_minor":costs,
            "approved_cuts":sum(d["status"]=="approved" for d in days),
            "pending_cuts":sum(d["status"] in ("review","mismatch","locked") for d in days),
            "days_without_cut":sum(d["status"]=="new" for d in days)}


def commercial_breakdown(db, start, end):
    lower, upper=store.day_bounds(start,end+timedelta(days=1))
    services=store.rows(db,"""SELECT i.catalog_id, MIN(i.description) AS description,
        SUM(i.quantity) AS quantity,SUM(i.quantity*i.unit_minor) AS sales_minor
        FROM order_items i JOIN orders o ON o.id=i.order_id
        WHERE o.created_at>=? AND o.created_at<? AND o.state<>'cancelled'
        GROUP BY i.catalog_id, CASE WHEN i.catalog_id IS NULL THEN LOWER(TRIM(i.description)) ELSE '' END
        ORDER BY quantity DESC,sales_minor DESC,description""",(lower,upper))
    return services


def summary(db, actor, start, end):
    cash.require_admin(actor)
    if not 0 <= (end-start).days <= 92 or end > store.local_now().date():
        raise store.OperativoError(400,"Selecciona hasta 93 días transcurridos.")
    expenses=store.rows(db,"SELECT id,business_day,category,concept,amount_minor,method,reversed_at,reverse_reason FROM external_expenses WHERE business_day BETWEEN ? AND ? ORDER BY business_day DESC,id DESC",(start.isoformat(),end.isoformat()))
    by_day={}
    by_category={}
    for item in expenses:
        if not item["reversed_at"]:
            day_key=item["business_day"]
            category=item["category"]
            by_day[day_key]=by_day.get(day_key,0)+item["amount_minor"]
            by_category[category]=by_category.get(category,0)+item["amount_minor"]
    days=[]
    concepts={}
    day=start
    while day<=end:
        sale=reports.daily(db,actor,day)
        control=sale["cash"]
        config=control["approval"] or {}
        history=control["history"]
        approved=next((a for a in history if a["id"]==config.get("approved_attempt")),None)
        latest=history[-1] if history else None
        confirmed=approved["expenses_minor"] if approved else 0
        pending=latest["expenses_minor"] if latest and not approved else 0
        if approved:
            for item in approved["expenses"]:
                label=item["concept"].strip()
                key=store.clean_name(label)
                entry=concepts.setdefault(key,{"concept":label,"amount_minor":0,"count":0})
                entry["amount_minor"]+=item["amount_minor"]
                entry["count"]+=1
        closure=sale["closure"]
        days.append({"day":day.isoformat(),"orders_count":sale["new_orders"],"sales_minor":sale["contracted_minor"],
            "cash_minor":sale["cash_minor"],"transfer_minor":sale["transfer_minor"],
            "received_minor":sale["received_minor"],"confirmed_expenses_minor":confirmed,
            "pending_expenses_minor":pending,"withdrawals_minor":control["withdrawals_minor"],
            "difference_minor":closure["counted_minor"]-closure["expected_minor"] if closure else None,
            "status":control["status"],"expense_detail_available":approved is not None,
            "external_expenses_minor":by_day.get(day.isoformat(),0)})
        day+=timedelta(days=1)
    keys=("sales_minor","cash_minor","transfer_minor","received_minor","confirmed_expenses_minor",
          "pending_expenses_minor","withdrawals_minor")
    result={k:sum(d[k] for d in days) for k in keys}
    result["external_expenses_minor"]=sum(by_day.values())
    result["net_recorded_minor"]=result["received_minor"]-result["confirmed_expenses_minor"]-result["external_expenses_minor"]
    result["external_expenses"]=expenses
    result["expense_categories"]=CATEGORIES
    result["expense_methods"]=METHODS
    result["category_totals"]=[{"category":CATEGORIES[k],"amount_minor":v} for k,v in sorted(by_category.items())]
    result["days"]=days
    result["concepts"]=sorted(concepts.values(),key=lambda c:(-c["amount_minor"],c["concept"]))
    result["balance_minor"]=reports.overview(db,actor)["balance_minor"]
    result["budget"] = budget_comparison(db,result,start,end)
    result["indicators"] = indicators(db,result,start,end)
    result["services_breakdown"] = commercial_breakdown(db,start,end)
    result["csv"] = export_csv(result)
    return result


def export_csv(report):
    """Excel-compatible CSV; amounts in MXN, unknown values remain blank."""
    def amount(value):
        if value is None:
            return ""
        sign = "-" if value < 0 else ""
        return f"{sign}{abs(value)//100}.{abs(value)%100:02d}"

    def safe_text(value):
        # Prevent formula evaluation of user-entered concepts in spreadsheets.
        return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(("\t", "\r", "\n")) else value

    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["Nancy Couture - flujo parcial (MXN), no utilidad"])
    writer.writerow(["Desde", report["days"][0]["day"], "Hasta", report["days"][-1]["day"]])
    columns = [("sales_minor", "Ventas contratadas"), ("cash_minor", "Efectivo"),
               ("transfer_minor", "Transferencias"), ("received_minor", "Cobros netos"),
               ("confirmed_expenses_minor", "Gastos autorizados con detalle"),
               ("pending_expenses_minor", "Gastos pendientes"), ("withdrawals_minor", "Retiros")]
    writer.writerow(["Concepto", "MXN"])
    for key, label in columns + [("net_recorded_minor", "Flujo parcial"), ("balance_minor", "Cartera actual (no histórica)")]:
        writer.writerow([label, amount(report[key])])
    writer.writerow([])
    writer.writerow(["Fecha", "Estado"] + [label for _, label in columns] + ["Diferencia de corte", "Detalle autorizado disponible"])
    for day in report["days"]:
        values = [amount(day[key]) if key != "confirmed_expenses_minor" or day["expense_detail_available"] else "" for key, _ in columns]
        writer.writerow([day["day"], day["status"]] + values + [amount(day["difference_minor"]), "Sí" if day["expense_detail_available"] else "No"])
    writer.writerow([])
    writer.writerow(["Concepto de gasto autorizado", "MXN", "Registros"])
    for item in report["concepts"]:
        writer.writerow([safe_text(item["concept"]), amount(item["amount_minor"]), item["count"]])
    writer.writerow([])
    writer.writerow(["Egresos externos registrados", amount(report["external_expenses_minor"])])
    writer.writerow(["Fecha","Categoría","Concepto","MXN","Medio","Estado"])
    for item in report["external_expenses"]:
        writer.writerow([item["business_day"],CATEGORIES[item["category"]],safe_text(item["concept"]),amount(item["amount_minor"]),METHODS[item["method"]],"Anulado" if item["reversed_at"] else "Vigente"])
    budget=report.get("budget")
    if budget and budget["configured"]:
        writer.writerow([])
        writer.writerow(["Presupuesto mensual",budget["month"],"Real hasta",report["days"][-1]["day"]])
        writer.writerow(["Concepto","Presupuesto MXN","Real MXN","Real menos presupuesto MXN"])
        for line in budget["lines"]:
            writer.writerow([line["label"],amount(line["planned_minor"]),amount(line["actual_minor"]),amount(line["variance_minor"])])
    metrics=report.get("indicators")
    if metrics:
        writer.writerow([])
        writer.writerow(["Indicadores de actividad registrada","Valor"])
        for key,label in (("orders_count","Pedidos no cancelados"),("clients_count","Clientes únicos"),("repeat_clients_count","Clientes con varios pedidos en el periodo"),("calendar_days","Días calendario"),("active_sales_days","Días con pedidos"),("approved_cuts","Cortes autorizados"),("pending_cuts","Cortes pendientes de revisión"),("days_without_cut","Días sin corte")):
            writer.writerow([label,metrics[key]])
        for key,label in (("average_ticket_minor","Ticket promedio MXN"),("average_daily_sales_minor","Venta promedio por día calendario MXN"),("recorded_expenses_minor","Gastos registrados MXN")):
            writer.writerow([label,amount(metrics[key])])
    if "services_breakdown" in report:
        writer.writerow([])
        writer.writerow(["Servicios contratados","Unidades","Ventas MXN"])
        for service in report["services_breakdown"]:
            writer.writerow([safe_text(service["description"]),service["quantity"],amount(service["sales_minor"])])
    return output.getvalue()
