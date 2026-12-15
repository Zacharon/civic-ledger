"""TRACER annual archive. Keep original and amended rows distinguishable."""
import csv
import io
import zipfile
from datetime import date
from decimal import Decimal
from urllib.request import urlopen


def payments(stream, year):
    with zipfile.ZipFile(stream) as archive:
        member = archive.getinfo(f"{year}_ExpenditureData.csv")
        if member.file_size > 500_000_000:
            raise ValueError("Unexpected TRACER file size")
        with archive.open(member) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw, encoding="cp1252", newline="")):
                cents = Decimal(row["ExpenditureAmount"]) * 100
                if cents != int(cents) or not row["CO_ID"] or not row["RecordID"]:
                    raise ValueError("Invalid TRACER expenditure")
                if any(row[k] not in ("Y", "N") for k in ("Amended", "Amendment")):
                    raise ValueError("Unexpected amendment flag")
                yield {
                    "key": row["RecordID"], "filer": row["CO_ID"],
                    "payer": row["CommitteeName"].strip(),
                    "day": date.fromisoformat(row["ExpenditureDate"][:10]).isoformat(),
                    "amountCents": int(cents), "category": row["ExpenditureType"],
                    "amended": row["Amended"] == "Y", "amendment": row["Amendment"] == "Y",
                    "reference": row["AmendedRecordID"] or None,
                }


def collect(state, year, output):
    url = f"https://tracer.sos.colorado.gov/PublicSite/Docs/BulkDataDownloads/{year}_ExpenditureData.csv.zip"
    with urlopen(url, timeout=90) as response:
        data = io.BytesIO(response.read(100_000_001))
    seen, committees = set(), {}
    for row in payments(data, year):
        if row["key"] in seen or not row["payer"]:
            raise ValueError("Duplicate or incomplete TRACER row")
        seen.add(row["key"])
        output(row)
        # A renamed committee retains its ID. Use the latest expenditure's spelling.
        identity = (row["day"], row["key"], row["payer"])
        committees[row["filer"]] = max(identity, committees.get(row["filer"], identity))
    for key, (_, _, name) in committees.items():
        yield dict(id=key, name=name, office=f"TRACER expenditure filer · {year} archive", url=url)
