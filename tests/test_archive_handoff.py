"""Exercise the sibling HF-Publish verifier with two tiny, synthetic bundles."""

import hashlib
import importlib.util
import io
import json
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT.parent / "HF-Publish" / "release_workflow.py"


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    with patch.object(sys, "path", [str(path.parent), *sys.path]):
        spec.loader.exec_module(module)
    return module


@unittest.skipUnless(WORKFLOW.is_file(), "requires a sibling HF-Publish checkout")
class ArchiveHandoff(unittest.TestCase):
    def test_two_releases_and_zenodo_file_routes(self):
        publisher = load_module("release_workflow", WORKFLOW)
        pilot = load_module("pilot", ROOT / "scripts/zenodo-pilot.py")
        root = Path(tempfile.mkdtemp(prefix="hf-archive-handoff-"))
        versions = pilot.run_local(root / "trial")["versions"]
        archives = []
        for version, inventory in versions.items():
            folder = root / version
            folder.mkdir()
            files = {k: (root / "trial" / version / k).read_bytes() for k in inventory}
            manifest = {
                "recipe_id": "synthetic", "run_id": version,
                "files": [{"path": k, "bytes": len(files[k]), "sha256": digest}
                          for k, digest in inventory.items()],
            }
            files["manifest.json"] = json.dumps(manifest).encode()
            digest = hashlib.sha256(files["manifest.json"]).hexdigest()
            files["manifest.sha256"] = f"{digest}  manifest.json\n".encode()
            archive = folder / "pilot.tar.gz"
            with tarfile.open(archive, "x:gz") as stream:
                for name, content in files.items():
                    item = tarfile.TarInfo(name)
                    item.size = len(content)
                    stream.addfile(item, io.BytesIO(content))
            archives.append((archive, digest))
            for slug, url in [
                ("filename", "https://sandbox.zenodo.org/records/123/files/pilot.tar.gz?download=1"),
                ("api", "https://sandbox.zenodo.org/api/records/123/files/pilot.tar.gz/content"),
            ]:
                finding = folder / slug
                finding.mkdir()
                (finding / "index.md").write_text(f"---\nslug: {slug}\nstatus: active\n---\n")
                provenance = {
                    "reproducibility": {"status": "pass"},
                    "bundle": {"recipe_id": "synthetic", "run_id": version, "execution_status": "complete",
                               "public_url": url, "manifest_sha256": digest},
                }
                (finding / "provenance.json").write_text(json.dumps(provenance))
                issues = publisher.release_blockers(folder, folder, [slug], [{"path": archive.name}])
                if slug == "filename":
                    # The filename resolves to the pilot archive. These historical
                    # transport fixtures predate the mandatory use record.
                    self.assertEqual(issues, ["Bundle must contain exactly one regular permissions.json"])
                else:
                    self.assertEqual(len(issues), 1)
                    self.assertIn("missing or ambiguous: content", issues[0])
        self.assertNotEqual(archives[0][1], archives[1][1])
        for archive, expected in archives:
            self.assertEqual(publisher.archive_manifest_digest(archive)[0], expected)
