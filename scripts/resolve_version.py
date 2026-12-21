#!/usr/bin/env python3
"""Resolve the single shared app version for APK, PWA and local builds.

Why this exists: the APK and PWA workflows used to derive the version from
their own GitHub Actions run_number, so the two builds of the same commit
could publish different version names/codes.

Now both workflows (and build_apk.sh) call this script on the same commit
and always get the same answer:

    patch       = PATCH_OFFSET + git commit count
    versionName = <major.minor from AndroidManifest>.<patch>
    versionCode = VERSION_CODE_BASE + patch

PATCH_OFFSET keeps continuity with the old run-number scheme: the last
release before this change was v2.0.27 at a commit count of 18, so the
next commit (count 19) resolves to 2.0.28 / code 138, right after
v2.0.27 / code 137. A "Release: vX.Y.Z" line in the latest commit message
still overrides the version name (the code keeps increasing by commit).

Usage:
    python3 scripts/resolve_version.py [--input-version X.Y.Z]
    # prints VERSION_NAME=... and VERSION_CODE=... (shell-sourceable)
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "app" / "src" / "main" / "AndroidManifest.xml"

PATCH_OFFSET = 9
VERSION_CODE_BASE = 110


def git(*args: str) -> str:
    return subprocess.check_output(
        ["git", "-C", str(ROOT), *args], text=True
    ).strip()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-version", default="")
    args = parser.parse_args()

    manifest = MANIFEST.read_text(encoding="utf-8")
    base_name = re.search(r'android:versionName="([^"]+)"', manifest).group(1)
    parts = base_name.split(".")
    major_minor = ".".join(parts[:2]) if len(parts) >= 2 else base_name

    try:
        commit_count = int(git("rev-list", "--count", "HEAD"))
    except Exception:
        print("ERROR: cannot read git history; a full checkout is required "
              "(actions/checkout with fetch-depth: 0).", file=sys.stderr)
        sys.exit(1)

    patch = PATCH_OFFSET + commit_count
    version_code = VERSION_CODE_BASE + patch

    version_name = args.input_version.strip().lstrip("vV")
    if not version_name:
        try:
            commit_full = git("log", "-n", "1", "--no-merges",
                              "--pretty=format:%s%n%b")
        except Exception:
            commit_full = ""
        m = re.search(r"(?im)^Release:\s*v?(\d+\.\d+\.\d+)\s*$", commit_full)
        version_name = m.group(1) if m else f"{major_minor}.{patch}"

    print(f"VERSION_NAME={version_name}")
    print(f"VERSION_CODE={version_code}")


if __name__ == "__main__":
    main()
