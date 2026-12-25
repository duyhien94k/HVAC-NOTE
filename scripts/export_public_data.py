#!/usr/bin/env python3
"""Export Sổ Tay HVAC public downloadable JSON dataset from www/data/*.js.

Generates inside --out (default: public_data/):
- hvac_note_data.json  (structured JSON with all datasets)

Zero external dependencies (pure Python).
"""
import argparse
import datetime
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "app" / "src" / "main" / "assets" / "www" / "data"

CODE_GROUPS = [
    ("codes_residential.js", "HVAC_CODES_RESIDENTIAL", "residential"),
    ("codes_industrial.js", "HVAC_CODES_INDUSTRIAL", "industrial"),
    ("codes_ac_blink.js", "AC_BLINK_CODES", "ac_blink"),
    ("codes_ac_extended.js", "AC_EXTENDED_CODES", "ac_extended"),
    ("codes_washer.js", "WASHER_CODES", "washer"),
    ("codes_fridge.js", "FRIDGE_CODES", "fridge"),
]


def _strip_js_comments(src):
    out = []
    i, n = 0, len(src)
    in_str = None
    while i < n:
        c = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if in_str:
            out.append(c)
            if c == "\\" and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if c == in_str:
                in_str = None
            i += 1
        else:
            if c == "/" and nxt == "/":
                while i < n and src[i] != "\n":
                    i += 1
            elif c == "/" and nxt == "*":
                i += 2
                while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                    i += 1
                i += 2
            elif c in ("'", '"'):
                in_str = c
                out.append(c)
                i += 1
            else:
                out.append(c)
                i += 1
    return "".join(out)


def parse_js_var(js_text, var_name):
    cleaned = _strip_js_comments(js_text)
    m = re.search(rf"window\.{re.escape(var_name)}\s*=\s*", cleaned)
    if not m:
        raise ValueError(f"Không tìm thấy biến window.{var_name}")
    idx = m.end()
    n = len(cleaned)

    def skip_ws():
        nonlocal idx
        while idx < n and cleaned[idx].isspace():
            idx += 1

    def parse_string():
        nonlocal idx
        quote = cleaned[idx]
        idx += 1
        buf = []
        while idx < n:
            c = cleaned[idx]
            if c == "\\":
                idx += 1
                esc = cleaned[idx] if idx < n else ""
                mapping = {"n": "\n", "r": "\r", "t": "\t", "\\": "\\", "'": "'", '"': '"'}
                buf.append(mapping.get(esc, esc))
                idx += 1
            elif c == quote:
                idx += 1
                return "".join(buf)
            else:
                buf.append(c)
                idx += 1
        raise ValueError("Chuỗi JS chưa đóng")

    def parse_value():
        nonlocal idx
        skip_ws()
        c = cleaned[idx]
        if c == "[":
            idx += 1
            arr = []
            while True:
                skip_ws()
                if cleaned[idx] == "]":
                    idx += 1
                    return arr
                arr.append(parse_value())
                skip_ws()
                if cleaned[idx] == ",":
                    idx += 1
                    continue
                if cleaned[idx] == "]":
                    idx += 1
                    return arr
                raise ValueError(f"Lỗi cú pháp mảng gần vị trí {idx}: {cleaned[idx:idx+30]}")
        if c == "{":
            idx += 1
            obj = {}
            while True:
                skip_ws()
                if cleaned[idx] == "}":
                    idx += 1
                    return obj
                if cleaned[idx] in ("'", '"'):
                    key = parse_string()
                else:
                    km = re.match(r"[A-Za-z_$][A-Za-z0-9_$]*", cleaned[idx:])
                    if not km:
                        raise ValueError(f"Lỗi key object gần {cleaned[idx:idx+30]}")
                    key = km.group(0)
                    idx += len(key)
                skip_ws()
                assert cleaned[idx] == ":", f"Thiếu dấu ':' sau key {key}"
                idx += 1
                obj[key] = parse_value()
                skip_ws()
                if cleaned[idx] == ",":
                    idx += 1
                    continue
                if cleaned[idx] == "}":
                    idx += 1
                    return obj
                raise ValueError(f"Lỗi object gần {cleaned[idx:idx+30]}")
        if c in ("'", '"'):
            return parse_string()
        if cleaned.startswith("true", idx):
            idx += 4
            return True
        if cleaned.startswith("false", idx):
            idx += 5
            return False
        if cleaned.startswith("null", idx):
            idx += 4
            return None
        nm = re.match(r"-?\d+(?:\.\d+)?", cleaned[idx:])
        if nm:
            idx += len(nm.group(0))
            s = nm.group(0)
            return float(s) if "." in s else int(s)
        raise ValueError(f"Giá trị không hợp lệ gần {cleaned[idx:idx+30]}")

    return parse_value()


def _read(name):
    return (DATA_DIR / name).read_text(encoding="utf-8")


def load_dataset():
    codes = []
    for filename, var_name, group in CODE_GROUPS:
        items = parse_js_var(_read(filename), var_name)
        for item in items:
            row = dict(item)
            row.setdefault("group", group)
            codes.append(row)

    brands = parse_js_var(_read("brands.js"), "HVAC_BRANDS")
    taxonomy = parse_js_var(_read("taxonomy.js"), "HVAC_TAXONOMY")
    tips_text = _read("tipsData.js")
    tip_categories = parse_js_var(tips_text, "HVAC_TIP_CATEGORIES")
    tips = parse_js_var(tips_text, "HVAC_TIPS")

    tools_text = _read("toolsData.js")
    refrigerants = parse_js_var(tools_text, "HVAC_REFRIGERANTS")
    ntc_table = parse_js_var(tools_text, "HVAC_NTC_TABLE")
    ac_sensors = parse_js_var(tools_text, "AC_SENSOR_SPECS")
    fridge_sensors = parse_js_var(tools_text, "FRIDGE_SENSOR_SPECS")

    remote_text = _read("remoteCodes.js")
    remote_models = parse_js_var(remote_text, "HVAC_REMOTE_MODELS")
    remote_brands = parse_js_var(remote_text, "HVAC_REMOTE_BRANDS")

    norm = lambda s: " ".join(str(s or "").strip().lower().split())
    real_count = len({
        (c.get("brand"), c.get("deviceType"), norm(c.get("code")), norm(c.get("title")))
        for c in codes
    })

    return {
        "meta": {
            "name": "Sổ Tay HVAC — Dữ liệu công khai",
            "source": "app/src/main/assets/www/data/*.js",
            "license": "GPL-3.0",
            "exportedAt": datetime.date.today().isoformat(),
            "stats": {
                "tableRows": len(codes),
                "realCodes": real_count,
                "brands": len(brands),
                "tips": len(tips),
                "refrigerants": len(refrigerants),
                "acSensors": len(ac_sensors),
                "fridgeSensors": len(fridge_sensors),
                "ntcPoints": len(ntc_table),
                "remoteModels": len(remote_models),
                "remoteBrands": len(remote_brands),
            },
        },
        "brands": brands,
        "taxonomy": taxonomy,
        "errorCodes": codes,
        "tipCategories": tip_categories,
        "tips": tips,
        "refrigerants": refrigerants,
        "ntcTable": ntc_table,
        "acSensors": ac_sensors,
        "fridgeSensors": fridge_sensors,
        "remoteModels": remote_models,
        "remoteBrands": remote_brands,
    }


def export_all(out_dir):
    out_dir = pathlib.Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ds = load_dataset()
    json_path = out_dir / "hvac_note_data.json"
    json_path.write_text(
        json.dumps(ds, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return ds, json_path


def main():
    parser = argparse.ArgumentParser(description="Export public downloadable HVAC-NOTE JSON dataset.")
    parser.add_argument("--out", default=str(ROOT / "public_data"), help="Output directory")
    args = parser.parse_args()
    ds, json_path = export_all(args.out)
    st = ds["meta"]["stats"]
    print(
        f"PUBLIC_DATA_OK: real={st['realCodes']} rows={st['tableRows']} "
        f"brands={st['brands']} tips={st['tips']} gases={st['refrigerants']} -> "
        f"{json_path.name}"
    )


if __name__ == "__main__":
    main()
