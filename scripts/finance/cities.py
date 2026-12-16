"""Collect municipal and statewide open-data disclosures without contact fields."""
import argparse
import hashlib
import json
import time
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import urlopen


START = "2025-01-01"
PAGE = 20000
HOST = {
    "WA": "data.wa.gov", "HI": "hicscdata.hawaii.gov", "HI-PAC": "hicscdata.hawaii.gov",
    "LA": "data.lacity.org", "OAK": "data.oaklandca.gov",
    "NYC": "data.cityofnewyork.us", "SF": "data.sf.gov",
}
# Dataset, transaction date, amount, filer ID, filer name, schedule predicate.
# The first query is contributions, the second is expenditures.
EXTRA = {
    "kv7h-kjye": ("office", "jurisdiction", "jurisdiction_type", "jurisdiction_county",
                  "cash_or_in_kind", "report_number", "election_year"),
    "tijg-9zyp": ("report_number", "election_year"),
    "jexd-xbcg": ("office", "election_period", "non_monetary_yes_or_no"),
    "3maa-4fgr": ("office", "election_period"),
    "rajm-32md": ("non_monetary_yes_or_no",),
}
FEEDS = {
    "WA": [
        ("kv7h-kjye", "receipt_date", "amount", "filer_id", "filer_name", "amount IS NOT NULL"),
        ("tijg-9zyp", "expenditure_date", "amount", "filer_id", "filer_name", "amount IS NOT NULL"),
    ],
    "HI": [
        (dataset, "date", "amount", "reg_no", "candidate_name", "amount IS NOT NULL")
        for dataset in ("jexd-xbcg", "3maa-4fgr")
    ],
    "HI-PAC": [
        (dataset, "date", "amount", "reg_no", "noncandidate_committee_name", "amount IS NOT NULL")
        for dataset in ("rajm-32md", "riiu-7d4b")
    ],
    "LA": [
        ("m6g2-gc6c", "con_date", "con_amount", "cmt_id", "cmt_nm", "schedule='A'"),
        ("5mrt-4zhe", "exp_date", "exp_amount", "cmt_id", "cmt_name", "form='CA460'"),
    ],
    "OAK": [
        ("3xq4-ermg", "tran_date", "tran_amt1", "filer_id", "filer_naml", "form_type='A'"),
        ("bvfu-nq99", "expn_date", "amount", "filer_id", "filer_naml", "form_type='E'"),
    ],
    "SF": [
        ("pitq-e56w", "transaction_date", "transaction_amount_1", "fppc_id", "filer_name",
         f"form_type='{schedule}' AND is_itemized=true") for schedule in ("A", "E")
    ],
    "NYC": [
        ("rjkp-yttg", "date", "amnt", "recipid", "recipname", "schedule='ABC'"),
        ("qxzj-vkn2", "date", "amnt", "candid", "candlast", "schedule='F'"),
    ],
}


def query(url, **params):
    request = url + "?" + urlencode({"$" + k: v for k, v in params.items()})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=90) as response:
                body = response.read(24_000_001)
            if len(body) > 24_000_000:
                raise ValueError("Oversized city response")
            rows = json.loads(body)
            if not isinstance(rows, list):
                raise ValueError("Unexpected city response")
            return rows
        except (URLError, TimeoutError) as error:
            if attempt == 2 or (isinstance(error, HTTPError)
                                and error.code < 500 and error.code != 429):
                raise
            time.sleep(2 ** attempt)


def normalize(row, city, dataset, kind, end):
    day = date.fromisoformat(row["posted"][:10]).isoformat()
    cents = Decimal(row["dollars"]) * 100
    filer = row["label"].strip()
    identity = row["row_key"].strip()
    if not START <= day < end or not identity or not filer or "@" in filer:
        raise ValueError("Invalid transaction date, key or filer")
    if not cents.is_finite() or abs(cents) > 2**53 - 1 or cents != int(cents):
        raise ValueError("Invalid transaction amount")
    item = dict(source=dataset, key=identity, kind=kind, day=day, amountCents=int(cents),
                filer=row.get("filer_key", "").strip() or None, name=filer)
    item.update({key: row.get(key) for key in EXTRA.get(dataset, ())})
    if city == "NYC":
        item.update(committee=row["committee"], election=row["election"])
        if kind == "expenditure" and row.get("candfirst"):
            item["name"] = f"{filer}, {row['candfirst'].strip()}"
    return item


def collect(city, kind, feed, end, fetch=query):
    dataset, day, amount, filer, name, condition = feed
    url = f"https://{HOST[city]}/resource/{dataset}.json"
    fields = (f":id as row_key,{day} as posted,{amount} as dollars,"
              f"{filer} as filer_key,{name} as label")
    if dataset in EXTRA:
        fields += "," + ",".join(EXTRA[dataset])
    if city == "NYC":
        fields += ",committee,election" + (",candfirst" if kind == "expenditure" else "")
    where = f"{day}>='{START}' AND {day}<'{end}' AND {condition}"

    def measure():
        [summary] = fetch(url, select="count(*) as total,max(:updated_at) as latest", where=where)
        return int(summary["total"]), summary.get("latest")

    expected, version = measure()
    if not 0 < expected <= 1500000 or not version:
        raise ValueError(f"{dataset} missing revision or unexpected row count {expected}")
    records, seen = [], set()
    for offset in range(0, expected, PAGE):
        page = fetch(url, select=fields, where=where, order=":id", offset=offset, limit=PAGE)
        if len(page) != min(PAGE, expected - offset):
            raise ValueError(f"{dataset} truncated or changed during download")
        for row in page:
            item = normalize(row, city, dataset, kind, end)
            if item["key"] in seen:
                raise ValueError(f"{dataset} duplicate row key")
            seen.add(item["key"])
            records.append(item)
    if measure() != (expected, version):
        raise ValueError(f"{dataset} changed during collection")
    source = dict(id=dataset, kind=kind, url=f"https://{HOST[city]}/d/{dataset}",
                  filter=where, count=expected, lastTransaction=max(r["day"] for r in records),
                  revision=version, missingFilerId=sum(r["filer"] is None for r in records))
    return source, records


def guard(city, now):
    # Avoid midnight to 8 a.m. Pacific across both standard and daylight time.
    if city == "SF" and 7 <= now.hour < 16:
        raise ValueError("DataSF nightly refresh window, retry after 16:00 UTC")


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("city", choices=FEEDS)
    cli.add_argument("destination", type=Path)
    args = cli.parse_args()
    now = datetime.now(timezone.utc)
    guard(args.city, now)
    sources, rows = [], []
    for kind, feed in zip(("contribution", "expenditure"), FEEDS[args.city]):
        source, items = collect(args.city, kind, feed, now.date().isoformat())
        print(args.city, kind, source["count"], source["lastTransaction"], flush=True)
        sources.append(source)
        rows.extend(items)
    guard(args.city, datetime.now(timezone.utc))
    raw = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).encode()
    scope = "state" if args.city in {"HI", "HI-PAC", "WA"} else "city"
    edition = dict(retrieved=now.isoformat(), sources=sources,
                   sha256=hashlib.sha256(raw).hexdigest(), count=len(rows), records=rows)
    edition[scope] = args.city.split("-")[0]
    edition["feed"] = args.city
    args.destination.mkdir(parents=True, exist_ok=True)
    with (args.destination / f"{scope}-{args.city}.json").open("x", encoding="utf8") as out:
        json.dump(edition, out, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
