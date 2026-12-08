"""Validate local Marketing reports and merge manual 28-day captures."""

import re
from datetime import date


MAX_SAFE_INTEGER = 2**53 - 1
END_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
REPORT_FIELDS = {"provider", "endDate", "metrics"}
PROVIDER_METRICS = {
    "facebook": {"views", "reach", "followers", "followerViews", "nonFollowerViews"},
    "google": {"searchImpressions", "mapsImpressions", "websiteClicks", "callClicks", "directionRequests"},
}


def empty_marketing():
    return {"revision": 0, "reports": []}


def is_safe_count(value):
    return type(value) is int and 0 <= value <= MAX_SAFE_INTEGER


def validate_report(report):
    if not isinstance(report, dict) or report.keys() != REPORT_FIELDS:
        raise ValueError("El reporte debe incluir proveedor, fecha de cierre y métricas.")

    provider = report["provider"]
    if not isinstance(provider, str) or provider not in PROVIDER_METRICS:
        raise ValueError("Elige Facebook o Google para el reporte.")

    end_date = report["endDate"]
    if not isinstance(end_date, str) or not END_DATE.fullmatch(end_date):
        raise ValueError("Escribe una fecha de cierre válida en formato AAAA-MM-DD.")
    try:
        date.fromisoformat(end_date)
    except ValueError:
        raise ValueError("Escribe una fecha de cierre válida en formato AAAA-MM-DD.") from None

    metrics = report["metrics"]
    if not isinstance(metrics, dict) or not metrics or metrics.keys() - PROVIDER_METRICS[provider]:
        raise ValueError("Incluye al menos una métrica válida para el proveedor seleccionado.")
    if not all(is_safe_count(value) for value in metrics.values()):
        raise ValueError("Las métricas deben ser números enteros no negativos dentro del rango admitido.")


def report_key(report):
    return report["provider"], report["endDate"]


def sort_reports(reports):
    return sorted(reports, key=lambda report: report["endDate"], reverse=True)


def validate_marketing(config):
    if (
        not isinstance(config, dict)
        or config.keys() != {"revision", "reports"}
        or not is_safe_count(config["revision"])
        or not isinstance(config["reports"], list)
    ):
        raise ValueError("El archivo de reportes de Marketing no es válido.")

    seen_reports = set()
    for report in config["reports"]:
        validate_report(report)
        key = report_key(report)
        if key in seen_reports:
            raise ValueError("Hay reportes duplicados para el mismo proveedor y fecha.")
        seen_reports.add(key)


def is_report_text(value):
    return isinstance(value, str) and bool(value.strip().encode("utf-8"))


def validate_historical_reports(reports):
    if not isinstance(reports, list):
        raise ValueError("Los reportes históricos de Marketing deben estar en una lista.")
    for report in reports:
        if (
            not isinstance(report, dict)
            or report.keys() != {"provider", "title", "period", "metrics"}
            or not isinstance(report["provider"], str)
            or report["provider"] not in PROVIDER_METRICS
            or not all(is_report_text(report[key]) for key in ("title", "period"))
            or not isinstance(report["metrics"], list)
            or not report["metrics"]
        ):
            raise ValueError("Cada reporte histórico debe incluir plataforma, título, periodo y métricas.")
        for metric in report["metrics"]:
            if (
                not isinstance(metric, dict)
                or metric.keys() not in ({"label", "value"}, {"label", "value", "approximate"})
                or not is_report_text(metric["label"])
                or not is_safe_count(metric["value"])
                or type(metric.get("approximate", False)) is not bool
            ):
                raise ValueError("Cada métrica histórica debe tener etiqueta, valor y una indicación de aproximación válida.")


def parse_report_submission(payload):
    if payload.keys() != REPORT_FIELDS | {"revision"} or not is_safe_count(payload["revision"]):
        raise ValueError("El reporte o su revisión no son válidos.")

    report = {key: payload[key] for key in ("provider", "endDate", "metrics")}
    validate_report(report)
    return payload["revision"], report


def put_report(current, report):
    revision = current["revision"] + 1
    if not is_safe_count(revision):
        raise ValueError("La revisión de los reportes excede el rango admitido.")

    key = report_key(report)
    reports = [item for item in current["reports"] if report_key(item) != key]
    reports.append(report)
    return {"revision": revision, "reports": sort_reports(reports)}
