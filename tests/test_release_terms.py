"""Offline release builds using HHP-Lab's two distinct manifest identities."""
import csv
import hashlib
import io
import json
import os
import runpy
from copy import deepcopy
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SLUG = "fixture-supports"
STRICT = {"schema_version": "permissions/1",
          "policy": {"overrides": {"private": False, "allow_unknown_aggregates": False}}}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value), encoding="utf-8")


def synthetic(case="pass", setup=None, bundle_name="results.tar.gz"):
    base = Path(tempfile.mkdtemp(prefix="hf-site-terms-"))
    site = base / "site-findings"
    evidence = base / "evidence"
    evidence.mkdir()
    fixture = ROOT / "fixtures/findings"
    package = fixture / SLUG
    page = (package / "index.md").read_bytes()
    provenance = json.loads((package / "provenance.json").read_bytes())
    bundle = provenance["bundle"]
    bundle["public_url"] = f"https://example.org/files/{bundle_name}?download=1"
    table = b"illustration\n1\n"
    assumed = case.startswith("assumed") or case == "forest assumed"
    split = case.startswith("assumed split")
    source_id = "synthetic/example"
    members = [("sample.csv", table)]
    if case.startswith("replay "):
        data = b'{"synthetic":true}'
        replay = {"reference": "findings.json", "sha256": sha(data)}
        provenance["backing_notes"] = [{"investigation_records": [{"replay_inputs": [replay]}]}]
        if case == "replay stale pin":
            replay["sha256"] = sha(b"older")
        if case != "replay missing":
            members.append(("findings.json", data))
    forest = case == "forest" or case.startswith("forest ")
    forest_columns = [
        "label", "sample", "model", "scope", "selection", "drop", "observations", "clusters",
        "source_sha256", "method", "estimate", "lower", "upper", "inference", "level", "seed",
        "draws", "units", "run_id", "sample_source", "term", "investigation",
        "comparisons_sha256", "manifest_sha256", "panel_sha256", "sample_sha256",
        "membership_sha256", "roster_sha256", "predictor_scale", "replay_sha256",
    ]
    forest_csv_path = "data/annual-shelter-comparisons.csv"
    forest_svg_path = "figures/annual-shelter-comparisons.svg"
    forest_row = dict.fromkeys(forest_columns)
    forest_row.update(label="Synthetic, annual comparison", estimate=1.25)
    forest_headers = list(forest_columns)
    if case == "forest wrong header":
        forest_headers.reverse()
    forest_buffer = io.StringIO(newline="")
    forest_writer = csv.DictWriter(forest_buffer, fieldnames=forest_headers, lineterminator="\n")
    forest_writer.writeheader()
    forest_writer.writerow(dict(forest_row, estimate=2.5) if case == "forest modified bytes" else forest_row)
    forest_csv = forest_buffer.getvalue().encode("utf-8")
    forest_selector = {
        "forest_id": "annual-shelter-comparisons",
        "finding_id": "synthetic-effect",
        "source_table": "results/regression_estimates.parquet",
        "strict_disposition": "included",
        "evidence": {"id": "annual-shelter-comparisons", "finding": "synthetic-effect",
                     "declaration": {"id": "annual-shelter-comparisons"}},
        "row_keys": [forest_row],
    }
    forest_svg = (f'<svg xmlns="http://www.w3.org/2000/svg"><a href="{forest_csv_path}">data</a></svg>\n').encode()
    if forest:
        for decision in provenance["permission_decisions"]:
            if decision["path"] == "results/regression_estimates.parquet":
                decision.setdefault("assumed_sources", [])
        if case == "forest wrong finding":
            forest_selector["finding_id"] = "another-finding"
        forest_svg_selector = deepcopy(forest_selector)
        if case == "forest adverse pair":
            forest_svg_selector["finding_id"] = "another-finding"
        if case == "forest undeclared pair":
            forest_selector.pop("forest_id")
            forest_svg_selector.pop("forest_id")
        forest_artifacts = [
            {"path": forest_csv_path, "source_table": "results/regression_estimates.parquet",
             "row_filter": forest_selector, "strict_disposition": "included"},
        ]
        if case != "forest missing svg":
            forest_artifacts.append(
                {"path": forest_svg_path, "csv_path": forest_csv_path,
                 "source_table": "results/regression_estimates.parquet",
                 "row_filter": forest_svg_selector, "strict_disposition": "included"})
        if case == "forest wrong link":
            forest_artifacts[1]["csv_path"] = "data/fixture-supports-estimates.csv"
        if case == "forest duplicate artifact":
            forest_artifacts.append(deepcopy(forest_artifacts[0]))
        provenance["artifacts"].extend(forest_artifacts)
        provenance["asset_sha256"][forest_csv_path] = sha(forest_csv)
        if case == "forest stale asset pin":
            provenance["asset_sha256"][forest_csv_path] = sha(forest_csv + b"stale")
        provenance["asset_sha256"][forest_svg_path] = sha(forest_svg)
        if case == "forest wrong SVG hash":
            provenance["asset_sha256"][forest_svg_path] = sha(forest_svg + b"stale")
    if assumed:
        decision = provenance["permission_decisions"][0]
        credit = decision["source_credits"]["sources"][0]
        notice = "License terms are unknown; this uncertainty is recorded for review."
        credit.update(license_status="unknown", permission_assumption=notice)
        credit.pop("license_url")
        credit.pop("license_name")
        page = page.replace(b"Placement: source_list", b"Placement: source_list\nPermission assumption: " + notice.encode())
        page = page.split(b"License: Synthetic terms")[0]
        terms = {"row_level": "unknown", "aggregate": "unknown", "terms_origin": "default_unknown", "evidence": []}
        if split:
            use_notice = "Original observations restricted. Independent analyses assume permission."
            page = page.replace(b"Permission assumption: " + notice.encode(), use_notice.encode())
            credit.pop("permission_assumption")
            credit.update(license_status="restricted", use_notice=use_notice,
                          redistribution={"row_level": "restricted", "aggregate": "unknown"})
            terms["row_level"] = "restricted"
        elif case != "assumed aggregate only":
            path = "panels/test.parquet"
            provenance["permission_decisions"].append({"path": path, "parents": [path], "strict_disposition": "included"})
        for entry in provenance["permission_decisions"]:
            entry.update(assumed_sources=[source_id], sources={source_id: terms})
        if case == "assumed missing evidence":
            terms.pop("evidence")
    grant = {"assumed": assumed, "source_id": source_id, "status": "unknown" if assumed else "allowed",
             "rule_ids": [], "obligations": [], "reasons": []}
    parents = []
    for entry in provenance["permission_decisions"]:
        row = entry["path"].startswith("panels/")
        use = "narrative_figures" if entry["path"] == "findings.json" else "model_outputs"
        if split:
            entry["source_uses"] = [dict(source_id=source_id, use=use, action="allow",
                                         assumed=True, policy_version="license-policy/1")]
        parents.append({"path": entry["path"], "scope": "row_level" if row else "aggregate",
                        "strict_disposition": "included", "sources": [source_id], "strict_use_decision": {
                            "effective_action": "allow", "use": "original_redistribution" if row else use,
                            "findings": [grant]}})
    if split:
        for parent in parents:
            parent["strict_use_decision"]["policy_version"] = "license-policy/1"
        if case == "assumed split stale":
            entry["source_uses"][0]["policy_version"] = "stale"
    if case == "assumed wrong use":
        parents[1]["strict_use_decision"]["use"] = "aggregates"
    if case == "assumed denied":
        parents[0]["strict_use_decision"]["effective_action"] = "withhold"
    if case != "missing permissions":
        permission_sources = deepcopy(entry["sources"])
        if case == "forest source terms mismatch":
            permission_sources[source_id]["aggregate"] = "restricted"
        permissions = json.dumps({**STRICT, "sources": permission_sources, "artifacts": parents}).encode()
        members.append(("permissions.json", permissions))
    manifest = json.dumps({
        "run_id": bundle["run_id"], "recipe_id": bundle["recipe_id"],
        "files": [{"path": name, "bytes": len(data), "sha256": sha(data)} for name, data in members],
    }).encode()
    archive = evidence / bundle_name
    if case == "replay changed bytes":
        members = [(name, b'{"synthetic":null}' if name == "findings.json" else data)
                   for name, data in members]
    with tarfile.open(archive, "x:gz") as stream:
        for name, data in [("manifest.json", manifest), *members,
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
        if name == "index.md":
            data = page
        elif forest and name == forest_csv_path:
            data = forest_csv
        elif forest and name == forest_svg_path:
            data = forest_svg
        else:
            data = (package / name).read_bytes()
        target = site / SLUG / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        if name.endswith(".csv"):
            tables[f"findings/{SLUG}/{name}"] = data
    (evidence / "supplement.csv").write_bytes(table)
    tables["evidence/supplement.csv"] = table

    if setup is not None:
        setup(evidence)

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
    if assumed:
        key = source_id + ":" + sha(table)
        record["source_records"][0].update(record_id=key, terms_links=[], redistribution_status="unknown",
                                            aggregate="unknown", row_level="unknown", terms_evidence=[])
        record["warnings"] = [key + ": redistribution terms are unclear; the uncertainty is recorded as an assumption."]
        if case == "assumed stale inventory":
            record["source_records"][0]["sha256"] = sha(b"changed")
        if split:
            record["source_records"][0].update(redistribution_status="restricted",
                                                row_level="restricted",
                                                terms_links=["https://example.org/terms"])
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
    if assumed:
        for entry in entries:
            entry["terms"].update(aggregate="unknown", row_level="unknown")
            entry["permission_assumptions"] = [source_id]
            entry["columns_by_source"][source_id][0]["permission_assumption"] = True
            if split:
                entry["terms"]["row_level"] = "restricted"
            if split or entry["path"].startswith("findings/"):
                entry["scope"] = "aggregate"
        if case == "assumed hidden ban":
            entries[0]["terms"]["row_level"] = "restricted"
        if case == "assumed tampered":
            entries[-1]["columns_by_source"][source_id][0].pop("permission_assumption")
    if case == "denied column":
        entries[0]["columns_by_source"]["synthetic/example"][0]["scope_allowed"] = False
    if case == "unmapped":
        entries[0]["unmapped_columns"] = ["method_reference"]
    if case == "omitted supplement":
        entries = [row for row in entries if row["path"] != "evidence/supplement.csv"]
    if forest:
        forest_audit_path = f"findings/{SLUG}/{forest_csv_path}"
        entries = [row for row in entries if row["path"] != forest_audit_path]
        if case != "forest missing audit row":
            forest_artifact_use = {
                "use": "model_outputs",
                "source_table": "results/regression_estimates.parquet",
                "sha256": sha(forest_csv),
                "assumed_sources": [source_id] if case == "forest assumed" else [],
            }
            if case == "forest assumed mismatch":
                forest_artifact_use["assumed_sources"] = [source_id]
            if case == "forest wrong use":
                forest_artifact_use["use"] = "transformed_observations"
            entries.append({
                "path": forest_audit_path,
                "status": "pass",
                "terms": {"aggregate": "allowed"} if case == "forest audit terms mismatch" else None,
                "scope": "row_level" if case == "forest wrong scope" else "aggregate",
                "unmapped_columns": [],
                "non_measure_columns": sorted(forest_columns),
                "permission_assumptions": [],
                "columns_by_source": {},
                "artifact_use": forest_artifact_use,
            })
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
    def test_replay_pins_match_manifest_and_archived_bytes_in_preview_and_release(self):
        script = ROOT / "scripts/verify-release-terms.py"
        verify = runpy.run_path(str(script))["verify"]
        for case in ("replay valid", "replay stale pin", "replay missing", "replay changed bytes"):
            with self.subTest(case=case):
                env = synthetic(case)
                site = Path(env["FINDINGS_DIR"])
                reports = Path(env["HF_SITE_AUDIT_DIR"])
                preview = subprocess.run(["python3", "-B", str(script), "--preview-replay",
                                          site / SLUG / "provenance.json", site.parent / "evidence/results.tar.gz"],
                                         capture_output=True, text=True)
                if case == "replay valid":
                    self.assertEqual(preview.returncode, 0, preview.stderr)
                    verify(site, site.parent, reports)
                else:
                    self.assertNotEqual(preview.returncode, 0)
                    self.assertIn("replay input differs", preview.stderr)
                    with self.assertRaisesRegex(ValueError, "replay input differs"):
                        verify(site, site.parent, reports)

    def annual_release(self, case="pass"):
        """Build a pinned synthetic annual pair for the production verifier."""
        annual = b"# reviewed synthetic annual reader\n"
        members = {
            "studies/intervals/engine.py": b"intervals engine\n",
            "studies/simulations/engine.py": b"simulations engine\n",
            "verification/shelter_notes.py": b"shelter notes\n",
        }
        rows = [(name, b"", "dir") for name in
                ("studies/", "studies/intervals/", "studies/simulations/", "verification/")]
        first = len(rows)
        rows.extend((name, data, "file") for name, data in members.items())
        path, original, _ = rows[first]
        if case == "missing member":
            rows.pop(first)
        elif case == "missing directory":
            rows.pop(0)
        elif case == "nonempty directory":
            rows[0] = ("studies/", b"x", "dir")
        elif case == "extra member":
            rows.append(("extra.py", b"extra\n", "file"))
        elif case == "changed same-size member":
            rows[first] = (path, original[:-2] + b"!\n", "file")
        elif case == "unsafe member":
            rows[first] = ("../escape.py", original, "file")
        elif case == "duplicate file":
            rows.append(rows[first])
        elif case == "duplicate directory":
            rows.append(rows[0])
        elif case == "path collision":
            rows.append(("studies", b"file blocks directory", "file"))
        elif case in ("link member", "hardlink member", "special member"):
            rows[first] = (path, b"", case.split()[0])
        elif case == "empty directory":
            rows.append(("unused/", b"", "dir"))
        elif case == "nested archive":
            rows.append(("nested.tar.gz", b"nested archive bytes", "file"))

        def setup(evidence):
            if case != "missing annual.py":
                annual_data = annual + b"changed\n" if case == "changed annual.py" else annual
                (evidence / "annual.py").write_bytes(annual_data)
            if case != "missing archive":
                with tarfile.open(evidence / "annual-modules.tar.gz", "w:gz") as stream:
                    for name, data, kind in rows:
                        item = tarfile.TarInfo(name)
                        if kind == "dir":
                            item.type = tarfile.DIRTYPE
                            item.size = len(data)
                            stream.addfile(item, io.BytesIO(data))
                        elif kind == "link":
                            item.type = tarfile.SYMTYPE
                            item.linkname = "studies/intervals/engine.py"
                            stream.addfile(item)
                        elif kind == "hardlink":
                            item.type = tarfile.LNKTYPE
                            item.linkname = "studies/intervals/engine.py"
                            stream.addfile(item)
                        elif kind == "special":
                            item.type = tarfile.FIFOTYPE
                            stream.addfile(item)
                        else:
                            item.size = len(data)
                            stream.addfile(item, io.BytesIO(data))
            if case == "extra unreviewed archive":
                (evidence / "unreviewed.tar.gz").write_bytes(b"unreviewed")

        bundle = "results.tar.gz" if case == "missing same-year bundle" else "same-year.tar.gz"
        env = synthetic(setup=setup, bundle_name=bundle)
        snapshot = Path(env["FINDINGS_DIR"])
        release = snapshot.parent
        archive_path = release / "evidence" / "annual-modules.tar.gz"
        expected_archive = archive_path.read_bytes() if archive_path.exists() else b""
        pins = {"evidence/annual.py": (len(annual), sha(annual)),
                "evidence/annual-modules.tar.gz": (len(expected_archive), sha(expected_archive))}
        if case == "stale outer archive hash":
            pins["evidence/annual-modules.tar.gz"] = (len(expected_archive), sha(b"stale"))
        module_pins = {name: (len(data), sha(data)) for name, data in members.items()}
        if case == "nested archive":
            module_pins["nested.tar.gz"] = (len(b"nested archive bytes"), sha(b"nested archive bytes"))
        verifier = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))
        return snapshot, release, Path(env["HF_SITE_AUDIT_DIR"]), pins, module_pins, verifier

    def test_reviewed_annual_download_pair_at_production_release_boundary(self):
        cases = {
            "pass": None,
            "missing directory": "annual-modules.tar.gz missing reviewed directory",
            "nonempty directory": "annual-modules.tar.gz nonempty directory studies",
            "missing member": "annual-modules.tar.gz member paths differ from reviewed files, missing",
            "extra member": "annual-modules.tar.gz unexpected member extra.py",
            "changed same-size member": "annual-modules.tar.gz member differs from reviewed file studies/intervals/engine.py",
            "unsafe member": "annual-modules.tar.gz invalid member ../escape.py",
            "duplicate file": "annual-modules.tar.gz duplicate or colliding member studies/intervals/engine.py",
            "duplicate directory": "annual-modules.tar.gz duplicate or colliding member studies",
            "path collision": "annual-modules.tar.gz duplicate or colliding member studies",
            "link member": "annual-modules.tar.gz unsupported member studies/intervals/engine.py",
            "hardlink member": "annual-modules.tar.gz unsupported member studies/intervals/engine.py",
            "special member": "annual-modules.tar.gz unsupported member studies/intervals/engine.py",
            "empty directory": "annual-modules.tar.gz unexpected directory unused",
            "nested archive": "nested.tar.gz additional archive needs expanded audit coverage",
            "missing annual.py": "annual source downloads must be present as a pair",
            "changed annual.py": "evidence/annual.py differs from reviewed annual download",
            "stale outer archive hash": "evidence/annual-modules.tar.gz differs from reviewed annual download",
            "missing archive": "annual source downloads must be present as a pair",
            "extra unreviewed archive": "unreviewed.tar.gz additional archive needs expanded audit coverage",
            "missing same-year bundle": "annual source downloads require the verified same-year.tar.gz Results bundle",
        }
        for case, expected_error in cases.items():
            with self.subTest(case=case):
                snapshot, release, reports, pins, module_pins, verifier = self.annual_release(case)
                with patch.dict(verifier["verify"].__globals__,
                                {"ANNUAL_DOWNLOADS": pins, "ANNUAL_MEMBERS": module_pins}):
                    if expected_error is None:
                        verifier["verify"](snapshot, release, reports)
                    else:
                        with self.assertRaisesRegex(ValueError, expected_error):
                            verifier["verify"](snapshot, release, reports)

    def test_forest_exports_are_verified_at_the_production_release_boundary(self):
        cases = {
            "forest": None,
            "forest assumed": None,
            "forest adverse pair": "Forest pair differs",
            "forest wrong link": "Forest pair differs",
            "forest wrong use": "invalid model-output artifact use",
            "forest undeclared pair": "unexpected artifact use",
            "forest wrong finding": "Invalid forest declaration",
            "forest missing svg": "Missing forest CSV or SVG declaration",
            "forest duplicate artifact": "duplicate provenance artifact",
            "forest missing audit row": "terms.json missing audited tables",
            "forest source terms mismatch": "conflicting use permission",
            "forest audit terms mismatch": "invalid model-output artifact use",
            "forest wrong header": "invalid CSV header",
            "forest wrong scope": "invalid model-output artifact use",
            "forest stale asset pin": "Forest source, strict disposition or hash differs",
            "forest wrong SVG hash": "Forest source, strict disposition or hash differs",
            "forest modified bytes": "CSV rows differ from declared forest row keys",
            "forest assumed mismatch": "invalid model-output artifact use",
        }
        for case, expected_error in cases.items():
            with self.subTest(case=case):
                env = synthetic(case)
                findings = Path(env["FINDINGS_DIR"])
                release = findings.parent
                result = subprocess.run(
                    ["python3", "-B", str(ROOT / "scripts/verify-release-terms.py"),
                     str(findings), str(release), env["HF_SITE_AUDIT_DIR"]],
                    cwd=ROOT, env=env, text=True, capture_output=True,
                )
                if expected_error is None:
                    self.assertEqual(result.returncode, 0, result.stderr)
                else:
                    self.assertNotEqual(result.returncode, 0, result.stderr)
                    self.assertIn(expected_error, result.stderr)

    def test_model_parent_cannot_substitute_a_transformed_observation_grant(self):
        check = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))["check_use_decisions"]
        path = "results/regression_fit.parquet"
        sources = {"example": {"aggregate": "allowed", "row_level": "allowed"}}
        grant = {"use": "transformed_observations", "effective_action": "allow",
                 "findings": [{"source_id": "example", "status": "allowed", "assumed": False}]}
        parent = {"path": path, "scope": "aggregate", "sources": list(sources),
                  "strict_disposition": "included", "strict_use_decision": grant,
                  "transformations": ["derived"]}
        with self.assertRaisesRegex(ValueError, "model use mismatch"):
            check({**STRICT, "sources": sources, "artifacts": [parent]},
                  [{"path": path, "parents": [path], "sources": sources}])

    def test_research_export_provenance_requires_unique_self_parent_and_asset_pin(self):
        validators = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))
        check = validators["check_research_export"]
        unique = validators["unique_path_map"]
        artifact_path = "data/research-coefficients.csv"
        source_table = "results/regression_estimates.parquet"
        table_sha = sha(b"coefficients")
        parent = {"path": source_table, "parents": [source_table],
                  "strict_disposition": "included", "assumed_sources": ["census/acs1_acs5_sae"]}
        artifact = {"path": artifact_path, "source_table": source_table,
                    "strict_disposition": "included"}
        with self.assertRaisesRegex(ValueError, "duplicate permission decision"):
            unique("sample-mix", [parent, dict(parent)], "permission decision")
        with self.assertRaisesRegex(ValueError, "duplicate provenance artifact"):
            unique("sample-mix", [artifact, dict(artifact)], "provenance artifact")
        headers = validators["RESEARCH_EXPORT_HEADERS"]
        with tempfile.TemporaryDirectory(prefix="hf-site-research-exports-") as temp:
            snapshot = Path(temp) / "site"
            csv_path = snapshot / "sample-mix" / artifact_path
            csv_path.parent.mkdir(parents=True)
            csv_path.write_text(",".join(headers[artifact_path]) + "\n", encoding="utf-8")

            def validate(decision=parent, sha_value=table_sha):
                return check("sample-mix", artifact_path, artifact,
                             {source_table: decision},
                             {artifact_path: table_sha}, sha_value, snapshot)

            binding, non_measure_columns = validate()
            self.assertEqual(binding["assumed_sources"], ["census/acs1_acs5_sae"])
            self.assertEqual(non_measure_columns,
                             sorted(validators["RESEARCH_EXPORT_HEADERS"][artifact_path]))
            with self.assertRaisesRegex(ValueError, "unique self-parent"):
                validate(dict(parent, strict_disposition="withheld"))
            with self.assertRaisesRegex(ValueError, "unique self-parent"):
                validate(dict(parent, parents=[]))
            with self.assertRaisesRegex(ValueError, "asset SHA-256"):
                validate(sha_value=sha(b"different"))
            csv_path.write_text("analysis,variant,zori\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "invalid CSV header"):
                validate()

    def test_research_exports_bind_audit_rows_to_model_output_artifacts(self):
        validators = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))
        check = validators["check_audit"]
        table_paths = {
            "findings/sample-mix/data/research-coefficients.csv": sha(b"coefficients\n"),
            "findings/sample-mix/data/research-fit.csv": sha(b"fit\n"),
        }
        uses = {
            "findings/sample-mix/data/research-coefficients.csv": {
                "use": "model_outputs", "source_table": "results/regression_estimates.parquet",
                "sha256": table_paths["findings/sample-mix/data/research-coefficients.csv"],
                "assumed_sources": ["census/acs1_acs5_sae"],
            },
            "findings/sample-mix/data/research-fit.csv": {
                "use": "model_outputs", "source_table": "results/regression_fit.parquet",
                "sha256": table_paths["findings/sample-mix/data/research-fit.csv"],
                "assumed_sources": ["census/acs1_acs5_sae"],
            },
        }
        columns = {
            "findings/sample-mix/data/research-coefficients.csv": [
                "analysis", "base_term", "ci_hi", "ci_level", "ci_lo", "estimate",
                "result_key", "row_address", "se", "term", "units", "variant",
            ],
            "findings/sample-mix/data/research-fit.csv": [
                "analysis", "n", "n_clusters", "r2", "r2_within", "result_key",
                "row_address", "variant",
            ],
        }
        rows = [{"path": path, "status": "pass", "scope": "aggregate",
                 "terms": None, "columns_by_source": {}, "permission_assumptions": [],
                 "non_measure_columns": columns[path], "unmapped_columns": [],
                 "artifact_use": use}
                for path, use in uses.items()]
        report = {"files": rows, "file_count": len(rows), "status": "pass", "exit_code": 0,
                  "errors": [], "audited_tables_sha256": validators["table_digest"](table_paths)}

        def validate(candidate):
            check(candidate, table_paths, {},
                  {"census/acs1_acs5_sae": {"aggregate"}}, uses, columns)

        validate(report)
        mutations = [
            lambda row: row.pop("artifact_use"),
            lambda row: row["artifact_use"].update(sha256=sha(b"changed")),
            lambda row: row["artifact_use"].update(use="aggregates"),
            lambda row: row["artifact_use"].update(source_table="results/other.parquet"),
            lambda row: row["artifact_use"].update(assumed_sources=[]),
            lambda row: row["artifact_use"].update(extra=True),
            lambda row: row.update(scope="row_level"),
            lambda row: row.update(columns_by_source={"source": []}),
            lambda row: row.update(terms={"aggregate": "allowed"}),
            lambda row: row.update(permission_assumptions=["census/acs1_acs5_sae"]),
            lambda row: row.pop("permission_assumptions"),
            lambda row: row.update(non_measure_columns=["estimate"]),
            lambda row: row.update(non_measure_columns=[*columns[row["path"]], "zori"]),
        ]
        for mutate in mutations:
            with self.subTest(mutation=mutate):
                candidate = deepcopy(report)
                mutate(candidate["files"][0])
                with self.assertRaises(ValueError):
                    validate(candidate)

    def test_zori_aggregate_use_is_non_assumed_and_never_reconstructable(self):
        validators = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))
        check = validators["check_use_decisions"]
        downloads = validators["check_zori_downloads"]
        sid = "zillow/zori"
        terms = {"row_level": "restricted", "aggregate": "allowed"}
        grant = {"source_id": sid, "status": "allowed", "assumed": False}
        parent = {"path": "results/regression_summary.parquet", "scope": "aggregate",
                  "written_disposition": "included",
                  "sources": [sid], "strict_disposition": "included", "transformations": [],
                  "strict_use_decision": {"use": "model_outputs", "effective_action": "allow",
                                          "policy_version": "license-policy/1", "findings": [grant]}}
        permissions = {**STRICT, "sources": {sid: terms}, "artifacts": [parent]}
        downloads(permissions, {parent["path"]})
        with self.assertRaisesRegex(ValueError, "Missing permission record"):
            downloads(permissions, {parent["path"], "unreviewed.csv"})
        parent["companions"] = ["panels/leak.csv"]
        with self.assertRaisesRegex(ValueError, "unsafe ZORI download"):
            downloads(permissions, {parent["path"], "panels/leak.csv"})
        parent["transformations"] = ["reconstructable:zori"]
        with self.assertRaisesRegex(ValueError, "unsafe ZORI download"):
            downloads(permissions, {parent["path"]})
        parent["transformations"] = []
        use = {"source_id": sid, "use": "model_outputs", "action": "allow",
               "assumed": False, "policy_version": "license-policy/1"}
        decision = {"path": parent["path"], "parents": [parent["path"]], "sources": {sid: terms},
                    "assumed_sources": [], "source_uses": [use]}
        check(permissions, [decision])
        decision["source_uses"][0]["assumed"] = True
        with self.assertRaisesRegex(ValueError, "source uses differ"):
            check(permissions, [decision])
        decision["source_uses"] = [dict(use, assumed=False)]
        parent["transformations"] = [f"reconstructable:{sid}"]
        with self.assertRaisesRegex(ValueError, "reconstructable ZORI"):
            check(permissions, [decision])

    def test_assumption_requires_agreement_across_all_release_inputs(self):
        for case, reason in {
            "assumed": None, "assumed wrong use": "model use mismatch",
            "assumed split": None, "assumed split stale": "source uses differ",
            "assumed denied": "denied use", "assumed missing evidence": "permission for source",
            "assumed stale inventory": "missing bound permission", "assumed hidden ban": "disallows",
            "assumed tampered": "disallows",
            "assumed aggregate only": "invalid permission assumptions",
            "missing permissions": "missing or ambiguous permissions",
        }.items():
            with self.subTest(case=case):
                result = subprocess.run(["node", "scripts/verify-packages.mjs"], cwd=ROOT,
                                        env=synthetic(case), text=True, capture_output=True)
                if reason:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(reason, result.stderr)
                else:
                    self.assertEqual(result.returncode, 0, result.stderr)

    def test_reconstructable_mixed_panel_requires_original_use(self):
        check = runpy.run_path(str(ROOT / "scripts/verify-release-terms.py"))["check_use_decisions"]
        path = "panels/test.parquet"
        terms = {"row_level": "unknown", "aggregate": "allowed"}
        sources = {"vendor": terms, "public": {"aggregate": "allowed", "row_level": "allowed"}}
        vendor = {"source_id": "vendor", "status": "unknown", "assumed": True}
        public = {"source_id": "public", "status": "allowed", "assumed": False}
        parent = {"path": path, "sources": list(sources), "scope": "row_level",
                  "strict_disposition": "included", "transformations": ["reconstructable:vendor"],
                  "strict_use_decision": {"use": "transformed_observations", "effective_action": "allow",
                                          "findings": [vendor, public]}}
        permissions = {**STRICT, "sources": sources, "artifacts": [parent]}
        decisions = [{"path": path, "parents": [path], "sources": sources, "assumed_sources": ["vendor"]}]
        with self.assertRaisesRegex(ValueError, "reconstructable"):
            check(permissions, decisions)
        parent["strict_additional_use_decisions"] = [
            {"use": "original_redistribution", "effective_action": "allow", "findings": [vendor]}]
        check(permissions, decisions)
        terms["row_level"] = "restricted"
        with self.assertRaisesRegex(ValueError, "conflicting"):
            check(permissions, decisions)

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
