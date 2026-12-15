"""Build a dated Open States roster for review. Never write the served edition."""
import argparse
import base64
import gzip
import hashlib
import json
import re
import tempfile
import zipfile
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

import yaml


STATES = frozenset("""
AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV
NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY
""".split())
ROLE_NAMES = {"upper": "State senate", "lower": "State house", "legislature": "Legislature",
              "lt_governor": "Lieutenant governor"}
SOURCE = "https://github.com/openstates/people"
ARCHIVE = "https://codeload.github.com/openstates/people/zip/"
REVISION = re.compile(r"[0-9a-f]{40}")
ROSTER = re.compile(r"people-[^/]+/data/([a-z]{2})/(legislature|executive)/([^/]+\.yml)")
LOADER = getattr(yaml, "CSafeLoader", yaml.SafeLoader)


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def download(ref, target):
    request = Request(ARCHIVE + ref, headers={"User-Agent": "Tabulist public roster refresh"})
    with urlopen(request, timeout=120) as response:
        if response.status != 200 or not response.url.startswith("https://"):
            raise ValueError("Unexpected Open States archive response")
        while chunk := response.read(1024 * 1024):
            if target.tell() + len(chunk) > 150_000_000:
                raise ValueError("Open States archive exceeds size limit")
            target.write(chunk)


def text(value):
    if not isinstance(value, str) or not value.strip() or re.search(r"[\x00-\x1f@]|https?://", value):
        raise ValueError("Invalid roster label")
    return value.strip()


def roles(person, state, source, day):
    pid = text(person["id"])
    if not re.fullmatch(r"ocd-person/[0-9a-f-]{36}", pid):
        raise ValueError("Unexpected Open States person identifier")
    for index, role in enumerate(person.get("roles") or []):
        jurisdiction = role.get("jurisdiction", "")
        if f"/state:{state.lower()}/" not in jurisdiction or "/place:" in jurisdiction:
            continue
        start, end = role.get("start_date"), role.get("end_date")
        if start and date.fromisoformat(str(start)) > day:
            continue
        if end and date.fromisoformat(str(end)) < day:
            continue
        kind = text(role["type"])
        office = ROLE_NAMES.get(kind, kind.replace("_", " "))
        office = office[0].upper() + office[1:]
        if role.get("district") is not None:
            office += " · District " + text(str(role["district"]))
        yield kind, {
            "id": f"{pid}#{index}", "kind": "Officeholder", "name": text(person["name"]),
            "state": state, "place": state, "level": "State", "office": office,
            "source": source, "term": str(end) if end else None, "retrieved": day.isoformat(),
        }


def build(stream, day, expected=None):
    counts = {state: Counter(legislature=0, executive=0) for state in STATES}
    ids, offices, rows = set(), set(), []
    with zipfile.ZipFile(stream) as archive:
        revision = archive.comment.decode("ascii")
        if not REVISION.fullmatch(revision) or (expected and revision != expected):
            raise ValueError("Missing or inconsistent Git commit in archive")
        size = 0
        for info in archive.infolist():
            match = ROSTER.fullmatch(info.filename)
            if not match or match[1].upper() not in STATES:
                continue
            state, section, filename = match.groups()
            size += info.file_size
            if info.file_size > 2_000_000 or size > 200_000_000:
                raise ValueError("Open States YAML exceeds size limit")
            path = quote(f"{state}/{section}/{filename}")
            source = f"{SOURCE}/blob/{revision}/data/{path}"
            person = yaml.load(archive.read(info), Loader=LOADER)
            for kind, row in roles(person, state.upper(), source, day):
                office = (person["id"], row["state"], row["office"])
                if row["id"] in ids or office in offices:
                    raise ValueError(f"Duplicate current role in {path}")
                ids.add(row["id"])
                offices.add(office)
                counts[row["state"]][section] += 1
                counts[row["state"]][kind if kind != "legislature" else "unicameral"] += 1
                rows.append(row)
    for state, count in counts.items():
        chambers = ("unicameral",) if state == "NE" else ("upper", "lower")
        if not all(count[chamber] for chamber in chambers):
            raise ValueError(f"Missing {state} legislative coverage")
        # The reviewed December baseline has no executive rows for Alaska or Hawaii.
        if not count["executive"] and state not in {"AK", "HI"}:
            raise ValueError(f"Unexpected loss of {state} executive coverage")
    payload = encode(sorted(rows, key=lambda row: (row["name"].casefold(), row["id"])))
    return {
        "revision": revision, "retrieved": day.isoformat(), "count": len(rows),
        "source": f"{SOURCE}/tree/{revision}/data", "states": counts,
        "missingExecutive": sorted(s for s in counts if not counts[s]["executive"]),
        "missingGovernor": sorted(s for s in counts if not counts[s]["governor"]),
        "sha256": hashlib.sha256(payload).hexdigest(),
        "records": base64.b64encode(gzip.compress(payload, mtime=0)).decode(),
    }


def collect(target, revision=None, archive=None):
    if revision and not REVISION.fullmatch(revision):
        raise ValueError("Expected a full Git revision")
    target.mkdir(parents=True, exist_ok=True)
    destination = target / "rosters.json"
    if destination.exists():
        raise FileExistsError(destination)
    day = datetime.now(timezone.utc).date()
    with (archive.open("rb") if archive else tempfile.TemporaryFile(dir=target)) as stream:
        if archive is None:
            download(revision or "HEAD", stream)
        result = build(stream, day, revision)
    with destination.open("xb") as output:
        output.write(encode(result) + b"\n")
    counts = result["states"]
    print(result["revision"], result["retrieved"], len(counts), "states", result["count"], "roles")
    print("No governor listed:", sorted(s for s in counts if not counts[s].get("governor")))
    print(result["sha256"], destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--revision", help="Pin to a specific Open States commit")
    parser.add_argument("--archive", type=Path, help="Read a saved Open States repository ZIP")
    args = parser.parse_args()
    collect(args.target, args.revision, args.archive)
