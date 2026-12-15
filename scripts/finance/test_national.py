"""Offline cross-checks of the reviewed editions served by the site."""
import base64
import gzip
import json
import unittest
from pathlib import Path
from national import STATES
from publish_candidates import package


def rows(filename):
    folder = Path(__file__).resolve().parents[2] / "packages/core/src/capabilities"
    edition = json.loads((folder / filename).read_bytes())
    return json.loads(gzip.decompress(base64.b64decode(edition["records"], validate=True)))


class NationalCoverage(unittest.TestCase):
    def test_current_and_historical_indexes_each_cover_all_states(self):
        candidates = rows("election-edition.json")
        self.assertEqual(len(candidates), len({r["id"] for r in candidates}))
        for historical in (True, False):
            group = [r for r in candidates if r["historical"] == historical]
            self.assertEqual({r["state"] for r in group}, STATES)
        self.assertEqual({r["state"] for r in candidates if r["year"] == "2025"}, {"NJ"})
        self.assertFalse(any("@" in r["name"] for r in candidates))

    def test_federal_receipts_by_mailing_state(self):
        committees = rows("committee-data.json")
        self.assertEqual(len(committees), len({r["id"] for r in committees}))
        self.assertTrue(STATES <= {r["state"] for r in committees if r["receipts"] is not None})
        for r in committees:
            if r["future"] or not r["through"]:
                self.assertIsNone(r["receipts"])

    def test_partial_or_empty_editions_cannot_replace_reviewed_data(self):
        with self.assertRaisesRegex(ValueError, "Missing state"):
            package([], [], {"rows": []}, "2026-12-15")
