"""Offline release builds using HHP-Lab's two distinct manifest identities."""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SLUG = "fixture-supports"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value), encoding="utf-8")


def synthetic(case="pass"):
    base = Path(tempfile.mkdtemp(prefix="hf-site-terms-"))
    site = base / "site-findings"
    evidence = base / "evidence"
    evidence.mkdir()
    fixture = ROOT / "fixtures/findings"
    package = fixture / SLUG
    page = (package / "index.md").read_bytes()
    provenance = json.loads((package / "provenance.json").read_bytes())
    bundle = provenance["bundle"]
    bundle["public_url"] = "https://example.org/files/results.tar.gz?download=1"
    table = b"illustration\n1\n"
    manifest = json.dumps({
        "run_id": bundle["run_id"], "recipe_id": bundle["recipe_id"],
        "files": [{"path": "sample.csv", "bytes": len(table), "sha256": sha(table)}],
    }).encode()
    archive = evidence / "results.tar.gz"
    with tarfile.open(archive, "x:gz") as stream:
        for name, data in [("manifest.json", manifest), ("sample.csv", table),
                           ("manifest.sha256", f"{sha(manifest)}  manifest.json\n".encode())]:
            member = tarfile.TarInfo("results/" + name)
            member.size = len(data)
            stream.addfile(member, io.BytesIO(data))
    page = page.replace(bundle["manifest_sha256"].encode(), sha(manifest).encode())
    bundle["manifest_sha256"] = sha(b"other") if case == "wrong manifest" else sha(manifest)
    provenance["asset_sha256"]["index.md"] = sha(page)
    if case in ("restricted", "unknown"):
        for decision in provenance["permission_decisions"]:
            decision["sources"]["synthetic/example"]["aggregate"] = case
    write(site / SLUG / "provenance.json", provenance)
    index = json.loads((fixture / "findings-index.json").read_bytes())
    index["findings"] = [item for item in index["findings"] if item["slug"] == SLUG]
    index["findings"][0]["supersedes"] = []
    write(site / "findings-index.json", index)
    tables = {"expanded/results/sample.csv": table}
    for name in provenance["asset_sha256"]:
        data = page if name == "index.md" else (package / name).read_bytes()
        target = site / SLUG / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        if name.endswith(".csv"):
            tables[f"findings/{SLUG}/{name}"] = data
    (evidence / "supplement.csv").write_bytes(table)
    tables["evidence/supplement.csv"] = table

    def inventory(root):
        return [{"path": path.relative_to(root).as_posix(), "size_bytes": path.stat().st_size,
                 "sha256": sha(path.read_bytes())} for path in sorted(root.rglob("*")) if path.is_file()]

    plan = {"workflow_version": "1", "findings": inventory(site), "evidence": inventory(evidence),
            "finding_slugs": [SLUG], "release_blockers": [], "bundle_url_issues": [],
            "created_at": "2026-12-23T12:00:00Z",
            "sources": {"findings_dir": str(site), "evidence_dir": str(evidence), "evidence_present": True}}
    pin = sha((json.dumps(plan, sort_keys=True, separators=(",", ":")) + "\n").encode())
    write(base / "plan.json", dict(plan, plan_sha256=pin, release_id="r-" + pin[:20]))
    reports = base / "private" / pin
    record = {"schema_version": "external-sources/1", "status": "complete",
              "release": {"release_id": bundle["run_id"], "manifest_sha256": sha(b"source manifest")},
              "incomplete_reasons": [], "unresolved_inputs": [],
              "source_records": [{"source_id": "synthetic/example", "sha256": sha(table),
                                  "redistribution_status": "allowed",
                                  "terms_links": ["https://example.org/terms"]}]}
    if case == "missing link":
        record["source_records"][0]["terms_links"] = []
    if case == "missing hash":
        record["source_records"][0].pop("sha256")
    if case == "held":
        record["reference_review"] = {"hold": True}
    if case == "wrong run":
        record["release"]["release_id"] = "another-run"
    if case != "missing inventory":
        write(reports / SLUG / "external-sources.json", record)
    entries = []
    digest = hashlib.sha256()
    for name in sorted(tables, key=Path):
        encoded = name.encode()
        digest.update(len(encoded).to_bytes(8, "big") + encoded + hashlib.sha256(tables[name]).digest())
        terms = {"aggregate": "allowed", "row_level": "allowed"}
        entries.append({"path": name, "status": "pass", "scope": "row_level", "terms": terms,
                        "unmapped_columns": [], "non_measure_columns": [],
                        "columns_by_source": {"synthetic/example": [
                            {"scope_allowed": True, "terms": terms, "column": "illustration"}]}})
    if case == "denied column":
        entries[0]["columns_by_source"]["synthetic/example"][0]["scope_allowed"] = False
    if case == "unmapped":
        entries[0]["unmapped_columns"] = ["method_reference"]
    if case == "omitted supplement":
        entries = [row for row in entries if row["path"] != "evidence/supplement.csv"]
    report = {"files": entries, "file_count": len(entries), "errors": [], "status": "pass",
              "exit_code": 0, "package": "synthetic", "audited_tables_sha256": digest.hexdigest()}
    if case == "failed":
        report["status"] = "fail"
    if case == "wrong table digest":
        report["audited_tables_sha256"] = sha(archive.read_bytes())
    if case == "changed archive":
        with archive.open("ab") as stream:
            stream.write(b"changed")
    if case != "missing audit":
        write(reports / "terms.json", report)
    return dict(os.environ, FINDINGS_SOURCE="content", FINDINGS_DIR=str(site),
                HF_SITE_AUDIT_DIR=str(reports.parent))


class ReleaseTerms(unittest.TestCase):
    def test_passing_package(self):
        subprocess.run(["node", "scripts/verify-packages.mjs"], cwd=ROOT, env=synthetic(), check=True)

    def test_build_rejects_bad_release_before_rendering(self):
        cases = {
            "restricted": "synthetic/example", "unknown": "synthetic/example",
            "missing inventory": "external-sources.json missing", "missing link": "missing terms link",
            "missing hash": "invalid SHA-256", "held": "held source inventory",
            "wrong run": "release identity mismatch", "missing audit": "terms.json missing",
            "failed": "audit did not pass", "denied column": "synthetic/example disallows row_level",
            "omitted supplement": "evidence/supplement.csv", "wrong table digest": "audited_tables_sha256 mismatch",
            "changed archive": "results.tar.gz missing or size/SHA-256 mismatch",
            "wrong manifest": "results.tar.gz manifest SHA-256 differs",
            "unmapped": "unmapped columns: ['method_reference']",
        }
        for case, cause in cases.items():
            with self.subTest(case=case):
                result = subprocess.run(["pnpm", "build"], cwd=ROOT, env=synthetic(case),
                                        text=True, capture_output=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(SLUG, result.stderr)
                self.assertIn(cause, result.stderr)
                self.assertNotIn("Astro build", result.stderr)
