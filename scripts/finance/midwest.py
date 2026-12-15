"""Dated public indexes. Only the four fields below leave the adapter."""
import csv
import hashlib
import html
import io
import re
import zipfile
from urllib.request import Request, urlopen
from xml.etree import ElementTree

URLS = {
    "IL": "https://www.elections.il.gov/CampaignDisclosureDataFiles/Committees.txt",
    "MN": "https://register.cfb.mn.gov/reports-and-data/self-help/data-downloads/campaign-finance/?download=-1315784544",
    "MI": "https://mi-boe.entellitrak.com/etk-mi-boe-prod/page.request.do?electionType=PRI&electionYear=2026&page=page.miboePublicReport",
    "OH": "https://vote.franklincountyohio.gov/getmedia/2fc16de9-5bc0-45a7-a6dc-4b4d997e2bcc/ElectionResultsCSV",
    "WI": "https://www.cityofmadison.com/clerk/elections-voting/candidates-campaigns/campaign-finance-reports",
}


def entry(state, name, office, key=None):
    # The ballot and city indexes do not assign public IDs. Never join these by name.
    identity = f"{state}|2026|{office}|{name}".encode()
    return dict(id=key or hashlib.sha256(identity).hexdigest(), name=name,
                office=office, url=URLS[state])


def illinois(data):
    reader = csv.DictReader(io.StringIO(data.decode("cp1252")), delimiter="\t",
                            quoting=csv.QUOTE_NONE)
    for row in reader:
        if row["Status"] not in ("A", "F") or not row["ID"].isdigit():
            raise ValueError("Unexpected Illinois committee data")
        if row["Status"] == "A":
            category = row["TypeOfCommittee"] or "Type unspecified"
            yield entry("IL", row["Name"], f"Active committee · {category}", row["ID"])


def minnesota(data):
    # Latest observed spelling in the reporting year for each registration.
    names = {}
    for row in csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline="")):
        if row["Year"] != "2026":
            continue
        key = row["Committee reg num"]
        if not key or row["Entity type"] != "PCC" or not row["Date"].startswith("2026-"):
            raise ValueError("Unexpected Minnesota candidate expenditure")
        names[key] = max((row["Date"], row["Committee name"]), names.get(key, ("", "")))
    for key, (_, name) in names.items():
        yield entry("MN", name, "2026 principal campaign committee · itemized spending", key)


def clean(value):
    return " ".join(html.unescape(re.sub("<[^>]+>", "", value)).split())


def michigan(data):
    text = data.decode("utf-8")
    if not all(marker in text for marker in ("Official Candidate Listing", "August 4, 2026",
                                             "END OF INTERNET REPORT")):
        raise ValueError("Missing Michigan primary report")
    office = None
    for line in re.findall(r"<tr\b[^>]*>(.*?)</tr>", text, re.S):
        cells = [v.strip() for v in re.findall(r"<td\b[^>]*>(.*?)</td>", line, re.S)
                 if re.sub("<[^>]+>", "", v).strip()]
        if len(cells) == 1:
            heading = clean(cells[0])
            office = None
            if re.search(r"Governor / Lt\. Governor|District State Senator|Representative in State Legislature", heading):
                office = re.split(r" \d+ Year Term", heading)[0]
        elif office and len(cells) == 5 and not clean(cells[0]):
            name = clean(cells[2])
            if "," not in name or "@" in name or re.search(r"\d", name):
                raise ValueError("Unexpected Michigan candidate layout")
            yield entry("MI", name, f"2026 primary listing · {office}")


def wisconsin(data):
    parts = data.decode("utf8").split("2026 Campaign Finance Reports")
    if len(parts) < 2:
        raise ValueError("Madison 2026 finance reports missing")
    for block in parts[-1].split("<h2", 1)[0].split("<strong>")[1:]:
        name, _, reports = block.partition("</strong>")
        if re.search(r'href="[^"]+\.pdf"', reports, re.I):
            yield entry("WI", clean(name), "Madison city clerk · 2026 campaign finance reports")


def ohio(data):
    # XLSX headers contain the office, party and candidate on three separate rows.
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        def root(path):
            if archive.getinfo(path).file_size > 12_000_000:
                raise ValueError("Unexpected Franklin County worksheet size")
            return ElementTree.fromstring(archive.read(path))

        strings = ["".join(cell.itertext()) for cell in root("xl/sharedStrings.xml")]
        rows = root("xl/worksheets/sheet1.xml").findall(".//{*}row")
        offices, parties, candidates = [
            {cell.get("r").rstrip("1234567890"): strings[int(cell.findtext("{*}v"))]
             for cell in row if cell.get("t") == "s"} for row in rows[:3]
        ]
    if offices.get("A") != "COUNTY NUMBER" or offices.get("B") != "PRECINCT CODE":
        raise ValueError("Unexpected Franklin County results layout")
    for column, office in offices.items():
        if office.startswith(("For Governor and Lieutenant Governor", "For Attorney General",
                              "For Auditor of State", "For Secretary of State", "For Treasurer of State",
                              "For Justice of the Supreme Court", "For State Senator", "For State Representative")):
            prefix = parties[column] + " "
            name = candidates[column]
            if not name.startswith(prefix):
                raise ValueError("Franklin County candidate/party mismatch")
            title = office.removeprefix("For ").removesuffix(" -")
            yield entry("OH", name.removeprefix(prefix), f"Franklin County 2026 general ballot · {title}")


def collect(state, year):
    if state not in URLS or str(year) != "2026":
        raise ValueError("Only the 2026 Midwest editions have been verified")
    request = Request(URLS[state], headers={"User-Agent": "Tabulist/1.0 (+https://github.com/Zacharon/tabulist)"})
    with urlopen(request, timeout=90) as response:
        data = response.read(80_000_001)
    if len(data) > 80_000_000:
        raise ValueError(f"{state} campaign edition exceeds 80 MB")
    parser = {"IL": illinois, "MN": minnesota, "MI": michigan, "WI": wisconsin, "OH": ohio}[state]
    rows = list(parser(data))
    if not rows:
        raise ValueError(f"{state} returned no qualifying rows. Check the publisher format.")
    return rows
