"""Tests for release/build hardening: shallow-clone guard, SHA256SUMS,
size guard and workflow wiring.

Standard library only. Run from the repo root:

    python3 -m unittest tests.test_release_build -v
"""
import hashlib
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
WORKFLOWS = ROOT / ".github" / "workflows"

MANIFEST = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    android:versionCode="137"
    android:versionName="2.0.27">
</manifest>
"""


def run(args, cwd=None):
    return subprocess.run(args, cwd=str(cwd or ROOT),
                          capture_output=True, text=True)


def git(repo: Path, *args: str):
    result = run(["git", "-C", str(repo),
                  "-c", "user.email=test@example.com",
                  "-c", "user.name=Test", *args])
    assert result.returncode == 0, result.stderr
    return result


def make_origin(base: Path, commits: int = 5) -> Path:
    """A tiny repo containing resolve_version.py + a manifest."""
    origin = base / "origin"
    (origin / "scripts").mkdir(parents=True)
    (origin / "app" / "src" / "main").mkdir(parents=True)
    shutil.copy(SCRIPTS / "resolve_version.py", origin / "scripts")
    (origin / "app" / "src" / "main" / "AndroidManifest.xml").write_text(
        MANIFEST, encoding="utf-8")
    git(origin, "init", "-q")
    for i in range(commits):
        (origin / "file.txt").write_text(f"commit {i}\n", encoding="utf-8")
        git(origin, "add", "-A")
        git(origin, "commit", "-q", "-m", f"commit {i}")
    return origin


def resolve(repo: Path, *args: str):
    return run([sys.executable, str(repo / "scripts" / "resolve_version.py"),
                *args], cwd=repo)


def parse_env(stdout: str) -> dict:
    return dict(line.split("=", 1) for line in stdout.strip().splitlines()
                if "=" in line)


@unittest.skipUnless(shutil.which("git"), "git is required")
class ResolveVersionShallowTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.origin = make_origin(self.base)

    def tearDown(self):
        self.tmp.cleanup()

    def clone(self, name: str, *extra: str) -> Path:
        dest = self.base / name
        # file:// is required: a plain path clone ignores --depth.
        result = run(["git", "clone", "-q", *extra,
                      f"file://{self.origin}", str(dest)])
        self.assertEqual(result.returncode, 0, result.stderr)
        return dest

    def test_full_clone_resolves_from_commit_count(self):
        repo = self.clone("full")
        result = resolve(repo)
        self.assertEqual(result.returncode, 0, result.stderr)
        values = parse_env(result.stdout)
        # 5 commits: patch = 9 + 5 = 14, code = 110 + 14 = 124.
        self.assertEqual(values["VERSION_NAME"], "2.0.14")
        self.assertEqual(values["VERSION_CODE"], "124")

    def test_shallow_clone_is_refused(self):
        repo = self.clone("shallow", "--depth", "1")
        self.assertEqual(
            git(repo, "rev-parse", "--is-shallow-repository").stdout.strip(),
            "true")
        result = resolve(repo)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("shallow", result.stderr.lower())
        self.assertIn("--unshallow", result.stderr)
        self.assertNotIn("VERSION_CODE=", result.stdout)

    def test_shallow_with_input_version_only_is_still_refused(self):
        # --input-version fixes the name, not the code: still a downgrade.
        repo = self.clone("shallow-name", "--depth", "1")
        result = resolve(repo, "--input-version", "9.9.9")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("shallow", result.stderr.lower())

    def test_shallow_escape_hatch_requires_all_three_flags(self):
        repo = self.clone("shallow-flags", "--depth", "1")
        for args in (
            ("--allow-shallow",),
            ("--allow-shallow", "--input-version", "9.9.9"),
            ("--allow-shallow", "--input-code", "999"),
            ("--input-version", "9.9.9", "--input-code", "999"),
        ):
            with self.subTest(args=args):
                self.assertNotEqual(resolve(repo, *args).returncode, 0)

    def test_shallow_escape_hatch_with_explicit_version_and_code(self):
        repo = self.clone("shallow-ok", "--depth", "1")
        result = resolve(repo, "--allow-shallow",
                         "--input-version", "9.9.9", "--input-code", "999")
        self.assertEqual(result.returncode, 0, result.stderr)
        values = parse_env(result.stdout)
        self.assertEqual(values["VERSION_NAME"], "9.9.9")
        self.assertEqual(values["VERSION_CODE"], "999")
        self.assertIn("WARNING", result.stderr)

    def test_full_clone_input_code_must_not_go_backwards(self):
        repo = self.clone("full-code")
        low = resolve(repo, "--input-version", "9.9.9", "--input-code", "100")
        self.assertNotEqual(low.returncode, 0)
        ok = resolve(repo, "--input-version", "9.9.9", "--input-code", "999")
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(parse_env(ok.stdout)["VERSION_CODE"], "999")

    def test_input_code_requires_input_version(self):
        repo = self.clone("full-code-only")
        self.assertNotEqual(
            resolve(repo, "--input-code", "999").returncode, 0)


class BuildCommonTest(unittest.TestCase):
    def build_common(self, *args: str):
        return run([sys.executable, str(SCRIPTS / "build_common.py"), *args])

    def test_sha256sums_matches_hashlib_and_uses_basename(self):
        with tempfile.TemporaryDirectory() as tmp:
            apk = Path(tmp) / "dist" / "SoTayHVAC-v9.9.9.apk"
            apk.parent.mkdir()
            apk.write_bytes(b"fake apk bytes")
            out = Path(tmp) / "dist" / "SHA256SUMS"
            result = self.build_common("sha256sums", "--out", str(out),
                                       str(apk))
            self.assertEqual(result.returncode, 0, result.stderr)
            expected = hashlib.sha256(b"fake apk bytes").hexdigest()
            self.assertEqual(out.read_text(encoding="utf-8"),
                             f"{expected}  SoTayHVAC-v9.9.9.apk\n")

    def test_check_size_pass_warn_and_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            small = Path(tmp) / "small.bin"
            small.write_bytes(b"x" * 100)
            ok = self.build_common("check-size", "--max-bytes", "1000",
                                   str(small))
            self.assertEqual(ok.returncode, 0, ok.stderr)
            warn = self.build_common("check-size", "--max-bytes", "110",
                                     str(small))
            self.assertEqual(warn.returncode, 0, warn.stderr)
            self.assertIn("warning", warn.stdout.lower())
            fail = self.build_common("check-size", "--max-bytes", "50",
                                     str(small))
            self.assertNotEqual(fail.returncode, 0)
            self.assertIn("over the", fail.stdout)

    def test_check_size_kinds_have_limits(self):
        sys.path.insert(0, str(SCRIPTS))
        try:
            import build_common
        finally:
            sys.path.remove(str(SCRIPTS))
        self.assertEqual(set(build_common.SIZE_LIMITS),
                         {"apk", "ota", "www"})
        for limit in build_common.SIZE_LIMITS.values():
            self.assertGreater(limit, 1024 * 1024)

    def test_patch_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            manifest = Path(tmp) / "AndroidManifest.xml"
            manifest.write_text(MANIFEST, encoding="utf-8")
            out = Path(tmp) / "build" / "AndroidManifest.xml"
            result = self.build_common(
                "patch-manifest", "--version", "9.9.9", "--code", "999",
                "--manifest", str(manifest), "--out", str(out))
            self.assertEqual(result.returncode, 0, result.stderr)
            text = out.read_text(encoding="utf-8")
            self.assertIn('android:versionCode="999"', text)
            self.assertIn('android:versionName="9.9.9"', text)

    def test_release_notes_records_commit_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            notes = Path(tmp) / "release_notes.md"
            notes.write_text("Tính năng mới\n", encoding="utf-8")
            sha = "0123456789abcdef0123456789abcdef01234567"
            for _ in range(2):
                result = self.build_common(
                    "release-notes", "--notes-file", str(notes),
                    "--version", "9.9.9", "--code", "999",
                    "--commit", sha, "--apk", "SoTayHVAC-v9.9.9.apk")
                self.assertEqual(result.returncode, 0, result.stderr)
            text = notes.read_text(encoding="utf-8")
            self.assertIn("Tính năng mới", text)
            self.assertEqual(text.count(sha), 1)
            self.assertIn("v9.9.9", text)
            self.assertIn("SHA256SUMS", text)


class WorkflowWiringTest(unittest.TestCase):
    """The workflows must actually publish checksums + commit SHA and run
    the size guard; guard against a future edit silently dropping them."""

    @classmethod
    def setUpClass(cls):
        cls.build_apk = (WORKFLOWS / "build-apk.yml").read_text(
            encoding="utf-8")
        cls.deploy_pwa = (WORKFLOWS / "deploy-pwa.yml").read_text(
            encoding="utf-8")
        cls.ci = (WORKFLOWS / "ci.yml").read_text(encoding="utf-8")
        cls.build_sh = (ROOT / "build_apk.sh").read_text(encoding="utf-8")

    def test_build_apk_publishes_sha256sums_with_release(self):
        self.assertIn("build_common.py sha256sums", self.build_apk)
        self.assertIn("dist/SHA256SUMS", self.build_apk)
        # Attached to both the existing-release upload and release create.
        self.assertIn('gh release upload "$TAG" "$FINAL_APK" '
                      "dist/SHA256SUMS", self.build_apk)
        self.assertIn('gh release create "$TAG" "$FINAL_APK" '
                      "dist/SHA256SUMS", self.build_apk)
        self.assertIn("dist/SHA256SUMS", self.build_apk.split(
            "upload-artifact")[1])

    def test_release_notes_include_commit_sha(self):
        self.assertIn("build_common.py release-notes", self.build_apk)
        self.assertIn('--commit "$GITHUB_SHA"', self.build_apk)
        self.assertIn("--notes-file build/release_notes.md", self.build_apk)

    def test_deploy_pwa_publishes_ota_sha256sums(self):
        self.assertIn("build_common.py sha256sums", self.deploy_pwa)
        self.assertIn("www/SHA256SUMS", self.deploy_pwa)
        self.assertIn("ota-www.zip", self.deploy_pwa)

    def test_size_guard_wired_in_all_workflows(self):
        self.assertIn("check-size --kind apk", self.build_apk)
        self.assertIn("check-size --kind ota", self.deploy_pwa)
        self.assertIn("check-size --kind www", self.ci)
        self.assertIn("check-size --kind apk", self.build_sh)

    def test_full_history_checkout_kept(self):
        for text in (self.build_apk, self.deploy_pwa, self.ci):
            self.assertIn("fetch-depth: 0", text)

    def test_local_and_ci_share_build_helpers(self):
        # No copy-pasted inline manifest patching left in either builder.
        for raw in (self.build_apk, self.build_sh):
            text = raw.replace('"', "")  # build_apk.sh quotes the path
            self.assertIn("build_common.py patch-manifest", text)
            self.assertIn("build_common.py add-to-zip", text)
            self.assertIn("resolve_version.py", text)
            self.assertNotIn("android:versionCode=", text)


if __name__ == "__main__":
    unittest.main()
