import io
import json
import unittest
import zipfile
from datetime import date
from email.message import Message
from urllib.error import HTTPError

import wiki_photos as photos

try:
    import yaml  # noqa: F401
except ModuleNotFoundError:  # The weekly disclosure jobs run without PyYAML.
    yaml = None

REVISION = "c065715eda294ead4daf78fafc553f6ac7400dac"
THUMB = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Ann.jpg/240px-Ann.jpg"


def info(licence="CC BY-SA 4.0", artist="<a href='x'>Jane &amp; Co</a>", thumb=THUMB, **meta):
    fields = {"LicenseShortName": licence, "Artist": artist,
              "LicenseUrl": "https://creativecommons.org/licenses/by-sa/4.0",
              "AttributionRequired": "true", **meta}
    return {"thumburl": thumb, "thumbwidth": 240, "thumbheight": 300, "mime": "image/jpeg",
            "descriptionurl": "https://commons.wikimedia.org/wiki/File:Ann.jpg",
            "extmetadata": {k: {"value": v} for k, v in fields.items() if v is not None}}


def answer(pages, normalized=()):
    return lambda params: {"normalized": list(normalized), "pages": pages}


class Licences(unittest.TestCase):
    def test_keeps_free_file_with_plain_text_credit(self):
        facts, skipped, _ = photos.licences(["Ann.jpg"], answer([
            {"title": "File:Ann.jpg", "imageinfo": [info()]}]))
        self.assertEqual(facts["Ann.jpg"]["credit"], "Jane & Co")
        self.assertEqual(facts["Ann.jpg"]["licence"], "CC BY-SA 4.0")
        self.assertEqual(facts["Ann.jpg"]["thumb"], THUMB)
        self.assertEqual(skipped, {})

    def test_drops_tracking_parameters_from_the_thumbnail(self):
        tracked = THUMB.replace("upload.", "thumb.") + "?utm_source=en.wikipedia.org"
        facts, _, _ = photos.licences(["Ann.jpg"], answer([
            {"title": "File:Ann.jpg", "imageinfo": [info(thumb=tracked)]}]))
        self.assertEqual(facts["Ann.jpg"]["thumb"], THUMB.replace("upload.", "thumb."))

    def test_accepts_public_domain_without_credit(self):
        facts, _, _ = photos.licences(["Ann.jpg"], answer([
            {"title": "File:Ann.jpg", "imageinfo": [info("Public domain", None,
                                                          AttributionRequired="false")]}]))
        self.assertIsNone(facts["Ann.jpg"]["credit"])

    def test_takes_the_credit_field_when_the_artist_names_no_one(self):
        facts, _, _ = photos.licences(["Ann.jpg"], answer([
            {"title": "File:Ann.jpg", "imageinfo": [info(artist="N/A", Credit="City of Ann")]}]))
        self.assertEqual(facts["Ann.jpg"]["credit"], "City of Ann")

    def test_public_domain_with_a_placeholder_credit_states_no_author(self):
        facts, _, _ = photos.licences(["Ann.jpg"], answer([
            {"title": "File:Ann.jpg", "imageinfo": [info("Public domain", "unknown",
                                                          AttributionRequired="false")]}]))
        self.assertIsNone(facts["Ann.jpg"]["credit"])

    def test_rejects_unfree_unattributed_foreign_or_restricted_files(self):
        cases = {
            "fair use": info("Fair use", NonFree="true"),
            "GFDL only": info("GFDL"),
            "no credit": info(artist=None),
            "foreign host": info(thumb="https://example.org/Ann.jpg"),
            "restricted": info(Restrictions="personality"),
            "a PD- template name": info("PD-self"),
            "CC BY with no attribution flag and no credit": info(artist=None,
                                                                 AttributionRequired=None),
            "CC BY credited to no one": info(artist="Unknown", Credit="Own work"),
            "CC BY with no licence link": info(LicenseUrl=None),
        }
        for label, entry in cases.items():
            with self.subTest(label):
                facts, skipped, _ = photos.licences(["Ann.jpg"], answer([
                    {"title": "File:Ann.jpg", "imageinfo": [entry]}]))
                self.assertEqual(facts, {})
                self.assertEqual(sum(skipped.values()), 1)


class LeadImages(unittest.TestCase):
    def test_follows_normalisation_and_redirects(self):
        def ask(params):
            return {"normalized": [{"from": "ann b", "to": "Ann b"}],
                    "redirects": [{"from": "Ann b", "to": "Ann B (politician)"}],
                    "pages": [{"title": "Ann B (politician)", "pageimage": "Ann.jpg",
                               "pageprops": {"wikibase_item": "Q1"}},
                              {"title": "Gone", "missing": True}]}
        self.assertEqual(photos.lead_images(["ann b", "Gone"], ask),
                         {"ann b": ("Ann B (politician)", "Ann.jpg", "Q1")})


class Query(unittest.TestCase):
    def failing(self, code, retry=None):
        headers = Message()
        if retry:
            headers["Retry-After"] = retry
        return HTTPError("https://en.wikipedia.org/w/api.php", code, "x", headers, None)

    def test_waits_as_asked_on_429_then_succeeds(self):
        calls, waits = [], []

        class Response(io.BytesIO):
            status = 200

        def opener(request, timeout):
            calls.append(request.full_url)
            if len(calls) == 1:
                raise self.failing(429, "42")
            return Response(json.dumps({"query": {"pages": []}}).encode())

        self.assertEqual(photos.query({"titles": "A"}, opener, waits.append), {"pages": []})
        self.assertEqual(len(calls), 2)
        self.assertIn(42, waits)

    def test_stops_at_once_on_a_client_error(self):
        def opener(request, timeout):
            raise self.failing(404)
        with self.assertRaises(HTTPError):
            photos.query({"titles": "A"}, opener, lambda _: None)


@unittest.skipIf(yaml is None, "PyYAML is not installed")
class Articles(unittest.TestCase):
    def archive(self, people):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.comment = REVISION.encode()
            for name, body in people.items():
                archive.writestr(f"people-{REVISION}/data/tx/legislature/{name}.yml", body)
        stream.seek(0)
        return stream

    def test_takes_one_article_and_skips_people_with_two(self):
        one = ("id: ocd-person/11111111-1111-1111-1111-111111111111\nname: Ann\n"
               "links:\n- url: https://en.wikipedia.org/wiki/Ann_B\n"
               "sources:\n- url: https://en.wikipedia.org/wiki/Ann_B\n")
        two = ("id: ocd-person/22222222-2222-2222-2222-222222222222\nname: Bo\n"
               "sources:\n- url: https://en.wikipedia.org/wiki/Bo_C\n"
               "- url: https://en.wikipedia.org/wiki/Bo_D\n")
        revision, found = photos.articles(self.archive({"Ann": one, "Bo": two}), REVISION)
        self.assertEqual(revision, REVISION)
        self.assertEqual(found, {"11111111-1111-1111-1111-111111111111": "Ann B"})

    def test_build_writes_only_matched_free_photos(self):
        one = ("id: ocd-person/11111111-1111-1111-1111-111111111111\nname: Ann\n"
               "links:\n- url: https://en.wikipedia.org/wiki/Ann_B\n")

        def ask(params):
            if params["prop"] == "imageinfo":
                return {"pages": [{"title": "File:Ann.jpg", "imageinfo": [info()]}]}
            return {"pages": [{"title": "Ann B", "pageimage": "Ann.jpg"}]}

        result = photos.build(self.archive({"Ann": one}), date(2026, 12, 16), REVISION, ask)
        self.assertEqual((result["people"], result["count"]), (1, 1))
        self.assertEqual(len(result["sha256"]), 64)


if __name__ == "__main__":
    unittest.main()
