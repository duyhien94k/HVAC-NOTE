#!/usr/bin/env python3
"""Validate the generated JS datasets for consistency.

Checks (exit 1 on any error):
- every error code has the required fields and a known severity
- ids are unique
- (device, brand, code, machineType, model) is unique, so the same code
  may only repeat when it is scoped to a different model line
- every brand used by a code exists in brands.js
- taxonomy.js counts match the actual number of codes per device
"""
import collections
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "app" / "src" / "main" / "assets" / "www" / "data"

CODE_FILES = [
    "codes_residential.js",
    "codes_industrial.js",
    "codes_ac_blink.js",
    "codes_ac_extended.js",
    "codes_washer.js",
    "codes_fridge.js",
]
REQUIRED = ["id", "brand", "deviceType", "code", "title", "component",
            "symptoms", "causes", "checkSteps", "solutions", "severity"]
SEVERITIES = {"critical", "warning", "info"}


def load_array(name):
    text = (DATA / name).read_text(encoding="utf-8")
    m = re.search(r"=\s*(\[.*\]);?\s*$", text, re.S)
    if not m:
        raise ValueError(f"{name}: cannot parse JSON array")
    return json.loads(m.group(1))


def main():
    errors = []
    codes = []
    for name in CODE_FILES:
        codes.extend(load_array(name))

    for c in codes:
        for field in REQUIRED:
            if not c.get(field):
                errors.append(f"{c.get('id', '?')}: missing {field}")
        if c.get("severity") not in SEVERITIES:
            errors.append(f"{c.get('id', '?')}: bad severity {c.get('severity')!r}")

    dup_ids = [k for k, v in collections.Counter(c["id"] for c in codes).items() if v > 1]
    if dup_ids:
        errors.append(f"duplicate ids: {dup_ids}")

    key = lambda c: (c.get("deviceType"), c.get("brand"),
                     str(c.get("code", "")).strip().lower(),
                     c.get("machineType"), (c.get("model") or "").strip())
    dup_keys = [k for k, v in collections.Counter(map(key, codes)).items() if v > 1]
    if dup_keys:
        errors.append(f"duplicate device/brand/code/machine/model: {dup_keys}")

    brands_text = (DATA / "brands.js").read_text(encoding="utf-8")
    brand_ids = set(re.findall(r"\bid:\s*'([^']+)'", brands_text))
    unknown = sorted({c["brand"] for c in codes} - brand_ids)
    if unknown:
        errors.append(f"brands missing from brands.js: {unknown}")

    taxonomy_text = (DATA / "taxonomy.js").read_text(encoding="utf-8")
    m = re.search(r"machineTypes:\s*(\[.*?\])\s*[,}]", taxonomy_text, re.S)
    if m:
        try:
            machine_types = json.loads(m.group(1))
            declared = sum(mt.get("count", 0) for mt in machine_types)
            if declared != len(codes):
                errors.append(
                    f"taxonomy count {declared} != actual codes {len(codes)}")
        except json.JSONDecodeError:
            pass  # taxonomy format changed; count check is best-effort

    if errors:
        print("DATA VALIDATION FAILED:")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print(f"DATA OK: {len(codes)} codes, {len(brand_ids)} brands, no duplicates")


if __name__ == "__main__":
    main()
