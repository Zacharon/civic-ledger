import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import cities


class CityTests(unittest.TestCase):
    def setUp(self):
        self.row = dict(row_key="a", label="Committee", dollars="-2.03",
                        posted="2025-06-01T00:00:00.000", phone="private")

    def collect(self, pages):
        def fetch(url, **params):
            return pages.pop(0)
        return cities.collect("LA", "contribution", cities.FEEDS["LA"][0], "2026-01-01", fetch)

    def test_projection_keeps_unknown_ids_and_negative_amounts(self):
        summary = [dict(total="1", latest="v1")]
        source, [item] = self.collect([summary, [self.row], summary])
        self.assertEqual(source["missingFilerId"], 1)
        self.assertEqual(item["amountCents"], -203)
        self.assertNotIn("phone", item)
        self.assertIn("schedule='A'", source["filter"])
        self.assertIn("m6g2-gc6c", source["url"])

    @patch.object(cities, "PAGE", 1)
    def test_page_integrity(self):
        summary = [dict(total="2", latest="v1")]
        changed = [dict(total="2", latest="v2")]
        other = [dict(self.row, row_key="b")]
        for second, final in (([], summary), ([self.row], summary), (other, changed)):
            with self.assertRaises(ValueError):
                self.collect([summary, [self.row], second, final])
        self.assertEqual(len(self.collect([summary, [self.row], other, summary])[1]), 2)

    def test_bad_amounts_and_dates(self):
        for bad in (dict(dollars="1.234"), dict(dollars="NaN"), dict(posted="2026-01-01"),
                    dict(posted="2024-12-01"), dict(row_key=""), dict(label=" ")):
            with self.assertRaises(ValueError):
                cities.normalize(dict(self.row, **bad), "LA", "source", "contribution", "2026-01-01")

    def test_nyc_candidate_scope(self):
        row = dict(self.row, label="Smith", candfirst="Jordan", committee="Q", election="2025")
        item = cities.normalize(row, "NYC", "source", "expenditure", "2026-01-01")
        self.assertEqual((item["name"], item["committee"], item["election"]),
                         ("Smith, Jordan", "Q", "2025"))

    def test_sf_rebuild(self):
        with self.assertRaises(ValueError):
            cities.guard("SF", datetime(2026, 1, 1, 15, 59, tzinfo=timezone.utc))
        cities.guard("SF", datetime(2026, 1, 1, 16, tzinfo=timezone.utc))

    def test_reporting_jurisdiction_is_not_a_donor_address(self):
        row = dict(self.row, jurisdiction="CITY OF SPOKANE", contributor_city="Seattle",
                   contributor_address="private", cash_or_in_kind="In kind")
        item = cities.normalize(row, "WA", "kv7h-kjye", "contribution", "2026-01-01")
        self.assertEqual(item["jurisdiction"], "CITY OF SPOKANE")
        self.assertIsNone(item["jurisdiction_county"])
        self.assertEqual(item["cash_or_in_kind"], "In kind")
        self.assertNotIn("contributor_city", item)
        self.assertNotIn("contributor_address", item)
