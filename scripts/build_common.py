#!/usr/bin/env python3
"""Shared build/release helpers for build_apk.sh and the GitHub workflows.

Single source of truth for the steps that used to be copy-pasted inline
Python in both build_apk.sh and .github/workflows/build-apk.yml (patching
the manifest version, adding classes.dex to the APK) plus the release
traceability/size-guard steps shared by build-apk.yml, deploy-pwa.yml
and ci.yml (SHA256SUMS, size limits, release-notes footer).

Subcommands:
    patch-manifest --version X.Y.Z --code N [--manifest PATH] [--out PATH]
    add-to-zip --zip PATH --file PATH --arcname NAME
    sha256sums --out PATH FILE [FILE...]
    check-size (--kind apk|ota|www | --max-bytes N) PATH [PATH...]
    release-notes --notes-file PATH --version X.Y.Z --code N --commit SHA
                  [--apk NAME]

Standard library only; no extra dependencies.
"""
import argparse
import hashlib
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Absolute size ceilings (fail above, warn above 80%). Measured on main
# at v2.0.43: www/ is ~4.35 MB uncompressed, the OTA zip ~1.22 MiB and
# the signed APK is the same order of magnitude (compressed assets +
# dex). The limits leave roughly 2.5-4x headroom for data growth while
# still catching accidents such as bundling public_data/ (~3.4 MB),
# videos or debug artifacts into the APK/OTA package.
SIZE_LIMITS = {
    "apk": 10 * 1024 * 1024,   # 10 MiB
    "ota": 5 * 1024 * 1024,    # 5 MiB
    "www": 12 * 1024 * 1024,   # 12 MiB (uncompressed www/ tree)
}
WARN_RATIO = 0.8

RELEASE_NOTES_MARKER = "<!-- hvac-release-traceability -->"


def cmd_patch_manifest(args: argparse.Namespace) -> int:
    manifest = Path(args.manifest)
    out = Path(args.out)
    text = manifest.read_text(encoding="utf-8")
    patched, n_code = re.subn(
        r'android:versionCode="\d+"',
        f'android:versionCode="{args.code}"', text, count=1)
    patched, n_name = re.subn(
        r'android:versionName="[^"]+"',
        f'android:versionName="{args.version}"', patched, count=1)
    if n_code != 1 or n_name != 1:
        print(f"ERROR: could not patch versionCode/versionName in {manifest}",
              file=sys.stderr)
        return 1
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(patched, encoding="utf-8")
    print(f"Patched {out}: versionName={args.version} versionCode={args.code}")
    return 0


def cmd_add_to_zip(args: argparse.Namespace) -> int:
    with zipfile.ZipFile(args.zip, "a", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(args.file, args.arcname)
    print(f"Added {args.file} as {args.arcname} into {args.zip}")
    return 0


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def cmd_sha256sums(args: argparse.Namespace) -> int:
    lines = []
    for name in args.files:
        path = Path(name)
        if not path.is_file():
            print(f"ERROR: cannot checksum missing file: {path}", file=sys.stderr)
            return 1
        # Basename only, so `sha256sum -c SHA256SUMS` works next to the
        # downloaded artifact regardless of the build directory layout.
        lines.append(f"{sha256_of(path)}  {path.name}")
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {out}:")
    for line in lines:
        print(f"  {line}")
    return 0


def path_size(path: Path) -> int:
    if path.is_dir():
        return sum(p.stat().st_size for p in path.rglob("*") if p.is_file())
    return path.stat().st_size


def cmd_check_size(args: argparse.Namespace) -> int:
    limit = args.max_bytes if args.max_bytes else SIZE_LIMITS[args.kind]
    label = args.kind or "custom"
    failed = False
    for name in args.paths:
        path = Path(name)
        if not path.exists():
            print(f"ERROR: size check target does not exist: {path}",
                  file=sys.stderr)
            return 1
        size = path_size(path)
        mib = size / (1024 * 1024)
        limit_mib = limit / (1024 * 1024)
        if size > limit:
            print(f"::error::{path} is {mib:.2f} MiB, over the {label} "
                  f"limit of {limit_mib:.0f} MiB. Refusing to publish an "
                  f"oversized package; check for accidentally bundled "
                  f"files before raising the limit in scripts/build_common.py.")
            failed = True
        elif size > limit * WARN_RATIO:
            print(f"::warning::{path} is {mib:.2f} MiB, over 80% of the "
                  f"{label} limit ({limit_mib:.0f} MiB).")
        else:
            print(f"Size OK: {path} {mib:.2f} MiB / {limit_mib:.0f} MiB ({label})")
    return 1 if failed else 0


def cmd_release_notes(args: argparse.Namespace) -> int:
    notes = Path(args.notes_file)
    existing = notes.read_text(encoding="utf-8") if notes.exists() else ""
    if RELEASE_NOTES_MARKER in existing:
        print(f"{notes} already has the traceability footer; leaving as is.")
        return 0
    lines = [
        "",
        RELEASE_NOTES_MARKER,
        "---",
        f"- Phiên bản / Version: v{args.version} (versionCode {args.code})",
        f"- Commit: `{args.commit}`",
    ]
    if args.apk:
        lines.append(
            f"- Kiểm tra tính toàn vẹn / Verify: tải `{args.apk}` kèm "
            f"`SHA256SUMS` rồi chạy `sha256sum -c SHA256SUMS`.")
    notes.parent.mkdir(parents=True, exist_ok=True)
    notes.write_text(existing.rstrip("\n") + "\n" + "\n".join(lines) + "\n",
                     encoding="utf-8")
    print(f"Appended traceability footer (commit {args.commit}) to {notes}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("patch-manifest")
    p.add_argument("--version", required=True)
    p.add_argument("--code", required=True)
    p.add_argument("--manifest",
                   default=str(ROOT / "app/src/main/AndroidManifest.xml"))
    p.add_argument("--out", default=str(ROOT / "build/AndroidManifest.xml"))
    p.set_defaults(func=cmd_patch_manifest)

    p = sub.add_parser("add-to-zip")
    p.add_argument("--zip", required=True)
    p.add_argument("--file", required=True)
    p.add_argument("--arcname", required=True)
    p.set_defaults(func=cmd_add_to_zip)

    p = sub.add_parser("sha256sums")
    p.add_argument("--out", required=True)
    p.add_argument("files", nargs="+")
    p.set_defaults(func=cmd_sha256sums)

    p = sub.add_parser("check-size")
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--kind", choices=sorted(SIZE_LIMITS))
    group.add_argument("--max-bytes", type=int)
    p.add_argument("paths", nargs="+")
    p.set_defaults(func=cmd_check_size)

    p = sub.add_parser("release-notes")
    p.add_argument("--notes-file", required=True)
    p.add_argument("--version", required=True)
    p.add_argument("--code", required=True)
    p.add_argument("--commit", required=True)
    p.add_argument("--apk", default="")
    p.set_defaults(func=cmd_release_notes)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
