"""Compare private HHP-Lab source and table reports to the local HF-Publish release."""
import csv
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile
from urllib.parse import unquote, urlsplit


ZORI_SOURCE_IDS = frozenset({"zori", "zillow/zori"})
RESEARCH_EXPORTS = {
    "data/research-coefficients.csv": "results/regression_estimates.parquet",
    "data/research-fit.csv": "results/regression_fit.parquet",
}
RESEARCH_EXPORT_HEADERS = {
    "data/research-coefficients.csv": [
        "analysis", "variant", "result_key", "term", "base_term", "estimate", "se",
        "ci_level", "ci_lo", "ci_hi", "units", "row_address",
    ],
    "data/research-fit.csv": [
        "analysis", "variant", "result_key", "n", "n_clusters", "r2", "r2_within",
        "row_address",
    ],
}
RESEARCH_EXPORT_COLUMNS = {
    path: sorted(header) for path, header in RESEARCH_EXPORT_HEADERS.items()
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value) is not None


def load(path):
    require(path.is_file() and path.resolve() == path, f"{path.name} missing or linked at {path}")
    try:
        return json.loads(path.read_bytes())
    except ValueError as exc:
        raise ValueError(f"{path.name} invalid JSON: {exc}") from exc


def identified(name):
    return isinstance(name, str) and name and name == name.strip() and not re.match(
        r"^(unknown($|[-:/])|unresolved|unmapped)", name, re.I)


def check_sources(directory, run_id, assumed_sources):
    record = load(directory / "external-sources.json")
    label = f"{directory.name}/external-sources.json"
    require(record.get("schema_version") == "external-sources/1", f"{label} unsupported schema")
    release = record.get("release")
    require(isinstance(release, dict) and release.get("release_id") == run_id
            and digest(release.get("manifest_sha256")),
            f"{label} release identity mismatch for {run_id}")
    sources = record.get("source_records")
    require(isinstance(sources, list) and sources, f"{label} missing source records")
    unknown = set()
    for source in sources:
        name = source.get("source_id")
        context = f"{label} source {name or '(unnamed)'}"
        require(identified(name) and digest(source.get("sha256")),
                f"{context} missing source ID or invalid SHA-256")
        links = source.get("terms_links", [])
        split = (source.get("redistribution_status") == "restricted"
                 and source.get("row_level") == "restricted" and source.get("aggregate") == "unknown"
                 and assumed_sources.get(name) == {"aggregate"})
        assumed = source.get("redistribution_status") == "unknown" or split
        if assumed:
            # external-sources/1 reports uncertainty as a warning, not a grant.
            key = f"{name}:{source['sha256']}"
            require(name in assumed_sources and source.get("record_id") == key and
                    all(source.get(scope) == "unknown" for scope in assumed_sources[name]) and
                    isinstance(record.get("warnings"), list) and
                    f"{key}: redistribution terms are unclear; the uncertainty is recorded as an assumption."
                    in record.get("warnings", []), f"{context} missing bound permission assumption")
            unknown.add(name)
        require(isinstance(links, list) and (links or (assumed and not split)), f"{context} missing terms link")
        for link in links:
            require(isinstance(link, str) and not re.search(r"\s", link), f"{context} invalid terms link")
            try:
                url = urlsplit(link)
                _ = url.port
            except ValueError as exc:
                raise ValueError(f"{context} invalid terms link") from exc
            require(url.scheme in ("http", "https") and url.hostname and url.username is None,
                    f"{context} invalid terms link")
        # Restricted inputs may be cited. Actual distributed columns must pass at their scope.
        require(source.get("redistribution_status") in ("allowed", "restricted", "unknown"),
                f"{context} unknown redistribution terms")
    require(record.get("status") == "complete" and record.get("incomplete_reasons") == []
            and record.get("unresolved_inputs") == [] and not (record.get("reference_review") or {}).get("hold"),
            f"{label} incomplete or held source inventory")
    require(unknown == assumed_sources.keys(), f"{label} assumed source inventory mismatch")


def inventory(root):
    require(root.is_dir() and root.resolve() == root, f"{root} missing or linked")
    files = {}
    for directory, dirs, names in os.walk(root, onerror=raise_error):
        for name in dirs + names:
            path = Path(directory) / name
            require(not path.is_symlink(), f"{path} linked release entry")
        for name in names:
            path = Path(directory) / name
            require(path.is_file(), f"{path} non-regular release entry")
            with path.open("rb") as stream:
                sha = hashlib.file_digest(stream, "sha256").hexdigest()
            relative = path.relative_to(root).as_posix()
            files[relative] = {"path": relative, "sha256": sha, "size_bytes": path.stat().st_size}
    return files


def raise_error(error):
    raise error


def is_table(path):
    return PurePosixPath(path).suffix.lower() in (".csv", ".parquet")


def check_archive(path, expected, tables):
    """Read members without extraction. Use the table layout of the expanded package audit."""
    seen = set()
    files = set()
    manifests = []
    permissions = {}
    with tarfile.open(path, "r|gz") as archive:
        for item in archive:
            name = PurePosixPath(item.name)
            require(not name.is_absolute() and ".." not in name.parts and name.as_posix() == item.name
                    and item.name not in seen, f"{path.name} invalid or duplicate member {item.name}")
            seen.add(item.name)
            if item.isdir():
                continue
            require(item.isfile(), f"{path.name} unsupported member {item.name}")
            files.add(name)
            if name.name in ("manifest.json", "permissions.json"):
                require(item.size <= 32 * 1024 * 1024, f"{path.name} oversized metadata")
                with archive.extractfile(item) as stream:
                    data = stream.read()
                if name.name == "manifest.json":
                    manifests.append(hashlib.sha256(data).hexdigest())
                    manifest = json.loads(data)
                    parent = name.parent
                else:
                    permissions[name] = data
            elif is_table(item.name):
                with archive.extractfile(item) as stream:
                    sha = hashlib.file_digest(stream, "sha256").hexdigest()
                key = f"expanded/{item.name}"
                require(key not in tables, f"{path.name} ambiguous audited path {key}")
                tables[key] = sha
            reject_other_archive(item.name)
    require(manifests == [expected], f"{path.name} manifest SHA-256 differs from provenance")
    records = [entry for entry in manifest["files"] if entry["path"] == "permissions.json"]
    require(len(records) == 1 and set(permissions) == {parent / "permissions.json"},
            f"{path.name} missing or ambiguous permissions")
    data = permissions[parent / "permissions.json"]
    require(hashlib.sha256(data).hexdigest() == records[0]["sha256"],
            f"{path.name} permission manifest mismatch")
    frozen = json.loads(data)
    if ZORI_SOURCE_IDS.intersection(frozen.get("sources", {})):
        distributed = {entry["path"] for entry in manifest["files"]}
        expected_files = {parent / item for item in distributed | {"manifest.json", "manifest.sha256"}}
        require(files == expected_files, f"{path.name} unexpected or missing ZORI bundle member")
        check_zori_downloads(frozen, distributed)
    return frozen


def check_zori_downloads(permissions, distributed):
    """Check every included file, including tables the page doesn't cite directly."""
    covered = set()
    for item in permissions["artifacts"]:
        members = distributed.intersection([item["path"], *item.get("companions", [])])
        if not members:
            continue
        covered.update(members)
        for sid in ZORI_SOURCE_IDS.intersection(item["sources"]):
            terms = permissions["sources"][sid]
            grants = [item["strict_use_decision"], *item.get("strict_additional_use_decisions", [])]
            require(item["scope"] == "aggregate" and item["strict_disposition"] == "included"
                    and item["written_disposition"] == "included"
                    and terms["row_level"] == "restricted" and terms["aggregate"] == "allowed"
                    and not any(name.startswith(("panels/", "samples/", "derived/")) for name in members)
                    and not any(f"reconstructable:{alias}" in item.get("transformations", [])
                                for alias in ZORI_SOURCE_IDS)
                    and all(grant["effective_action"] == "allow"
                            and grant["use"] in ("aggregates", "model_outputs", "narrative_figures")
                            and finding["status"] == "allowed" and finding["assumed"] is False
                            for grant in grants for finding in grant["findings"] if finding["source_id"] == sid)
                    and any(f["source_id"] == sid for f in grants[0]["findings"]),
                    f"{item['path']} unsafe ZORI download")
    require(covered == distributed, "Missing permission record in ZORI archive")


def check_use_decisions(permissions, decisions):
    """Reconcile the exported per-table grant with the immutable bundle, including secondary uses."""
    overrides = permissions.get("policy", {}).get("overrides", {})
    require(permissions.get("schema_version") == "permissions/1"
            and overrides.get("private") is False and overrides.get("allow_unknown_aggregates") is False,
            "Expected public strict permissions/1 without overrides")
    parents = {item["path"]: item for item in permissions["artifacts"]}
    require(len(parents) == len(permissions["artifacts"]), "Duplicate permission artifact")
    for decision in decisions:
        path = decision["path"]
        matching = {name for name, item in parents.items() if name == path or path in item.get("companions", [])}
        require(matching and matching == set(decision["parents"]) and len(matching) == len(decision["parents"]),
                f"{path} missing or duplicate parent")
        expected = set()
        assumed = set()
        expected_uses = []
        for name in decision["parents"]:
            item = parents[name]
            require((name == path or path in item.get("companions", []))
                    and item["strict_disposition"] == "included",
                    f"{path} missing strict parent permission")
            ids = set(item["sources"])
            expected.update(ids)
            scope = "row_level" if name.startswith(("samples/", "panels/")) else "aggregate"
            require(item["scope"] == scope, f"{path} permission scope mismatch")
            strict = item["strict_use_decision"]
            use = strict["use"]
            require(not any(f"reconstructable:{alias}" in item.get("transformations", [])
                            for alias in ZORI_SOURCE_IDS), f"{name} contains reconstructable ZORI observations")
            if name in RESEARCH_EXPORTS.values():
                require(use == "model_outputs", f"{name} model use mismatch")
            elif name.startswith("samples/"):
                require(use == "sample_membership", f"{name} sample use mismatch")
            elif item.get("transformations"):
                require(use == "transformed_observations", f"{name} derivative use mismatch")
            elif scope == "row_level":
                require(use == "original_redistribution", f"{name} row use mismatch")
            elif name.startswith(("results/regression_", "results/model_", "results/bootstrap")):
                require(use == "model_outputs", f"{name} model use mismatch")
            elif name == "findings.json":
                require(use == "narrative_figures", f"{name} finding use mismatch")
            else:
                require(use in ("aggregates", "model_outputs", "narrative_figures"),
                        f"{name} aggregate use mismatch")
            original = set()
            for grant in [strict, *item.get("strict_additional_use_decisions", [])]:
                findings = {f["source_id"]: f for f in grant["findings"]}
                require(grant["effective_action"] == "allow" and findings
                        and len(findings) == len(grant["findings"])
                        and (findings.keys() == ids or (grant is not strict and findings.keys() <= ids)),
                        f"{name} denied use or incomplete source lineage")
                if grant["use"] == "original_redistribution":
                    original.update(findings)
                for source, finding in findings.items():
                    terms = permissions["sources"][source]
                    if source in ZORI_SOURCE_IDS:
                        require(scope == "aggregate" and terms.get("row_level") == "restricted"
                            and terms.get("aggregate") == "allowed"
                            and not name.startswith("derived/")
                            and grant["use"] in ("aggregates", "model_outputs", "narrative_figures")
                            and finding["status"] == "allowed" and finding["assumed"] is False,
                            f"{name} invalid ZORI summary permission")
                        expected_uses.append(dict(source_id=source, use=grant["use"],
                                                  action="allow", assumed=False,
                                                  policy_version=grant["policy_version"]))
                    elif terms["row_level"] == "restricted" and terms["aggregate"] == "unknown":
                        require(scope == "aggregate" and grant["use"] in
                                ("aggregates", "model_outputs", "narrative_figures"),
                                f"{name} restricted observation")
                        expected_uses.append(dict(source_id=source, use=grant["use"],
                                                  action="allow", assumed=True,
                                                  policy_version=grant["policy_version"]))
                    field = "row_level" if grant["use"] == "original_redistribution" else scope
                    require(terms == decision["sources"][source]
                            and terms[field] in ("allowed", "unknown")
                            and finding["status"] in ("allowed", "unknown", "conditional_met")
                            and finding["assumed"] is (finding["status"] == "unknown")
                            and (terms[field] != "unknown" or finding["assumed"]),
                            f"{name} conflicting use permission for {source}")
                    if finding["assumed"]:
                        assumed.add(source)
            for tag in item.get("transformations", []):
                if tag.startswith("reconstructable:"):
                    source = tag.split(":", 1)[1]
                    require(source in original, f"{name} missing reconstructable source review")
        require(sorted(json.dumps(u, sort_keys=True) for u in expected_uses)
                == sorted(json.dumps(u, sort_keys=True) for u in decision.get("source_uses", [])),
                f"{path} source uses differ from frozen permissions")
        require(expected == decision["sources"].keys() and assumed == set(decision.get("assumed_sources", [])),
                f"{path} mismatched permission or assumption lineage")


def reject_other_archive(name):
    require(not name.lower().endswith((".zip", ".tar", ".gz", ".tgz", ".xz", ".bz2", ".zst", ".7z")),
            f"{name} additional archive needs expanded audit coverage")


def check_audit(report, tables, assumptions_by_path, all_assumed, artifact_uses,
                non_measure_columns_by_path):
    files = report.get("files")
    require(isinstance(files, list) and files and report.get("file_count") == len(files),
            "terms.json empty or inconsistent file count")
    paths = set()
    for row in files:
        path = row["path"]
        require(path not in paths and path in tables, f"terms.json duplicate or unexpected table {path}")
        paths.add(path)
        scope = row["scope"]
        require(scope in ("row_level", "aggregate"), f"terms.json {path} invalid scope")
        contributors = row.get("columns_by_source")
        require(isinstance(contributors, dict), f"terms.json {path} invalid source decisions")
        assumptions = row.get("permission_assumptions", [])
        require(isinstance(assumptions, list) and all(identified(s) for s in assumptions)
                and len(assumptions) == len(set(assumptions)) and set(assumptions) <= contributors.keys()
                and all(scope in all_assumed.get(source, ()) for source in assumptions),
                f"terms.json {path} invalid permission assumptions")
        if path in artifact_uses:
            expected_use = artifact_uses[path]
            columns = row.get("non_measure_columns")
            require(row.get("scope") == "aggregate" and contributors == {}
                    and row.get("terms") is None and "permission_assumptions" in row
                    and assumptions == [] and columns == non_measure_columns_by_path[path]
                    and row.get("artifact_use") == expected_use,
                    f"terms.json {path} invalid model-output artifact use")
        else:
            require("artifact_use" not in row,
                    f"terms.json {path} unexpected artifact use")
        if path in assumptions_by_path:
            require(set(assumptions) == assumptions_by_path[path],
                    f"terms.json {path} assumption differs from artifact")
        for source, columns in contributors.items():
            assumed = source in assumptions
            require(identified(source) and isinstance(columns, list) and columns and all(
                col.get("scope_allowed") is True and col.get("permission_assumption", False) is assumed
                and col.get("terms", {}).get(scope) == ("unknown" if assumed else "allowed")
                and isinstance(col.get("column"), str) and col["column"].strip()
                for col in columns), f"terms.json {path} source {source} disallows {scope}")
        require(row["status"] == "pass" and row.get("unmapped_columns") == []
                and (row["terms"] is None and not contributors
                     or contributors and isinstance(row["terms"], dict)
                     and row["terms"].get(scope) == ("unknown" if assumptions else "allowed")),
                f"terms.json {path} failed or unmapped columns: {row.get('unmapped_columns')}")
    require(report.get("status") == "pass" and report.get("exit_code") == 0 and report.get("errors") == [],
            "terms.json package audit did not pass")
    require(paths == tables.keys(), f"terms.json missing audited tables {sorted(tables.keys() - paths)}")
    require(table_digest(tables) == report.get("audited_tables_sha256"),
            "terms.json audited_tables_sha256 mismatch for findings and expanded evidence")


def table_digest(tables):
    """Match HHP-Lab package_audit._package_digest, including Path component ordering."""
    result = hashlib.sha256()
    for path in sorted(tables, key=PurePosixPath):
        encoded = path.encode("utf-8")
        result.update(len(encoded).to_bytes(8, "big"))
        result.update(encoded)
        result.update(bytes.fromhex(tables[path]))
    return result.hexdigest()


def check_research_export(slug, artifact_path, artifact, decision_by_path,
                          asset_sha256, table_sha256, snapshot):
    source_table = artifact["source_table"]
    require(source_table == RESEARCH_EXPORTS[artifact_path]
            and artifact.get("strict_disposition") == "included"
            and source_table in decision_by_path,
            f"{slug}/{artifact_path} invalid model-output provenance")
    parent = decision_by_path[source_table]
    require(parent.get("parents") == [source_table] and parent.get("strict_disposition") == "included",
            f"{slug}/{artifact_path} missing unique self-parent permission decision")
    assumed = parent.get("assumed_sources")
    require(isinstance(assumed, list) and assumed == sorted(set(assumed)),
            f"{slug}/{artifact_path} invalid model-output assumptions")
    asset_hash = asset_sha256.get(artifact_path)
    require(digest(asset_hash) and asset_hash == table_sha256,
            f"{slug}/{artifact_path} asset SHA-256 differs from planned CSV")
    with (snapshot / slug / artifact_path).open("r", encoding="utf-8-sig", newline="") as stream:
        header = next(csv.reader(stream), None)
    require(header == RESEARCH_EXPORT_HEADERS[artifact_path],
            f"{slug}/{artifact_path} invalid CSV header")
    return {
        "use": "model_outputs",
        "source_table": source_table,
        "sha256": table_sha256,
        "assumed_sources": assumed,
    }, RESEARCH_EXPORT_COLUMNS[artifact_path]


def unique_path_map(slug, entries, label):
    require(isinstance(entries, list), f"{slug} invalid {label} list")
    result = {}
    for entry in entries:
        path = entry["path"]
        require(path not in result, f"{slug} duplicate {label} {path}")
        result[path] = entry
    return result


def verify(snapshot, release, reports):
    plan = load(release / "plan.json")
    core = {k: v for k, v in plan.items() if k not in ("release_id", "plan_sha256")}
    encoded = (json.dumps(core, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n").encode()
    pin = hashlib.sha256(encoded).hexdigest()
    require(plan["workflow_version"] == "1" and plan["plan_sha256"] == pin
            and plan["release_id"] == f"r-{pin[:20]}", "plan.json release digest mismatch")
    require(reports.is_absolute(), "HF_SITE_AUDIT_DIR must be absolute")
    review = reports / pin
    evidence = release / "evidence"
    files = inventory(evidence)
    tables = {}
    for key, actual in (("findings", inventory(snapshot)), ("evidence", files)):
        for entry in plan[key]:
            path = entry["path"]
            require(actual.get(path) == entry, f"{key}/{path} missing or size/SHA-256 mismatch with plan.json")
            if is_table(path):
                tables[f"{key}/{path}"] = entry["sha256"]
        require(len(actual) == len(plan[key]) == len({entry["path"] for entry in plan[key]}),
                f"{key} file inventory differs from plan.json")
    archives = {}
    archive_decisions = {}
    assumptions_by_path = {}
    all_assumed = {}
    artifact_uses = {}
    non_measure_columns_by_path = {}
    for package in sorted(snapshot.iterdir()):
        if not package.is_dir():
            continue
        slug = package.name
        provenance = load(package / "provenance.json")
        bundle = provenance.get("bundle")
        if bundle is None:  # The JS package verifier requires notice-only provenance for withdrawals.
            continue
        decisions = provenance["permission_decisions"]
        decision_by_path = unique_path_map(slug, decisions, "permission decision")
        by_table = {}
        assumed_sources = {}
        for path, decision in decision_by_path.items():
            scope = "row_level" if path.startswith(("panels/", "samples/")) else "aggregate"
            by_table[path] = set(decision.get("assumed_sources", []))
            for source in by_table[path]:
                assumed_sources.setdefault(source, set()).add(scope)
        check_sources(review / slug, bundle["run_id"], assumed_sources)
        for source, scopes in assumed_sources.items():
            all_assumed.setdefault(source, set()).update(scopes)
        artifact_by_path = unique_path_map(slug, provenance["artifacts"], "provenance artifact")
        for artifact_path, artifact in artifact_by_path.items():
            source_table = artifact["source_table"]
            audit_path = f"findings/{slug}/{artifact_path}"
            if artifact_path in RESEARCH_EXPORTS:
                artifact_uses[audit_path], non_measure_columns_by_path[audit_path] = (
                    check_research_export(slug, artifact_path, artifact, decision_by_path,
                                          provenance.get("asset_sha256", {}),
                                          tables.get(audit_path), snapshot))
            else:
                assumptions_by_path[audit_path] = by_table[source_table]
        for artifact_path in RESEARCH_EXPORTS:
            audit_path = f"findings/{slug}/{artifact_path}"
            if audit_path in tables:
                require(audit_path in artifact_uses,
                        f"{slug}/{artifact_path} missing model-output provenance")
        basename = unquote(urlsplit(bundle["public_url"] or "").path.rsplit("/", 1)[-1])
        candidates = [name for name in files if PurePosixPath(name).name == basename]
        require(len(candidates) == 1, f"{slug} missing or ambiguous evidence archive {basename}")
        name = candidates[0]
        archive_decisions.setdefault(name, []).append(decisions)
        require(archives.setdefault(name, bundle["manifest_sha256"]) == bundle["manifest_sha256"],
                f"{slug} inconsistent manifest for {name}")
    for name in files:
        if name in archives:
            permissions = check_archive(evidence / name, archives[name], tables)
            for decisions in archive_decisions[name]:
                check_use_decisions(permissions, decisions)
        else:
            reject_other_archive(name)
    check_audit(load(review / "terms.json"), tables, assumptions_by_path, all_assumed,
                artifact_uses, non_measure_columns_by_path)


if __name__ == "__main__":
    try:
        verify(*(Path(arg) for arg in sys.argv[1:]))
    except (OSError, ValueError, AttributeError, TypeError, KeyError, tarfile.TarError, EOFError) as error:
        sys.exit(f"Release terms verification failed: {error}")
