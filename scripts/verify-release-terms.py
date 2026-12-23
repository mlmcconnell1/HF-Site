"""Compare private HHP-Lab source and table reports to the local HF-Publish release."""
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys
import tarfile
from urllib.parse import unquote, urlsplit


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


def check_sources(directory, run_id):
    record = load(directory / "external-sources.json")
    label = f"{directory.name}/external-sources.json"
    require(record.get("schema_version") == "external-sources/1", f"{label} unsupported schema")
    release = record.get("release")
    require(isinstance(release, dict) and release.get("release_id") == run_id
            and digest(release.get("manifest_sha256")),
            f"{label} release identity mismatch for {run_id}")
    sources = record.get("source_records")
    require(isinstance(sources, list) and sources, f"{label} missing source records")
    for source in sources:
        name = source.get("source_id")
        context = f"{label} source {name or '(unnamed)'}"
        require(isinstance(name, str) and name.strip() and digest(source.get("sha256")),
                f"{context} missing source ID or invalid SHA-256")
        links = source.get("terms_links")
        require(isinstance(links, list) and links, f"{context} missing terms link")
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
        require(source.get("redistribution_status") in ("allowed", "restricted"),
                f"{context} unknown redistribution terms")
    require(record.get("status") == "complete" and record.get("incomplete_reasons") == []
            and record.get("unresolved_inputs") == [] and not (record.get("reference_review") or {}).get("hold"),
            f"{label} incomplete or held source inventory")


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
    manifests = []
    with tarfile.open(path, "r|gz") as archive:
        for item in archive:
            name = PurePosixPath(item.name)
            require(not name.is_absolute() and ".." not in name.parts and name.as_posix() == item.name
                    and item.name not in seen, f"{path.name} invalid or duplicate member {item.name}")
            seen.add(item.name)
            if item.isdir():
                continue
            require(item.isfile(), f"{path.name} unsupported member {item.name}")
            if name.name == "manifest.json" or is_table(item.name):
                with archive.extractfile(item) as stream:
                    sha = hashlib.file_digest(stream, "sha256").hexdigest()
                if name.name == "manifest.json":
                    manifests.append(sha)
                else:
                    key = f"expanded/{item.name}"
                    require(key not in tables, f"{path.name} ambiguous audited path {key}")
                    tables[key] = sha
            reject_other_archive(item.name)
    require(manifests == [expected], f"{path.name} manifest SHA-256 differs from provenance")


def reject_other_archive(name):
    require(not name.lower().endswith((".zip", ".tar", ".gz", ".tgz", ".xz", ".bz2", ".zst", ".7z")),
            f"{name} additional archive needs expanded audit coverage")


def check_audit(report, tables):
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
        for source, columns in contributors.items():
            require(source.strip() and isinstance(columns, list) and columns and all(
                col.get("scope_allowed") is True and col.get("terms", {}).get(scope) == "allowed"
                for col in columns), f"terms.json {path} source {source} disallows {scope}")
        require(row["status"] == "pass" and row.get("unmapped_columns") == []
                and (row["terms"] is None and not contributors
                     or contributors and isinstance(row["terms"], dict) and row["terms"].get(scope) == "allowed"),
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
    for package in sorted(snapshot.iterdir()):
        if not package.is_dir():
            continue
        slug = package.name
        bundle = load(package / "provenance.json").get("bundle")
        if bundle is None:  # The JS package verifier requires notice-only provenance for withdrawals.
            continue
        check_sources(review / slug, bundle["run_id"])
        basename = unquote(urlsplit(bundle["public_url"] or "").path.rsplit("/", 1)[-1])
        candidates = [name for name in files if PurePosixPath(name).name == basename]
        require(len(candidates) == 1, f"{slug} missing or ambiguous evidence archive {basename}")
        name = candidates[0]
        require(archives.setdefault(name, bundle["manifest_sha256"]) == bundle["manifest_sha256"],
                f"{slug} inconsistent manifest for {name}")
    for name in files:
        if name in archives:
            check_archive(evidence / name, archives[name], tables)
        else:
            reject_other_archive(name)
    check_audit(load(review / "terms.json"), tables)


if __name__ == "__main__":
    try:
        verify(*(Path(arg) for arg in sys.argv[1:]))
    except (OSError, ValueError, AttributeError, TypeError, KeyError, tarfile.TarError, EOFError) as error:
        sys.exit(f"Release terms verification failed: {error}")
