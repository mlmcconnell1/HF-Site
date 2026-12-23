"""Focused local and loopback tests for scripts/zenodo-pilot.py."""

import importlib.util
import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "zenodo-pilot.py"
SPEC = importlib.util.spec_from_file_location("zenodo_pilot", SCRIPT)
pilot = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(pilot)


class Handler(BaseHTTPRequestHandler):
    records = {}
    payloads = {}

    def do_GET(self):
        if self.path.startswith("/api/records/"):
            if "/files/" in self.path:
                parts = self.path.strip("/").split("/")
                record_id, filename = parts[2], parts[-2]
                payload = self.payloads.get(f"{record_id}/{filename}")
            else:
                record_id = self.path.rsplit("/", 1)[-1]
                payload = self.records.get(record_id)
            if payload is None:
                self.send_error(404)
                return
        elif self.path.startswith("/download/"):
            if self.path.endswith("redirect"):
                self.send_response(302)
                self.send_header("Location", self.path.removesuffix("redirect") + "payload")
                self.end_headers()
                return
            if self.path.endswith("external"):
                self.send_response(302)
                self.send_header("Location", "http://example.com/payload")
                self.end_headers()
                return
            payload = self.payloads.get(self.path.rsplit("/", 1)[-1])
            if payload is None:
                self.send_error(404)
                return
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json" if self.path.startswith("/api/") else "application/octet-stream")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *_args):
        pass


class ZenodoPilotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        Handler.records = {}
        Handler.payloads = {}

    def record(self, record_id, files):
        entries = []
        for filename, (download_name, content) in files.items():
            Handler.payloads[download_name] = content
            entries.append({
                "key": filename,
                "links": {"download": f"{self.base}/download/{download_name}"},
            })
        Handler.records[record_id] = json.dumps({
            "id": int(record_id), "conceptrecid": int(record_id),
            "doi": f"10.5072/zenodo.{record_id}", "files": entries,
        }).encode()

    def version_record(self, record_id, conceptrecid, doi, files):
        entries = []
        for filename, content in files.items():
            Handler.payloads[f"{record_id}/{filename}"] = content
            entries.append({
                "key": filename,
                "links": {"self": f"{self.base}/api/records/{record_id}/files/{filename}/content"},
            })
        Handler.records[record_id] = json.dumps({
            "id": int(record_id), "conceptrecid": int(conceptrecid), "doi": doi, "files": entries,
        }).encode()

    def test_local_two_versions_keep_names_links_hashes_and_v1(self):
        # Keep generated fixtures under /tmp so this test never removes files.
        output = Path(tempfile.mkdtemp(prefix="zenodo-pilot-test-", dir="/tmp")) / "release"
        report = pilot.run_local(output)
        self.assertEqual(set(report["versions"]["v1"]), set(report["versions"]["v2"]))
        self.assertTrue(report["v1_retrieved_after_v2"])
        self.assertNotEqual(report["versions"]["v1"]["payload.csv"], report["versions"]["v2"]["payload.csv"])
        self.assertEqual(set(json.loads((output / "manifest.json").read_text())), {"versions"})
        pilot.validate_release(output / "v1", report["versions"]["v1"])
        self.assertIn("(payload.csv)", (output / "v1" / "replay-guide.md").read_text())

    def test_local_refuses_existing_output(self):
        with self.assertRaisesRegex(pilot.PilotError, "already exists"):
            pilot.run_local(Path(__file__))

    def test_local_bad_digest_and_absolute_guide_link_are_rejected(self):
        output = Path(tempfile.mkdtemp(prefix="zenodo-pilot-bad-", dir="/tmp"))
        (output / "payload.csv").write_bytes(b"item,value\n")
        (output / "replay-guide.md").write_text("[payload](/payload.csv)\n")
        expected = {"payload.csv": pilot.sha256(b"item,value\n"), "replay-guide.md": "0" * 64}
        with self.assertRaisesRegex(pilot.PilotError, "SHA-256 mismatch"):
            pilot.validate_release(output, expected)
        expected["replay-guide.md"] = pilot.sha256(b"[payload](/payload.csv)\n")
        with self.assertRaisesRegex(pilot.PilotError, "relative link"):
            pilot.validate_release(output, expected)
        (output / "extra.txt").write_text("unexpected\n")
        (output / "replay-guide.md").write_text("[payload](payload.csv)\n")
        expected["replay-guide.md"] = pilot.sha256(b"[payload](payload.csv)\n")
        with self.assertRaisesRegex(pilot.PilotError, "filenames differ"):
            pilot.validate_release(output, expected)

    def test_anonymous_record_retrieval_and_redirect_digest_check(self):
        payload = b"synthetic v1\n"
        digest = pilot.sha256(payload)
        Handler.payloads["payload"] = payload
        Handler.records["41"] = json.dumps({"id": 41, "conceptrecid": 40, "doi": "10.5072/zenodo.41", "files": [{
            "key": "payload.csv",
            "links": {"download": f"{self.base}/download/redirect"},
        }]}).encode()
        result = pilot.verify_record("41", {"payload.csv": digest}, base_url=self.base)
        self.assertTrue(result["anonymous"])
        self.assertEqual(result["files"]["payload.csv"], digest)

    def test_remote_bad_digest_and_bad_filenames_are_rejected(self):
        content = b"v1"
        self.record("42", {"payload.csv": ("v1", content)})
        with self.assertRaisesRegex(pilot.PilotError, "SHA-256 mismatch"):
            pilot.verify_record("42", {"payload.csv": "0" * 64}, base_url=self.base)
        with self.assertRaisesRegex(pilot.PilotError, "filenames differ"):
            pilot.verify_record("42", {"other.csv": pilot.sha256(content)}, base_url=self.base)

    def test_storage_redirect_is_limited_to_one_matching_sandbox_file(self):
        origin = pilot._origin(pilot.SANDBOX)
        source = pilot.SANDBOX + "/api/records/101/files/payload.csv/content"
        file_id = "12345678-abcd-1234-abcd-123456789abc"
        target = "https://zenodo-download-test.cern.ch/12/34/5678-abcd-1234-abcd-123456789abc/data"
        pilot._check_redirect(source, target + "?response-content-type=text/plain", origin, file_id)
        for url in [target.replace("https:", "http:"), target.replace(".ch/", ".ch.example/"),
                    target.replace(".ch/", ".ch:8443/"), target.replace("/12/", "/13/"),
                    target + "/extra", target.replace("https://", "https://user@")]:
            with self.subTest(url=url), self.assertRaises(pilot.PilotError):
                pilot._check_redirect(source, url, origin, file_id)
        for start, dest, expected, pin in [
            (source, target, origin, None),
            (source, target, origin, "bad-id"),
            (target, source, origin, file_id),
            (target, target, origin, file_id),
            (self.base, target, pilot._origin(self.base), file_id),
        ]:
            with self.subTest(start=start, pin=pin), self.assertRaises(pilot.PilotError):
                pilot._check_redirect(start, dest, expected, pin)

    def test_remote_cross_origin_file_links_and_redirects_are_rejected(self):
        Handler.records["43"] = json.dumps({"id": 43, "conceptrecid": 40, "doi": "10.5072/zenodo.43", "files": [{
            "key": "payload.csv",
            "links": {"download": "http://example.com/payload"},
        }]}).encode()
        with self.assertRaisesRegex(pilot.PilotError, "not same-origin"):
            pilot.verify_record("43", {"payload.csv": "0" * 64}, base_url=self.base)
        Handler.records["44"] = json.dumps({"id": 44, "conceptrecid": 40, "doi": "10.5072/zenodo.44", "files": [{
            "key": "payload.csv",
            "links": {"download": f"{self.base}/download/external"},
        }]}).encode()
        with self.assertRaisesRegex(pilot.PilotError, "redirect changed origin"):
            pilot.verify_record("44", {"payload.csv": "0" * 64}, base_url=self.base)

    def test_generated_manifest_verifies_linked_versions_using_self_content_links(self):
        output = Path(tempfile.mkdtemp(prefix="zenodo-pilot-e2e-", dir="/tmp")) / "release"
        pilot.run_local(output)
        files_v1 = {name: (output / "v1" / name).read_bytes() for name in ("replay-guide.md", "payload.csv")}
        files_v2 = {name: (output / "v2" / name).read_bytes() for name in ("replay-guide.md", "payload.csv")}
        self.version_record("101", "100", "10.5072/zenodo.101", files_v1)
        self.version_record("102", "100", "10.5072/zenodo.102", files_v2)

        result = pilot.verify_sandbox(output / "manifest.json", "101", "102", base_url=self.base)
        self.assertEqual(result["versions"]["v1"]["conceptrecid"], result["versions"]["v2"]["conceptrecid"])
        self.assertNotEqual(result["versions"]["v1"]["doi"], result["versions"]["v2"]["doi"])
        self.assertEqual(result["versions"]["v1"]["files"]["payload.csv"], pilot.sha256(files_v1["payload.csv"]))

        v2_metadata = json.loads(Handler.records["102"])
        v2_metadata["conceptrecid"] = 999
        Handler.records["102"] = json.dumps(v2_metadata).encode()
        with self.assertRaisesRegex(pilot.PilotError, "same concept record"):
            pilot.verify_sandbox(output / "manifest.json", "101", "102", base_url=self.base)
        v2_metadata["conceptrecid"] = 100
        v2_metadata["doi"] = "10.5072/zenodo.101"
        Handler.records["102"] = json.dumps(v2_metadata).encode()
        with self.assertRaisesRegex(pilot.PilotError, "different DOIs"):
            pilot.verify_sandbox(output / "manifest.json", "101", "102", base_url=self.base)

    def test_record_metadata_id_must_match_requested_id(self):
        self.record("105", {"payload.csv": ("v1", b"v1")})
        metadata = json.loads(Handler.records["105"])
        metadata["id"] = 999
        Handler.records["105"] = json.dumps(metadata).encode()
        with self.assertRaisesRegex(pilot.PilotError, "metadata ID does not match"):
            pilot.verify_record("105", {"payload.csv": pilot.sha256(b"v1")}, base_url=self.base)

    def test_empty_bad_identical_manifests_and_same_ids_are_rejected(self):
        valid = {"payload.csv": "a" * 64}
        with self.assertRaisesRegex(pilot.PilotError, "non-empty"):
            pilot._validate_expected({})
        with self.assertRaisesRegex(pilot.PilotError, "invalid SHA-256"):
            pilot._validate_expected({"payload.csv": "not-a-digest"})
        with self.assertRaisesRegex(pilot.PilotError, "identical"):
            pilot._manifest_versions({"versions": {"v1": valid, "v2": valid.copy()}})
        with self.assertRaisesRegex(pilot.PilotError, "IDs must differ"):
            pilot.verify_sandbox(Path("missing-manifest"), "101", "101")

    def test_non_numeric_id_and_non_loopback_endpoint_are_rejected(self):
        with self.assertRaisesRegex(pilot.PilotError, "digits only"):
            pilot.verify_record("41/../42", {}, base_url=self.base)
        with self.assertRaisesRegex(pilot.PilotError, "only the Zenodo sandbox"):
            pilot.verify_record("41", {}, base_url="http://example.com")


if __name__ == "__main__":
    unittest.main()
