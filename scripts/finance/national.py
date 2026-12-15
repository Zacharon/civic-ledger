"""Build dated state legislative history and refresh federal committee records."""
import argparse
import collections
import csv
import gzip
import hashlib
import html
import io
import json
import re
import subprocess
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

STATES = set("AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY".split())
DIME = "https://data.stanford.edu/dime"
FEC = "https://www.fec.gov/files/bulk-downloads/2026/"


def download(url, limit):
    with urlopen(url, timeout=150) as response:
        data = response.read(limit + 1)
    if not data or len(data) > limit:
        raise ValueError("Public download outside expected size range")
    return data


def history(data):
    # Each state has a different most recent cycle in the recipient file.
    years = {}
    grouped = collections.defaultdict(dict)
    with gzip.open(io.BytesIO(data), "rt", encoding="utf-8", errors="replace", newline="") as source:
        for row in csv.DictReader(source):
            seat, state, cycle = row["seat"], row["state"], row["cycle"]
            if (seat not in ("state:lower", "state:upper") or state not in STATES
                    or row["recipient.type"] != "cand" or not row["election"].startswith(state)
                    or not re.fullmatch(r"20\d\d", cycle) or cycle < "2018"):
                continue
            name = row["name"].strip()
            if not name or "\ufffd" in name or "@" in name or not row["bonica.rid"]:
                continue
            if years.get(state, "") > cycle:
                continue
            if years.get(state) != cycle:
                grouped[state].clear()
                years[state] = cycle
            district = row["district"].strip()
            chamber = "Legislature" if state == "NE" else ("State senate" if seat == "state:upper" else "State house")
            key = "|".join((state, cycle, seat, district, row["bonica.rid"], row["election"]))
            grouped[state][key] = dict(state=state, id=key, name=name, url=DIME,
                office=f"{chamber} · {district or 'District unavailable'} · {cycle} cycle")
    if set(grouped) != STATES:
        raise ValueError("Incomplete state candidate history")
    return [grouped[s][key] for s in sorted(STATES) for key in sorted(grouped[s])]


def build_history(dest, local):
    if local:
        data = (local / "candidates.gz").read_bytes()
    else:
        page = download(DIME, 2_000_000).decode()
        link = re.search(r'https://www.dropbox.com/[^"<> ]+/dime_recipients_all_1979_2024.csv.gz[^"<> ]*', page)
        if not link:
            raise ValueError("Review new DIME edition or download location")
        data = download(html.unescape(link[0]).replace("dl=0", "dl=1"), 150_000_000)
    rows = history(data)
    counts = collections.Counter(r["state"] for r in rows)
    output = dict(retrieved=datetime.now(timezone.utc).date().isoformat(),
                  sha256=hashlib.sha256(data).hexdigest(), counts=counts, rows=rows)
    (dest / "history.json").write_text(json.dumps(output, ensure_ascii=False), encoding="utf8")
    print("DIME", len(counts), len(rows), collections.Counter(r["office"][-10:] for r in rows))


def build_fec(dest, local):
    with tempfile.TemporaryDirectory() as folder:
        for label, member in (("cm", "cm.txt"), ("webk", "webk26.txt")):
            if local:
                data = (local / (label + ".txt")).read_bytes()
            else:
                with zipfile.ZipFile(io.BytesIO(download(FEC + label + "26.zip", 40_000_000))) as z:
                    if z.getinfo(member).file_size > 100_000_000:
                        raise ValueError("Unexpected committee file size")
                    data = z.read(member)
            (Path(folder) / member).write_bytes(data)
        subprocess.run(["node", "scripts/fec-committees.mjs", str(Path(folder) / "webk26.txt"),
                        datetime.now(timezone.utc).date().isoformat(), str(Path(folder) / "cm.txt"),
                        str(dest / "committee-data.json")], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", choices=["history", "fec"])
    parser.add_argument("destination", type=Path)
    parser.add_argument("--local", type=Path)
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    (build_history if args.source == "history" else build_fec)(args.destination, args.local)
