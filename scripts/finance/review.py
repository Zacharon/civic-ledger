"""Build a local publication candidate from successful, reviewed state artifacts."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path

from import_states import SOURCES, encode


def verified(path):
    data = json.loads(path.read_bytes())
    raw = gzip.decompress(base64.b64decode(data["records"], validate=True))
    if (data["state"] != path.stem or hashlib.sha256(raw).hexdigest() != data["sha256"]
            or len(json.loads(raw)) != data["count"] or not data["count"]):
        raise ValueError("Invalid edition " + path.stem)
    return data


def colorado(folder, edition):
    rows = []
    with gzip.open(folder / "CO-expenditures.ndjson.gz") as stream:
        for line in stream:
            row = json.loads(line)
            if row["day"][:7] in ("2026-10", "2026-11"):
                rows.append(row)
    if not rows:
        raise ValueError("Missing Colorado payment period")
    rows.sort(key=lambda r: (r["day"], r["key"]), reverse=True)
    print("Colorado payment entries", len(rows))
    return {"retrieved": edition["retrieved"], "count": len(rows),
            "records": base64.b64encode(gzip.compress(encode(rows), mtime=0)).decode()}


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("folder", type=Path)
    cli.add_argument("destination", type=Path)
    args = cli.parse_args()
    result = json.loads(args.destination.read_bytes()) if args.destination.exists() else {}
    for code in sorted(SOURCES):
        source = args.folder / (code + ".json")
        if source.exists():
            result[code] = verified(source)
            print(code, result[code]["count"])
            if code == "CO":
                result["payments"] = colorado(args.folder, result[code])
    if not result:
        raise ValueError("No verified editions")
    args.destination.write_bytes(encode(result) + b"\n")
