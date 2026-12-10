"""Administrative cash-flow summary; not an accrual profit statement."""
import csv
import io
from datetime import timedelta
from . import operativo_store as store
from . import operativo_cash as cash
from . import operativo_reports as reports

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
        days.append({"day":day.isoformat(),"sales_minor":sale["contracted_minor"],
            "cash_minor":sale["cash_minor"],"transfer_minor":sale["transfer_minor"],
            "received_minor":sale["received_minor"],"confirmed_expenses_minor":confirmed,
            "pending_expenses_minor":pending,"withdrawals_minor":control["withdrawals_minor"],
            "difference_minor":closure["counted_minor"]-closure["expected_minor"] if closure else None,
            "status":control["status"],"expense_detail_available":approved is not None,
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
    for key, label in columns + [("book_expenses_minor", "Libro de egresos (fuera de caja)"), ("net_recorded_minor", "Flujo parcial"), ("balance_minor", "Cartera actual (no histórica)")]:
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
    writer.writerow(["Libro de egresos (fuera de caja)", amount(report["book_expenses_minor"])])
    writer.writerow(["Fecha", "Categoría", "Concepto", "MXN", "Forma de pago", "Estado"])
    for item in report["book_expenses"]:
        writer.writerow([item["date"], item["category_label"], safe_text(item["concept"]), amount(item["amount_minor"]),
                         item["method_label"], "Anulado" if item["reversed"] else "Vigente"])
    return output.getvalue()
