"""Administrative cash-flow summary; not an accrual profit statement."""
import json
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
            "status":control["status"],"expense_detail_available":approved is not None})
        day+=timedelta(days=1)
    keys=("sales_minor","cash_minor","transfer_minor","received_minor","confirmed_expenses_minor",
          "pending_expenses_minor","withdrawals_minor")
    result={k:sum(d[k] for d in days) for k in keys}
    result["net_recorded_minor"]=result["received_minor"]-result["confirmed_expenses_minor"]
    result["days"]=days
    result["concepts"]=sorted(concepts.values(),key=lambda c:(-c["amount_minor"],c["concept"]))
    result["balance_minor"]=reports.overview(db,actor)["balance_minor"]
    return result
