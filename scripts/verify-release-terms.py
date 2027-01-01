"""Compare private HHP-Lab source and table reports to the local HF-Publish release."""
import csv
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile
from urllib.parse import unquote, urlsplit


ZORI_SOURCE_IDS = frozenset({"zori", "zillow/zori"})
# hfpub-8b0 files.csv, evidence/ downloads and reader/ members (see findings-site-spec).
ANNUAL_DOWNLOADS = {
    "evidence/annual.py": (3868, "05557aa836da0bc606aa8e4df5bdefa58bcda65d6ebe4b18dea40eab83cc9281"),
    "evidence/annual-modules.tar.gz": (6849, "5d69b2eaa815ccc9888cae15c7cb852935debf60b4556a71012cffef88d84a95"),
}
ANNUAL_MEMBERS = {
    "studies/intervals/engine.py": (6133, "bf236c24ed807fb3d1f4001926f2ca4ea432378451c0df154d5d473858a7e2a1"),
    "studies/simulations/engine.py": (4652, "60bab96f89ad4790da288586048555db5d996dbb4a8812ef65afc9cb375d3f9b"),
    "verification/shelter_notes.py": (5979, "f56476f4ea2cc2cc883867bf2ab52487a23aa8230595efac6b6a8e57fb1febbb"),
}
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
FOREST_SOURCE_TABLE = "results/regression_estimates.parquet"
FOREST_COLUMNS = [
    "label", "sample", "model", "scope", "selection", "drop", "observations", "clusters",
    "source_sha256", "method", "estimate", "lower", "upper", "inference", "level", "seed",
    "draws", "units", "run_id", "sample_source", "term", "investigation",
    "comparisons_sha256", "manifest_sha256", "panel_sha256", "sample_sha256",
    "membership_sha256", "roster_sha256", "predictor_scale", "replay_sha256",
]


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


def check_archive(path, expected, tables, packages=()):
    """Read members without extraction. Use the table layout of the expanded package audit."""
    seen = set()
    files = set()
    manifests = []
    permissions = {}
    replays = [replay for package in packages for note in package.get("backing_notes", [])
               for investigation in note["investigation_records"]
               for replay in investigation.get("replay_inputs", [])]
    member_hashes = {}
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
                member_hashes[name] = hashlib.sha256(data).hexdigest()
                if name.name == "manifest.json":
                    manifests.append(member_hashes[name])
                    manifest = json.loads(data)
                    parent = name.parent
                else:
                    permissions[name] = data
            elif replays or is_table(item.name):
                with archive.extractfile(item) as stream:
                    member_hashes[name] = hashlib.file_digest(stream, "sha256").hexdigest()
            if is_table(item.name):
                key = f"expanded/{item.name}"
                require(key not in tables, f"{path.name} ambiguous audited path {key}")
                tables[key] = member_hashes[name]
            reject_other_archive(item.name)
    require(manifests == [expected], f"{path.name} manifest SHA-256 differs from provenance")
    if replays:
        records = unique_path_map(path.name, manifest["files"], "manifest file")
        for replay in replays:
            ref = replay["reference"]
            require(isinstance(ref, str) and ref and not ref.startswith("/") and ".." not in ref.split("/")
                    and PurePosixPath(ref).as_posix() == ref and digest(replay.get("sha256"))
                    and records.get(ref, {}).get("sha256") == replay["sha256"] == member_hashes.get(parent / ref),
                    f"{path.name} replay input differs from bundle manifest or bytes: {ref}")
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


def check_annual_downloads(files, evidence):
    """Pin the reviewed source pair and inspect its Python archive without extraction."""
    downloads = {name.removeprefix("evidence/"): pin for name, pin in ANNUAL_DOWNLOADS.items()}
    present = files.keys() & downloads.keys()
    if not present:
        return present
    require(present == downloads.keys(), "annual source downloads must be present as a pair")
    for name, (size, expected) in downloads.items():
        entry = files[name]
        require(entry["size_bytes"] == size and entry["sha256"] == expected,
                f"evidence/{name} differs from reviewed annual download")

    path = evidence / "annual-modules.tar.gz"
    expected_directories = {
        parent.as_posix()
        for member in ANNUAL_MEMBERS
        for parent in PurePosixPath(member).parents
        if parent.as_posix() != "."
    }
    files_seen = set()
    directories_seen = set()
    with tarfile.open(path, "r|gz") as archive:
        for item in archive:
            raw_name = item.name
            name = PurePosixPath(raw_name.rstrip("/") if item.isdir() else raw_name)
            require(raw_name and not name.is_absolute() and ".." not in name.parts
                    and "." not in name.parts
                    and (name.as_posix() == raw_name or item.isdir() and name.as_posix() + "/" == raw_name),
                    f"annual-modules.tar.gz invalid member {raw_name}")
            relative = name.as_posix()
            require(relative not in files_seen and relative not in directories_seen,
                    f"annual-modules.tar.gz duplicate or colliding member {raw_name}")
            if item.isdir():
                require(item.size == 0,
                        f"annual-modules.tar.gz nonempty directory {raw_name}")
                reject_other_archive(relative)
                require(relative in expected_directories,
                        f"annual-modules.tar.gz unexpected directory {raw_name}")
                directories_seen.add(relative)
                continue
            require(item.type == tarfile.REGTYPE and not item.issparse(),
                    f"annual-modules.tar.gz unsupported member {raw_name}")
            require(relative in ANNUAL_MEMBERS,
                    f"annual-modules.tar.gz unexpected member {raw_name}")
            reject_other_archive(relative)
            expected_size, expected_sha = ANNUAL_MEMBERS[relative]
            require(item.size == expected_size,
                    f"annual-modules.tar.gz member size differs from reviewed file {relative}")
            with archive.extractfile(item) as stream:
                actual_sha = hashlib.file_digest(stream, "sha256").hexdigest()
            require(actual_sha == expected_sha,
                    f"annual-modules.tar.gz member differs from reviewed file {relative}")
            files_seen.add(relative)
    missing = ANNUAL_MEMBERS.keys() - files_seen
    require(not missing, f"annual-modules.tar.gz member paths differ from reviewed files, missing {sorted(missing)}")
    require(directories_seen == expected_directories, "annual-modules.tar.gz missing reviewed directory")
    return present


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
    return check_model_output_export(
        slug, artifact_path, artifact, RESEARCH_EXPORTS[artifact_path],
        RESEARCH_EXPORT_HEADERS[artifact_path], decision_by_path,
        asset_sha256, table_sha256, snapshot)


def check_model_output_export(slug, artifact_path, artifact, source_table, expected_header,
                              decision_by_path, asset_sha256, table_sha256, snapshot,
                              expected_rows=None):
    require(artifact.get("source_table") == source_table
            and artifact.get("strict_disposition") == "included"
            and source_table in decision_by_path,
            f"{slug}/{artifact_path} invalid model-output provenance")
    parent = decision_by_path[source_table]
    require(parent.get("parents") == [source_table] and parent.get("strict_disposition") == "included",
            f"{slug}/{artifact_path} missing unique self-parent permission decision")
    assumed = parent.get("assumed_sources")
    require(isinstance(assumed, list)
            and all(isinstance(source, str) and source.strip() for source in assumed)
            and len(assumed) == len(set(assumed))
            and (artifact_path not in RESEARCH_EXPORTS or assumed == sorted(assumed)),
            f"{slug}/{artifact_path} invalid model-output assumptions")
    assumed = sorted(assumed)
    asset_hash = asset_sha256.get(artifact_path)
    require(digest(asset_hash) and asset_hash == table_sha256,
            f"{slug}/{artifact_path} asset SHA-256 differs from planned CSV")
    path = snapshot / slug / artifact_path
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        actual_header = next(csv.reader(stream), None)
    require(actual_header == expected_header,
            f"{slug}/{artifact_path} invalid CSV header")
    if expected_rows is not None:
        output = io.StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=expected_header, lineterminator="\n")
        writer.writeheader()
        writer.writerows(expected_rows)
        require(hashlib.sha256(output.getvalue().encode("utf-8")).hexdigest() == table_sha256,
                f"{slug}/{artifact_path} CSV rows differ from declared forest row keys")
    return {
        "use": "model_outputs",
        "source_table": source_table,
        "sha256": table_sha256,
        "assumed_sources": assumed,
    }, sorted(expected_header)


def check_forest_exports(slug, artifacts, decision_by_path, asset_sha256, tables,
                         finding_files, snapshot):
    """Validate paired forest assets and return CSV audit bindings."""
    forests = {}
    for artifact_path, artifact in artifacts.items():
        require(isinstance(artifact, dict), f"Invalid provenance artifact for {slug}/{artifact_path}")
        selector = artifact.get("row_filter")
        if not isinstance(selector, dict) or "forest_id" not in selector:
            continue
        forest = selector["forest_id"]
        finding = selector.get("finding_id")
        require(isinstance(forest, str) and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", forest)
                and isinstance(finding, str) and finding.strip(),
                f"Invalid forest or finding ID for {slug}")
        csv_path = f"data/{forest}.csv"
        svg_path = f"figures/{forest}.svg"
        require(artifact_path in (csv_path, svg_path) and csv_path not in RESEARCH_EXPORTS,
                f"Unexpected forest artifact path for {slug}/{forest}")
        table_path = f"findings/{slug}/{csv_path}"
        if table_path in forests:
            continue

        evidence = selector.get("evidence")
        rows = selector.get("row_keys")
        require(isinstance(evidence, dict) and evidence.get("id") == forest
                and evidence.get("finding") == finding
                and isinstance(evidence.get("declaration"), dict)
                and evidence["declaration"].get("id") == forest
                and isinstance(rows, list) and rows
                and all(isinstance(row, dict) and row.keys() == set(FOREST_COLUMNS)
                        for row in rows)
                and selector.get("source_table") == FOREST_SOURCE_TABLE
                and selector.get("strict_disposition") == "included",
                f"Invalid forest declaration for {table_path}")

        csv_artifact = artifacts.get(csv_path)
        svg_artifact = artifacts.get(svg_path)
        require(isinstance(csv_artifact, dict) and isinstance(svg_artifact, dict),
                f"Missing forest CSV or SVG declaration for {table_path}")
        for relative, item in ((csv_path, csv_artifact), (svg_path, svg_artifact)):
            full_path = f"findings/{slug}/{relative}"
            asset_hash = asset_sha256.get(relative)
            actual_hash = finding_files.get(f"{slug}/{relative}", {}).get("sha256")
            require(item.get("source_table") == FOREST_SOURCE_TABLE
                    and item.get("strict_disposition") == "included"
                    and digest(asset_hash) and asset_hash == actual_hash,
                    f"Forest source, strict disposition or hash differs for {full_path}")
        require(csv_artifact.get("row_filter") == svg_artifact.get("row_filter")
                and "csv_path" not in csv_artifact
                and svg_artifact.get("csv_path") == csv_path,
                f"Forest pair differs for {table_path}")
        links = [item_path for item_path, item in artifacts.items()
                 if item.get("csv_path") == csv_path]
        require(links == [svg_path], f"Invalid forest CSV link for {table_path}")

        use, _ = check_model_output_export(
            slug, csv_path, csv_artifact, FOREST_SOURCE_TABLE, FOREST_COLUMNS,
            decision_by_path, asset_sha256, tables.get(table_path), snapshot,
            expected_rows=rows)
        forests[table_path] = use
    return forests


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
    finding_files = inventory(snapshot)
    for key, actual in (("findings", finding_files), ("evidence", files)):
        for entry in plan[key]:
            path = entry["path"]
            require(actual.get(path) == entry, f"{key}/{path} missing or size/SHA-256 mismatch with plan.json")
            if is_table(path):
                tables[f"{key}/{path}"] = entry["sha256"]
        require(len(actual) == len(plan[key]) == len({entry["path"] for entry in plan[key]}),
                f"{key} file inventory differs from plan.json")
    annual_downloads = check_annual_downloads(files, evidence)
    archives = {}
    archive_packages = {}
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
        forest_uses = check_forest_exports(
            slug, artifact_by_path, decision_by_path, provenance.get("asset_sha256", {}),
            tables, finding_files, snapshot)
        artifact_uses.update(forest_uses)
        for audit_path in forest_uses:
            non_measure_columns_by_path[audit_path] = sorted(FOREST_COLUMNS)
        for artifact_path, artifact in artifact_by_path.items():
            source_table = artifact["source_table"]
            audit_path = f"findings/{slug}/{artifact_path}"
            if artifact_path in RESEARCH_EXPORTS:
                artifact_uses[audit_path], non_measure_columns_by_path[audit_path] = (
                    check_research_export(slug, artifact_path, artifact, decision_by_path,
                                          provenance.get("asset_sha256", {}),
                                          tables.get(audit_path), snapshot))
            elif audit_path not in forest_uses:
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
        archive_packages.setdefault(name, []).append(provenance)
        require(archives.setdefault(name, bundle["manifest_sha256"]) == bundle["manifest_sha256"],
                f"{slug} inconsistent manifest for {name}")
    for name in files:
        if name in archives:
            packages = archive_packages[name]
            permissions = check_archive(evidence / name, archives[name], tables, packages)
            for package in packages:
                check_use_decisions(permissions, package["permission_decisions"])
        elif name not in annual_downloads:
            reject_other_archive(name)
    if annual_downloads:
        require("same-year.tar.gz" in archives,
                "annual source downloads require the verified same-year.tar.gz Results bundle")
    check_audit(load(review / "terms.json"), tables, assumptions_by_path, all_assumed,
                artifact_uses, non_measure_columns_by_path)


if __name__ == "__main__":
    try:
        if sys.argv[1:2] == ["--preview-replay"]:
            provenance = load(Path(sys.argv[2]))
            permissions = check_archive(Path(sys.argv[3]), provenance["bundle"]["manifest_sha256"], {}, [provenance])
            check_use_decisions(permissions, provenance["permission_decisions"])
        else:
            verify(*(Path(arg) for arg in sys.argv[1:]))
    except (OSError, ValueError, AttributeError, TypeError, KeyError, tarfile.TarError, EOFError) as error:
        sys.exit(f"Release terms verification failed: {error}")
