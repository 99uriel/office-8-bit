import json
from datetime import date, timedelta
from http.client import HTTPSConnection, HTTPException
from urllib.parse import urlencode

from .office_secrets import read_secret


PERIOD_DAYS = 28
RESPONSE_LIMIT = 256 * 1024
REQUEST_TIMEOUT = 5
METRICS = {
    "searchImpressions": (
        "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
        "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
    ),
    "mapsImpressions": (
        "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
        "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
    ),
    "websiteClicks": ("WEBSITE_CLICKS",),
    "callClicks": ("CALL_CLICKS",),
    "directionRequests": ("BUSINESS_DIRECTION_REQUESTS",),
}
GOOGLE_METRICS = tuple(metric for parts in METRICS.values() for metric in parts)
ERROR_MESSAGE = "No se pudo consultar el rendimiento de Google Business Profile."


class GoogleBusinessError(Exception):
    pass


def _google_json(host, method, path, headers, body=None):
    # The provider endpoints are fixed and HTTPSConnection does not follow redirects.
    connection = HTTPSConnection(host, timeout=REQUEST_TIMEOUT)
    try:
        connection.request(method, path, body=body, headers=headers)
        response = connection.getresponse()
        if response.status != 200:
            raise GoogleBusinessError(ERROR_MESSAGE)
        data = response.read(RESPONSE_LIMIT + 1)
        if len(data) > RESPONSE_LIMIT:
            raise GoogleBusinessError(ERROR_MESSAGE)
        payload = json.loads(data)
        if not isinstance(payload, dict) or "error" in payload:
            raise GoogleBusinessError(ERROR_MESSAGE)
        return payload
    except (OSError, HTTPException, ValueError):
        raise GoogleBusinessError(ERROR_MESSAGE) from None
    finally:
        connection.close()


def _metric_totals(payload):
    totals = {}
    try:
        for group in payload.get("multiDailyMetricTimeSeries", []):
            for series in group.get("dailyMetricTimeSeries", []):
                metric = series["dailyMetric"]
                if metric not in GOOGLE_METRICS:
                    continue
                values = series.get("timeSeries", {}).get("datedValues", [])
                if not values:
                    continue

                total = 0
                for point in values:
                    # Protobuf omits the value field when the day's count is zero.
                    count = point.get("value", "0")
                    if not isinstance(count, str) or not count.isascii() or not count.isdecimal():
                        raise ValueError
                    total += int(count)
                if metric in totals:
                    raise ValueError
                totals[metric] = total
    except (AttributeError, KeyError, TypeError, ValueError):
        raise GoogleBusinessError(ERROR_MESSAGE) from None

    return {
        name: sum(totals[metric] for metric in components)
        if all(metric in totals for metric in components) else None
        for name, components in METRICS.items()
    }


def business_performance(location_id):
    """Return totals for the latest 28 completed days in Google Business Profile."""
    unconfigured = {"status": "unconfigured", "metrics": {}, "periodDays": PERIOD_DAYS}
    if location_id is None or location_id == "":
        return unconfigured
    if type(location_id) is int:
        location_id = str(location_id)
    if (
        not isinstance(location_id, str)
        or len(location_id) > 40
        or not location_id.isascii()
        or not location_id.isdecimal()
    ):
        raise GoogleBusinessError(ERROR_MESSAGE)

    credentials = {
        field: read_secret(f"NANCY_GOOGLE_BUSINESS_{field.upper()}")
        for field in ("client_id", "client_secret", "refresh_token")
    }
    if not all(credentials.values()):
        return unconfigured

    token = _google_json(
        "oauth2.googleapis.com",
        "POST",
        "/token",
        {"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
        urlencode({**credentials, "grant_type": "refresh_token"}).encode("ascii"),
    ).get("access_token")
    if not isinstance(token, str) or not token or any(not 33 <= ord(char) <= 126 for char in token):
        raise GoogleBusinessError(ERROR_MESSAGE)

    end = date.today() - timedelta(days=1)
    start = end - timedelta(days=PERIOD_DAYS - 1)
    params = [("dailyMetrics", metric) for metric in GOOGLE_METRICS]
    for field, day in (("startDate", start), ("endDate", end)):
        params.extend((
            (f"dailyRange.{field}.year", day.year),
            (f"dailyRange.{field}.month", day.month),
            (f"dailyRange.{field}.day", day.day),
        ))

    payload = _google_json(
        "businessprofileperformance.googleapis.com",
        "GET",
        f"/v1/locations/{location_id}:fetchMultiDailyMetricsTimeSeries?{urlencode(params)}",
        {"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    return {
        "status": "connected",
        "metrics": _metric_totals(payload),
        "periodDays": PERIOD_DAYS,
        "endDate": end.isoformat(),
    }
