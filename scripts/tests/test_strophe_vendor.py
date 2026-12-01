import base64
import hashlib
import json
import subprocess
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = "vendor/strophe.js-1.5.0.tgz"
EXPECTED_INTEGRITY = "sha512-LNtsu2qioXofCESHqEmLF12DuIK7itMMjxe9aSeQOENz8rCXBY/khV8OKO2xaWBy0QxpQs7nyb7RHefVu9ZlfA=="
RELEASE_URL = "github.com/jitsi/strophejs/releases/download/"
NPM = "npm.cmd" if __import__("os").name == "nt" else "npm"


class StropheVendorContractTest(unittest.TestCase):
    def test_vendor_archive_has_expected_sha512(self):
        digest = base64.b64encode(hashlib.sha512((ROOT / ARCHIVE).read_bytes()).digest()).decode()
        self.assertEqual(f"sha512-{digest}", EXPECTED_INTEGRITY)

    def test_manifest_and_lock_select_vendor_while_preserving_upstream_transitive_spec(self):
        manifest = json.loads((ROOT / "package.json").read_text())
        lock = json.loads((ROOT / "package-lock.json").read_text())
        self.assertEqual(manifest["dependencies"]["strophe.js"], f"file:{ARCHIVE}")
        self.assertEqual(manifest["overrides"]["strophe.js"], "$strophe.js")
        self.assertEqual(manifest["dependencies"]["lib-jitsi-meet"], "https://github.com/jitsi/lib-jitsi-meet/releases/download/v2205.0.0+7d14f385/lib-jitsi-meet.tgz")
        self.assertEqual(lock["packages"]["node_modules/lib-jitsi-meet"]["dependencies"]["strophe.js"], f"https://{RELEASE_URL}v1.5-jitsi-3/strophe.js-1.5.0.tgz")
        strophe_lock_entry = lock["packages"]["node_modules/strophe.js"]
        self.assertEqual(strophe_lock_entry["resolved"], f"file:{ARCHIVE}")
        self.assertEqual(lock["packages"]["node_modules/strophe.js"]["version"], "1.5.0")
        self.assertEqual(lock["packages"]["node_modules/strophe.js"]["integrity"], EXPECTED_INTEGRITY)

    def test_npm_ls_shows_single_root_local_package_used_by_lib_jitsi_meet(self):
        result = subprocess.run(
            [NPM, "ls", "strophe.js", "--all", "--parseable"],
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=True,
        )
        paths = [line.strip() for line in result.stdout.splitlines() if line.strip().lower().endswith(("node_modules\\strophe.js", "node_modules/strophe.js"))]
        self.assertEqual(paths, [str(ROOT / "node_modules/strophe.js")])
        explain = subprocess.run(
            [NPM, "explain", "strophe.js"], cwd=ROOT, text=True, capture_output=True, check=True
        ).stdout
        self.assertIn(f'overridden strophe.js@"file:{ARCHIVE}"', explain)
        self.assertIn("from lib-jitsi-meet@", explain)
        package = json.loads((ROOT / "node_modules/strophe.js/package.json").read_text())
        self.assertEqual(package["version"], "1.5.0")
        lock_entry = json.loads((ROOT / "package-lock.json").read_text())["packages"]["node_modules/strophe.js"]
        self.assertEqual(lock_entry["integrity"], EXPECTED_INTEGRITY)

    def test_clean_install_has_only_the_vendored_strophe_package(self):
        result = subprocess.run(
            [NPM, "ls", "strophe.js", "--all", "--json"],
            cwd=ROOT,
            text=True,
            capture_output=True,
            check=True,
        )
        tree = json.loads(result.stdout)
        found = []

        def visit(deps):
            for name, package in deps.items():
                if name == "strophe.js":
                    found.append(package)
                visit(package.get("dependencies", {}))

        visit(tree.get("dependencies", {}))
        self.assertEqual(len(found), 2)  # npm ls JSON repeats the single deduplicated package under both parents.
        self.assertTrue(all(package["version"] == "1.5.0" for package in found))
        paths = list((ROOT / "node_modules").rglob("strophe.js/package.json"))
        self.assertEqual(paths, [ROOT / "node_modules/strophe.js/package.json"])
        package = json.loads(paths[0].read_text())
        self.assertEqual(package["version"], "1.5.0")
        lock_entry = json.loads((ROOT / "package-lock.json").read_text())["packages"]["node_modules/strophe.js"]
        self.assertEqual(lock_entry["resolved"], f"file:{ARCHIVE}")
        self.assertEqual(lock_entry["integrity"], EXPECTED_INTEGRITY)

    def test_root_manifest_does_not_select_strophe_release_url(self):
        manifest = json.loads((ROOT / "package.json").read_text())
        self.assertEqual(manifest["dependencies"]["strophe.js"], f"file:{ARCHIVE}")
        self.assertNotIn(RELEASE_URL, manifest["dependencies"]["strophe.js"])


if __name__ == "__main__":
    unittest.main()
