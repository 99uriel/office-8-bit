import base64
import binascii
import hashlib
import math
import re
import struct
import zlib

from office_integrations import valid_facebook_url, valid_google_embed_url


BUSINESSES = {"nancy", "lafra", "lifiore"}
LOCATIONS = BUSINESSES | {"recepcion", "taller", "estudio", "lafra-estudio", "lafra-taller", "lafra-crm"}
VIEWS = {"exterior", "interior", "lafra"}
ASSET_DIGEST = re.compile(r"[a-f0-9]{64}")
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_BASE64 = 4 * ((MAX_IMAGE_BYTES + 2) // 3)
MAX_OFFICE_PAYLOAD = len(VIEWS) * MAX_IMAGE_BASE64 + 65536

TEXT_LENGTHS = {
    "label": 70,
    "detail": 120,
    "address": 300,
    "facebookUrl": 512,
    "facebookPageId": 30,
    "googleEmbedUrl": 4096,
    "googleLocationId": 40,
}
SCENE_FIELDS = {"label", "detail", "x", "y", "points"}
BUSINESS_FIELDS = SCENE_FIELDS | set(TEXT_LENGTHS)
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def empty_office():
    return {"revision": 0, "locations": {}, "assets": {}}


def validate_office(office):
    if not isinstance(office, dict) or set(office) != {"revision", "locations", "assets"}:
        raise ValueError("El archivo de la oficina tiene un formato inválido.")
    revision = office["revision"]
    if type(revision) is not int or not 0 <= revision < 2 ** 53:
        raise ValueError("La revisión de la oficina no es válida.")

    locations = office["locations"]
    if not isinstance(locations, dict) or locations.keys() - LOCATIONS:
        raise ValueError("Hay una zona desconocida en la oficina.")
    for location, fields in locations.items():
        validate_location(location, fields)

    assets = office["assets"]
    if not isinstance(assets, dict) or assets.keys() - VIEWS:
        raise ValueError("Hay una vista de imagen desconocida en la oficina.")
    if any(not isinstance(digest, str) or not ASSET_DIGEST.fullmatch(digest) for digest in assets.values()):
        raise ValueError("Hay una referencia de imagen inválida en la oficina.")


def in_bounds(value, maximum):
    return type(value) in (int, float) and 0 <= value <= maximum and math.isfinite(value)


def validate_location(location, fields):
    allowed = BUSINESS_FIELDS if location in BUSINESSES else SCENE_FIELDS
    if not isinstance(fields, dict) or fields.keys() - allowed:
        raise ValueError("Hay un campo de oficina inválido.")
    for field, limit in TEXT_LENGTHS.items():
        if field not in fields:
            continue
        value = fields[field]
        if not isinstance(value, str) or len(value) > limit or any(ord(char) < 32 for char in value):
            raise ValueError("Hay un texto de oficina inválido o demasiado largo.")

    if "label" in fields and not fields["label"].strip():
        raise ValueError("El nombre de la zona no puede quedar vacío.")
    if any(axis in fields and not in_bounds(fields[axis], 100) for axis in ("x", "y")):
        raise ValueError("La posición debe estar entre 0 y 100.")
    if "points" in fields:
        validate_polygon(fields["points"])

    facebook_url = fields.get("facebookUrl")
    if facebook_url and not valid_facebook_url(facebook_url):
        raise ValueError("Usa la dirección HTTPS de una página en facebook.com.")
    google_embed_url = fields.get("googleEmbedUrl")
    if google_embed_url and not valid_google_embed_url(google_embed_url):
        raise ValueError("Usa el enlace de inserción que genera Google Maps.")
    for field in ("facebookPageId", "googleLocationId"):
        value = fields.get(field, "")
        if value and not re.fullmatch(r"[0-9]+", value):
            raise ValueError("El identificador de la cuenta debe contener solo dígitos.")


def validate_polygon(points):
    if not isinstance(points, list) or not 3 <= len(points) <= 32:
        raise ValueError("El área clicable debe tener entre 3 y 32 puntos.")
    for point in points:
        if not isinstance(point, list) or len(point) != 2:
            raise ValueError("Cada punto del área necesita coordenadas X e Y.")
        if not in_bounds(point[0], 1376) or not in_bounds(point[1], 768):
            raise ValueError("Las coordenadas del área deben quedar dentro de la ilustración.")
    area_twice = sum(x * next_y - next_x * y for (x, y), (next_x, next_y) in zip(points, points[1:] + points[:1]))
    if abs(area_twice) < 2:
        raise ValueError("El área clicable debe encerrar una superficie.")


def decode_png(encoded):
    if not isinstance(encoded, str) or len(encoded) > MAX_IMAGE_BASE64:
        raise ValueError("Cada ilustración PNG admite hasta 8 MiB.")
    try:
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("No se pudo leer la ilustración PNG.") from None
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("Cada ilustración PNG admite hasta 8 MiB.")
    if not data.startswith(PNG_SIGNATURE):
        raise ValueError("La ilustración debe ser un archivo PNG.")

    offset = len(PNG_SIGNATURE)
    has_pixels = False
    view = memoryview(data)
    while offset + 12 <= len(data):
        size, kind = struct.unpack_from("!I4s", view, offset)
        end = offset + 12 + size
        if end > len(data):
            break
        checksum = struct.unpack_from("!I", view, end - 4)[0]
        if zlib.crc32(view[offset + 4:end - 4]) != checksum:
            break
        if offset == len(PNG_SIGNATURE):
            if kind != b"IHDR" or size != 13:
                break
            if struct.unpack_from("!II", view, offset + 8) != (1376, 768):
                raise ValueError("La ilustración debe medir 1376 × 768 píxeles.")
        if kind == b"IDAT" and size:
            has_pixels = True
        if kind == b"IEND":
            if not size and has_pixels and end == len(data):
                return data
            break
        offset = end
    raise ValueError("La ilustración PNG está incompleta o dañada.")


def prepare_update(current, payload):
    images = payload.get("images", {})
    if not isinstance(images, dict) or images.keys() - VIEWS:
        raise ValueError("Las imágenes deben corresponder a una escena de la oficina.")

    updated = {
        "revision": current["revision"] + 1,
        "locations": payload.get("locations"),
        "assets": current["assets"].copy(),
    }
    validate_office(updated)
    new_assets = {}
    new_assets = {}
    for view, encoded in images.items():
        if encoded is None:
            updated["assets"].pop(view, None)
            continue
        data = decode_png(encoded)
        digest = hashlib.sha256(data).hexdigest()
        new_assets[digest] = data
        updated["assets"][view] = digest
    return updated, new_assets
