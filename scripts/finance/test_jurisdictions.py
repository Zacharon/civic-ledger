import unittest
from unittest.mock import patch

import jurisdictions as wa


def campaign(num, kind="Local", office="MAYOR"):
    return dict(id=f"ca-2025-{num}", election_year="2025", filer_id="ABC",
                filer_name="Example", office=office, jurisdiction_type=kind,
                jurisdiction="Example jurisdiction", jurisdiction_code=str(num),
                has_reports=True, contributions_amount="0", debts_amount="-4.15",
                candidate_email="excluded@example.invalid", committee_city="Elsewhere")


class WashingtonCampaigns(unittest.TestCase):
    def test_amounts_and_projection(self):
        row = wa.normalize(campaign(1))
        self.assertEqual(row["cents"]["contributions"], 0)
        self.assertEqual(row["cents"]["debts"], -415)
        self.assertIsNone(row["cents"]["expenditures"])
        self.assertNotIn("candidate_email", row)
        self.assertNotIn("committee_city", row)
        self.assertTrue(row["source"].endswith("?id=ca-2025-1"))
        for bad in ("NaN", "0.001", 4.32, "", "1e2"):
            with self.assertRaises(ValueError):
                wa.cents(bad)

    def test_candidate_office(self):
        self.assertEqual(wa.classify("Local", "COUNTY COUNCIL MEMBER"), "county")
        self.assertEqual(wa.classify("Local", "CITY COUNCIL MEMBER"), "municipal")
        self.assertEqual(wa.classify("Local", "FIRE COMMISSIONER"), "other-local")
        self.assertEqual(wa.classify("Judicial", "MUNICIPAL COURT JUDGE"), "judicial")
        self.assertEqual(wa.classify(None, "MAYOR"), "unknown")

    @patch.object(wa, "query")
    def test_edition_guards(self, query):
        rows = [campaign(1), campaign(2), campaign(3, office="COUNTY AUDITOR"),
                campaign(4, office="COUNTY SHERIFF"), campaign(5, "Legislative", "STATE SENATOR"),
                campaign(6, "Statewide", "GOVERNOR")]
        query.side_effect = [[{"total": "6"}], rows]
        self.assertEqual(wa.collect()["coverage"]["county"]["jurisdictionsWithAmounts"], 2)
        for size, data in [(7, rows), (6, rows[:-1] + [rows[0]]), (5, rows[:-1]),
                           (0, []), (wa.LIMIT, rows)]:
            query.side_effect = [[{"total": str(size)}], data]
            with self.assertRaises(ValueError):
                wa.collect()
