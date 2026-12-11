"""Administrative cash-flow summary; not an accrual profit statement."""
import csv
import io
import json
from datetime import timedelta
from . import operativo_store as store
from . import operativo_cash as cash
from . import operativo_reports as reports
from . import operativo_surveys as surveys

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
    days=[]
    concepts={}
    # Libro de egresos: pagos que no salieron de la caja (transferencia, tarjeta, efectivo externo).
    book=reports.book_expenses(db,start,end,include_reversed=True)
    book_by_day={}
    by_category={}
    for item in book:
        if not item["reversed"]:
            book_by_day[item["date"]]=book_by_day.get(item["date"],0)+item["amount_minor"]
            by_category[item["category_label"]]=by_category.get(item["category_label"],0)+item["amount_minor"]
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
            "late_cash_minor":control["late_cash_minor"],
            "book_expenses_minor":book_by_day.get(day.isoformat(),0)})
        day+=timedelta(days=1)
    keys=("sales_minor","cash_minor","transfer_minor","received_minor","confirmed_expenses_minor",
          "pending_expenses_minor","withdrawals_minor")
    result={k:sum(d[k] for d in days) for k in keys}
    result["book_expenses_minor"]=sum(book_by_day.values())
    result["net_recorded_minor"]=result["received_minor"]-result["confirmed_expenses_minor"]-result["book_expenses_minor"]
    result["book_expenses"]=book
    result["category_totals"]=[{"category":k,"amount_minor":v} for k,v in sorted(by_category.items())]
    result["days"]=days
    result["concepts"]=sorted(concepts.values(),key=lambda c:(-c["amount_minor"],c["concept"]))
    result["balance_minor"]=reports.overview(db,actor)["balance_minor"]
    result["indicators"]=indicators(db,result,start,end)
    result["expense_categories"]=store.EXPENSE_CATEGORIES
    result["channels"]=surveys.channel_report(db,start,end)
    result["budget"]=budget_comparison(db,result,start,end)
    result["services_breakdown"]=commercial_breakdown(db,start,end)
    result["csv"] = export_csv(result)
    return result


def indicators(db, report, start, end):
    """Solo actividad registrada; sin costos imputados ni importaciones históricas."""
    lower, upper = store.day_bounds(start,end+timedelta(days=1))
    clients=store.rows(db,"""SELECT client_id,COUNT(*) AS n FROM orders WHERE created_at>=? AND created_at<?
                             AND state<>'cancelled' GROUP BY client_id""",(lower,upper))
    count=sum(v["n"] for v in clients)
    days=report["days"]
    sales=report["sales_minor"]
    # Gastos registrados: los de caja autorizados más el libro de egresos (sin contar dos veces).
    costs=report["confirmed_expenses_minor"]+report["book_expenses_minor"]
    # Centavos enteros redondeados; si no hay pedidos, el promedio queda vacío, no en cero.
    return {"orders_count":count,"clients_count":len(clients),
            "repeat_clients_count":sum(v["n"]>1 for v in clients),
            "average_ticket_minor":(sales+count//2)//count if count else None,
            "average_daily_sales_minor":(sales+len(days)//2)//len(days),
            "active_sales_days":sum(d["orders_count"]>0 for d in days),"calendar_days":len(days),
            "recorded_expenses_minor":costs,
            "approved_cuts":sum(d["status"]=="approved" for d in days),
            "pending_cuts":sum(d["status"] in ("review","mismatch","locked") for d in days),
            "days_without_cut":sum(d["status"]=="new" for d in days)}


BUDGET_ALERT_PERCENT = 80


def budget_alerts(db, actor, day):
    """Rubros del mes que ya llevan el 80 % o más de su presupuesto. Solo administración."""
    month = day.strftime("%Y-%m")
    if not store.one(db, "SELECT 1 FROM monthly_budgets WHERE month=?", (month,)):
        return []
    budget = summary(db, actor, day.replace(day=1), day)["budget"]
    alerts = []
    for line in budget["lines"][1:]:  # La primera es la meta de ventas: no es un gasto.
        planned, actual = line["planned_minor"], line["actual_minor"]
        if planned > 0 and actual * 100 >= planned * BUDGET_ALERT_PERCENT:
            alerts.append({"label": line["label"], "planned_minor": planned, "actual_minor": actual,
                           "percent": actual * 100 // planned})
    return alerts


def save_budget(db, actor, data):
    """Presupuesto mensual: metas administrativas, separadas de los movimientos reales."""
    cash.require_admin(actor)
    month = data.get("month")
    if not isinstance(month,str) or len(month)!=7:
        raise store.OperativoError(400,"Selecciona un mes válido.")
    store.business_day(month+"-01")
    sales=store.number(data.get("sales_minor"),"meta de ventas",minimum=0)
    cash_expenses=store.number(data.get("cash_expenses_minor"),"presupuesto de caja",minimum=0)
    raw=data.get("book_categories")
    if not isinstance(raw,dict) or set(raw)!=set(store.EXPENSE_CATEGORIES):
        raise store.OperativoError(400,"Completa las categorías del presupuesto.")
    categories={k:store.number(v,store.EXPENSE_CATEGORIES[k],minimum=0) for k,v in raw.items()}
    version=store.number(data.get("version"),"versión",minimum=0)
    previous=store.one(db,"SELECT * FROM monthly_budgets WHERE month=?", (month,))
    if version!=(previous["version"] if previous else 0):
        raise store.OperativoError(409,"El presupuesto cambió. Actualiza antes de guardar.")
    db.execute("""INSERT INTO monthly_budgets(month,sales_minor,cash_expenses_minor,book_categories,updated_at,actor_id,version)
                  VALUES(?,?,?,?,?,?,?) ON CONFLICT(month) DO UPDATE SET sales_minor=excluded.sales_minor,
                  cash_expenses_minor=excluded.cash_expenses_minor,book_categories=excluded.book_categories,
                  updated_at=excluded.updated_at,actor_id=excluded.actor_id,version=excluded.version""",
               (month,sales,cash_expenses,json.dumps(categories),store.utc_stamp(),actor["id"],version+1))
    store.audit(db,actor,"budget",int(month.replace("-","")),"save",{"previous":previous,"sales_minor":sales,
                "cash_expenses_minor":cash_expenses,"book_categories":categories,"version":version+1})
    return {"saved":True,"version":version+1}


def budget_comparison(db, report, start, end):
    # Solo compara meses completos o el mes en curso, nunca periodos parciales arbitrarios.
    if start.day!=1 or start.strftime("%Y-%m")!=end.strftime("%Y-%m"):
        return None
    month=start.strftime("%Y-%m")
    saved=store.one(db,"SELECT * FROM monthly_budgets WHERE month=?", (month,))
    if not saved:
        return {"month":month,"version":0,"configured":False}
    categories=json.loads(saved["book_categories"])
    actual={v["category"]:v["amount_minor"] for v in report["category_totals"]}
    lines=[{"label":"Ventas contratadas","planned_minor":saved["sales_minor"],"actual_minor":report["sales_minor"]},
           {"label":"Gastos autorizados de caja","planned_minor":saved["cash_expenses_minor"],
            "actual_minor":report["confirmed_expenses_minor"]}]
    lines += [{"label":store.EXPENSE_CATEGORIES[k],"planned_minor":v,"actual_minor":actual.get(store.EXPENSE_CATEGORIES[k],0)}
              for k,v in categories.items() if k in store.EXPENSE_CATEGORIES]
    for line in lines:
        line["variance_minor"]=line["actual_minor"]-line["planned_minor"]
    return {"month":month,"version":saved["version"],"configured":True,"sales_minor":saved["sales_minor"],
            "cash_expenses_minor":saved["cash_expenses_minor"],"book_categories":categories,"lines":lines}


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
    for key, label in columns + [("book_expenses_minor", "Libro de egresos (fuera de caja)"), ("net_recorded_minor", "Flujo parcial"), ("balance_minor", "Cartera actual (no histórica)")]:
        writer.writerow([label, amount(report[key])])
    writer.writerow([])
    writer.writerow(["Fecha", "Estado"] + [label for _, label in columns] + ["Diferencia de corte", "Detalle autorizado disponible", "Efectivo después del corte"])
    for day in report["days"]:
        values = [amount(day[key]) if key != "confirmed_expenses_minor" or day["expense_detail_available"] else "" for key, _ in columns]
        writer.writerow([day["day"], day["status"]] + values + [amount(day["difference_minor"]), "Sí" if day["expense_detail_available"] else "No", amount(day["late_cash_minor"])])
    writer.writerow([])
    writer.writerow(["Concepto de gasto autorizado", "MXN", "Registros"])
    for item in report["concepts"]:
        writer.writerow([safe_text(item["concept"]), amount(item["amount_minor"]), item["count"]])
    writer.writerow([])
    writer.writerow(["Libro de egresos (fuera de caja)", amount(report["book_expenses_minor"])])
    writer.writerow(["Fecha", "Categoría", "Concepto", "MXN", "Forma de pago", "Estado"])
    for item in report["book_expenses"]:
        writer.writerow([item["date"], item["category_label"], safe_text(item["concept"]), amount(item["amount_minor"]),
                         item["method_label"], "Anulado" if item["reversed"] else "Vigente"])
    metrics=report.get("indicators")
    if metrics:
        writer.writerow([])
        writer.writerow(["Indicadores de actividad registrada","Valor"])
        for key,label in (("orders_count","Pedidos no cancelados"),("clients_count","Clientes únicos"),
                          ("repeat_clients_count","Clientes con varios pedidos en el periodo"),("calendar_days","Días calendario"),
                          ("active_sales_days","Días con pedidos"),("approved_cuts","Cortes autorizados"),
                          ("pending_cuts","Cortes pendientes de revisión"),("days_without_cut","Días sin corte")):
            writer.writerow([label,metrics[key]])
        for key,label in (("average_ticket_minor","Ticket promedio MXN"),
                          ("average_daily_sales_minor","Venta promedio por día calendario MXN"),
                          ("recorded_expenses_minor","Gastos registrados MXN")):
            writer.writerow([label,amount(metrics[key])])
    channels=report.get("channels")
    if channels:
        writer.writerow([])
        writer.writerow(["Cómo nos conocieron (encuesta)","Clientas","Pedidos","Ventas MXN"])
        for row in channels["channels"]:
            writer.writerow([row["label"],row["clients"],row["orders"],amount(row["sales_minor"])])
    budget=report.get("budget")
    if budget and budget["configured"]:
        writer.writerow([])
        writer.writerow(["Presupuesto mensual",budget["month"],"Real hasta",report["days"][-1]["day"]])
        writer.writerow(["Concepto","Presupuesto MXN","Real MXN","Real menos presupuesto MXN"])
        for line in budget["lines"]:
            writer.writerow([line["label"],amount(line["planned_minor"]),amount(line["actual_minor"]),amount(line["variance_minor"])])
    if "services_breakdown" in report:
        writer.writerow([])
        writer.writerow(["Servicios contratados","Unidades","Ventas MXN"])
        for service in report["services_breakdown"]:
            writer.writerow([safe_text(service["description"]),service["quantity"],amount(service["sales_minor"])])
    return output.getvalue()
