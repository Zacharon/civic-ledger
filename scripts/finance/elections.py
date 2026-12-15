"""Adapt Call the Map 2026 candidate entries. See docs/elections-national.md for credits."""
import argparse
import csv
import hashlib
import io
import json
import re
import zipfile
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree


BASE = "https://www.callthemap.com/results/data/2026/"
VERMONT = ("https://outside.vermont.gov/dept/sos/Elections_Division/election_info_resources/"
           "candidates/2026_general_election_qualified_candidates.xlsx")
TABLES = ("legislatures.csv", "races.csv")
AGGREGATE = re.compile(
    r"(?:(?:other|unofficial|unassigned|uncertified) )?write[- ]ins?(?: \(miscellaneous\))?"
    r"|all others|none of (?:these candidates|the above)|blank|uncommitted|unknown",
    re.I,
)


def download(filename):
    request = Request(VERMONT if filename == "vt.xlsx" else BASE + filename, headers={
        "User-Agent": "Tabulist/1.0 (+https://github.com/Zacharon/tabulist)"
    })
    with urlopen(request, timeout=90) as response:
        return response.read()


def read_table(data, metadata):
    if len(data) != metadata["bytes"] or hashlib.sha256(data).hexdigest() != metadata["sha256"]:
        raise ValueError(f"Checksum mismatch for {metadata['path']}. Retry a fresh edition.")
    rows = list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True))
    if len(rows) != metadata["rows"] or not rows:
        raise ValueError(f"Invalid row count for {metadata['path']}")
    return rows


def project(row, legislative, excluded):
    state = row["state"]
    if not legislative and row["office"] in {"House", "Senate"}:
        excluded["federal"] += 1
        return None
    if state == "VT":
        # This feed includes freely entered names without a ballot qualification flag.
        excluded["Vermont withheld"] += 1
        return None
    name = " ".join(row["candidate"].split())
    if not name or AGGREGATE.fullmatch(name):
        excluded["aggregate"] += 1
        return None
    if (re.search(r"[<>\ufffd]", name) or name.count("(") != name.count(")")
            or not any(letter.isalpha() for letter in name)):
        excluded["malformed"] += 1
        return None
    if legislative:
        district = row["district"].strip()
        contest = " ".join(row["contest"].split())
        if not district or not contest or row["chamber"] not in {"lower", "upper"}:
            raise ValueError("Incomplete legislative contest")
        # Preserve named districts and seat designations as printed by the office.
        if contest.lower() in {"state representative", "state senator", "house of delegates"}:
            contest += f" · District {district}"
        race = [row["chamber"], district, contest]
    else:
        contest = " ".join(row["title"].split())
        if not contest or not row["race_id"] or not row["office"]:
            raise ValueError("Incomplete state contest")
        race = [row["office"], row["race_id"], contest]
    url = row["source_url"]
    link = urlsplit(url)
    if (not re.fullmatch("[A-Z]{2}", state) or link.scheme != "https" or not link.hostname
            or link.username or link.password or not row["source"] or not row["source_read_utc"]):
        raise ValueError("Invalid provenance")
    key = json.dumps([2026, state, *race, name], ensure_ascii=False).encode()
    return dict(state=state, name=name, office=contest,
                id=f"ctm-2026-{state}-" + hashlib.sha256(key).hexdigest(), url=url)


def vermont(data):
    # Select only columns A–C on the ballot list. Ignore the separate write-in sheet.
    with zipfile.ZipFile(io.BytesIO(data)) as book:
        def xml(path):
            location = f"xl/{path}.xml"
            if book.getinfo(location).file_size > 32_000_000:
                raise ValueError("Unexpected Vermont spreadsheet size")
            return ElementTree.fromstring(book.read(location))

        if xml("workbook").find(".//{*}sheet").get("name") != "Candidate Listing":
            raise ValueError("Unexpected Vermont sheet order")
        strings = ["".join(s.itertext()) for s in xml("sharedStrings")]
        rows = xml("worksheets/sheet1").findall(".//{*}row")
    offices = {"STATE REPRESENTATIVE", "STATE SENATOR", "GOVERNOR", "STATE TREASURER",
               "SECRETARY OF STATE", "LIEUTENANT GOVERNOR", "AUDITOR OF ACCOUNTS",
               "ATTORNEY GENERAL"}
    for i, row in enumerate(rows):
        values = {c.get("r")[0]: " ".join(strings[int(c.findtext("{*}v"))].split())
                  for c in row.findall("{*}c") if c.get("t") == "s"
                  and re.fullmatch(r"[ABC]\d+", c.get("r"))}
        if not i:
            if values != {"A": "Contest", "B": "District Name", "C": "Name On Ballot"}:
                raise ValueError("Unexpected Vermont columns")
            continue
        if values.get("A") not in offices:
            continue
        office, district, name = values["A"], values["B"], values["C"]
        if not name or not district:
            raise ValueError("Incomplete Vermont candidate")
        key = json.dumps([2026, "VT", office, district, name], ensure_ascii=False).encode()
        if district != "N/A":
            office += f" · District {district}"
        yield dict(state="VT", name=name, office=office,
                   id="vt-sos-2026-" + hashlib.sha256(key).hexdigest(), url=VERMONT)


def build(directory, offline=False):
    def read(filename):
        return (directory / filename).read_bytes() if offline else download(filename)

    manifest_bytes = read("manifest.json")
    manifest = json.loads(manifest_bytes)
    if (manifest["schema_version"] != "ctm-results-open-data-v2"
            or manifest["license"]["url"] != "https://creativecommons.org/licenses/by/4.0/"):
        raise ValueError("Review updated schema or license before importing")
    files = {item["path"]: item for item in manifest["files"]}
    print("Call the Map", manifest["generated_utc"])
    inputs = {"manifest.json": manifest_bytes}
    output = {}
    for filename in TABLES:
        inputs[filename] = read(filename)
        rows = read_table(inputs[filename], files[filename])
        excluded = Counter()
        states = set()
        kept = 0
        for row in rows:
            item = project(row, filename == TABLES[0], excluded)
            if item is None:
                continue
            if item["id"] in output:
                raise ValueError(f"Duplicate candidate key in {filename}")
            output[item["id"]] = item
            kept += 1
            states.add(item["state"])
        if not kept:
            raise ValueError(f"No named candidates in {filename}")
        print(filename, kept, "entries across", len(states), "states", dict(excluded))
    inputs["vt.xlsx"] = read("vt.xlsx")
    vt = list(vermont(inputs["vt.xlsx"]))
    if not vt or len({r["id"] for r in vt}) != len(vt):
        raise ValueError("Empty or duplicate Vermont entries")
    output.update({r["id"]: r for r in vt})
    print("Vermont", len(vt), hashlib.sha256(inputs["vt.xlsx"]).hexdigest())
    directory.mkdir(parents=True, exist_ok=True)
    if not offline:
        for filename, content in inputs.items():
            (directory / filename).write_bytes(content)
    result = sorted(output.values(), key=lambda r: (r["state"], r["office"], r["name"], r["id"]))
    path = directory / "candidates.json"
    path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
                    encoding="utf-8", newline="\n")
    print(path, len(result), "entries", len({r["state"] for r in result}), "states")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--offline", action="store_true", help="Check saved manifest and CSVs")
    args = parser.parse_args()
    build(args.directory, args.offline)
