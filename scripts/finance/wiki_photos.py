"""Match Open States officeholders to freely licensed Wikipedia lead photos for review.

Reads the Open States people archive, takes each person's English Wikipedia article from the
links the publisher lists, and asks Wikipedia for the article's free lead image. Only files
with a public domain or Creative Commons (CC0, BY, BY-SA) licence, a named author or credit
when the licence asks for one, and a thumbnail on a Wikimedia image host are kept. Writes one
`photos.json` for review. Never writes the served edition and downloads no image bytes.
"""
import argparse
import base64
import gzip
import hashlib
import html
import json
import re
import tempfile
import time
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen

API = "https://en.wikipedia.org/w/api.php"
AGENT = "Tabulist public photo collector"
WIKI_LINK = re.compile(r"https?://en\.(?:m\.)?wikipedia\.org/wiki/([^?#]+)")
PERSON = re.compile(r"ocd-person/([0-9a-f-]{36})")
THUMB = re.compile(r"https://(?:upload|thumb)\.wikimedia\.org/wikipedia/(?:commons|en)/[^\s\"'<>?#]+")
# Commons licence short names, allowlisted: public domain, CC0, and CC BY or BY-SA with a version.
FREE = re.compile(r"(?i)^(public domain|cc0(?: 1\.0)?|cc by(?:-sa)? [0-9.]+(?: [a-z-]+)?)$")
ATTRIBUTION = re.compile(r"(?i)^cc by")
# Credit fields that name no one: an attribution licence needs a real author or publisher.
NO_ONE = {"", "n/a", "na", "none", "unknown", "unknown author", "anonymous", "unattributed",
          "own work", "public domain", "see below", "see source"}
BATCH = 50
WIDTH = 240
SPACING = 1.5


def articles(stream, expected=None):
    """(person uuid, article title) for every current state officeholder with one article."""
    # PyYAML is needed only here; the weekly jobs run this module's tests without it.
    import yaml
    from rosters import LOADER, REVISION, ROSTER, STATES

    found = {}
    with zipfile.ZipFile(stream) as archive:
        revision = archive.comment.decode("ascii")
        if not REVISION.fullmatch(revision) or (expected and revision != expected):
            raise ValueError("Missing or inconsistent Git commit in archive")
        for info in archive.infolist():
            match = ROSTER.fullmatch(info.filename)
            if not match or match[1].upper() not in STATES:
                continue
            if info.file_size > 2_000_000:
                raise ValueError("Open States YAML exceeds size limit")
            person = yaml.load(archive.read(info), Loader=LOADER)
            pid = PERSON.fullmatch(str(person.get("id", "")))
            if not pid:
                raise ValueError("Unexpected Open States person identifier")
            titles = []
            for entry in [*(person.get("links") or []), *(person.get("sources") or [])]:
                link = WIKI_LINK.fullmatch(str(entry.get("url", "")).strip())
                title = unquote(link[1]).replace("_", " ").strip() if link else ""
                if title and title not in titles:
                    titles.append(title)
            # Two different articles cannot both be this person's: leave the person out.
            if len(titles) == 1:
                found[pid[1]] = titles[0]
    return revision, found


def plain(value, limit=200):
    """Extmetadata values are HTML: keep the text only."""
    text = re.sub(r"<[^>]*>", " ", html.unescape(str(value or "")))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit].rstrip()


def credit_of(meta):
    """The first Artist or Credit value that names someone, else None."""
    for field in ("Artist", "Credit"):
        value = meta.get(field) or ""
        if value.strip(" .").lower() not in NO_ONE:
            return value
    return None


def vet(licence, licence_url, credit, attribution_required=False):
    """Why a file with these facts cannot be shown, or None when it can."""
    if ATTRIBUTION.match(licence) or attribution_required:
        if not credit:
            return "no author or credit for an attribution licence"
    if ATTRIBUTION.match(licence) and not str(licence_url or "").startswith("https://"):
        return "no licence link for a CC BY or BY-SA file"
    return None


def clean(url):
    """Wikimedia adds tracking parameters to thumbnail URLs; the file is the same without them."""
    parts = urlsplit(str(url))
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def query(params, opener=urlopen, pause=time.sleep, attempts=5):
    body = urlencode({"action": "query", "format": "json", "formatversion": "2", "maxlag": "5",
                      **params})
    request = Request(f"{API}?{body}", headers={"User-Agent": AGENT})
    for attempt in range(attempts):
        # One request at a time with a gap: Wikimedia asks API clients not to burst.
        pause(SPACING)
        try:
            with opener(request, timeout=60) as response:
                if response.status != 200:
                    raise ValueError("Unexpected Wikipedia response")
                data = json.loads(response.read(20_000_000))
            if data.get("error", {}).get("code") == "maxlag":
                raise TimeoutError("Wikipedia replication lag")
            if "error" in data:
                raise ValueError(f"Wikipedia API error: {data['error'].get('code')}")
            return data.get("query", {})
        except (URLError, TimeoutError) as error:
            permanent = isinstance(error, HTTPError) and error.code < 500 and error.code != 429
            if permanent or attempt == attempts - 1:
                raise
            pause(max(retry_after(error), 10 * 2 ** attempt))
    raise AssertionError("unreachable")


def retry_after(error):
    """Seconds the server asked us to wait (Retry-After), capped at five minutes."""
    value = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
    return min(int(value), 300) if str(value).isdigit() else 0


def lead_images(titles, ask=query):
    """Article title -> (canonical title, free lead image file name, Wikidata item)."""
    result = {}
    for start in range(0, len(titles), BATCH):
        chunk = titles[start:start + BATCH]
        data = ask({"prop": "pageimages|pageprops", "piprop": "name", "pilicense": "free",
                    "ppprop": "wikibase_item", "redirects": "1", "titles": "|".join(chunk)})
        renamed = {}
        for step in ("normalized", "redirects"):
            for entry in data.get(step, []):
                renamed[entry["from"]] = entry["to"]
        pages = {page["title"]: page for page in data.get("pages", [])}
        for title in chunk:
            final = title
            for _ in range(3):
                final = renamed.get(final, final)
            page = pages.get(final)
            if page and not page.get("missing") and page.get("pageimage"):
                item = (page.get("pageprops") or {}).get("wikibase_item")
                result[title] = (final, page["pageimage"], item)
    return result


def licences(files, ask=query):
    """File name -> image facts with licence and credit, for free files only."""
    result, skipped, rejected = {}, Counter(), Counter()
    for start in range(0, len(files), BATCH):
        chunk = files[start:start + BATCH]
        data = ask({"prop": "imageinfo", "iiprop": "url|size|mime|extmetadata",
                    "iiurlwidth": str(WIDTH), "titles": "|".join(f"File:{f}" for f in chunk),
                    "iiextmetadatafilter": "LicenseShortName|LicenseUrl|Artist|Credit|"
                                           "AttributionRequired|NonFree|Restrictions"})
        renamed = {entry["from"]: entry["to"] for entry in data.get("normalized", [])}
        pages = {page["title"]: page for page in data.get("pages", [])}
        for name in chunk:
            page = pages.get(renamed.get(f"File:{name}", f"File:{name}"))
            info = (page or {}).get("imageinfo", [None])[0]
            if not info:
                skipped["no file information"] += 1
                continue
            meta = {k: plain(v.get("value")) for k, v in (info.get("extmetadata") or {}).items()}
            licence = meta.get("LicenseShortName", "")
            credit = credit_of(meta)
            url = str(meta.get("LicenseUrl") or "")
            problem = vet(licence, url, credit, meta.get("AttributionRequired", "").lower() == "true")
            thumb = clean(info.get("thumburl", ""))
            if meta.get("NonFree", "").lower() in {"true", "1"} or not FREE.fullmatch(licence):
                skipped["licence not public domain or CC0, BY, BY-SA"] += 1
                rejected[licence or "none stated"] += 1
            elif problem:
                skipped[problem] += 1
            elif info.get("mime") not in {"image/jpeg", "image/png"}:
                skipped["not a JPEG or PNG"] += 1
            elif not THUMB.fullmatch(thumb):
                skipped["thumbnail not on a Wikimedia image host"] += 1
            elif meta.get("Restrictions"):
                skipped["other restrictions listed"] += 1
            else:
                result[name] = {
                    "thumb": thumb, "width": int(info["thumbwidth"]),
                    "height": int(info["thumbheight"]),
                    "file": str(info.get("descriptionurl", "")),
                    "licence": licence, "licenceUrl": url if url.startswith("https://") else None,
                    "credit": credit,
                }
    return result, skipped, rejected


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def build(stream, day, expected=None, ask=query):
    revision, found = articles(stream, expected)
    images = lead_images(sorted(set(found.values())), ask)
    files = sorted({image for _, image, _ in images.values()})
    facts, skipped, rejected = licences(files, ask)
    rows = []
    for pid, title in sorted(found.items()):
        if title not in images:
            skipped["no free lead image on the article"] += 1
            continue
        final, image, item = images[title]
        if image not in facts:
            continue
        rows.append({"person": pid, "article": "https://en.wikipedia.org/wiki/"
                     + final.replace(" ", "_"), "wikidata": item, **facts[image]})
    payload = encode(rows)
    return {
        "revision": revision, "retrieved": day.isoformat(), "people": len(found),
        "count": len(rows), "skipped": dict(sorted(skipped.items())),
        "rejectedLicences": dict(rejected.most_common()),
        "source": "https://en.wikipedia.org/ (lead images; licences from each file page)",
        "sha256": hashlib.sha256(payload).hexdigest(),
        "records": base64.b64encode(gzip.compress(payload, mtime=0)).decode(),
    }


def collect(target, revision=None, archive=None):
    from rosters import REVISION, download

    if revision and not REVISION.fullmatch(revision):
        raise ValueError("Expected a full Git revision")
    target.mkdir(parents=True, exist_ok=True)
    destination = target / "photos.json"
    if destination.exists():
        raise FileExistsError(destination)
    day = datetime.now(timezone.utc).date()
    with (archive.open("rb") if archive else tempfile.TemporaryFile(dir=target)) as stream:
        if archive is None:
            download(revision or "HEAD", stream)
        result = build(stream, day, revision)
    with destination.open("xb") as output:
        output.write(encode(result) + b"\n")
    print(result["revision"], result["retrieved"], result["people"], "with one article,",
          result["count"], "free photos")
    print("Skipped:", result["skipped"])
    print(result["sha256"], destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=Path)
    parser.add_argument("--revision", help="Pin to a specific Open States commit")
    parser.add_argument("--archive", type=Path, help="Read a saved Open States repository ZIP")
    args = parser.parse_args()
    collect(args.target, args.revision, args.archive)
