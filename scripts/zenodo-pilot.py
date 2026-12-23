#!/usr/bin/env python3
"""Local synthetic Zenodo versioning pilot; all remote access is anonymous GET."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


FILES = {
    "replay-guide.md": b"# Synthetic pilot\n\nDownload [payload.csv](payload.csv).\n",
    "payload.csv": b"item,value\nsynthetic,1\n",
}
V2_FILES = {
    **FILES,
    "payload.csv": b"item,value\nsynthetic,2\n",
}
SANDBOX = "https://sandbox.zenodo.org"
MAX_DOWNLOAD = 10 * 1024 * 1024


class PilotError(ValueError):
    """A local validation or anonymous retrieval failed."""


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _validate_expected(expected: dict[str, str]) -> None:
    if not isinstance(expected, dict) or not expected:
        raise PilotError("expected file digest map must be a non-empty object")
    for name, digest in expected.items():
        if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", name):
            raise PilotError(f"invalid filename in digest map: {name}")
        if not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise PilotError(f"invalid SHA-256 for {name}")


def validate_release(root: Path, expected: dict[str, str]) -> None:
    """Check exact payload names, guide-relative link, and every payload digest."""
    if set(expected) != {"replay-guide.md", "payload.csv"}:
        raise PilotError("manifest must list exactly replay-guide.md and payload.csv")
    _validate_expected(expected)
    actual = {path.name for path in root.iterdir() if path.name != "manifest.json"}
    if actual != set(expected):
        raise PilotError(f"release filenames differ: expected {sorted(expected)}, got {sorted(actual)}")
    for name, digest in expected.items():
        path = root / name
        if path.is_symlink() or not path.is_file() or sha256(path.read_bytes()) != digest:
            raise PilotError(f"missing file or SHA-256 mismatch: {name}")
    guide = (root / "replay-guide.md").read_text(encoding="utf-8")
    links = re.findall(r"\[[^]]+\]\(([^)]+)\)", guide)
    if links != ["payload.csv"]:
        raise PilotError("guide must contain exactly one relative link to payload.csv")


def run_local(output: Path) -> dict:
    """Create two distinct synthetic releases at a new output directory."""
    if output.exists():
        raise PilotError(f"output already exists; choose a new path: {output}")
    if not output.parent.is_dir():
        raise PilotError(f"output parent directory does not exist: {output.parent}")

    output.mkdir()
    report = {"pilot": "synthetic-only", "versions": {}}
    for version, files in (("v1", FILES), ("v2", V2_FILES)):
        root = output / version
        root.mkdir(parents=False)
        expected = {}
        for name, content in files.items():
            (root / name).write_bytes(content)
            expected[name] = sha256(content)
        validate_release(root, expected)
        manifest = {"version": version, "files": expected}
        (root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        report["versions"][version] = expected

    if set(report["versions"]["v1"]) != set(report["versions"]["v2"]):
        raise PilotError("filenames changed between versions")
    # Read v1 again after writing v2: version recovery must be independent of latest.
    validate_release(output / "v1", report["versions"]["v1"])
    report["v1_retrieved_after_v2"] = True
    (output / "manifest.json").write_text(
        json.dumps({"versions": report["versions"]}, indent=2) + "\n", encoding="utf-8"
    )
    return report


def _origin(url: str) -> tuple[str, str, int]:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in {"https", "http"} or not parsed.hostname or parsed.username or parsed.password:
        raise PilotError("record supplied an invalid URL")
    return parsed.scheme.lower(), parsed.hostname.lower(), parsed.port or (443 if parsed.scheme == "https" else 80)


def _check_redirect(source: str, target: str, allowed_origin: tuple[str, str, int],
                    file_id: str | None) -> None:
    if _origin(source) == allowed_origin:
        if _origin(target) == allowed_origin:
            return
        # Sandbox storage uses the file UUID from the record, split across directories.
        if (allowed_origin == _origin(SANDBOX)
                and isinstance(file_id, str)
                and re.fullmatch(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", file_id)):
            storage = urllib.parse.urlsplit(target)
            if (storage.scheme == "https" and storage.netloc == "zenodo-download-test.cern.ch"
                    and storage.path == f"/{file_id[:2]}/{file_id[2:4]}/{file_id[4:]}/data"):
                return
    raise PilotError("redirect changed origin or continued beyond sandbox storage")


def _open(url: str, timeout: float, allowed_origin: tuple[str, str, int], *, file_id: str | None = None):
    origin = _origin(url)
    if origin != allowed_origin:
        raise PilotError("file URL is not same-origin with the sandbox API")
    if origin[0] == "http" and origin[1] not in {"127.0.0.1", "localhost"}:
        raise PilotError("unencrypted requests are allowed only to loopback tests")

    class SafeRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, request, response, code, message, headers, new_url):
            _check_redirect(request.full_url, new_url, allowed_origin, file_id)
            return super().redirect_request(request, response, code, message, headers, new_url)

    opener = urllib.request.build_opener(SafeRedirect)
    request = urllib.request.Request(url, headers={"User-Agent": "HF-Site synthetic Zenodo pilot/1.0"})
    try:
        return opener.open(request, timeout=timeout)
    except (urllib.error.URLError, TimeoutError) as exc:
        raise PilotError(f"anonymous GET failed for {url}: {exc}") from exc


def _read_limited(response, limit: int = MAX_DOWNLOAD) -> bytes:
    data = response.read(limit + 1)
    if len(data) > limit:
        raise PilotError(f"response exceeds the {limit}-byte safety limit")
    return data


def verify_record(record_id: str, expected: dict[str, str], *, base_url: str = SANDBOX,
                  timeout: float = 20.0) -> dict:
    """Anonymously fetch one published sandbox record and hash its files."""
    if not re.fullmatch(r"[0-9]+", record_id):
        raise PilotError("record ID must contain digits only")
    if base_url != SANDBOX and not re.fullmatch(r"http://(?:127\.0\.0\.1|localhost):[0-9]+", base_url):
        raise PilotError("only the Zenodo sandbox or a loopback test server is allowed")
    _validate_expected(expected)
    endpoint = base_url.rstrip("/") + "/api/records/" + record_id
    allowed_origin = _origin(base_url)
    with _open(endpoint, timeout, allowed_origin) as response:
        metadata = json.loads(_read_limited(response))
    if not isinstance(metadata, dict) or str(metadata.get("id")) != str(int(record_id)):
        raise PilotError("record metadata ID does not match the requested ID")
    conceptrecid = metadata.get("conceptrecid")
    doi = metadata.get("doi")
    if conceptrecid is None or not str(conceptrecid).strip() or not isinstance(doi, str) or not doi.strip():
        raise PilotError("record metadata must include conceptrecid and DOI")
    files = metadata.get("files")
    if not isinstance(files, list):
        raise PilotError("record response has no files list")
    found = {}
    for entry in files:
        if not isinstance(entry, dict):
            raise PilotError("record contains a malformed file entry")
        name = entry.get("key") or entry.get("filename")
        if not isinstance(name, str) or name in found:
            raise PilotError("record contains a missing or duplicate filename")
        found[name] = entry
    if set(found) != set(expected):
        raise PilotError(f"record filenames differ: expected {sorted(expected)}, got {sorted(found)}")

    observed = {}
    for name, digest in expected.items():
        links = found[name].get("links")
        link = (links.get("download") or links.get("self")) if isinstance(links, dict) else None
        if not isinstance(link, str) or not link:
            raise PilotError(f"record has no file content link for {name}")
        url = urllib.parse.urljoin(endpoint, link)
        with _open(url, timeout, allowed_origin, file_id=found[name].get("id")) as response:
            content = _read_limited(response)
        observed[name] = sha256(content)
        if observed[name] != digest:
            raise PilotError(f"download SHA-256 mismatch: {name}")
    return {
        "record_id": str(metadata["id"]), "conceptrecid": str(conceptrecid),
        "doi": doi, "files": observed, "anonymous": True,
    }


def _manifest_versions(manifest: dict) -> tuple[dict[str, str], dict[str, str]]:
    versions = manifest.get("versions") if isinstance(manifest, dict) else None
    if not isinstance(versions, dict):
        raise PilotError("manifest must contain a versions object")
    v1, v2 = versions.get("v1"), versions.get("v2")
    _validate_expected(v1)
    _validate_expected(v2)
    if set(v1) != set(v2):
        raise PilotError("version digest maps must contain the same filenames")
    if v1 == v2:
        raise PilotError("version digest maps are identical")
    return v1, v2


def verify_sandbox(manifest_path: Path, v1_id: str, v2_id: str, *, base_url: str = SANDBOX) -> dict:
    if not re.fullmatch(r"[0-9]+", v1_id) or not re.fullmatch(r"[0-9]+", v2_id):
        raise PilotError("record IDs must contain digits only")
    if int(v1_id) == int(v2_id):
        raise PilotError("v1 and v2 record IDs must differ")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected_v1, expected_v2 = _manifest_versions(manifest)
    results = {
        "v2": verify_record(v2_id, expected_v2, base_url=base_url),
        "v1": verify_record(v1_id, expected_v1, base_url=base_url),
    }
    if results["v1"]["conceptrecid"] != results["v2"]["conceptrecid"]:
        raise PilotError("records are not versions of the same concept record")
    if results["v1"]["doi"] == results["v2"]["doi"]:
        raise PilotError("version records must have different DOIs")
    return {"sandbox": base_url, "versions": results}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    local = commands.add_parser("local", help="write and check a synthetic two-version fixture")
    local.add_argument("--output", type=Path, required=True, help="new output directory; existing paths are refused")
    remote = commands.add_parser("verify-sandbox", help="anonymous GET checks for two already-published sandbox records")
    remote.add_argument("--manifest", type=Path, required=True)
    remote.add_argument("--v1-id", required=True, help="published sandbox record ID for version 1")
    remote.add_argument("--v2-id", required=True, help="published sandbox record ID for version 2")
    args = parser.parse_args(argv)
    try:
        report = run_local(args.output) if args.command == "local" else verify_sandbox(args.manifest, args.v1_id, args.v2_id)
    except (PilotError, OSError, json.JSONDecodeError) as exc:
        print(f"zenodo-pilot: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
