"""Collect state filing indexes independently. Only successful editions are promotable."""
import argparse
import base64
import gzip
import hashlib
import importlib
import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

SOURCES = {code: module for module, codes in {
    "colorado": "CO", "west": "AZ CA ID OR TX", "midwest": "IL MI MN OH WI",
    "east": "FL LA MA NC PA",
}.items() for code in codes.split()}


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()


def build(state, year, rows):
    entries = {}
    for raw in rows:
        item = {key: raw[key].strip() for key in ("id", "name", "office", "url")}
        link = urlsplit(item["url"])
        if (not all(item.values()) or link.scheme != "https" or not link.hostname
                or link.username or link.password or item["id"] in entries):
            raise ValueError("Incomplete row, unsafe source URL or repeated identifier")
        entries[item["id"]] = item
    if not entries:
        raise ValueError("No filing records returned")
    payload = encode([entries[key] for key in sorted(entries)])
    return dict(state=state, requestedYear=year, count=len(entries),
                retrieved=datetime.now(timezone.utc).date().isoformat(),
                sha256=hashlib.sha256(payload).hexdigest(),
                records=base64.b64encode(gzip.compress(payload, mtime=0)).decode())


def collect(state, year, target):
    module = importlib.import_module(SOURCES[state])
    target.mkdir(parents=True, exist_ok=True)
    destination = target / f"{state}.json"
    if destination.exists():
        raise FileExistsError(destination)
    with tempfile.TemporaryDirectory(dir=target) as temp:
        if state == "CO":
            archive = Path(temp) / "CO-expenditures.ndjson.gz"
            with gzip.open(archive, "wb") as out:
                rows = module.collect(state, year, lambda row: out.write(encode(row) + b"\n"))
                result = build(state, year, rows)
            os.replace(archive, target / archive.name)
        else:
            result = build(state, year, module.collect(state, year))
        with destination.open("xb") as output:
            output.write(encode(result) + b"\n")
        print(state, result["count"], result["sha256"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("state", choices=sorted(SOURCES))
    parser.add_argument("target", type=Path)
    parser.add_argument("--year", type=int)
    args = parser.parse_args()
    # Refresh the reviewed election edition. Current registers cannot be backdated.
    year = datetime.now(timezone.utc).year if args.state in {"CA","TX","MA","FL"} else 2026
    collect(args.state, args.year or year, args.target)
