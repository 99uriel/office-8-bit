"""Pruebas de la campaña de Marketing: recomendación, aprobación y publicación (sin internet)."""

import io
import json
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest import mock

from server import marketing_campaigns as campaigns
from server import office_integrations as integrations

ZONE = timezone(timedelta(hours=-6))
NOW = datetime(2026, 12, 17, 10, 0, tzinfo=ZONE)  # jueves
SIGNALS = {
    "services": [{"name": "Ajuste de vestido", "quantity": 14, "previous": 10},
                 {"name": "Bastilla", "quantity": 22, "previous": 21}],
    "channels": [{"channel": "facebook", "clients": 6}, {"channel": "referral", "clients": 4},
                 {"channel": "none", "clients": 9}],
    "reasons": [{"reason": "speed", "clients": 5}, {"reason": "quality", "clients": 2}],
    "weekdays": [9, 4, 8, 7, 10, 12, 0],
}
GOOD_TEXT = "Tu prenda como nueva en Nancy Couture.\n\nEscríbenos para apartar tu lugar."


def draft(**changes):
    active = {"id": "c-0123456789ab", "createdAt": NOW.isoformat(timespec="seconds"), "status": "draft",
              "service": "Ajuste de vestido", "reasons": [{"figure": "+40\u00a0%", "text": "Creció."}],
              "suggestedAt": "2026-12-21T19:00", "writer": "plantilla", "text": GOOD_TEXT, "photo": None,
              "approvedBy": None, "approvedAt": None}
    active.update(changes)
    return {"revision": 3, "active": active, "history": []}


def approved(**changes):
    values = {"status": "approved", "approvedBy": "Uriel", "approvedAt": NOW.isoformat(timespec="seconds")}
    return draft(**{**values, **changes})


def act(current, **payload):
    publisher = payload.pop("publisher", lambda text, photo, when: "111_222")
    mentions = payload.pop("mentions_client", lambda text: False)
    return campaigns.apply_action(current, payload, now=NOW, actor="Uriel", mentions_client=mentions,
                                  publisher=publisher)


class RecommendationTests(unittest.TestCase):
    def test_uses_growth_channel_reason_and_quiet_day(self):
        found = campaigns.recommend(SIGNALS, NOW)
        self.assertEqual(found["service"], "Ajuste de vestido")
        self.assertEqual(found["angle"], "speed")
        figures = [reason["figure"] for reason in found["reasons"]]
        self.assertEqual(figures, ["+40\u00a0%", "6 de 10", "Rapidez", "Martes"])
        self.assertEqual(found["suggestedAt"], "2026-12-21T19:00")  # el lunes, víspera del martes flojo

    def test_without_data_recommends_the_workshop(self):
        found = campaigns.recommend(None, NOW)
        self.assertEqual(found["service"], campaigns.DEFAULT_SERVICE)
        self.assertEqual(found["reasons"][-1]["figure"], "Sin datos")
        self.assertEqual(found["suggestedAt"], "2026-12-18T19:00")

    def test_top_service_when_nothing_grew(self):
        found = campaigns.recommend({"services": [{"name": "Bastilla", "quantity": 5, "previous": 9}]}, NOW)
        self.assertEqual(found["service"], "Bastilla")
        self.assertEqual(found["reasons"][0]["figure"], "5")

    def test_same_day_after_six_moves_to_next_week(self):
        monday_night = datetime(2026, 12, 21, 20, 0, tzinfo=ZONE)
        self.assertEqual(campaigns.recommend(SIGNALS, monday_night)["suggestedAt"], "2026-12-28T19:00")

    def test_template_never_mentions_money(self):
        for angle in ("quality", "speed", "proximity", "price"):
            text = campaigns.template_text({"service": "ajuste de vestido", "angle": angle})
            with self.subTest(angle=angle):
                self.assertFalse(campaigns.mentions_money(text))
                self.assertTrue(text.startswith(("Ajuste", "¿Lo", "Tu taller")))


class WriterTests(unittest.TestCase):
    rec = {"service": "Ajuste de vestido", "angle": "quality"}

    def test_ollama_text_is_used_and_cleaned(self):
        text, writer = campaigns.write_text(self.rec, lambda prompt: '  "Tu vestido, a tu medida.\r\n\r\n\r\nEscríbenos."  ')
        self.assertEqual((text, writer), ("Tu vestido, a tu medida.\n\nEscríbenos.", "ollama"))

    def test_falls_back_to_template(self):
        for reply in (None, "", "Ajuste por $150", "Con 20 % de descuento", "Llama al 81 1234 5678", "x" * 800):
            with self.subTest(reply=reply):
                self.assertEqual(campaigns.write_text(self.rec, lambda prompt, reply=reply: reply)[1], "plantilla")

        def broken(prompt):
            raise OSError("sin Ollama")
        self.assertEqual(campaigns.write_text(self.rec, broken)[1], "plantilla")
        self.assertEqual(campaigns.write_text(self.rec, None)[1], "plantilla")

    def test_prompt_has_no_client_data_and_the_rules(self):
        prompt = campaigns.writer_prompt(self.rec)
        self.assertIn("Ajuste de vestido", prompt)
        self.assertIn("No menciones precios", prompt)


class ActionTests(unittest.TestCase):
    def test_new_campaign_keeps_photo_and_refuses_over_approved(self):
        rec = campaigns.recommend(SIGNALS, NOW)
        created = campaigns.new_campaign(draft(photo="a" * 64 + ".jpg"), rec, GOOD_TEXT, "ollama", NOW)
        self.assertEqual(created["photo"], "a" * 64 + ".jpg")
        self.assertEqual(created["status"], "draft")
        campaigns.validate_active(created)
        with self.assertRaises(campaigns.CampaignError) as error:
            campaigns.new_campaign(approved(), rec, GOOD_TEXT, "ollama", NOW)
        self.assertEqual(error.exception.status, 409)

    def test_edit_only_while_draft(self):
        updated = act(draft(), action="edit", text="  Nuevo texto\r\n")
        self.assertEqual((updated["active"]["text"], updated["revision"]), ("Nuevo texto", 4))
        for text in ("", "   ", None, "x" * 1501):
            with self.subTest(text=text), self.assertRaises(campaigns.CampaignError):
                act(draft(), action="edit", text=text)
        with self.assertRaises(campaigns.CampaignError):
            act(approved(), action="edit", text="Otro")

    def test_approve_requires_reading_photo_and_clean_text(self):
        with self.assertRaises(campaigns.CampaignError):
            act(draft(), action="approve")
        with self.assertRaises(campaigns.CampaignError):
            act(draft(photo="b" * 64 + ".png"), action="approve", read=True)
        with self.assertRaises(campaigns.CampaignError):
            act(draft(text="Solo $99 esta semana"), action="approve", read=True)
        with self.assertRaises(campaigns.CampaignError):
            act(draft(), action="approve", read=True, mentions_client=lambda text: True)
        done = act(draft(photo="b" * 64 + ".png"), action="approve", read=True, photoOk=True)["active"]
        self.assertEqual((done["status"], done["approvedBy"]), ("approved", "Uriel"))

    def test_reopen_and_discard(self):
        reopened = act(approved(), action="reopen")["active"]
        self.assertEqual((reopened["status"], reopened["approvedBy"], reopened["approvedAt"]), ("draft", None, None))
        self.assertIsNone(act(draft(), action="discard")["active"])
        with self.assertRaises(campaigns.CampaignError):
            act(campaigns.empty_campaigns(), action="discard")
        with self.assertRaises(campaigns.CampaignError):
            act(draft(), action="borrar-todo")

    def test_publish_now_and_scheduled(self):
        calls = []

        def publisher(text, photo, when):
            calls.append((text, photo, when))
            return "111_222"
        now = act(approved(), action="publish", when="now", publisher=publisher)
        self.assertIsNone(now["active"])
        self.assertEqual(now["history"][0]["postId"], "111_222")
        self.assertIsNone(now["history"][0]["scheduledFor"])
        later = act(approved(), action="publish", when="2026-12-21T19:00", publisher=publisher)
        self.assertEqual(later["history"][0]["scheduledFor"], "2026-12-21T19:00")
        self.assertEqual(calls[0], (GOOD_TEXT, None, None))
        self.assertEqual(calls[1][2], int(datetime(2026, 12, 21, 19, 0, tzinfo=ZONE).timestamp()))

    def test_publish_rules(self):
        for when in ("2026-12-17T10:05", "2027-01-20T10:00", "mañana", None, "2026-02-30T10:00"):
            with self.subTest(when=when), self.assertRaises(campaigns.CampaignError):
                act(approved(), action="publish", when=when)
        with self.assertRaises(campaigns.CampaignError):
            act(draft(), action="publish", when="now")
        with self.assertRaises(campaigns.CampaignError) as error:
            act(approved(), action="publish", when="now", publisher=lambda *args: "<script>")
        self.assertEqual(error.exception.status, 502)

    def test_history_is_capped(self):
        current = approved()
        entry = {"id": "c-aaaaaaaaaaaa", "text": "Hola", "postId": "1_2", "publishedAt": NOW.isoformat(),
                 "scheduledFor": None, "approvedBy": "Uriel", "photo": False}
        current["history"] = [entry] * campaigns.HISTORY_LIMIT
        self.assertEqual(len(act(current, action="publish", when="now")["history"]), campaigns.HISTORY_LIMIT)


class ValidationTests(unittest.TestCase):
    def test_valid_files(self):
        campaigns.validate_campaigns(campaigns.empty_campaigns())
        campaigns.validate_campaigns(draft())
        campaigns.validate_campaigns(approved())

    def test_invalid_files(self):
        bad = [
            {"revision": 0, "active": None},
            dict(draft(), revision=-1),
            draft(status="published"),
            draft(id="../../x"),
            draft(photo="../../secreto.png"),
            draft(text=""),
            draft(approvedBy="Uriel"),
            approved(approvedAt=None),
            draft(suggestedAt="2026-12-21 19:00"),
            draft(reasons=[{"figure": "1"}]),
            dict(draft(), history=[{"id": "c-aaaaaaaaaaaa"}]),
        ]
        for config in bad:
            with self.subTest(config=config), self.assertRaises(ValueError):
                campaigns.validate_campaigns(config)


class MissionTests(unittest.TestCase):
    def entry(self, day, scheduled=None):
        return {"id": "c-aaaaaaaaaaaa", "text": "Hola", "postId": "1_2",
                "publishedAt": datetime.combine(day, datetime.min.time(), ZONE).isoformat(),
                "scheduledFor": scheduled, "approvedBy": "Uriel", "photo": False}

    def test_streak_counts_consecutive_weeks(self):
        today = date(2026, 12, 17)
        history = [self.entry(today), self.entry(today - timedelta(days=7)), self.entry(today - timedelta(days=15)),
                   self.entry(today - timedelta(days=35))]
        found = campaigns.mission({"revision": 1, "active": None, "history": history}, today)
        self.assertEqual(found, {"done": True, "streak": 3, "step": 1})

    def test_streak_survives_until_this_week_ends(self):
        today = date(2026, 12, 17)
        history = [self.entry(today - timedelta(days=7), scheduled="2026-12-30T19:00")]
        found = campaigns.mission({"revision": 1, "active": draft()["active"], "history": history}, today)
        self.assertEqual(found, {"done": False, "streak": 1, "step": 2})
        self.assertEqual(campaigns.mission(approved(), today)["step"], 3)


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.close()


class FacebookPublishTests(unittest.TestCase):
    def publish(self, reply, **kwargs):
        sent = []

        def fake_open(request, timeout):
            sent.append(request)
            return FakeResponse(json.dumps(reply).encode())
        with mock.patch.object(integrations, "read_secret", return_value="TOKEN123"), \
                mock.patch.object(integrations.GRAPH_OPENER, "open", side_effect=fake_open):
            result = integrations.facebook_publish("nancy-couture", "12345", "Hola", **kwargs)
        return result, sent[0]

    def test_text_post_and_schedule(self):
        post_id, request = self.publish({"id": "12345_678"}, scheduled=1797901200)
        self.assertEqual(post_id, "12345_678")
        self.assertTrue(request.full_url.endswith("/12345/feed"))
        self.assertIn(b"scheduled_publish_time=1797901200", request.data)
        self.assertIn(b"published=false", request.data)
        self.assertEqual(request.get_header("Authorization"), "Bearer TOKEN123")

    def test_photo_post_uses_caption(self):
        photo = b"\xff\xd8\xff" + b"0" * 20
        post_id, request = self.publish({"id": "999", "post_id": "12345_999"}, photo=photo)
        self.assertEqual(post_id, "12345_999")
        self.assertTrue(request.full_url.endswith("/12345/photos"))
        self.assertIn(b'name="caption"', request.data)
        self.assertIn(photo, request.data)

    def test_rejects_bad_photo_reply_and_missing_token(self):
        with self.assertRaises(integrations.ProviderError):
            self.publish({"id": "1"}, photo=b"GIF89a")
        with self.assertRaises(integrations.ProviderError):
            self.publish({"id": "<script>"})
        with mock.patch.object(integrations, "read_secret", return_value=""), \
                self.assertRaises(integrations.ProviderError):
            integrations.facebook_publish("nancy-couture", "12345", "Hola")

    def test_photo_kind(self):
        self.assertEqual(integrations.photo_kind(b"\x89PNG\r\n\x1a\nxx")[0], "image/png")
        self.assertIsNone(integrations.photo_kind(b"<svg>"))


class OllamaTests(unittest.TestCase):
    def test_missing_ollama_returns_none(self):
        with mock.patch.object(integrations.GRAPH_OPENER, "open", side_effect=OSError("apagado")):
            self.assertIsNone(integrations.ollama_write("hola"))
            self.assertEqual(integrations.ollama_status()["running"], False)

    def test_model_name_from_environment(self):
        with mock.patch.dict("os.environ", {"NANCY_OLLAMA_MODEL": "llama3.2:3b"}):
            self.assertEqual(integrations.ollama_model(), "llama3.2:3b")
        with mock.patch.dict("os.environ", {"NANCY_OLLAMA_MODEL": "../../malo; rm"}):
            self.assertEqual(integrations.ollama_model(), integrations.OLLAMA_DEFAULT_MODEL)


if __name__ == "__main__":
    unittest.main()
