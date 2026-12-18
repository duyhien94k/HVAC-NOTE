#!/usr/bin/env python3
"""Generate www/version.js and www/version.json from build metadata & changelog."""
import argparse
import datetime
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW_DIR = ROOT / "app" / "src" / "main" / "assets" / "www"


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", required=True)
    parser.add_argument("--code", type=int, required=True)
    parser.add_argument("--notes", default="")
    args = parser.parse_args()

    changelog = clean_notes(args.notes)
    if not changelog:
        changelog = ["Cập nhật dữ liệu mã lỗi & tối ưu trải nghiệm sử dụng"]

    payload = {
        "version": args.version.lstrip("vV"),
        "versionCode": args.code,
        "buildDate": datetime.date.today().isoformat(),
        "changelog": changelog,
    }

    (WWW_DIR / "version.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (WWW_DIR / "version.js").write_text(
        f"window.HVAC_APP_VERSION = {json.dumps(payload, ensure_ascii=False, indent=2)};\n",
        encoding="utf-8",
    )
    print(f"Generated version.js & version.json: v{payload['version']} (code {payload['versionCode']})")


if __name__ == "__main__":
    main()
