"""Read the New Jersey Division of Elections' 2025 general election candidate lists."""
import argparse
import hashlib
import io
import json
import re
from pathlib import Path
from urllib.request import Request, urlopen

from pypdf import PdfReader

BASE = "https://www.nj.gov/state/elections/assets/pdf/election-results/2025/"
ORDINALS = ("First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh "
            "Twelfth Thirteenth Fourteenth Fifteenth Sixteenth Seventeenth Eighteenth "
            "Nineteenth Twentieth").split()
ORDINALS += [f"Twenty-{word}" for word in ORDINALS[:9]] + ["Thirtieth"]
ORDINALS += [f"Thirty-{word}" for word in ORDINALS[:9]] + ["Fortieth"]


def publication(kind):
    url = f"{BASE}2025-official-general-candidates-{kind}.pdf"
    request = Request(url, headers={"User-Agent": "Tabulist/1.0 (+https://github.com/Zacharon/tabulist)"})
    with urlopen(request, timeout=60) as response:
        data = response.read(10_000_001)
    if len(data) > 10_000_000 or not data.startswith(b"%PDF"):
        raise ValueError("Unexpected New Jersey candidate file")
    return url, PdfReader(io.BytesIO(data))


def name_column(page):
    # Plain PDF extraction merges neighboring fields. Leave a margin before Address.
    lines = page.extract_text(extraction_mode="layout").splitlines()
    header = next(line for line in lines if "Address" in line and "Name" in line)
    end = header.index("Address")
    if not 30 <= end <= 36 or header.index("Name") != 0:
        raise ValueError("Candidate list columns changed")
    for line in lines[lines.index(header) + 1:]:
        if "Legislative District" in line:
            continue
        value = " ".join(line[:end - 3].split()).rstrip("* ").strip()
        if value and value != "Counties" and "(" not in value and ")" not in value:
            yield value


def record(name, office, url, page):
    if not name.isupper() or not re.fullmatch(r"""[A-ZÑ .'"-]{3,28}""", name) or " " not in name:
        raise ValueError(f"Review candidate name column on {url}#page={page}")
    key = hashlib.sha256(f"NJ|2025|{office}|{name}".encode()).hexdigest()
    return dict(state="NJ", name=name, id="NJ-2025-" + key,
                office=f"{office} · 2025 general election", url=f"{url}#page={page}")


def collect():
    url, pdf = publication("general-assembly")
    if len(pdf.pages) != 41 or "159" not in pdf.pages[-1].extract_text():
        raise ValueError("Assembly report totals changed")
    rows = []
    for district, ordinal in enumerate(ORDINALS, 1):
        page = pdf.pages[district - 1]
        if f"{ordinal} Legislative District" not in page.extract_text():
            raise ValueError(f"Unexpected Assembly district on page {district}")
        names = []
        for cell in name_column(page):
            if names and names[-1].endswith("-"):
                names[-1] += cell
            else:
                names.append(cell)
        if not 2 <= len(names) <= 5:
            raise ValueError(f"Unexpected candidate count in district {district}")
        for name in names:
            rows.append(record(name, f"General Assembly · District {district}", url, district))
    if len(rows) != 159:
        raise ValueError("Assembly extraction does not match published total")

    url, pdf = publication("governor-ltgovernor")
    if len(pdf.pages) != 5 or "Total Candidates 4" not in pdf.pages[-1].extract_text():
        raise ValueError("Gubernatorial ticket totals changed")
    for number, page in enumerate(pdf.pages[:-1], 1):
        first, governor, second, lieutenant = name_column(page)
        if (first, second) != ("Governor", "Lieutenant Governor"):
            raise ValueError("Unexpected statewide offices")
        rows.extend([record(governor, first, url, number), record(lieutenant, second, url, number)])
    if len({row["id"] for row in rows}) != 167:
        raise ValueError("Incomplete or duplicate New Jersey entries")
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("destination", type=Path)
    target = parser.parse_args().destination
    rows = collect()
    target.mkdir(parents=True, exist_ok=True)
    with (target / "nj.json").open("x", encoding="utf-8") as out:
        json.dump(rows, out, ensure_ascii=False, indent=2)
        out.write("\n")
    print("NJ", len(rows), target / "nj.json")
