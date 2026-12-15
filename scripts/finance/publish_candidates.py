"""Package reviewed candidate editions locally, without publishing or deploying."""
import argparse
import base64
import gzip
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from national import STATES


def package(current, jersey, history, retrieved):
    rows = []
    seen = set()
    for source, year, entries in [
        ("2026", "2026", current), ("NJ", "2025", jersey), ("DIME", None, history["rows"])
    ]:
        for item in entries:
            if set(item) != {"name", "id", "office", "state", "url"} or not all(
                    isinstance(v, str) and v.strip() for v in item.values()):
                raise ValueError("Incomplete or unexpected candidate fields")
            link = urlsplit(item["url"])
            if (link.scheme != "https" or not link.hostname or item["id"] in seen
                    or item["state"] not in STATES or "@" in item["name"]):
                raise ValueError("Invalid candidate entry")
            if source != "DIME" and (item["state"] == "NJ") != (source == "NJ"):
                raise ValueError("Unexpected New Jersey coverage")
            seen.add(item["id"])
            rows.append({**item, "year":year or item["id"].split("|")[1], "historical":year is None})
    for history_flag in (False, True):
        if {r["state"] for r in rows if r["historical"] == history_flag} != STATES:
            raise ValueError("Missing state in candidate edition")
    raw = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    return dict(retrieved=date.fromisoformat(retrieved).isoformat(), count=len(rows),
                records=base64.b64encode(gzip.compress(raw, mtime=0)).decode())


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("folder", type=Path)
    cli.add_argument("retrieved")
    args = cli.parse_args()
    edition = package(*(json.loads((args.folder / name).read_bytes())
                        for name in ("candidates.json", "nj.json", "history.json")), args.retrieved)
    Path("packages/core/src/capabilities/election-edition.json").write_text(
        json.dumps(edition, separators=(",", ":")) + "\n", encoding="utf8")
    print(edition["count"], "state candidate records")
