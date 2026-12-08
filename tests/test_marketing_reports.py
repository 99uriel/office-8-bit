"""Pruebas de los reportes de Marketing capturados a mano."""

import copy
import unittest

from server import marketing_reports as reports

FB = {"provider": "facebook", "endDate": "2026-11-30", "metrics": {"views": 120, "reach": 80}}
GOOGLE = {"provider": "google", "endDate": "2026-11-30", "metrics": {"websiteClicks": 0}}


def with_changes(base, **changes):
    value = copy.deepcopy(base)
    value.update(changes)
    return value


class ValidateReportTests(unittest.TestCase):
    def assertInvalid(self, report):
        with self.assertRaises(ValueError):
            reports.validate_report(report)

    def test_valid_reports(self):
        reports.validate_report(FB)
        reports.validate_report(GOOGLE)

    def test_zero_is_a_valid_value(self):
        reports.validate_report(with_changes(FB, metrics={"views": 0}))

    def test_required_fields_and_provider(self):
        self.assertInvalid("no es dict")
        self.assertInvalid({"provider": "facebook", "endDate": "2026-11-30"})
        self.assertInvalid(with_changes(FB, extra=1))
        self.assertInvalid(with_changes(FB, provider="instagram"))
        self.assertInvalid(with_changes(FB, provider=["facebook"]))

    def test_end_date_must_be_a_real_iso_date(self):
        for value in ("30/11/2026", "2026-2-3", "2026-02-30", "2026-13-01", 20261130, None):
            with self.subTest(value=value):
                self.assertInvalid(with_changes(FB, endDate=value))

    def test_metrics_must_belong_to_the_provider(self):
        self.assertInvalid(with_changes(FB, metrics={}))
        self.assertInvalid(with_changes(FB, metrics={"websiteClicks": 1}))
        self.assertInvalid(with_changes(GOOGLE, metrics={"views": 1}))
        self.assertInvalid(with_changes(FB, metrics=[1, 2]))

    def test_metrics_must_be_safe_non_negative_integers(self):
        for value in (-1, 1.5, True, "10", None, reports.MAX_SAFE_INTEGER + 1):
            with self.subTest(value=value):
                self.assertInvalid(with_changes(FB, metrics={"views": value}))
        reports.validate_report(with_changes(FB, metrics={"views": reports.MAX_SAFE_INTEGER}))


class ValidateMarketingTests(unittest.TestCase):
    def test_empty_and_filled_files_are_valid(self):
        reports.validate_marketing(reports.empty_marketing())
        reports.validate_marketing({"revision": 2, "reports": [FB, GOOGLE]})

    def test_invalid_files(self):
        cases = (
            [],
            {"revision": 0},
            {"revision": 0, "reports": [], "extra": 1},
            {"revision": -1, "reports": []},
            {"revision": True, "reports": []},
            {"revision": 0, "reports": {}},
            {"revision": 0, "reports": [FB, copy.deepcopy(FB)]},
            {"revision": 0, "reports": [with_changes(FB, provider="tiktok")]},
        )
        for config in cases:
            with self.subTest(config=config), self.assertRaises(ValueError):
                reports.validate_marketing(config)

    def test_same_date_for_different_providers_is_allowed(self):
        reports.validate_marketing({"revision": 0, "reports": [FB, GOOGLE]})


class PutReportTests(unittest.TestCase):
    def test_adds_and_sorts_newest_first(self):
        older = with_changes(FB, endDate="2026-10-31")
        current = {"revision": 4, "reports": [older]}
        updated = reports.put_report(current, FB)
        self.assertEqual(updated["revision"], 5)
        self.assertEqual([item["endDate"] for item in updated["reports"]], ["2026-11-30", "2026-10-31"])
        self.assertEqual(current, {"revision": 4, "reports": [older]})

    def test_same_provider_and_date_replaces_the_report(self):
        corrected = with_changes(FB, metrics={"views": 999})
        updated = reports.put_report({"revision": 1, "reports": [FB, GOOGLE]}, corrected)
        self.assertEqual(len(updated["reports"]), 2)
        facebook = [item for item in updated["reports"] if item["provider"] == "facebook"][0]
        self.assertEqual(facebook["metrics"], {"views": 999})

    def test_revision_overflow_is_rejected(self):
        with self.assertRaises(ValueError):
            reports.put_report({"revision": reports.MAX_SAFE_INTEGER, "reports": []}, FB)


class ParseSubmissionTests(unittest.TestCase):
    def test_valid_submission(self):
        revision, report = reports.parse_report_submission({**FB, "revision": 3})
        self.assertEqual(revision, 3)
        self.assertEqual(report, FB)

    def test_invalid_submissions(self):
        cases = (
            dict(FB),
            {**FB, "revision": -1},
            {**FB, "revision": "3"},
            {**FB, "revision": 0, "extra": 1},
            {**with_changes(FB, endDate="2026-02-30"), "revision": 0},
        )
        for payload in cases:
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                reports.parse_report_submission(payload)


class HistoricalReportsTests(unittest.TestCase):
    HISTORICAL = {
        "provider": "google", "title": "Resumen de noviembre", "period": "Noviembre 2026",
        "metrics": [{"label": "Clics al sitio", "value": 42}, {"label": "Llamadas", "value": 7, "approximate": True}],
    }

    def test_valid_history(self):
        reports.validate_historical_reports([])
        reports.validate_historical_reports([self.HISTORICAL])

    def test_invalid_history(self):
        cases = (
            {},
            [with_changes(self.HISTORICAL, metrics=[])],
            [with_changes(self.HISTORICAL, title="   ")],
            [with_changes(self.HISTORICAL, provider="tiktok")],
            [with_changes(self.HISTORICAL, metrics=[{"label": "Clics", "value": -1}])],
            [with_changes(self.HISTORICAL, metrics=[{"label": "Clics", "value": 1, "approximate": "sí"}])],
            [with_changes(self.HISTORICAL, metrics=[{"label": "", "value": 1}])],
        )
        for value in cases:
            with self.subTest(value=value), self.assertRaises(ValueError):
                reports.validate_historical_reports(value)


if __name__ == "__main__":
    unittest.main()
