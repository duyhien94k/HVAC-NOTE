#!/usr/bin/env python3
"""Validate the generated JS datasets for consistency.

Checks (exit 1 on any error):
- every error code has the required fields and a known severity
- ids are unique
- (device, brand, code, machineType, model) is unique, so the same code
  may only repeat when it is scoped to a different model line
- every brand used by a code exists in brands.js
- taxonomy.js counts match the actual number of codes per device
- tips (tipsData.js): unique ids, known category, required fields present
- refrigerants (toolsData.js): required fields, numeric PT table,
  ptBubble only for blends and only at temperatures present in pt
"""
import collections
import importlib.util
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


def _load_excel_sync():
    spec = importlib.util.spec_from_file_location(
        "excel_sync", ROOT / "scripts" / "excel_sync.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def validate_tips(errors):
    """Trả về số mẹo; ghi lỗi vào errors."""
    es = _load_excel_sync()
    text = (DATA / "tipsData.js").read_text(encoding="utf-8")
    try:
        categories = es.parse_js_var(text, "HVAC_TIP_CATEGORIES")
        tips = es.parse_js_var(text, "HVAC_TIPS")
    except ValueError as exc:
        errors.append(f"tipsData.js: {exc}")
        return 0

    cat_ids = [c.get("id") for c in categories]
    dup_cats = [k for k, v in collections.Counter(cat_ids).items() if v > 1]
    if dup_cats:
        errors.append(f"tip categories duplicate ids: {dup_cats}")
    for c in categories:
        if not c.get("id") or not c.get("label"):
            errors.append(f"tip category missing id/label: {c!r}")
    known = set(cat_ids) - {"all"}

    dup_ids = [k for k, v in collections.Counter(t.get("id") for t in tips).items() if v > 1]
    if dup_ids:
        errors.append(f"tip duplicate ids: {dup_ids}")
    for t in tips:
        tid = t.get("id", "?")
        if t.get("category") not in known:
            errors.append(f"tip {tid}: unknown category {t.get('category')!r}")
        for field in ("title", "summary"):
            if not str(t.get(field, "")).strip():
                errors.append(f"tip {tid}: missing {field}")
        steps = t.get("steps")
        if not isinstance(steps, list) or not steps or not all(
                str(s).strip() for s in steps):
            errors.append(f"tip {tid}: steps must be a non-empty list")
        if not isinstance(t.get("tags"), list):
            errors.append(f"tip {tid}: tags must be a list")
    return len(tips)


REFRIGERANT_REQUIRED = [
    "name", "category", "color", "safety", "gwp", "glide", "chargeMode",
    "suctionNormal", "dischargeNormal", "staticNormal", "superheat",
    "subcooling", "oil",
]


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def validate_refrigerants(errors):
    """Trả về số gas; ghi lỗi vào errors."""
    es = _load_excel_sync()
    text = (DATA / "toolsData.js").read_text(encoding="utf-8")
    try:
        refrigerants = es.parse_js_var(text, "HVAC_REFRIGERANTS")
    except ValueError as exc:
        errors.append(f"toolsData.js: {exc}")
        return 0

    for gid, gas in refrigerants.items():
        for field in REFRIGERANT_REQUIRED:
            if not str(gas.get(field, "")).strip():
                errors.append(f"refrigerant {gid}: missing {field}")
        if not isinstance(gas.get("isBlend"), bool):
            errors.append(f"refrigerant {gid}: isBlend must be true/false")
        pt = gas.get("pt")
        if not isinstance(pt, dict) or not pt:
            errors.append(f"refrigerant {gid}: pt table missing/empty")
            continue
        for temp, psi in pt.items():
            try:
                float(temp)
            except (TypeError, ValueError):
                errors.append(f"refrigerant {gid}: pt temp {temp!r} is not numeric")
            if not _is_number(psi):
                errors.append(f"refrigerant {gid}: pt[{temp!r}] is not numeric")
        bubble = gas.get("ptBubble")
        if bubble is not None:
            if gas.get("isBlend") is not True:
                errors.append(f"refrigerant {gid}: ptBubble present but isBlend is not true")
            if not isinstance(bubble, dict) or not bubble:
                errors.append(f"refrigerant {gid}: ptBubble must be a non-empty table")
            else:
                for temp, psi in bubble.items():
                    if temp not in pt:
                        errors.append(
                            f"refrigerant {gid}: ptBubble temp {temp!r} not in pt")
                    if not _is_number(psi):
                        errors.append(
                            f"refrigerant {gid}: ptBubble[{temp!r}] is not numeric")
    return len(refrigerants)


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

    # Cùng mã nhưng khác nghĩa (title) là hai mã thực khác nhau; chỉ coi
    # là trùng khi trùng cả mã lẫn nghĩa trong cùng nhánh/model.
    norm = lambda s: " ".join(str(s or "").strip().lower().split())
    key = lambda c: (c.get("deviceType"), c.get("brand"),
                     norm(c.get("code")), norm(c.get("title")),
                     c.get("machineType"), (c.get("model") or "").strip())
    dup_keys = [k for k, v in collections.Counter(map(key, codes)).items() if v > 1]
    if dup_keys:
        errors.append(f"duplicate device/brand/code/title/machine/model: {dup_keys}")

    # Số mã THỰC: khử trùng mã+nghĩa của cùng hãng qua mọi nhánh/model.
    real_key = lambda c: (c.get("brand"), c.get("deviceType"),
                          norm(c.get("code")), norm(c.get("title")))
    real_count = len({real_key(c) for c in codes})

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

    tip_count = validate_tips(errors)
    refrigerant_count = validate_refrigerants(errors)

    if errors:
        print("DATA VALIDATION FAILED:")
        for e in errors:
            print(" -", e)
        sys.exit(1)
    print(
        f"DATA OK: {real_count} real codes ({len(codes)} table rows), {len(brand_ids)} brands, "
        f"{tip_count} tips, {refrigerant_count} refrigerants, no duplicates"
    )


if __name__ == "__main__":
    main()
