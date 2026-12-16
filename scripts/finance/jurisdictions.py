"""Collect Washington PDC candidate campaign summaries for noncommercial review."""
import argparse
import hashlib
import json
import re
import time
from collections import Counter
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen


SOURCE = "https://data.wa.gov/resource/3h9x-7bvm.json"
WHERE = "filer_type='CA' AND election_year >= 2024"
LIMIT = 50000
AMOUNTS = ("contributions", "expenditures", "carryforward", "loans", "debts",
           "pledges", "independent_expenditures_for", "independent_expenditures_against")
FIELDS = ("id", "election_year", "filer_id", "filer_name", "office", "position",
          "jurisdiction", "jurisdiction_type", "jurisdiction_code", "jurisdiction_county",
          "has_reports", "reporting_option", "candidate_committee_status")


def query(**options):
    url = SOURCE + "?" + urlencode({"$" + k: v for k, v in options.items()})
    for attempt in range(3):
        try:
            with urlopen(url, timeout=90) as response:
                return json.load(response)
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def cents(value):
    if value is None:
        return None
    if not isinstance(value, str) or not re.fullmatch(r"-?[0-9]{1,13}(?:\.[0-9]{1,2})?", value):
        raise ValueError("Invalid PDC dollar value")
    return int(Decimal(value) * 100)


def classify(kind, office):
    if kind in {"Legislative", "Statewide"}:
        return "state"
    if kind == "Local":
        if office.startswith("COUNTY "):
            return "county"
        if office.startswith("CITY ") or office == "MAYOR":
            return "municipal"
        return "other-local"
    if kind == "Judicial":
        return "judicial"
    if kind == "Appointed":
        return "appointed"
    return "unknown"


def normalize(item):
    row = {key: item.get(key) for key in FIELDS}
    for key in FIELDS:
        if key == "has_reports":
            if type(row[key]) is not bool:
                raise ValueError("Missing or invalid PDC reporting flag")
        elif row[key] is None and key in {"jurisdiction_county", "jurisdiction_type",
                                         "position", "reporting_option", "candidate_committee_status"}:
            continue
        elif not isinstance(row[key], str) or not row[key].strip() or "@" in row[key]:
            raise ValueError("Invalid PDC field " + key)
    if (not re.fullmatch(r"[0-9]{4}", row["election_year"]) or int(row["election_year"]) < 2024
            or not re.fullmatch("ca-" + row["election_year"] + "-[0-9]+", row["id"])):
        raise ValueError("Invalid PDC candidate campaign key")
    row["level"] = classify(row["jurisdiction_type"], row["office"])
    row["source"] = SOURCE + "?id=" + row["id"]
    row["cents"] = {key: cents(item.get(key + "_amount")) for key in AMOUNTS}
    return row


def collect():
    select = ",".join((*FIELDS, *(key + "_amount" for key in AMOUNTS)))
    expected = int(query(select="count(*) as total", where=WHERE)[0]["total"])
    if not 0 < expected < LIMIT:
        raise ValueError("Empty or oversized PDC edition")
    data = query(select=select, where=WHERE, order="id", limit=LIMIT)
    if not isinstance(data, list) or len(data) != expected:
        raise ValueError("PDC result truncated or changed during collection")
    rows = [normalize(item) for item in data]
    if len({row["id"] for row in rows}) != expected:
        raise ValueError("Duplicate PDC campaign")
    coverage = {}
    for level, count in sorted(Counter(row["level"] for row in rows).items()):
        group = [r for r in rows if r["level"] == level]
        reported = [r for r in group if r["cents"]["contributions"] is not None
                    or r["cents"]["expenditures"] is not None]
        coverage[level] = {
            "campaigns": count,
            "jurisdictions": len({r["jurisdiction_code"] for r in group}),
            "withAmounts": len(reported),
            "jurisdictionsWithAmounts": len({r["jurisdiction_code"] for r in reported}),
        }
    for level in ("state", "county", "municipal"):
        if coverage.get(level, {}).get("jurisdictionsWithAmounts", 0) < 2:
            raise ValueError("Missing PDC financial coverage for " + level)
    raw = json.dumps(rows, sort_keys=True, separators=(",", ":")).encode()
    return {
        "publisher": "Washington Public Disclosure Commission",
        "source": SOURCE,
        "condition": "Noncommercial review only. See PDC release condition.",
        "filter": WHERE,
        "retrieved": datetime.now(timezone.utc).isoformat(),
        "count": len(rows),
        "coverage": coverage,
        "sha256": hashlib.sha256(raw).hexdigest(),
        "records": rows,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("folder", type=Path)
    folder = cli.parse_args().folder
    edition = collect()
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "wa-campaigns.json").open("x", encoding="utf8") as output:
        json.dump(edition, output, sort_keys=True, separators=(",", ":"))
    print(edition["count"], edition["coverage"])
