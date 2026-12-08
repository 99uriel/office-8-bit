"""Pruebas de la configuración de la oficina: textos, áreas clicables e ilustraciones PNG."""

import base64
import copy
import hashlib
import struct
import unittest
import zlib

from server import office_layout as layout


def chunk(kind, data):
    return struct.pack("!I", len(data)) + kind + data + struct.pack("!I", zlib.crc32(kind + data))


def make_png(width=1376, height=768):
    header = struct.pack("!IIBBBBB", width, height, 8, 0, 0, 0, 0)
    rows = (b"\x00" + b"\x80" * width) * height
    return layout.PNG_SIGNATURE + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def encode(data):
    return base64.b64encode(data).decode("ascii")


TRIANGLE = [[0, 0], [100, 0], [0, 100]]


def office(**locations):
    return {"revision": 0, "locations": locations, "assets": {}}


class ValidateOfficeTests(unittest.TestCase):
    def assertInvalid(self, config):
        with self.assertRaises(ValueError):
            layout.validate_office(config)

    def test_empty_office_is_valid(self):
        layout.validate_office(layout.empty_office())

    def test_complete_business_location_is_valid(self):
        layout.validate_office(office(nancy={
            "label": "Nancy Couture", "detail": "Showroom", "x": 50, "y": 25.5, "points": TRIANGLE,
            "address": "Monterrey, Nuevo León", "facebookPageId": "123456", "googleLocationId": "789",
            "facebookUrl": "https://www.facebook.com/profile.php?id=123",
        }))

    def test_top_level_shape(self):
        self.assertInvalid([])
        self.assertInvalid({"revision": 0, "locations": {}})
        self.assertInvalid({"revision": 0, "locations": {}, "assets": {}, "extra": 1})

    def test_revision_must_be_a_real_non_negative_integer(self):
        for revision in (-1, True, 1.5, "1", 2 ** 53):
            config = layout.empty_office()
            config["revision"] = revision
            with self.subTest(revision=revision):
                self.assertInvalid(config)

    def test_unknown_location_is_rejected(self):
        self.assertInvalid(office(sotano={"label": "Sótano"}))

    def test_label_rules(self):
        for label in ("", "   ", "x" * 71, "con\nsalto", 5):
            with self.subTest(label=label):
                self.assertInvalid(office(nancy={"label": label}))

    def test_business_only_fields_are_rejected_in_stations(self):
        self.assertInvalid(office(recepcion={"address": "Calle 1"}))
        layout.validate_office(office(recepcion={"label": "Recepción", "x": 10, "y": 10}))

    def test_position_must_be_between_zero_and_one_hundred(self):
        for value in (-1, 100.1, float("inf"), float("nan"), "50"):
            with self.subTest(value=value):
                self.assertInvalid(office(taller={"x": value}))

    def test_unknown_fields_are_rejected(self):
        self.assertInvalid(office(nancy={"color": "rojo"}))

    def test_provider_links_and_ids(self):
        for fields in (
            {"facebookUrl": "http://www.facebook.com/nancy"},
            {"facebookUrl": "https://evil.example/nancy"},
            {"googleEmbedUrl": "https://www.google.com/maps?q=x"},
            {"facebookPageId": "12ab"},
            {"googleLocationId": "ABC"},
        ):
            with self.subTest(fields=fields):
                self.assertInvalid(office(nancy=fields))

    def test_assets_must_be_known_views_with_sha256_digests(self):
        config = layout.empty_office()
        config["assets"] = {"interior": "a" * 64}
        layout.validate_office(config)
        for assets in ({"azotea": "a" * 64}, {"interior": "xyz"}, {"interior": "A" * 64}, {"interior": 5}):
            config["assets"] = assets
            with self.subTest(assets=assets):
                self.assertInvalid(config)


class PolygonTests(unittest.TestCase):
    def test_valid_polygon(self):
        layout.validate_polygon(TRIANGLE)
        layout.validate_polygon([[0, 0], [1376, 0], [1376, 768], [0, 768]])

    def test_invalid_polygons(self):
        cases = {
            "pocos puntos": [[0, 0], [10, 10]],
            "demasiados puntos": [[i, i % 7] for i in range(33)],
            "no es lista": "0,0 10,0 0,10",
            "punto incompleto": [[0, 0], [10], [0, 10]],
            "fuera de la ilustración": [[0, 0], [1377, 0], [0, 10]],
            "fuera por abajo": [[0, 0], [10, 0], [0, 769]],
            "sin superficie": [[0, 0], [10, 10], [20, 20]],
        }
        for name, points in cases.items():
            with self.subTest(name), self.assertRaises(ValueError):
                layout.validate_polygon(points)


class DecodePngTests(unittest.TestCase):
    def test_valid_png_round_trips(self):
        data = make_png()
        self.assertEqual(layout.decode_png(encode(data)), data)

    def test_wrong_dimensions(self):
        with self.assertRaisesRegex(ValueError, "1376"):
            layout.decode_png(encode(make_png(100, 100)))

    def test_not_a_png(self):
        with self.assertRaises(ValueError):
            layout.decode_png(encode(b"GIF89a" + b"\x00" * 40))

    def test_invalid_base64_and_types(self):
        for value in ("%%%no-es-base64%%%", None, 123, b"bytes"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                layout.decode_png(value)

    def test_truncated_or_corrupted_png(self):
        data = make_png()
        corrupted = bytearray(data)
        corrupted[40] ^= 0xFF
        for broken in (data[:-5], data[:-12], bytes(corrupted), data + b"extra"):
            with self.subTest(size=len(broken)), self.assertRaises(ValueError):
                layout.decode_png(encode(broken))

    def test_size_limit(self):
        with self.assertRaises(ValueError):
            layout.decode_png("A" * (layout.MAX_IMAGE_BASE64 + 4))


class PrepareUpdateTests(unittest.TestCase):
    def test_bumps_revision_and_stores_image_by_digest(self):
        current = layout.empty_office()
        data = make_png()
        updated, new_assets = layout.prepare_update(current, {
            "locations": {"nancy": {"label": "Nancy"}},
            "images": {"interior": encode(data)},
        })
        digest = hashlib.sha256(data).hexdigest()
        self.assertEqual(updated["revision"], 1)
        self.assertEqual(updated["assets"], {"interior": digest})
        self.assertEqual(new_assets, {digest: data})
        self.assertEqual(current, layout.empty_office())

    def test_null_image_restores_the_original(self):
        current = {"revision": 3, "locations": {}, "assets": {"interior": "b" * 64}}
        updated, new_assets = layout.prepare_update(current, {"locations": {}, "images": {"interior": None}})
        self.assertEqual(updated["assets"], {})
        self.assertEqual(new_assets, {})
        self.assertEqual(updated["revision"], 4)
        self.assertEqual(current["assets"], {"interior": "b" * 64})

    def test_without_images_keeps_current_assets(self):
        current = {"revision": 0, "locations": {}, "assets": {"lafra": "c" * 64}}
        updated, _ = layout.prepare_update(current, {"locations": {"lafra": {"label": "LAFRA"}}})
        self.assertEqual(updated["assets"], {"lafra": "c" * 64})

    def test_rejects_unknown_views_and_bad_payloads(self):
        current = layout.empty_office()
        before = copy.deepcopy(current)
        for payload in (
            {"locations": {}, "images": {"azotea": encode(make_png())}},
            {"locations": {}, "images": []},
            {"locations": None},
            {"locations": {"sotano": {}}},
            {"locations": {}, "images": {"interior": encode(b"no es png")}},
        ):
            with self.subTest(payload=list(payload)), self.assertRaises(ValueError):
                layout.prepare_update(current, payload)
        self.assertEqual(current, before)


if __name__ == "__main__":
    unittest.main()
