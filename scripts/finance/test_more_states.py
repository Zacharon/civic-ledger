import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

import more_states as finance


CT = (b"Committee ID,Committee,Committee Type,Report ID,Section Name,Transaction Date,"
      b"File To State,Amount,Street Address,Contributor Name\r\n"
      b"001,Committee,Party,R1,Receipts,01/05/2026,01/13/2026,-0.25,Hidden,Excluded\r\n")


class StateTransactions(unittest.TestCase):
    def test_receipt_projection(self):
        row, = finance.records("CT", "Receipts.csv", CT)
        self.assertEqual((row["row"], row["filer"], row["report"], row["amountCents"]),
                         (1, "001", "R1", -25))
        self.assertIsNone(row["status"])
        self.assertNotIn("Hidden", str(row))
        self.assertNotIn("Excluded", str(row))

    def test_reject_partial_edition(self):
        with tempfile.TemporaryDirectory() as path:
            for raw in (CT, CT[:-2], CT.replace(b"-0.25", b"1.001"), CT.replace(b",Hidden", b"")):
                with self.subTest(length=len(raw)), self.assertRaises(ValueError):
                    # Even a structurally valid one-row file falls below the archive floor.
                    with patch.dict(finance.FILES, {"CT": {"Receipts.csv": 2}}):
                        finance.collect("CT", Path(path), lambda _: raw)
                self.assertEqual(list(Path(path).iterdir()), [])

    def test_nebraska_repeated_id_and_missing_amount(self):
        line = (b"1,Committee,Party,9,Ind. Expend. Contributor Source over $250,"
                b"01/05/2026,01/06/2026,,N\r\n")
        raw = io.BytesIO()
        with ZipFile(raw, "w") as archive:
            archive.writestr("Expenditure.csv",
                             b"Org ID,Filer Name,Filer Type,Expenditure ID,Expenditure Transaction Type,"
                             b"Expenditure Date,Filed Date,Expenditure Amount,Amended\r\n" + line * 2)
        rows = list(finance.records("NE", "Expenditure.csv.zip", raw.getvalue()))
        self.assertEqual([r["row"] for r in rows], [1, 2])
        self.assertEqual([r["amountCents"] for r in rows], [None, None])
        with self.assertRaises(ValueError):
            list(finance.records("NE", "Other.csv.zip", raw.getvalue()))

    def test_loan_payment_uses_payment_fields(self):
        row = finance.normalize("CO", "Loan.csv", dict(
            Type="P", CO_ID="1", CommitteeName="Test", CommitteeType="Candidate", RecordID="2",
            LoanSourceType="Candidate", PaymentAmount="20", LoanAmount="800",
            PaymentDate="2026-03-03", FiledDate="2026-03-05", LoanDate="2025-09-09",
            Amended="N", Amendment="Y", AmendedRecordID="3"))
        self.assertEqual((row["amountCents"], row["day"], row["amendment"]), (2000, "2026-03-03", True))


class DownloadRetryTest(unittest.TestCase):
    URL = "https://example.gov/file.zip"

    class Response:
        status = 200
        url = "https://example.gov/file.zip"
        headers = {"Content-Length": "3"}

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self, size):
            return b"abc"

    def test_retries_a_timeout_then_succeeds(self):
        calls, pauses = [], []

        def opener(url, timeout):
            calls.append(url)
            if len(calls) == 1:
                raise TimeoutError("timed out")
            return self.Response()

        data = finance.download(self.URL, opener=opener, pause=pauses.append)
        self.assertEqual(data, b"abc")
        self.assertEqual(len(calls), 2)
        self.assertEqual(pauses, [5])

    def test_gives_up_after_three_attempts(self):
        calls = []

        def opener(url, timeout):
            calls.append(url)
            raise TimeoutError("timed out")

        with self.assertRaises(TimeoutError):
            finance.download(self.URL, opener=opener, pause=lambda _: None)
        self.assertEqual(len(calls), 3)

    def test_does_not_retry_a_client_error(self):
        calls = []

        def opener(url, timeout):
            calls.append(url)
            raise finance.HTTPError(url, 404, "Not Found", {}, None)

        with self.assertRaises(finance.HTTPError):
            finance.download(self.URL, opener=opener, pause=lambda _: None)
        self.assertEqual(len(calls), 1)
