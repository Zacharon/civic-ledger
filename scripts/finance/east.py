"""Read public committee, candidate and filing indexes without storing contact fields."""
import csv
import hashlib
import html
import io
import json
import re
import zipfile
from datetime import datetime, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def _get(url, form=None):
    body = None if form is None else urlencode(form).encode()
    request = Request(url, data=body, headers={
        "User-Agent": "Tabulist/1.0 (+https://github.com/Zacharon/tabulist)"
    })
    with urlopen(request, timeout=75) as response:
        data = response.read(160_000_001)
        if len(data) > 160_000_000:
            raise ValueError("Unexpected source size")
        return data


def _table(data, *fields, encoding="utf-8-sig", delimiter=","):
    rows = csv.DictReader(io.StringIO(data.decode(encoding), newline=""),
                          delimiter=delimiter, strict=True)
    if not set(fields).issubset(rows.fieldnames or []):
        raise ValueError(f"Missing expected columns {fields}")
    for row in rows:
        if any(row.get(key) is None for key in fields):
            raise ValueError("Incomplete source row")
        yield {key: " ".join(row[key].split()) for key in fields}


def _item(key, name, office, url):
    return dict(id=str(key), name=name, office=office, url=url)


def _digest(*parts):
    # These two publishers omit IDs in their downloads. Do not use row position.
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


def _florida():
    base = "https://dos.elections.myflorida.com/committees/"
    data = _get(base + "extractComList.asp", {"FormSubmit": "Download"})
    for row in _table(data, "AcctNum", "Name", "TypeDesc", delimiter="\t", encoding="cp1252"):
        if not row["AcctNum"].isdigit() or not row["TypeDesc"]:
            raise ValueError("Invalid Florida committee account or type")
        yield _item(row["AcctNum"], row["Name"], "Committee · " + row["TypeDesc"],
                    base + "downloadcomlist.asp")


def _massachusetts():
    url = "https://api.ocpf.us/filers/listings/C"
    for filer in json.loads(_get(url)):
        if filer["isActive"] is True and filer["isCandidate"] is True:
            if not str(filer["cpfId"]).isdigit():
                raise ValueError("Invalid Massachusetts filer ID")
            yield _item(filer["cpfId"], filer["filerName"],
                        "Candidate · " + (filer["officeSought"] or "Active OCPF filer"), url)


def _louisiana(year):
    url = "https://ethics.la.gov/CampaignFinanceSearch/PACLists.aspx"
    page = _get(url).decode("utf-8", errors="replace")
    # Submit the public Export to CSV form with the publisher's selected filters.
    form = {html.unescape(k): html.unescape(v) for k, v in re.findall(
        r'<input type="hidden" name="([^"]+)"[^>]*?value="([^"]*)"', page)}
    selectors = dict(re.findall(
        r'<select name="([^"]+)"[^>]*>\s*<option selected="selected" value="([^"]+)"', page))
    button = re.search(r'<input type="submit" name="([^"]+ExportToCsvButton)" value="([^"]*)"', page)
    count = re.search(r'<strong>([\d,]+)</strong> items in', page)
    if not button or not count or set(selectors.values()) != {str(year), "%"}:
        raise ValueError("Louisiana default PAC year or full-list form unavailable")
    form.update(selectors)
    form[button[1]] = button[2]
    rows = list(_table(_get(url, form), "Year", "PAC Name"))
    if len(rows) != int(count[1].replace(",", "")):
        raise ValueError("Louisiana PAC export count differs from the source page")
    for row in rows:
        if row["Year"] != str(year):
            raise ValueError("Unexpected Louisiana registration year")
        name = row["PAC Name"]
        yield _item(_digest(year, name), name, f"Committee · {year} PAC registration", url)


def _north_carolina(year):
    url = (f"https://s3.amazonaws.com/dl.ncsbe.gov/Elections/{year}/Candidate%20Filing/"
           f"Candidate_Listing_{year}.csv")
    # The board repeats multi-county contests once for every participating county.
    seen = set()
    for row in _table(_get(url), "election_dt", "contest_name", "name_on_ballot"):
        date = datetime.strptime(row["election_dt"], "%m/%d/%Y").date()
        contest, name = row["contest_name"], row["name_on_ballot"]
        if date.year != year or not contest:
            raise ValueError("North Carolina election or contest mismatch")
        if contest.startswith("US "):
            continue
        key = _digest(date.isoformat(), contest, name)
        if key not in seen:
            seen.add(key)
            yield _item(key, name, f"Candidate · {contest} · {date.isoformat()}", url)


def _pennsylvania(year):
    url = ("https://www.pa.gov/content/dam/copapwp-pagov/en/dos/resources/"
           f"voting-and-elections/campaign-finance/campaign-finance-data/{year}.zip")
    with zipfile.ZipFile(io.BytesIO(_get(url))) as archive:
        member = archive.getinfo(f"filer_{year}.txt")
        if member.file_size > 100_000_000:
            raise ValueError("Unexpected Pennsylvania filer size")
        data = archive.read(member)
    # Three 2026 records for filer 2009217 have unescaped quotes around PAC.
    # Repair this exact token only. Keep strict CSV validation for other drift.
    data = data.replace(b',"UPPER DARBY FIREFIGHTERS "PAC"",',
                        b',"UPPER DARBY FIREFIGHTERS ""PAC""",')
    for row in _table(data, "CampaignfinanceID", "FILERID", "EYEAR", "FILERTYPE", "FILERNAME"):
        if row["EYEAR"] != str(year):
            raise ValueError("Pennsylvania filer year mismatch")
        if row["FILERTYPE"] not in {"1", "2"} or not row["FILERNAME"]:
            continue
        if not row["FILERID"].isalnum() or not row["CampaignfinanceID"].isdigit():
            raise ValueError("Pennsylvania filing identifier missing")
        # Multiple reports and amendments can share a filer ID. Preserve each filing.
        yield _item(row["CampaignfinanceID"], row["FILERNAME"],
                    f"Campaign filer · {year} report · Filer {row['FILERID']}", url)


def collect(state, year):
    if state in {"FL", "MA"}:
        if year != datetime.now(timezone.utc).year:
            raise ValueError(f"{state} publishes a current snapshot here, not a historical edition")
        return _florida() if state == "FL" else _massachusetts()
    readers = {"LA": _louisiana, "NC": _north_carolina, "PA": _pennsylvania}
    if state not in readers:
        raise ValueError("Unsupported east source")
    return readers[state](year)
