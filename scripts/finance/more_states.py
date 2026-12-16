"""Collect reporting-year finance extracts. Keep amendments and noncash rows distinct."""
import argparse
import csv
import hashlib
import io
import json
import re
import tempfile
import time
import zipfile
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import urlopen


BASE = {
    "CT": "https://seec.ct.gov/ecrisreporting/Data/eCrisDownloads/exportdatafiles/",
    "NE": "https://nadc-e.nebraska.gov/PublicSite/Docs/BulkDataDownloads/",
    "CO": "https://tracer.sos.colorado.gov/PublicSite/Docs/BulkDataDownloads/",
}
# Minimum plausible counts for these specific archives, below the reviewed December edition.
FILES = {
    "CT": {
        "Disbursements2026CalendarYearPartyPACCommittees.csv": 11000,
        "Disbursements2026ElectionYearCandidateExploratoryCommittees.csv": 22000,
        "Receipts2026CalendarYearPartyPACCommittees.csv": 29000,
        "Receipts2026ElectionYearCandidateExploratoryCommittees.csv": 100000,
    },
    "NE": {"2026_ContributionLoanExtract.csv.zip": 40000, "2026_ExpenditureExtract.csv.zip": 27000},
    "CO": {"2026_LoanData.csv.zip": 900},
}
LIMIT = 150_000_000


def cents(value):
    if not re.fullmatch(r"-?[0-9]{1,14}(?:\.[0-9]{1,2})?", value):
        raise ValueError("Invalid transaction amount")
    return int(Decimal(value) * 100)


def day(value):
    return datetime.strptime(value, "%m/%d/%Y").date().isoformat()


def flag(value):
    if value not in ("Y", "N"):
        raise ValueError("Unknown amendment flag")
    return value == "Y"


def normalize(state, source, row):
    if state == "CT":
        receipt = source.startswith("Receipts")
        return dict(filer=row["Committee ID"], name=row["Committee"], filerType=row["Committee Type"],
                    report=row["Report ID"], category=row["Section Name"],
                    kind="receipt" if receipt else "disbursement",
                    day=day(row["Transaction Date" if receipt else "Payment Date"]),
                    filed=day(row["File To State" if receipt else "File to State"]),
                    amountCents=cents(row["Amount"]), status=None if receipt else row["Status"])
    if state == "NE":
        receipt = "ContributionLoan" in source
        kind = "Receipt" if receipt else "Expenditure"
        category = row["Receipt Transaction/Contribution Type" if receipt else "Expenditure Transaction Type"]
        amount = row[kind + " Amount"]
        disclosure = not receipt and category == "Ind. Expend. Contributor Source over $250"
        return dict(filer=row["Org ID"], name=row["Filer Name"], filerType=row["Filer Type"],
                    record=row[kind + " ID"], category=category, kind=kind.lower(),
                    day=day(row[kind + " Date"]), filed=day(row["Filed Date"]),
                    amountCents=None if disclosure and not amount else cents(amount),
                    amended=flag(row["Amended"]))
    if state != "CO" or row["Type"] not in ("O", "P"):
        raise ValueError("Unexpected loan type or state")
    payment = row["Type"] == "P"
    field = "Payment" if payment else "Loan"
    return dict(filer=row["CO_ID"], name=row["CommitteeName"], filerType=row["CommitteeType"],
                record=row["RecordID"], category=row["LoanSourceType"],
                kind="payment" if payment else "loan", day=datetime.fromisoformat(row[field + "Date"]).date().isoformat(),
                filed=datetime.fromisoformat(row["FiledDate"]).date().isoformat(),
                amountCents=cents(row[field + "Amount"]), amended=flag(row["Amended"]),
                amendment=flag(row["Amendment"]), amendedRecord=row["AmendedRecordID"])


def records(state, source, data):
    if source.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            name = source.removesuffix(".zip")
            if archive.namelist() != [name] or archive.getinfo(name).file_size > LIMIT:
                raise ValueError("Unexpected archive")
            data = archive.read(name)  # Also verifies CRC.
    if not data.endswith(b"\n"):
        raise ValueError("Missing final line ending")
    stream = io.TextIOWrapper(io.BytesIO(data), encoding="utf-8-sig" if state == "CT" else "cp1252", newline="")
    # TRACER leaves embedded quotes in names unescaped. Require the exact
    # column count below, including the fields we discard.
    reader = csv.DictReader(stream, strict=state != "CO")
    if not reader.fieldnames or len(reader.fieldnames) != len(set(reader.fieldnames)):
        raise ValueError("Invalid CSV header")
    for index, row in enumerate(reader, 1):
        if None in row or None in row.values():
            raise ValueError(f"Invalid CSV width at record {index}")
        item = normalize(state, source, row)
        if any(isinstance(v, str) and (not v.strip() or "@" in v) for v in item.values()):
            raise ValueError(f"Missing or unexpected value at record {index}")
        yield dict(source=source, row=index, **item)


def download(url, attempts=3, opener=urlopen, pause=time.sleep):
    """Fetch one archive. Connection failures, timeouts, 429 and 5xx are retried up to
    `attempts` times with backoff; any other HTTP error, or a response that fails the size
    checks, fails at once."""
    for attempt in range(attempts):
        try:
            with opener(url, timeout=120) as response:
                size = int(response.headers["Content-Length"])
                if response.status != 200 or response.url != url or not 0 < size <= LIMIT:
                    raise ValueError("Unexpected source response")
                data = response.read(size + 1)
                if len(data) != size:
                    raise ValueError("Incomplete download")
                return data
        except (URLError, TimeoutError) as error:
            permanent = isinstance(error, HTTPError) and error.code < 500 and error.code != 429
            if permanent or attempt == attempts - 1:
                raise
            pause(5 * 2 ** attempt)


def collect(state, target, fetch=download):
    target.mkdir(parents=True, exist_ok=True)
    destination = target / f"{state}-transactions.json"
    if destination.exists():
        raise FileExistsError(destination)
    sources = {}
    with tempfile.TemporaryDirectory(dir=target) as folder:
        temp = Path(folder) / destination.name
        with temp.open("w", encoding="utf8", newline="\n") as output:
            output.write('{"records":[')
            total = 0
            for source, minimum in FILES[state].items():
                url = BASE[state] + source
                raw = fetch(url)
                count = 0
                for item in records(state, source, raw):
                    if total:
                        output.write(",\n")
                    output.write(json.dumps(item, ensure_ascii=False, separators=(",", ":")))
                    count += 1
                    total += 1
                if count < minimum:
                    raise ValueError(f"{source} only returned {count} records")
                sources[source] = dict(url=url, count=count, sha256=hashlib.sha256(raw).hexdigest())
            metadata = dict(state=state, edition=2026, count=total, sources=sources,
                            retrieved=datetime.now(timezone.utc).isoformat())
            output.write("]," + json.dumps(metadata)[1:] + "\n")
        temp.rename(destination)
    print(json.dumps(metadata))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("state", choices=FILES)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    collect(args.state, args.directory)
