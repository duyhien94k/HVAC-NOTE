#!/usr/bin/env python3
"""Generate www/version.js, www/version.json and optional ota-www.zip for in-app OTA updates."""
import argparse
import datetime
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW_DIR = ROOT / "app" / "src" / "main" / "assets" / "www"
OTA_BASE_URL = "https://duyhien94k.github.io/HVAC-NOTE/ota-www.zip"
# Tăng số này CHỈ KHI có thay đổi mã Java / AndroidManifest / icon cần cài lại APK mới.
# 137 = bản đầu tiên có downloadAndApplyOtaVerified (v2.0.27); APK cũ hơn
# không còn đường OTA không kiểm tra SHA-256 nên phải cập nhật APK trước.
DEFAULT_MIN_NATIVE_CODE = 137


def clean_notes(raw_notes: str) -> list[str]:
    items = []
    for line in (raw_notes or "").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith("---"):
            continue
        for prefix in ("- ", "* ", "• "):
            if s.startswith(prefix):
                s = s[len(prefix):].strip()
                break
        if s:
            items.append(s)
    return items[:12]


def build_ota_zip(out_path: Path) -> int:
    exclude = {"ota-www.zip", "sw.js"}
    file_count = 0
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for fp in sorted(WWW_DIR.rglob("*")):
            if not fp.is_file():
                continue
            rel = fp.relative_to(WWW_DIR).as_posix()
            if rel in exclude or rel.startswith("."):
                continue
            zf.write(fp, rel)
            file_count += 1
    return file_count


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", required=True)
    parser.add_argument("--code", type=int, required=True)
    parser.add_argument("--notes", default="")
    parser.add_argument("--min-native-code", type=int, default=DEFAULT_MIN_NATIVE_CODE)
    parser.add_argument("--build-ota", action="store_true")
    args = parser.parse_args()

    changelog = clean_notes(args.notes)
    if not changelog:
        changelog = ["Cập nhật dữ liệu mã lỗi & tối ưu trải nghiệm sử dụng"]

    payload = {
        "version": args.version.lstrip("vV"),
        "versionCode": args.code,
        "minNativeCode": args.min_native_code,
        "otaBundle": OTA_BASE_URL,
        "buildDate": datetime.date.today().isoformat(),
        "changelog": changelog,
    }

    def write_version_files() -> None:
        (WWW_DIR / "version.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        (WWW_DIR / "version.js").write_text(
            f"window.HVAC_APP_VERSION = {json.dumps(payload, ensure_ascii=False, indent=2)};\n",
            encoding="utf-8",
        )

    write_version_files()
    print(f"Generated version.js & version.json: v{payload['version']} (code {payload['versionCode']}, minNative {payload['minNativeCode']})")

    if args.build_ota:
        ota_path = WWW_DIR / "ota-www.zip"
        cnt = build_ota_zip(ota_path)
        # Publish the bundle hash so the Android app can verify the OTA zip
        # before applying it. The copy of version.json inside the zip cannot
        # contain its own hash; the remote version.json on Pages is the one
        # the app reads before downloading.
        payload["otaSha256"] = hashlib.sha256(ota_path.read_bytes()).hexdigest()
        write_version_files()
        size_kb = ota_path.stat().st_size / 1024.0
        print(f"Generated {ota_path.name}: {cnt} files ({size_kb:.1f} KB), sha256 {payload['otaSha256'][:16]}...")


if __name__ == "__main__":
    main()
