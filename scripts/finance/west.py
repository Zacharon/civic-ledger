"""Public campaign filing and campaign finance program indexes. No contact fields."""
import csv
import hashlib
import html
import io
import json
import re
from datetime import date
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile


CAL = "https://campaignfinance.cdn.sos.ca.gov/dbwebexport.zip"
TX = "https://www.ethics.texas.gov/data/search/cf/"
ID = "https://voteidaho.gov/data-and-dashboards/spending-and-expenditures/"
AZ = ("https://www.phoenix.gov/administration/departments/cityclerk/programs-services/"
      "elections/november-election-26/candidate-information-26.html")
OR = "https://www.portland.gov/smalldonorelections/all-about-2026-election"


def _fetch(url, span=None):
    headers = {"User-Agent": "Tabulist/1.0 public campaign filing directory"}
    if span:
        headers["Range"] = "bytes=" + span
    with urlopen(Request(url, headers=headers), timeout=90) as response:
        if response.status != (206 if span else 200) or not response.url.startswith("https://"):
            raise ValueError(f"Unexpected response for {url}")
        data = response.read(40_000_001)
        if len(data) > 40_000_000:
            raise ValueError("Public download exceeds bounded size")
        if span:
            start, stop, total = map(int, re.fullmatch(
                r"bytes (\d+)-(\d+)/(\d+)", response.headers["Content-Range"]
            ).groups())
            if stop - start + 1 != len(data):
                raise ValueError("Incomplete CAL-ACCESS range")
            return data, start, total
        return data


class _Archive(io.BytesIO):
    """Read the ZIP directory plus one member instead of downloading the full database."""
    def __init__(self, data, offset):
        super().__init__(data)
        self.offset = offset

    def tell(self):
        return self.offset + super().tell()

    def seek(self, offset, whence=0):
        return self.offset + super().seek(offset if whence else offset - self.offset, whence)


def _ca():
    tail, offset, total = _fetch(CAL, "-65536")
    with ZipFile(_Archive(tail, offset)) as archive:
        info, = [x for x in archive.infolist() if x.filename.endswith("FILERNAME_CD.TSV")]
        if info.file_size > 320_000_000 or info.compress_size > 39_000_000:
            raise ValueError("CAL-ACCESS filer member exceeds bounded size")
        start = info.header_offset
        data, actual, size = _fetch(CAL, f"{start}-{start + info.compress_size + 1024}")
        if actual != start or size != total:
            raise ValueError("CAL-ACCESS archive changed during download")
        # ZipFile verifies the member name, compressed stream and CRC on read.
        archive.fp = _Archive(data, start)
        latest = {}
        with archive.open(info) as member:
            reader = csv.reader(io.TextIOWrapper(member, encoding="cp1252", errors="replace"),
                                delimiter="\t", quoting=csv.QUOTE_NONE)
            header = next(reader)
            if header[1:6] != ["FILER_ID", "FILER_TYPE", "STATUS", "EFFECT_DT", "NAML"]:
                raise ValueError("CAL-ACCESS filer layout changed")
            for row in reader:
                if len(row) != len(header) or row[2].strip() != "RECIPIENT COMMITTEE":
                    continue
                key, name = row[1].strip(), row[5].strip()
                try:
                    month, day, year = map(int, row[4].split("/"))
                    effective = date(year, month, day)
                except ValueError:
                    continue
                if not key or effective > date.today():
                    continue
                if key not in latest or latest[key][0] < effective:
                    latest[key] = effective, set()
                if latest[key][0] == effective:
                    latest[key][1].add((row[3], name))
    for key, (_, versions) in latest.items():
        if len(versions) == 1:
            status, name = next(iter(versions))
            if status == "ACTIVE" and name and "\ufffd" not in name:
                yield dict(id=key, name=name, office="CAL-ACCESS active recipient committee", url=CAL)


def _sheet(data):
    with ZipFile(io.BytesIO(data)) as book:
        def xml(path):
            if book.getinfo(path).file_size > 40_000_000:
                raise ValueError("Oversized campaign workbook")
            return ET.fromstring(book.read(path))
        strings = ["".join(x.itertext()) for x in xml("xl/sharedStrings.xml")]
        for row in xml("xl/worksheets/sheet1.xml").findall(".//{*}row"):
            cells = {}
            for cell in row.findall("{*}c"):
                col = cell.get("r").rstrip("0123456789")
                value = cell.findtext("{*}v")
                if value:
                    cells[col] = (strings[int(value)] if cell.get("t") == "s" else value).strip()
            if cells:
                yield cells


def _tx():
    for filename, column, header, scope in [
        ("PacList.xlsx", "D", "Pac Name", "Political committee"),
        ("CTA_Office_Sought.xlsx", "C", "Name", "Candidate/officeholder"),
    ]:
        url = TX + filename
        rows = _sheet(_fetch(url))
        fields = next(rows)
        if fields.get(column) != header or fields["A"].replace(" ", "") != "FilerID":
            raise ValueError("Texas active filer columns changed")
        for row in rows:
            code = row["B"]
            yield dict(id=f"{row['A']}-{code}", name=row[column],
                       office=f"{scope} · active Texas filer ({code})", url=url)


def _text(raw):
    return " ".join(html.unescape(re.sub("<[^>]+>", " ", raw)).replace("\u200b", "").split())


def _record(label, name, url):
    key = hashlib.sha256(f"{label}|{name}".encode()).hexdigest()[:32]
    return dict(id=key, name=name, office=label, url=url)


def _cities(state):
    url = AZ if state == "AZ" else OR
    page = _fetch(url).decode("utf-8")
    found = set()
    for table in re.finditer(r"<table\b[^>]*>(.*?)</table>", page, re.S | re.I):
        header = _text(page[max(0, table.start() - 500):table.start()])
        district = re.search(r"District (\d+)(?: Council)?$", header)
        if not district:
            continue
        rows = re.findall(r"<tr\b[^>]*>(.*?)</tr>", table[1], re.S | re.I)
        if state == "AZ" and "Candidate Committee Registered" not in _text(rows[0]):
            raise ValueError("Phoenix committee registration column changed")
        if state == "OR" and "Program Status" not in _text(rows[0]):
            raise ValueError("Portland program column changed")
        for row in rows[1:]:
            cells = [_text(c) for c in re.findall(r"<td\b[^>]*>(.*?)</td>", row, re.S | re.I)]
            if state == "AZ":
                if len(cells) != 7 or not re.fullmatch(r"\d+/\d+/\d{4}", cells[4]):
                    continue
                label = f"Phoenix council district {district[1]} · 2026 candidate committee registration"
            else:
                if len(cells) != 4 or not cells[1].startswith("Certified ("):
                    continue
                label = f"Portland council district {district[1]} · 2026 small donor program certification"
            found.add(district[1])
            yield _record(label, cells[0], url)
    if found != ({"2", "4", "6", "8"} if state == "AZ" else {"3", "4"}):
        raise ValueError(f"{state} missing expected city program districts")


def _id():
    page = _fetch(ID).decode("utf-8")
    for chart, scope in [("29676389", "legislative candidate primary"),
                         ("29822177", "state candidate primary"),
                         ("30584978", "legislative candidate general"),
                         ("30584984", "state candidate general")]:
        if f'visualisation/{chart}"' not in page:
            raise ValueError("Vote Idaho spending chart replaced")
        url = f"https://public.flourish.studio/visualisation/{chart}/embed"
        content = _fetch(url).decode("utf-8")
        if f"<title>2026 Combined Ind exp - {scope}</title>" not in content:
            raise ValueError("Vote Idaho chart scope changed")
        raw = content.split("_Flourish_data = ", 1)[1]
        rows = json.JSONDecoder().raw_decode(raw)[0]["data"]
        if not rows:
            raise ValueError("Empty Idaho chart")
        for row in rows:
            if len(row["value"]) != 3:
                raise ValueError("Idaho spending columns changed")
            yield _record(f"2026 {scope} · spending chart label", row["label"].strip(), ID)


_CONTACT = re.compile(
    r"\S+@\S+|https?://|(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}"
    r"|\bP\.?\s*O\.?\s*BOX\s+\d+"
    r"|\b\d{1,5}\s+(?:[\w.-]+\s+){1,5}(?:STREET|AVENUE|ROAD|BOULEVARD|DRIVE|"
    r"LANE|PARKWAY|BLVD|AVE|LN|RD|DR|ST)\b", re.I
)


def collect(state, year):
    if state not in {"CA", "TX", "ID", "AZ", "OR"}:
        raise ValueError(f"Unknown western state {state}")
    current = date.today().year
    if year != (current if state in {"CA", "TX"} else 2026):
        raise ValueError(f"{state} has no verified edition for {year}")
    rows = {"CA": _ca, "TX": _tx, "ID": _id}.get(state, lambda: _cities(state))()
    # Publishers sometimes include a contact string inside the nominal name field.
    return (row for row in rows if not _CONTACT.search(row["name"]))
