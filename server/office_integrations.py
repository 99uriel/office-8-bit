"""Read-only provider integrations for the local office."""

import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from .office_secrets import read_secret


FACEBOOK_HOSTS = {"facebook.com", "www.facebook.com", "m.facebook.com"}
GOOGLE_HOSTS = {"google.com", "www.google.com"}
FACEBOOK_PAGE_ID = re.compile(r"[0-9]{1,30}")
FACEBOOK_USERNAME = re.compile(r"[a-zA-Z0-9](?:[a-zA-Z0-9._-]{0,98}[a-zA-Z0-9])?")
FACEBOOK_OTHER_ROUTES = {
    "dialog", "events", "groups", "help", "login", "marketplace", "pages",
    "people", "reel", "reels", "share", "sharer", "watch",
}
GRAPH_URL = "https://graph.facebook.com/v27.0"
GRAPH_TIMEOUT = 5
RECENT_POST_LIMIT = 10
CONVERSATION_LIMIT = 25
MAX_GRAPH_RESPONSE = 32768
INVALID_FACEBOOK_RESPONSE = "Facebook devolvió datos de página inesperados."


class ProviderError(Exception):
    """A sanitized error suitable for display by the local office."""


class RejectRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never forward a Page token to another URL.
        return None


GRAPH_OPENER = build_opener(ProxyHandler({}), RejectRedirects())


def _provider_url(value, allowed_hosts, max_length):
    if (
        not isinstance(value, str)
        or len(value) > max_length
        or not re.fullmatch(r"[\x21-\x7e]+", value)
        or any(char in value for char in "\\#")
        or re.search(r"%(?![a-fA-F0-9]{2})|%(?:[01][a-fA-F0-9]|7[fF]|5[cC])", value)
    ):
        return None
    try:
        parts = urlsplit(value)
    except ValueError:
        return None
    if parts.scheme != "https" or parts.netloc.lower() not in allowed_hosts:
        return None
    return parts


def valid_facebook_url(value):
    """Accept direct HTTPS Facebook Page URLs and numeric profile URLs."""
    parts = _provider_url(value, FACEBOOK_HOSTS, 512)
    if parts is None:
        return False
    if parts.path == "/profile.php":
        return bool(re.fullmatch(r"id=[0-9]{1,30}", parts.query))
    if parts.query:
        return False

    path = parts.path[:-1] if parts.path.endswith("/") else parts.path
    username = path[1:]
    if FACEBOOK_USERNAME.fullmatch(username):
        username = username.lower()
        return username not in FACEBOOK_OTHER_ROUTES and not username.endswith(".php")
    if re.search(r"%2[ef]", path, re.IGNORECASE):
        return False
    return bool(re.fullmatch(r"/(?:pages|people)/[a-zA-Z0-9._%~-]{1,180}/[0-9]{1,30}", path))


def valid_google_embed_url(value):
    """Accept the HTTPS iframe source copied from Google Maps' Share menu."""
    parts = _provider_url(value, GOOGLE_HOSTS, 4096)
    return (
        parts is not None
        and parts.path == "/maps/embed"
        and bool(re.fullmatch(r"pb=![a-zA-Z0-9!._~+%,-]+", parts.query))
    )


def _maps_address_url(address, path, address_parameter, **parameters):
    if not isinstance(address, str):
        return None
    address = " ".join(address.split())
    if not address or re.search(r"[\x00-\x1f\x7f]", address):
        return None
    parameters[address_parameter] = address
    try:
        url = f"https://www.google.com{path}?{urlencode(parameters)}"
    except UnicodeEncodeError:
        return None
    return url if len(url) <= 2048 else None


def google_maps_link(address):
    """Build a Google Maps search URL for an address without an API key."""
    return _maps_address_url(address, "/maps/search/", "query", api="1")


def google_maps_embed(address):
    """Build a Maps Embed API URL when the browser key is configured."""
    key = read_secret("NANCY_GOOGLE_MAPS_EMBED_KEY")
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,256}", key):
        return None
    return _maps_address_url(address, "/maps/embed/v1/place", "q", key=key)


def _graph_get(path, token, **parameters):
    request = Request(
        f"{GRAPH_URL}/{path}?{urlencode(parameters)}",
        headers={"Accept": "application/json", "Authorization": f"Bearer {token}"},
    )
    try:
        with GRAPH_OPENER.open(request, timeout=GRAPH_TIMEOUT) as response:
            payload = response.read(MAX_GRAPH_RESPONSE + 1)
    except HTTPError as error:
        error.close()
        if error.code in {400, 401, 403}:
            raise ProviderError("Facebook rechazó la consulta. Revisa el token y los permisos de la página.") from None
        raise ProviderError("Facebook no está disponible en este momento.") from None
    except (OSError, HTTPException):
        raise ProviderError("No se pudo conectar con Facebook.") from None

    if len(payload) > MAX_GRAPH_RESPONSE:
        raise ProviderError(INVALID_FACEBOOK_RESPONSE)
    try:
        data = json.loads(payload.decode("utf-8"))
    except (ValueError, RecursionError):
        raise ProviderError(INVALID_FACEBOOK_RESPONSE) from None
    if not isinstance(data, dict) or "error" in data:
        raise ProviderError(INVALID_FACEBOOK_RESPONSE)
    return data


def _optional_graph_data(path, token, **parameters):
    try:
        data = _graph_get(path, token, **parameters).get("data")
    except ProviderError:
        return None
    return data if isinstance(data, list) else None


def _as_count(value):
    return value if type(value) is int and value >= 0 else None


def _end_time(value):
    if not isinstance(value, str) or len(value) > 40:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo is not None else None


def _latest_insight(results, metric, period):
    if results is None:
        return None, None
    latest = None
    for result in results:
        if not isinstance(result, dict) or result.get("name") != metric or result.get("period") != period:
            continue
        values = result.get("values")
        if not isinstance(values, list):
            continue
        for point in values:
            if not isinstance(point, dict) or point.get("value") is None:
                continue
            end = _end_time(point.get("end_time"))
            if end is not None and (latest is None or end > latest[1]):
                latest = (point["value"], end)
    return latest if latest is not None else (None, None)


def _country_audience(results):
    values, _ = _latest_insight(results, "page_follows_country", "day")
    if not isinstance(values, dict):
        return None
    countries = [
        {"label": code, "count": count}
        for code, count in values.items()
        if re.fullmatch(r"[A-Z]{2}", code) and _as_count(count) is not None
    ]
    return sorted(countries, key=lambda country: (-country["count"], country["label"]))[:5]


def _viewer_audience(results):
    values, _ = _latest_insight(results, "page_media_view", "days_28")
    if not isinstance(values, dict):
        return None, None
    buckets = values.get("is_from_followers", values)
    if not isinstance(buckets, dict):
        return None, None
    follower_views = buckets.get("true", buckets.get("1"))
    non_follower_views = buckets.get("false", buckets.get("0"))
    return _as_count(follower_views), _as_count(non_follower_views)


def _sum_known(counts):
    return sum(counts) if all(count is not None for count in counts) else None


def _edge_count(post, edge):
    if not isinstance(post, dict) or not isinstance(post.get(edge), dict):
        return None
    summary = post[edge].get("summary")
    return _as_count(summary.get("total_count")) if isinstance(summary, dict) else None


def _post_total(posts, edge):
    if posts is None:
        return None
    return _sum_known([_edge_count(post, edge) for post in posts[:RECENT_POST_LIMIT]])


def _unread_total(conversations):
    if conversations is None:
        return None
    return _sum_known([
        _as_count(conversation.get("unread_count")) if isinstance(conversation, dict) else None
        for conversation in conversations[:CONVERSATION_LIMIT]
    ])


def _facebook_dashboard(page_id, token):
    insights = f"{page_id}/insights"
    posts = f"{page_id}/published_posts"
    with ThreadPoolExecutor(max_workers=6) as executor:
        metrics_request = executor.submit(
            _optional_graph_data, insights, token,
            metric="page_media_view,page_total_media_view_unique", period="days_28", date_preset="last_7d",
        )
        audience_request = executor.submit(
            _optional_graph_data, insights, token,
            metric="page_media_view", period="days_28", date_preset="last_7d", breakdown="is_from_followers",
        )
        countries_request = executor.submit(
            _optional_graph_data, insights, token,
            metric="page_follows_country", period="day", date_preset="last_7d",
        )
        comments_request = executor.submit(
            _optional_graph_data, posts, token,
            fields="comments.filter(stream).limit(0).summary(true)", limit=RECENT_POST_LIMIT,
        )
        reactions_request = executor.submit(
            _optional_graph_data, posts, token,
            fields="reactions.limit(0).summary(true),reactions.type(LIKE).limit(0).summary(true).as(likes)",
            limit=RECENT_POST_LIMIT,
        )
        inbox_request = executor.submit(
            _optional_graph_data, f"{page_id}/conversations", token,
            fields="unread_count", platform="MESSENGER", limit=CONVERSATION_LIMIT,
        )

    insights_data = metrics_request.result()
    views, views_end = _latest_insight(insights_data, "page_media_view", "days_28")
    reach, reach_end = _latest_insight(insights_data, "page_total_media_view_unique", "days_28")
    measured_at = views_end or reach_end
    if views_end is not None and reach_end is not None and views_end != reach_end:
        measured_at = None
    follower_views, non_follower_views = _viewer_audience(audience_request.result())
    comments = comments_request.result()
    reactions = reactions_request.result()
    available_posts = [min(len(items), RECENT_POST_LIMIT) for items in (comments, reactions) if items is not None]
    return {
        "metrics": {
            "views": _as_count(views),
            "reach": _as_count(reach),
            "period_days": 28,
            "measured_at": measured_at.isoformat() if measured_at else None,
        },
        "audience": {
            "countries": _country_audience(countries_request.result()),
            "follower_views": follower_views,
            "non_follower_views": non_follower_views,
        },
        "activity": {
            "unread_messages": _unread_total(inbox_request.result()),
            "comments": _post_total(comments, "comments"),
            "reactions": _post_total(reactions, "reactions"),
            "likes": _post_total(reactions, "likes"),
            "recent_post_count": max(available_posts) if available_posts else None,
            "conversation_limit": CONVERSATION_LIMIT,
        },
    }


def facebook_page(business, page_id):
    """Read Page metadata and available statistics with the business token."""
    suffix = re.sub(r"[- ]+", "_", business.strip().upper()) if isinstance(business, str) else ""
    if not re.fullmatch(r"[A-Z][A-Z0-9_]{0,39}", suffix):
        raise ProviderError("Identificador de negocio inválido para Facebook.")
    token = read_secret(f"NANCY_FACEBOOK_TOKEN_{suffix}")
    if not page_id or not token:
        return {"status": "unconfigured"}
    if not isinstance(page_id, str) or not FACEBOOK_PAGE_ID.fullmatch(page_id):
        raise ProviderError("El ID de la página de Facebook debe ser numérico.")
    if not re.fullmatch(r"[\x21-\x7e]{1,4096}", token):
        raise ProviderError("El token de la página de Facebook tiene un formato inválido.")

    data = _graph_get(page_id, token, fields="id,name,link,followers_count")
    if data.get("id") != page_id:
        raise ProviderError(INVALID_FACEBOOK_RESPONSE)
    name = data.get("name")
    if not isinstance(name, str) or not name.strip() or token in name:
        raise ProviderError(INVALID_FACEBOOK_RESPONSE)

    link = data.get("link")
    if not valid_facebook_url(link) or token in link:
        link = f"https://www.facebook.com/{page_id}"
    return {
        "status": "connected",
        "name": name,
        "link": link,
        "followers": _as_count(data.get("followers_count")),
        **_facebook_dashboard(page_id, token),
    }
