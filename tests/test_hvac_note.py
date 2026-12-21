"""Unit tests for HVAC-NOTE build scripts and bundled data.

Standard library only. Run from the repo root:

    python3 -m unittest discover -s tests -v
"""
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"


def run_script(script: Path, *args: str, cwd: Path | None = None):
    return subprocess.run(
        [sys.executable, str(script), *args],
        cwd=str(cwd or ROOT),
        capture_output=True,
        text=True,
    )


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ResolveVersionTest(unittest.TestCase):
    def resolve(self, *args: str) -> dict:
        result = run_script(SCRIPTS / "resolve_version.py", *args)
        self.assertEqual(result.returncode, 0, result.stderr)
        values = {}
        for line in result.stdout.strip().splitlines():
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
        return values

    def test_version_format_and_code_follows_patch(self):
        values = self.resolve()
        self.assertIn("VERSION_NAME", values)
        self.assertIn("VERSION_CODE", values)

        name = values["VERSION_NAME"]
        self.assertRegex(name, r"^\d+\.\d+\.\d+$")
        code = int(values["VERSION_CODE"])
        self.assertGreater(code, 0)

        # versionCode must increase together with the patch component:
        # code = VERSION_CODE_BASE + PATCH_OFFSET + commit count, and the
        # patch is PATCH_OFFSET + commit count (unless a Release: line in
        # the commit message overrides the name).
        module = load_module("resolve_version", SCRIPTS / "resolve_version.py")
        commit_count = int(
            subprocess.check_output(
                ["git", "-C", str(ROOT), "rev-list", "--count", "HEAD"],
                text=True,
            ).strip()
        )
        patch = module.PATCH_OFFSET + commit_count
        self.assertEqual(code, module.VERSION_CODE_BASE + patch)
        # Without a Release: override the name ends with the same patch,
        # so code - patch is the constant base.
        if name.rsplit(".", 1)[-1] == str(patch):
            self.assertEqual(code - patch, module.VERSION_CODE_BASE)

    def test_input_version_override_keeps_code(self):
        default = self.resolve()
        overridden = self.resolve("--input-version", "9.8.7")
        self.assertEqual(overridden["VERSION_NAME"], "9.8.7")
        self.assertEqual(overridden["VERSION_CODE"], default["VERSION_CODE"])


class SignApkRequireExistingKeyTest(unittest.TestCase):
    def test_missing_key_fails_and_creates_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            aligned = tmp_path / "aligned.apk"
            aligned.write_bytes(b"dummy")
            signed = tmp_path / "signed.apk"
            key = tmp_path / "missing-key.json"

            result = run_script(
                SCRIPTS / "sign_apk_v2.py",
                str(aligned),
                str(signed),
                str(key),
                "--require-existing-key",
                cwd=tmp_path,
            )

            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(key.exists(), "must not generate a new signing key")
            self.assertFalse(signed.exists(), "must not produce a signed APK")


class GenerateVersionOtaHashTest(unittest.TestCase):
    def test_ota_sha256_matches_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            shutil.copy(SCRIPTS / "generate_version.py", root / "scripts")
            www = root / "app" / "src" / "main" / "assets" / "www"
            www.mkdir(parents=True)
            (www / "index.html").write_text("<html></html>", encoding="utf-8")
            (www / "app.js").write_text("console.log(1);", encoding="utf-8")
            (www / "styles.css").write_text("body{}", encoding="utf-8")
            (www / "sw.js").write_text("// service worker", encoding="utf-8")

            result = run_script(
                root / "scripts" / "generate_version.py",
                "--version", "9.9.9",
                "--code", "999",
                "--notes", "test",
                "--build-ota",
                cwd=root,
            )
            self.assertEqual(result.returncode, 0, result.stderr)

            payload = json.loads((www / "version.json").read_text(encoding="utf-8"))
            self.assertEqual(payload["version"], "9.9.9")
            self.assertEqual(payload["versionCode"], 999)
            self.assertIn("otaSha256", payload)

            ota_zip = www / "ota-www.zip"
            self.assertTrue(ota_zip.exists())
            actual = hashlib.sha256(ota_zip.read_bytes()).hexdigest()
            self.assertEqual(payload["otaSha256"], actual)

            with zipfile.ZipFile(ota_zip) as zf:
                names = zf.namelist()
            self.assertIn("index.html", names)
            self.assertNotIn("sw.js", names)
            self.assertNotIn("ota-www.zip", names)


class TaxonomyDataTest(unittest.TestCase):
    def test_total_error_codes_is_1151(self):
        taxonomy_js = (
            ROOT / "app" / "src" / "main" / "assets" / "www" / "data" / "taxonomy.js"
        ).read_text(encoding="utf-8")
        match = re.search(r"window\.HVAC_TAXONOMY\s*=\s*(\{.*\});?\s*$",
                          taxonomy_js, re.S)
        self.assertIsNotNone(match, "taxonomy.js must assign window.HVAC_TAXONOMY")
        taxonomy = json.loads(match.group(1))

        total = sum(item["count"] for item in taxonomy["machineTypes"])
        self.assertEqual(total, 1151)

        by_device = {}
        for item in taxonomy["machineTypes"]:
            by_device[item["device"]] = by_device.get(item["device"], 0) + item["count"]
        self.assertEqual(by_device, {"ac": 780, "washer": 238, "fridge": 133})


if __name__ == "__main__":
    unittest.main()
