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

Shallow clones are refused by default: `git rev-list --count HEAD` on a
shallow checkout returns a much smaller number, so the derived
versionCode would go *backwards* and Android would reject the APK as a
downgrade (and OTA would never trigger). Passing --input-version alone
does NOT fix that, because the code still comes from the commit count.
The only escape hatch is explicit and complete:

    --allow-shallow --input-version X.Y.Z --input-code N

where N must be a versionCode strictly greater than the last published
one. The caller takes responsibility for N; this script cannot verify it
without full history. In a full checkout --input-code is also accepted
(with --input-version) but must not be lower than the derived code.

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


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-version", default="")
    parser.add_argument("--input-code", type=int, default=None,
                        help="explicit versionCode; requires --input-version")
    parser.add_argument("--allow-shallow", action="store_true",
                        help="allow a shallow clone, only together with "
                             "--input-version and --input-code")
    args = parser.parse_args()

    input_version = args.input_version.strip().lstrip("vV")
    if input_version and not re.fullmatch(r"\d+\.\d+\.\d+", input_version):
        fail(f"ERROR: --input-version must look like X.Y.Z, got "
             f"{args.input_version!r}.")
    if args.input_code is not None:
        if not input_version:
            fail("ERROR: --input-code requires --input-version; an explicit "
                 "code without an explicit name is almost certainly a "
                 "mistake. / --input-code phải đi kèm --input-version.")
        if args.input_code <= 0:
            fail("ERROR: --input-code must be a positive integer.")

    manifest = MANIFEST.read_text(encoding="utf-8")
    base_name = re.search(r'android:versionName="([^"]+)"', manifest).group(1)
    parts = base_name.split(".")
    major_minor = ".".join(parts[:2]) if len(parts) >= 2 else base_name

    try:
        is_shallow = git("rev-parse", "--is-shallow-repository") == "true"
    except Exception:
        fail("ERROR: cannot read git history; a full checkout is required "
             "(actions/checkout with fetch-depth: 0). / Không đọc được "
             "lịch sử git; cần checkout đầy đủ (fetch-depth: 0).")

    if is_shallow:
        if not (args.allow_shallow and input_version
                and args.input_code is not None):
            fail(
                "ERROR: shallow git clone detected; refusing to resolve "
                "the version. versionCode is derived from the commit "
                "count, so a shallow checkout would produce a code lower "
                "than already-published releases (Android rejects it as "
                "a downgrade, OTA would not trigger). Passing "
                "--input-version alone does not fix the code.\n"
                "Fix: fetch full history (`git fetch --unshallow`, or "
                "actions/checkout with fetch-depth: 0). Only if you "
                "really know the next versionCode, pass all three: "
                "--allow-shallow --input-version X.Y.Z --input-code N "
                "with N greater than the last published versionCode.\n"
                "LỖI: repo đang là shallow clone; dừng để tránh "
                "versionCode bị lùi. Hãy `git fetch --unshallow` (hoặc "
                "fetch-depth: 0). Chỉ khi chắc chắn biết versionCode "
                "tiếp theo mới dùng đủ ba cờ --allow-shallow "
                "--input-version X.Y.Z --input-code N.")
        print("WARNING: shallow clone with explicit --input-version/"
              "--input-code; trusting the caller that the code is greater "
              "than the last published versionCode. / Shallow clone với "
              "version/code tường minh; người gọi chịu trách nhiệm code "
              "lớn hơn bản đã phát hành.", file=sys.stderr)
        print(f"VERSION_NAME={input_version}")
        print(f"VERSION_CODE={args.input_code}")
        return

    try:
        commit_count = int(git("rev-list", "--count", "HEAD"))
    except Exception:
        fail("ERROR: cannot read git history; a full checkout is required "
             "(actions/checkout with fetch-depth: 0).")

    patch = PATCH_OFFSET + commit_count
    version_code = VERSION_CODE_BASE + patch

    if args.input_code is not None:
        if args.input_code < version_code:
            fail(f"ERROR: --input-code {args.input_code} is lower than the "
                 f"code derived from full history ({version_code}); "
                 f"refusing to go backwards. / --input-code thấp hơn code "
                 f"suy từ lịch sử đầy đủ ({version_code}); không cho lùi.")
        version_code = args.input_code

    version_name = input_version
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
