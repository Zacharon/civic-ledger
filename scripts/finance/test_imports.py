import base64
import gzip
import json
import tempfile
import unittest
from pathlib import Path

from import_states import SOURCES, build
from review import verified


class StateIndexes(unittest.TestCase):
    row = dict(id="001", name="Test", office="Filer", url="https://example.org/", address="omit")

    def test_coverage(self):
        portals = Path(__file__).resolve().parents[2] / "packages/core/src/capabilities/finance-portals.json"
        self.assertEqual(set(SOURCES), {p["state"] for p in json.loads(portals.read_bytes())})

    def test_only_allowed_fields_and_deterministic_order(self):
        rows = [self.row, dict(self.row, id="002")]
        a = build("CO", 2026, rows)
        self.assertEqual(a["sha256"], build("CO", 2026, reversed(rows))["sha256"])
        decoded = json.loads(gzip.decompress(base64.b64decode(a["records"])))
        self.assertEqual(decoded[0]["id"], "001")
        self.assertNotIn("address", decoded[0])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "CO.json"
            path.write_text(json.dumps(a))
            self.assertEqual(verified(path), a)
            path.write_text(json.dumps(dict(a, count=1)))
            with self.assertRaises(ValueError):
                verified(path)

    def test_never_publish_broken_or_empty_pages(self):
        for rows in ([], [self.row, self.row], [dict(self.row, id=" ")],
                     [dict(self.row, url="javascript:alert(1)")]):
            with self.assertRaises(ValueError):
                build("CO", 2026, rows)
