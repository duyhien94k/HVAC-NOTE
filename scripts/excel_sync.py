#!/usr/bin/env python3
"""
Công cụ đồng bộ dữ liệu 2 chiều giữa cây thư mục Excel (data_excel/) và dữ liệu JS của ứng dụng.
Không phụ thuộc thư viện ngoài (chỉ dùng thư viện chuẩn Python: zipfile, xml, re, json).

Cấu trúc thư mục nguồn chuẩn trong data_excel/ (Loại máy -> hãng -> kiểu máy -> model -> bảng mã):
  data_excel/
  ├── may_lanh/<hang>/<kieu_may>/<model>/bang_ma.xlsx   (bảng mã ĐẦY ĐỦ của model)
  ├── may_giat/<hang>/<kieu_may>/<model>/bang_ma.xlsx
  ├── tu_lanh/<hang>/<kieu_may>/<model>/bang_ma.xlsx
  │     └── <chung>/bang_ma.xlsx = bảng mã chung đầy đủ nhất của kiểu máy,
  │         suy ra bằng cách đối chiếu các bảng model (scripts/migrate_model_hierarchy.py).
  │         Build khử trùng: mã chung sinh vào JS một lần, model chỉ sinh phần
  │         khác bảng chung; app lọc model vẫn hiện đủ bảng model + mã chung.
  │         Cấu trúc cũ <kieu_may>/<ma_loi_chung.xlsx|model.xlsx> vẫn đọc được.
  ├── cam_bien/
  │   ├── may_lanh/<ma_loi_chung.xlsx | model.xlsx>
  │   ├── tu_lanh/<ma_loi_chung.xlsx | model.xlsx>
  │   └── bang_ntc/<ma_loi_chung.xlsx>
  ├── remote/<hang_remote>/<ma_remote.xlsx | model_remote.xlsx>
  ├── meo_hay/
  │   ├── danh_muc.xlsx           (sheet DanhMuc: nhóm mẹo + thứ tự hiển thị)
  │   ├── may_lanh/meo_may_lanh.xlsx, tu_lanh/meo_tu_lanh.xlsx,
  │   ├── may_giat/meo_may_giat.xlsx, gas_va_chan_khong/meo_gas.xlsx
  │   └── dien_board/meo_dien_board.xlsx   (mỗi file 1 sheet MeoHay)
  └── moi_chat/
      ├── may_lanh/moi_chat_may_lanh.xlsx
      ├── tu_lanh/moi_chat_tu_lanh.xlsx
      └── kho_lanh_cong_nghiep/moi_chat_kho_lanh.xlsx
          (mỗi file gồm sheet MoiChat + BangPT của riêng nhóm đó)

Cách dùng:
  python3 scripts/excel_sync.py --build    # Quét cây thư mục Excel -> sinh các file JS trong www/data/
  python3 scripts/excel_sync.py --export   # Xuất ngược từ file JS hiện tại ra cây thư mục Excel
"""
import argparse
import json
import os
import re
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WWW_DATA_DIR = os.path.join(ROOT_DIR, "app", "src", "main", "assets", "www", "data")
EXCEL_DIR = os.path.join(ROOT_DIR, "data_excel")

ERROR_COLUMNS = [
    "id", "group", "brand", "deviceType", "systemType", "machineType", "model",
    "code", "isBlink", "blinkPattern", "title", "severity", "component",
    "symptoms", "causes", "checkSteps", "solutions"
]
ERROR_WIDTHS = [20, 14, 15, 12, 16, 15, 26, 18, 9, 32, 38, 12, 26, 28, 42, 42, 42]

AC_SENSOR_COLUMNS = ["brand", "model", "discharge", "suction", "outdoor", "indoorCoil", "room", "note"]
AC_SENSOR_WIDTHS = [24, 22, 16, 16, 16, 16, 16, 48]

FRIDGE_SENSOR_COLUMNS = ["brand", "model", "freezer", "fridge", "defrost", "atZero", "note"]
FRIDGE_SENSOR_WIDTHS = [22, 22, 20, 20, 18, 22, 50]

NTC_COLUMNS = ["temp", "r2k", "r5k", "r10k", "r15k", "r20k", "r50k"]
NTC_WIDTHS = [10, 10, 10, 10, 10, 10, 10]

REMOTE_MODEL_COLUMNS = ["id", "name", "shortName", "digits", "modelsIncluded", "manualGuide", "autoSearchGuide"]
REMOTE_MODEL_WIDTHS = [20, 36, 30, 26, 44, 52, 52]

REMOTE_CODE_COLUMNS = ["brand", "code", "aliases", "popular", "tip"]
REMOTE_CODE_WIDTHS = [24, 42, 30, 10, 54]

REMOTE_MODEL_ORDER = {
    "chunghop_k1028e": 1,
    "qunda_kt9018e": 2,
    "huayu_rml1107": 3,
}

# Mẹo hay: tách theo nhóm/thiết bị trong data_excel/meo_hay/
# (danh_muc.xlsx + mỗi nhóm một thư mục/file; thư mục quyết định category).
TIP_CATEGORY_COLUMNS = ["id", "label"]
TIP_CATEGORY_WIDTHS = [18, 30]
TIP_COLUMNS = ["id", "title", "summary", "steps", "note", "tags"]
TIP_WIDTHS = [18, 46, 52, 72, 52, 40]
TIPS_DIR = os.path.join(EXCEL_DIR, "meo_hay")
TIPS_CATEGORY_XLSX = os.path.join(TIPS_DIR, "danh_muc.xlsx")
TIPS_LEGACY_XLSX = os.path.join(TIPS_DIR, "meo_hay.xlsx")
# category -> (thư mục, tên file); thứ tự hiển thị lấy từ danh_muc.xlsx.
TIP_GROUPS = {
    "ac": ("may_lanh", "meo_may_lanh.xlsx"),
    "fridge": ("tu_lanh", "meo_tu_lanh.xlsx"),
    "washer": ("may_giat", "meo_may_giat.xlsx"),
    "gas": ("gas_va_chan_khong", "meo_gas.xlsx"),
    "electric": ("dien_board", "meo_dien_board.xlsx"),
}

# Môi chất lạnh / gas: tách theo nhóm thiết bị trong data_excel/moi_chat/
# (mỗi nhóm một thư mục/file gồm sheet MoiChat + BangPT; thư mục quyết định category).
# Thứ tự trường trong JS (không gồm pt/ptBubble lấy từ sheet BangPT).
REFRIGERANT_FIELDS = [
    "name", "category", "color", "safety", "gwp", "glide", "isBlend",
    "chargeMode", "suctionNormal", "dischargeNormal", "staticNormal",
    "superheat", "subcooling", "oil",
]
REFRIGERANT_COLUMNS = ["id"] + [f for f in REFRIGERANT_FIELDS if f != "category"]
REFRIGERANT_WIDTHS = [14, 24, 12, 38, 10, 12, 10, 34, 30, 32, 24, 16, 16, 30]
PT_COLUMNS = ["id", "temp", "pt", "ptBubble"]
PT_WIDTHS = [14, 12, 16, 16]
REFRIGERANTS_DIR = os.path.join(EXCEL_DIR, "moi_chat")
REFRIGERANTS_LEGACY_XLSX = os.path.join(REFRIGERANTS_DIR, "moi_chat.xlsx")
# (category, thư mục, tên file) theo đúng thứ tự hiển thị trong app.
REFRIGERANT_GROUPS = [
    ("ac", "may_lanh", "moi_chat_may_lanh.xlsx"),
    ("fridge", "tu_lanh", "moi_chat_tu_lanh.xlsx"),
    ("cold", "kho_lanh_cong_nghiep", "moi_chat_kho_lanh.xlsx"),
]

# Ánh xạ thư mục cấp 1 <-> deviceType
FOLDER_TO_DEVICE = {
    "may_lanh": "ac",
    "may_giat": "washer",
    "tu_lanh": "fridge",
}
DEVICE_TO_FOLDER = {v: k for k, v in FOLDER_TO_DEVICE.items()}

# Ánh xạ thư mục loại máy <-> metadata & systemType
MACHINE_TYPE_CATALOG = {
    # Máy lạnh
    "treo_tuong": {"device": "ac", "systemType": "residential", "label": "Treo tường / Dân dụng", "color": "#38BDF8", "order": 10},
    "am_tran": {"device": "ac", "systemType": "commercial", "label": "Âm trần / Cassette", "color": "#A78BFA", "order": 20},
    "am_tram": {"device": "ac", "systemType": "commercial", "label": "Âm trần / Cassette", "color": "#A78BFA", "order": 20, "canonical": "am_tran"},
    "tu_dung": {"device": "ac", "systemType": "tu_dung", "label": "Tủ đứng", "color": "#06B6D4", "order": 30},
    "ap_tran": {"device": "ac", "systemType": "ap_tran", "label": "Áp trần", "color": "#818CF8", "order": 35},
    "noi_ong_gio": {"device": "ac", "systemType": "noi_ong_gio", "label": "Giấu trần nối ống gió", "color": "#60A5FA", "order": 38},
    "vrv_vrf": {"device": "ac", "systemType": "vrv", "label": "VRV / VRF", "color": "#F59E0B", "order": 40},
    "chiller": {"device": "ac", "systemType": "chiller", "label": "Chiller", "color": "#10B981", "order": 50},
    # Máy giặt
    "cua_ngang": {"device": "washer", "systemType": "front_load", "label": "Cửa ngang", "color": "#8B5CF6", "order": 60},
    "cua_tren": {"device": "washer", "systemType": "top_load", "label": "Cửa trên", "color": "#EC4899", "order": 70},
    "may_say": {"device": "washer", "systemType": "may_say", "label": "Máy sấy / Giặt sấy", "color": "#F472B6", "order": 75},
    # Tủ lạnh
    "inverter_sbs": {"device": "fridge", "systemType": "inverter_fridge", "label": "Inverter / SBS", "color": "#10B981", "order": 80},
    "tu_thuong": {"device": "fridge", "systemType": "mono_fridge", "label": "Tủ thường / Mono", "color": "#22D3EE", "order": 90},
    "tu_dong": {"device": "fridge", "systemType": "tu_dong", "label": "Tủ đông / Tủ mát", "color": "#2DD4BF", "order": 95},
}

SYSTEM_TO_MACHINE_FOLDER = {
    "residential": "treo_tuong",
    "commercial": "am_tran",
    "tu_dung": "tu_dung",
    "vrv": "vrv_vrf",
    "chiller": "chiller",
    "front_load": "cua_ngang",
    "top_load": "cua_tren",
    "inverter_fridge": "inverter_sbs",
    "mono_fridge": "tu_thuong",
}


# ==================== JS LITERAL PARSER (PURE PYTHON) ====================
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


# ==================== MINIMAL OOXML (.XLSX) WRITER & READER ====================
def _col_letter(col_idx_0):
    res = ""
    n = col_idx_0 + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        res = chr(65 + rem) + res
    return res


def write_xlsx(path, sheets):
    """sheets: list of dicts {"name": str, "headers": [...], "rows": [[...], ...], "widths": [...]}"""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    shared = []
    shared_map = {}

    def intern(val):
        s = "" if val is None else str(val)
        if s not in shared_map:
            shared_map[s] = len(shared)
            shared.append(s)
        return shared_map[s]

    sheet_xmls = []
    for sh in sheets:
        headers = sh["headers"]
        rows = sh["rows"]
        widths = sh.get("widths") or [18] * len(headers)

        cols_xml = "".join(
            f'<col min="{i+1}" max="{i+1}" width="{widths[i]}" customWidth="1"/>'
            for i in range(len(headers))
        )

        rows_xml = []
        h_cells = []
        for c_idx, h in enumerate(headers):
            ref = f"{_col_letter(c_idx)}1"
            si = intern(h)
            h_cells.append(f'<c r="{ref}" t="s" s="1"><v>{si}</v></c>')
        rows_xml.append(f'<row r="1" ht="24" customHeight="1">{"".join(h_cells)}</row>')

        for r_idx, row in enumerate(rows, start=2):
            cells = []
            for c_idx in range(len(headers)):
                val = row[c_idx] if c_idx < len(row) else ""
                ref = f"{_col_letter(c_idx)}{r_idx}"
                if isinstance(val, (int, float)) and not isinstance(val, bool):
                    cells.append(f'<c r="{ref}" s="3"><v>{val}</v></c>')
                else:
                    si = intern(val)
                    cells.append(f'<c r="{ref}" t="s" s="2"><v>{si}</v></c>')
            rows_xml.append(f'<row r="{r_idx}">{"".join(cells)}</row>')

        last_ref = f"{_col_letter(len(headers) - 1)}{max(1, len(rows) + 1)}"
        xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<dimension ref="A1:{last_ref}"/>'
            '<sheetViews><sheetView workbookViewId="0">'
            '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'
            '</sheetView></sheetViews>'
            f'<cols>{cols_xml}</cols>'
            f'<sheetData>{"".join(rows_xml)}</sheetData>'
            f'<autoFilter ref="A1:{last_ref}"/>'
            '</worksheet>'
        )
        sheet_xmls.append((sh["name"], xml))

    ss_items = []
    for s in shared:
        pres = ' xml:space="preserve"' if (s.startswith(" ") or s.endswith(" ") or "\n" in s) else ""
        ss_items.append(f'<si><t{pres}>{escape(s)}</t></si>')
    shared_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{len(shared)}" uniqueCount="{len(shared)}">'
        f'{"".join(ss_items)}</sst>'
    )

    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="2">'
        '<font><sz val="11"/><name val="Calibri"/></font>'
        '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
        '</fonts>'
        '<fills count="3">'
        '<fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF0E4D7B"/></patternFill></fill>'
        '</fills>'
        '<borders count="2">'
        '<border><left/><right/><top/><bottom/><diagonal/></border>'
        '<border><left style="thin"><color rgb="FFD0D7DE"/></left>'
        '<right style="thin"><color rgb="FFD0D7DE"/></right>'
        '<top style="thin"><color rgb="FFD0D7DE"/></top>'
        '<bottom style="thin"><color rgb="FFD0D7DE"/></bottom></border>'
        '</borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        '<cellXfs count="4">'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="center"/></xf>'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" horizontal="right"/></xf>'
        '</cellXfs>'
        '</styleSheet>'
    )

    wb_sheets = "".join(
        f'<sheet name="{escape(name)}" sheetId="{i+1}" r:id="rId{i+1}"/>'
        for i, (name, _) in enumerate(sheet_xmls)
    )
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<sheets>{wb_sheets}</sheets></workbook>'
    )

    wb_rels = "".join(
        f'<Relationship Id="rId{i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i+1}.xml"/>'
        for i in range(len(sheet_xmls))
    )
    idx_ss = len(sheet_xmls) + 1
    idx_st = len(sheet_xmls) + 2
    wb_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f'{wb_rels}'
        f'<Relationship Id="rId{idx_ss}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>'
        f'<Relationship Id="rId{idx_st}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        '</Relationships>'
    )

    root_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )

    ct_sheets = "".join(
        f'<Override PartName="/xl/worksheets/sheet{i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        for i in range(len(sheet_xmls))
    )
    content_types_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        f'{ct_sheets}'
        '</Types>'
    )

    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types_xml.encode("utf-8"))
        zf.writestr("_rels/.rels", root_rels_xml.encode("utf-8"))
        zf.writestr("xl/workbook.xml", workbook_xml.encode("utf-8"))
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels_xml.encode("utf-8"))
        zf.writestr("xl/sharedStrings.xml", shared_xml.encode("utf-8"))
        zf.writestr("xl/styles.xml", styles_xml.encode("utf-8"))
        for i, (_, xml) in enumerate(sheet_xmls):
            zf.writestr(f"xl/worksheets/sheet{i+1}.xml", xml.encode("utf-8"))


def _col_ref_to_idx(ref):
    letters = "".join(ch for ch in ref if ch.isalpha())
    idx = 0
    for ch in letters.upper():
        idx = idx * 26 + (ord(ch) - 64)
    return idx - 1


def read_xlsx(path):
    """Returns dict of {sheet_name: [row_dicts]}"""
    with zipfile.ZipFile(path, "r") as zf:
        shared = []
        if "xl/sharedStrings.xml" in zf.namelist():
            ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in ss_root:
                texts = [el.text or "" for el in si.iter() if el.tag.endswith("}t") or el.tag == "t"]
                shared.append("".join(texts))

        wb_root = ET.fromstring(zf.read("xl/workbook.xml"))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {}
        for rel in rels_root:
            rel_map[rel.attrib["Id"]] = rel.attrib["Target"]

        result = {}
        for sh in wb_root.iter():
            if not (sh.tag.endswith("}sheet") or sh.tag == "sheet"):
                continue
            name = sh.attrib["name"]
            rid = None
            for k, v in sh.attrib.items():
                if k.endswith("}id") or k == "r:id":
                    rid = v
                    break
            target = rel_map[rid].lstrip("/")
            if not target.startswith("xl/"):
                target = "xl/" + target

            sh_root = ET.fromstring(zf.read(target))
            raw_rows = []
            for row_el in sh_root.iter():
                if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                    continue
                row_vals = {}
                for c_el in row_el:
                    if not (c_el.tag.endswith("}c") or c_el.tag == "c"):
                        continue
                    ref = c_el.attrib.get("r", "A1")
                    col_i = _col_ref_to_idx(ref)
                    ctype = c_el.attrib.get("t", "")
                    val = ""
                    if ctype == "inlineStr":
                        texts = [el.text or "" for el in c_el.iter() if el.tag.endswith("}t") or el.tag == "t"]
                        val = "".join(texts)
                    else:
                        v_el = next((ch for ch in c_el if ch.tag.endswith("}v") or ch.tag == "v"), None)
                        if v_el is not None and v_el.text is not None:
                            if ctype == "s":
                                val = shared[int(v_el.text)]
                            elif ctype == "b":
                                val = "TRUE" if v_el.text == "1" else "FALSE"
                            else:
                                val = v_el.text
                    row_vals[col_i] = val
                if row_vals:
                    max_col = max(row_vals.keys())
                    raw_rows.append([row_vals.get(i, "") for i in range(max_col + 1)])

            if not raw_rows:
                result[name] = []
                continue
            headers = [str(h).strip() for h in raw_rows[0]]
            dicts = []
            for r in raw_rows[1:]:
                if not any(str(x).strip() for x in r):
                    continue
                d = {headers[i]: (r[i] if i < len(r) else "") for i in range(len(headers)) if headers[i]}
                dicts.append(d)
            result[name] = dicts
        return result


# ==================== HELPERS ====================
def _slug(s):
    s = unicodedata.normalize("NFD", str(s or "").lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn").replace("đ", "d")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "item"


def _file_slug(s):
    return _slug(s).replace("-", "_")


def _pretty_label(folder_name):
    parts = [p for p in re.split(r"[_-]+", str(folder_name or "")) if p]
    return " ".join(p.upper() if len(p) <= 3 and p.isalnum() else p.capitalize() for p in parts)


def _infer_model_from_filename(filename_stem):
    if filename_stem == "ma_loi_chung":
        return ""
    return _pretty_label(filename_stem)


def _split_lines(cell):
    return [line.strip() for line in str(cell or "").splitlines() if line.strip()]


def _to_bool(val):
    return str(val or "").strip().upper() in ("TRUE", "1", "YES", "CO")


def _num_or_float(v):
    s = str(v).strip()
    if not s:
        return 0
    fv = float(s)
    return int(fv) if fv.is_integer() else fv


def _resolve_machine_meta(device_id, folder_name):
    meta = MACHINE_TYPE_CATALOG.get(folder_name)
    if meta:
        canon = meta.get("canonical", folder_name)
        return {
            "folder": canon,
            "device": meta.get("device", device_id),
            "systemType": meta["systemType"],
            "label": meta["label"],
            "color": meta["color"],
            "order": meta.get("order", 99),
        }
    return {
        "folder": folder_name,
        "device": device_id,
        "systemType": folder_name,
        "label": _pretty_label(folder_name),
        "color": "#38BDF8",
        "order": 999,
    }


def _sorted_xlsx_files(folder_path):
    if not os.path.isdir(folder_path):
        return []
    files = [
        f for f in os.listdir(folder_path)
        if f.lower().endswith(".xlsx") and not f.startswith("~$")
    ]
    # Đặt ma_loi_chung.xlsx lên đầu, các file model theo thứ tự alphabet
    files.sort(key=lambda fn: (0 if fn == "ma_loi_chung.xlsx" else 1, fn.lower()))
    return [os.path.join(folder_path, f) for f in files]


# ==================== MẸO HAY & MÔI CHẤT (EXCEL <-> JS) ====================
def _cell_str(row, col):
    return str(row.get(col, "") or "").strip()


def _parse_bool_strict(val, context):
    s = str(val or "").strip().upper()
    if s in ("TRUE", "1", "YES", "CO", "CÓ"):
        return True
    if s in ("FALSE", "0", "NO", "KHONG", "KHÔNG", ""):
        return False
    raise ValueError(f"{context}: giá trị boolean không hợp lệ {val!r} (chỉ nhận TRUE/FALSE)")


def _parse_number(val, context):
    s = str(val or "").strip().replace(",", ".")
    if not s:
        raise ValueError(f"{context}: thiếu giá trị số")
    try:
        fv = float(s)
    except ValueError:
        raise ValueError(f"{context}: {val!r} không phải số")
    return int(fv) if fv.is_integer() else fv


def _temp_key(val, context):
    num = _parse_number(val, context)
    return str(num)


def _check_group_tree(base_dir, legacy_name, allowed_files, allowed_dirs, label):
    """Kiểm tra cây thư mục nhóm: file cũ 1-file, mục lạ, thiếu file nhóm."""
    legacy = os.path.join(base_dir, legacy_name)
    if os.path.exists(legacy):
        raise ValueError(
            f"{label}: còn file cũ {legacy_name} (cấu trúc 1 file chung đã bỏ); "
            "hãy xoá file này, dữ liệu nay tách theo từng thư mục thiết bị"
        )
    for entry in sorted(os.listdir(base_dir)):
        if entry.startswith("."):
            continue
        full = os.path.join(base_dir, entry)
        if os.path.isdir(full):
            if entry not in allowed_dirs:
                raise ValueError(
                    f"{label}: thư mục lạ {entry!r} "
                    f"(chỉ có: {', '.join(sorted(allowed_dirs))})"
                )
            expected = allowed_dirs[entry]
            for sub in sorted(os.listdir(full)):
                if sub.startswith("."):
                    continue
                if sub != expected or not os.path.isfile(os.path.join(full, sub)):
                    raise ValueError(
                        f"{label}/{entry}: mục lạ {sub!r} (chỉ chứa file {expected})"
                    )
            if not os.path.isfile(os.path.join(full, expected)):
                raise ValueError(f"{label}/{entry}: thiếu file {expected}")
        elif entry not in allowed_files:
            raise ValueError(
                f"{label}: file lạ {entry!r} "
                f"(chỉ có: {', '.join(sorted(allowed_files)) or 'không file nào ở cấp này'})"
            )
    for folder, expected in allowed_dirs.items():
        if not os.path.isfile(os.path.join(base_dir, folder, expected)):
            raise ValueError(f"{label}: thiếu file nhóm {folder}/{expected}")


def export_tips(base_dir=None):
    """JS tipsData.js -> cây data_excel/meo_hay/ theo nhóm. Trả về (số danh mục, số mẹo)."""
    base_dir = base_dir or TIPS_DIR
    txt = open(os.path.join(WWW_DATA_DIR, "tipsData.js"), encoding="utf-8").read()
    categories = parse_js_var(txt, "HVAC_TIP_CATEGORIES")
    tips = parse_js_var(txt, "HVAC_TIPS")
    for c in categories:
        if c.get("id") != "all" and c.get("id") not in TIP_GROUPS:
            raise ValueError(
                f"export mẹo: danh mục {c.get('id')!r} chưa có thư mục nhóm tương ứng "
                f"(các nhóm hiện có: {', '.join(TIP_GROUPS)})"
            )
    write_xlsx(os.path.join(base_dir, "danh_muc.xlsx"), [{
        "name": "DanhMuc",
        "headers": TIP_CATEGORY_COLUMNS,
        "rows": [[c.get("id", ""), c.get("label", "")] for c in categories],
        "widths": TIP_CATEGORY_WIDTHS,
    }])
    for category, (folder, fname) in TIP_GROUPS.items():
        rows = [[
            t.get("id", ""),
            t.get("title", ""),
            t.get("summary", ""),
            "\n".join(t.get("steps") or []),
            t.get("note", ""),
            ", ".join(t.get("tags") or []),
        ] for t in tips if t.get("category") == category]
        write_xlsx(os.path.join(base_dir, folder, fname), [{
            "name": "MeoHay",
            "headers": TIP_COLUMNS,
            "rows": rows,
            "widths": TIP_WIDTHS,
        }])
    unknown = sorted({t.get("category") for t in tips} - set(TIP_GROUPS))
    if unknown:
        raise ValueError(f"export mẹo: category chưa có thư mục nhóm: {unknown}")
    legacy = os.path.join(base_dir, "meo_hay.xlsx")
    if os.path.exists(legacy):
        os.remove(legacy)
    return len(categories), len(tips)


def load_tips_excel(base_dir=None):
    """Đọc + kiểm tra cây data_excel/meo_hay/. Trả về (categories, tips) hoặc None nếu chưa có thư mục."""
    base_dir = base_dir or TIPS_DIR
    if not os.path.isdir(base_dir):
        return None
    _check_group_tree(
        base_dir, "meo_hay.xlsx", {"danh_muc.xlsx"},
        {folder: fname for folder, fname in TIP_GROUPS.values()}, "meo_hay",
    )
    cat_path = os.path.join(base_dir, "danh_muc.xlsx")
    if not os.path.isfile(cat_path):
        raise ValueError("meo_hay: thiếu file danh_muc.xlsx (sheet DanhMuc)")
    sheets = read_xlsx(cat_path)
    if "DanhMuc" not in sheets:
        raise ValueError("meo_hay/danh_muc.xlsx: thiếu sheet 'DanhMuc'")

    categories = []
    cat_ids = set()
    for i, r in enumerate(sheets["DanhMuc"], start=2):
        cid = _cell_str(r, "id")
        label = _cell_str(r, "label")
        if not cid and not label:
            continue
        if not cid or not label:
            raise ValueError(f"meo_hay/danh_muc.xlsx/DanhMuc dòng {i}: cần đủ cả id và label")
        if cid in cat_ids:
            raise ValueError(f"meo_hay/danh_muc.xlsx/DanhMuc dòng {i}: id danh mục trùng {cid!r}")
        if cid != "all" and cid not in TIP_GROUPS:
            raise ValueError(
                f"meo_hay/danh_muc.xlsx/DanhMuc dòng {i}: danh mục lạ {cid!r} "
                f"(chỉ có 'all' và: {', '.join(TIP_GROUPS)}; thêm nhóm mới cần tạo thư mục tương ứng)"
            )
        cat_ids.add(cid)
        categories.append({"id": cid, "label": label})
    if not categories:
        raise ValueError("meo_hay/danh_muc.xlsx/DanhMuc: chưa có danh mục nào")
    missing = [c for c in TIP_GROUPS if c not in cat_ids]
    if missing:
        raise ValueError(
            "meo_hay/danh_muc.xlsx/DanhMuc: thiếu danh mục "
            + ", ".join(missing)
            + " (mỗi thư mục nhóm phải có một dòng danh mục)"
        )

    tips = []
    tip_ids = set()
    for category in [c["id"] for c in categories if c["id"] != "all"]:
        folder, fname = TIP_GROUPS[category]
        rel = f"meo_hay/{folder}/{fname}"
        sheets = read_xlsx(os.path.join(base_dir, folder, fname))
        if "MeoHay" not in sheets:
            raise ValueError(f"{rel}: thiếu sheet 'MeoHay'")
        for i, r in enumerate(sheets["MeoHay"], start=2):
            tid = _cell_str(r, "id")
            title = _cell_str(r, "title")
            steps = _split_lines(r.get("steps"))
            if not any([tid, title]) and not steps:
                continue
            ctx = f"{rel}/MeoHay dòng {i}" + (f" (id={tid})" if tid else "")
            if not tid:
                raise ValueError(f"{ctx}: thiếu id mẹo")
            if tid in tip_ids:
                raise ValueError(f"{ctx}: id mẹo trùng {tid!r}")
            tip_ids.add(tid)
            if not title:
                raise ValueError(f"{ctx}: thiếu title")
            if not steps:
                raise ValueError(f"{ctx}: thiếu steps (mỗi bước ghi trên một dòng trong ô)")
            tags = [t.strip() for t in str(r.get("tags", "") or "").split(",") if t.strip()]
            tips.append({
                "id": tid,
                "category": category,
                "title": title,
                "summary": _cell_str(r, "summary"),
                "steps": steps,
                "note": _cell_str(r, "note"),
                "tags": tags,
            })
    return categories, tips


def write_tips_js(categories, tips, path=None):
    path = path or os.path.join(WWW_DATA_DIR, "tipsData.js")
    cat_labels = ", ".join(
        f"{c['id']}: {c['label']}" for c in categories if c["id"] != "all"
    )
    with open(path, "w", encoding="utf-8") as f:
        f.write(
            "/**\n"
            " * Tổng hợp mẹo vặt & kinh nghiệm sửa chữa thực chiến cho thợ Điện lạnh (Offline)\n"
            f" * Phân nhóm: {cat_labels}\n"
            " * Tự động sinh từ cây data_excel/meo_hay/ (danh_muc.xlsx + file mẹo từng thiết bị) bởi scripts/excel_sync.py\n"
            " * Muốn bổ sung/sửa mẹo: sửa file Excel của đúng thiết bị rồi chạy: python3 scripts/excel_sync.py --build\n"
            " */\n"
            f"window.HVAC_TIP_CATEGORIES = {json.dumps(categories, ensure_ascii=False, indent=2)};\n\n"
            f"window.HVAC_TIPS = {json.dumps(tips, ensure_ascii=False, indent=2)};\n"
        )


def export_refrigerants(base_dir=None):
    """JS HVAC_REFRIGERANTS -> cây data_excel/moi_chat/ theo nhóm. Trả về (số gas, số dòng PT)."""
    base_dir = base_dir or REFRIGERANTS_DIR
    txt = open(os.path.join(WWW_DATA_DIR, "toolsData.js"), encoding="utf-8").read()
    refrigerants = parse_js_var(txt, "HVAC_REFRIGERANTS")
    known = {cat for cat, _, _ in REFRIGERANT_GROUPS}
    unknown = sorted({g.get("category") for g in refrigerants.values()} - known)
    if unknown:
        raise ValueError(f"export môi chất: category chưa có thư mục nhóm: {unknown}")
    total_pt = 0
    for category, folder, fname in REFRIGERANT_GROUPS:
        gas_rows = []
        pt_rows = []
        for gid, gas in refrigerants.items():
            if gas.get("category") != category:
                continue
            row = [gid]
            for field in REFRIGERANT_FIELDS:
                if field == "category":
                    continue
                val = gas.get(field, "")
                row.append("TRUE" if val is True else "FALSE" if val is False else val)
            gas_rows.append(row)
            bubble = gas.get("ptBubble") or {}
            for temp, psi in (gas.get("pt") or {}).items():
                pt_rows.append([
                    gid,
                    _parse_number(temp, f"gas {gid} mốc nhiệt"),
                    psi,
                    bubble.get(temp, ""),
                ])
        total_pt += len(pt_rows)
        write_xlsx(os.path.join(base_dir, folder, fname), [
            {
                "name": "MoiChat",
                "headers": REFRIGERANT_COLUMNS,
                "rows": gas_rows,
                "widths": REFRIGERANT_WIDTHS,
            },
            {
                "name": "BangPT",
                "headers": PT_COLUMNS,
                "rows": pt_rows,
                "widths": PT_WIDTHS,
            },
        ])
    legacy = os.path.join(base_dir, "moi_chat.xlsx")
    if os.path.exists(legacy):
        os.remove(legacy)
    return len(refrigerants), total_pt


def load_refrigerants_excel(base_dir=None):
    """Đọc + kiểm tra cây data_excel/moi_chat/. Trả về dict gas theo thứ tự nhóm/dòng, hoặc None nếu chưa có thư mục."""
    base_dir = base_dir or REFRIGERANTS_DIR
    if not os.path.isdir(base_dir):
        return None
    _check_group_tree(
        base_dir, "moi_chat.xlsx", set(),
        {folder: fname for _, folder, fname in REFRIGERANT_GROUPS}, "moi_chat",
    )
    refrigerants = {}
    for category, folder, fname in REFRIGERANT_GROUPS:
        rel = f"moi_chat/{folder}/{fname}"
        sheets = read_xlsx(os.path.join(base_dir, folder, fname))
        for sheet in ("MoiChat", "BangPT"):
            if sheet not in sheets:
                raise ValueError(f"{rel}: thiếu sheet {sheet!r}")

        group_gas = {}
        for i, r in enumerate(sheets["MoiChat"], start=2):
            gid = _cell_str(r, "id")
            if not gid and not _cell_str(r, "name"):
                continue
            ctx = f"{rel}/MoiChat dòng {i}" + (f" (id={gid})" if gid else "")
            if not gid:
                raise ValueError(f"{ctx}: thiếu id gas")
            if gid in refrigerants or gid in group_gas:
                raise ValueError(f"{ctx}: id gas trùng {gid!r}")
            gas = {}
            for field in REFRIGERANT_FIELDS:
                if field == "category":
                    gas[field] = category
                elif field == "isBlend":
                    gas[field] = _parse_bool_strict(r.get(field), f"{ctx} cột isBlend")
                elif field == "gwp":
                    raw = _cell_str(r, field)
                    # Excel có thể lưu 675 thành số -> đọc ra "675"/"675.0"; JS cần string "675".
                    if re.fullmatch(r"\d+\.0+", raw):
                        raw = raw.split(".")[0]
                    gas[field] = raw
                else:
                    gas[field] = _cell_str(r, field)
            if not gas["name"]:
                raise ValueError(f"{ctx}: thiếu name")
            group_gas[gid] = gas
        if not group_gas:
            raise ValueError(f"{rel}/MoiChat: chưa có gas nào")

        pt_by_gas = {gid: {} for gid in group_gas}
        bubble_by_gas = {gid: {} for gid in group_gas}
        seen = set()
        for i, r in enumerate(sheets["BangPT"], start=2):
            gid = _cell_str(r, "id")
            if not gid and not _cell_str(r, "temp"):
                continue
            ctx = f"{rel}/BangPT dòng {i}" + (f" (id={gid})" if gid else "")
            if gid not in group_gas:
                raise ValueError(
                    f"{ctx}: BangPT tham chiếu gas {gid!r} không có trong sheet MoiChat "
                    f"của file này (BangPT chỉ chứa gas thuộc nhóm {folder})"
                )
            temp = _temp_key(r.get("temp"), f"{ctx} cột temp")
            if (gid, temp) in seen:
                raise ValueError(f"{ctx}: trùng mốc nhiệt (id={gid}, temp={temp}) trong BangPT")
            seen.add((gid, temp))
            pt_by_gas[gid][temp] = _parse_number(r.get("pt"), f"{ctx} cột pt")
            bubble_raw = _cell_str(r, "ptBubble")
            if bubble_raw:
                if not group_gas[gid]["isBlend"]:
                    raise ValueError(
                        f"{ctx}: gas {gid} có ptBubble nhưng isBlend=FALSE; "
                        "ptBubble chỉ dành cho gas hỗn hợp (isBlend=TRUE)"
                    )
                bubble_by_gas[gid][temp] = _parse_number(bubble_raw, f"{ctx} cột ptBubble")

        for gid, gas in group_gas.items():
            if not pt_by_gas[gid]:
                raise ValueError(
                    f"{rel}: gas {gid} chưa có dòng nào trong sheet BangPT "
                    "(thêm các dòng id/temp/pt cho gas này)"
                )
            gas["pt"] = {t: pt_by_gas[gid][t] for t in sorted(pt_by_gas[gid], key=float)}
            if bubble_by_gas[gid]:
                gas["ptBubble"] = {
                    t: bubble_by_gas[gid][t] for t in sorted(bubble_by_gas[gid], key=float)
                }
            refrigerants[gid] = gas
    return refrigerants


def _render_pt_table(table, indent):
    items = [f"{json.dumps(t)}: {json.dumps(v)}" for t, v in table.items()]
    lines = []
    for i in range(0, len(items), 4):
        lines.append(indent + "  " + ", ".join(items[i:i + 4]))
    return ",\n".join(lines)


def render_refrigerants_js(refrigerants):
    blocks = []
    for gid, gas in refrigerants.items():
        key = gid if re.fullmatch(r"[A-Za-z_$][A-Za-z0-9_$]*", gid) else json.dumps(gid)
        lines = [f"  {key}: {{"]
        fields = [f for f in REFRIGERANT_FIELDS]
        for field in fields:
            lines.append(f"    {field}: {json.dumps(gas.get(field, ''), ensure_ascii=False)},")
        bubble = gas.get("ptBubble")
        lines.append("    pt: {")
        lines.append(_render_pt_table(gas.get("pt") or {}, "    "))
        lines.append("    }" + ("," if bubble else ""))
        if bubble:
            lines.append("    ptBubble: {")
            lines.append(_render_pt_table(bubble, "    "))
            lines.append("    }")
        lines.append("  }")
        blocks.append("\n".join(lines))
    return "window.HVAC_REFRIGERANTS = {\n" + ",\n".join(blocks) + "\n};"


def replace_refrigerants_block(text, refrigerants):
    """Thay block window.HVAC_REFRIGERANTS = {...}; giữ nguyên phần còn lại của toolsData.js."""
    m = re.search(r"window\.HVAC_REFRIGERANTS\s*=\s*\{", text)
    if not m:
        raise ValueError("Không tìm thấy window.HVAC_REFRIGERANTS trong toolsData.js")
    start = m.start()
    i = m.end() - 1  # vị trí dấu {
    depth = 0
    in_str = None
    while i < len(text):
        c = text[i]
        if in_str:
            if c == "\\":
                i += 2
                continue
            if c == in_str:
                in_str = None
        elif c in ("'", '"'):
            in_str = c
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                if end < len(text) and text[end] == ";":
                    end += 1
                return text[:start] + render_refrigerants_js(refrigerants) + text[end:]
        i += 1
    raise ValueError("Block window.HVAC_REFRIGERANTS trong toolsData.js chưa đóng ngoặc")


# ==================== EXPORT JS -> TREE EXCEL ====================
def _items_to_rows(items, group_name, default_device):
    rows = []
    for it in items:
        sys_type = it.get("systemType", "")
        m_type = it.get("machineType") or SYSTEM_TO_MACHINE_FOLDER.get(sys_type, "treo_tuong")
        rows.append([
            it.get("id", ""),
            it.get("group", group_name),
            it.get("brand", ""),
            it.get("deviceType", default_device),
            sys_type,
            m_type,
            it.get("model", ""),
            it.get("code", ""),
            "TRUE" if it.get("isBlink") else "FALSE",
            it.get("blinkPattern", ""),
            it.get("title", ""),
            it.get("severity", "warning"),
            it.get("component", ""),
            "\n".join(it.get("symptoms") or []),
            "\n".join(it.get("causes") or []),
            "\n".join(it.get("checkSteps") or []),
            "\n".join(it.get("solutions") or []),
        ])
    return rows


def export_all():
    def load_var(fname, var_name):
        txt = open(os.path.join(WWW_DATA_DIR, fname), encoding="utf-8").read()
        return parse_js_var(txt, var_name)

    model_file_map = {}
    tax_path = os.path.join(WWW_DATA_DIR, "taxonomy.js")
    if os.path.exists(tax_path):
        try:
            tax_data = parse_js_var(open(tax_path, encoding="utf-8").read(), "HVAC_TAXONOMY")
            for m in tax_data.get("models", []):
                key = (m.get("device", ""), m.get("machineType", ""), m.get("model", ""))
                if m.get("file"):
                    model_file_map[key] = m["file"]
        except Exception:
            pass

    def write_device_tree(device_folder, items_with_group, default_device, default_mtypes, by_brand=False):
        # Cấu trúc mới: <hang>/<kieu_may>/<model>/bang_ma.xlsx, mỗi model là
        # bảng đầy đủ (chung + phần riêng của model, mã riêng ghi đè mã chung).
        groups = {}  # (brand_dir, mt) -> {"": [rows chung], model: [rows riêng]}
        for grp, it in items_with_group:
            sys_type = it.get("systemType", "")
            dev = it.get("deviceType", default_device)
            mt = it.get("machineType") or SYSTEM_TO_MACHINE_FOLDER.get(sys_type, default_mtypes[0])
            model = str(it.get("model", "")).strip()
            brand_dir = (_file_slug(it.get("brand", "")) or "other") if by_brand else ""
            it_copy = dict(it)
            it_copy["group"] = grp
            groups.setdefault((brand_dir, mt), {}).setdefault(model, []).append(
                _items_to_rows([it_copy], grp, default_device)[0]
            )
        model_idx = ERROR_COLUMNS.index("model")
        code_idx = ERROR_COLUMNS.index("code")
        blink_idx = ERROR_COLUMNS.index("blinkPattern")

        def key(row):
            return (str(row[code_idx]).strip().upper(), str(row[blink_idx]).strip().upper())

        file_count = 0
        row_count = 0
        for (brand_dir, mt), by_model in sorted(groups.items()):
            common = by_model.get("", [])
            tables = {}
            if common:
                tables[""] = common
            for model, own in by_model.items():
                if not model:
                    continue
                full, order = {}, []
                for row in common:
                    r = list(row)
                    r[model_idx] = model
                    if key(r) not in full:
                        order.append(key(r))
                    full[key(r)] = r
                for row in own:
                    if key(row) not in full:
                        order.append(key(row))
                    full[key(row)] = row
                tables[model] = [full[k] for k in order]
            used_slugs = set()
            for model in sorted(tables, key=lambda m: (m != "", m.lower())):
                rows = tables[model]
                slug = "chung" if not model else (
                    model_file_map.get((default_device, mt, model)) or _file_slug(model)
                )[:80].strip("_") or "model"
                base, n = slug, 2
                while slug in used_slugs:
                    slug = f"{base}_{n}"
                    n += 1
                used_slugs.add(slug)
                parts = [EXCEL_DIR, device_folder]
                if brand_dir:
                    parts.append(brand_dir)
                parts.extend([mt, slug, "bang_ma.xlsx"])
                write_xlsx(os.path.join(*parts), [{
                    "name": "BangMa",
                    "headers": ERROR_COLUMNS,
                    "rows": rows,
                    "widths": ERROR_WIDTHS,
                }])
                file_count += 1
                row_count += len(rows)
        return row_count, file_count

    # 1. Máy lạnh
    ac_items = []
    for fname, var, grp in [
        ("codes_residential.js", "HVAC_CODES_RESIDENTIAL", "residential"),
        ("codes_industrial.js", "HVAC_CODES_INDUSTRIAL", "industrial"),
        ("codes_ac_blink.js", "AC_BLINK_CODES", "ac_blink"),
        ("codes_ac_extended.js", "AC_EXTENDED_CODES", "ac_extended"),
    ]:
        for it in load_var(fname, var):
            it.setdefault("deviceType", "ac")
            ac_items.append((grp, it))
    ac_cnt, ac_files = write_device_tree("may_lanh", ac_items, "ac", ["treo_tuong", "am_tran", "tu_dung", "vrv_vrf", "chiller"], by_brand=True)

    # 2. Máy giặt
    w_items = [("washer", it) for it in load_var("codes_washer.js", "WASHER_CODES")]
    w_cnt, w_files = write_device_tree("may_giat", w_items, "washer", ["cua_ngang", "cua_tren"], by_brand=True)

    # 3. Tủ lạnh
    f_items = [("fridge", it) for it in load_var("codes_fridge.js", "FRIDGE_CODES")]
    f_cnt, f_files = write_device_tree("tu_lanh", f_items, "fridge", ["inverter_sbs", "tu_thuong"], by_brand=True)

    # 4. Cảm biến
    tools_txt = open(os.path.join(WWW_DATA_DIR, "toolsData.js"), encoding="utf-8").read()
    ac_sensors = parse_js_var(tools_txt, "AC_SENSOR_SPECS")
    fr_sensors = parse_js_var(tools_txt, "FRIDGE_SENSOR_SPECS")
    ntc_table = parse_js_var(tools_txt, "HVAC_NTC_TABLE")

    def write_sensor_tree(sub_dir, sheet_name, cols, widths, specs):
        by_file = {"ma_loi_chung": []}
        for s in specs:
            model = str(s.get("model", "")).strip()
            fn = _file_slug(model) if model else "ma_loi_chung"
            by_file.setdefault(fn, []).append([s.get(c, "") for c in cols])
        for fn, rows in sorted(by_file.items()):
            write_xlsx(os.path.join(EXCEL_DIR, "cam_bien", sub_dir, f"{fn}.xlsx"), [{
                "name": sheet_name,
                "headers": cols,
                "rows": rows,
                "widths": widths,
            }])

    write_sensor_tree("may_lanh", "CamBien_DieuHoa", AC_SENSOR_COLUMNS, AC_SENSOR_WIDTHS, ac_sensors)
    write_sensor_tree("tu_lanh", "CamBien_TuLanh", FRIDGE_SENSOR_COLUMNS, FRIDGE_SENSOR_WIDTHS, fr_sensors)
    write_xlsx(os.path.join(EXCEL_DIR, "cam_bien", "bang_ntc", "ma_loi_chung.xlsx"), [{
        "name": "BangNTC",
        "headers": NTC_COLUMNS,
        "rows": [[r.get(c, "") for c in NTC_COLUMNS] for r in ntc_table],
        "widths": NTC_WIDTHS,
    }])

    # 5. Remote đa năng (remote/<hang_remote>/ma_remote.xlsx)
    remote_path = os.path.join(WWW_DATA_DIR, "remoteCodes.js")
    remote_models_cnt = 0
    remote_brands_cnt = 0
    if os.path.exists(remote_path):
        remote_txt = open(remote_path, encoding="utf-8").read()
        remote_models = parse_js_var(remote_txt, "HVAC_REMOTE_MODELS")
        remote_brands = parse_js_var(remote_txt, "HVAC_REMOTE_BRANDS")

        def _remote_brand_folder(rm):
            mid = str(rm.get("id", "")).strip()
            if "_" in mid:
                return _file_slug(mid.split("_", 1)[0])
            name = str(rm.get("name", "")).strip()
            first_tok = re.split(r"[\s/\-(]+", name)[0] if name else mid
            return _file_slug(first_tok or mid or "remote")

        models_by_folder = {}
        for rm in remote_models:
            folder = _remote_brand_folder(rm)
            models_by_folder.setdefault(folder, []).append(rm)

        for folder, folder_models in models_by_folder.items():
            for rm in folder_models:
                mid = rm.get("id", "")
                fname = "ma_remote.xlsx" if len(folder_models) == 1 else f"{_file_slug(mid)}.xlsx"
                info_rows = [[
                    mid,
                    rm.get("name", ""),
                    rm.get("shortName", ""),
                    rm.get("digits", ""),
                    rm.get("modelsIncluded", ""),
                    "\n".join(rm.get("manualGuide") or []),
                    "\n".join(rm.get("autoSearchGuide") or []),
                ]]
                code_rows = []
                for rb in remote_brands:
                    matched_codes = [c for c in (rb.get("codes") or []) if c.get("modelId") == mid]
                    for c in matched_codes:
                        code_rows.append([
                            rb.get("brand", ""),
                            c.get("code", ""),
                            rb.get("aliases", ""),
                            "TRUE" if rb.get("popular") else "FALSE",
                            rb.get("tip", ""),
                        ])
                write_xlsx(os.path.join(EXCEL_DIR, "remote", folder, fname), [
                    {
                        "name": "ThongTin_Remote",
                        "headers": REMOTE_MODEL_COLUMNS,
                        "rows": info_rows,
                        "widths": REMOTE_MODEL_WIDTHS,
                    },
                    {
                        "name": "BangMa",
                        "headers": REMOTE_CODE_COLUMNS,
                        "rows": code_rows,
                        "widths": REMOTE_CODE_WIDTHS,
                    },
                ])
        remote_models_cnt = len(remote_models)
        remote_brands_cnt = len(remote_brands)

    # 6. Mẹo hay + Môi chất lạnh
    tip_cat_cnt, tip_cnt = export_tips()
    gas_cnt, pt_cnt = export_refrigerants()

    print(
        f"EXPORT_TREE_OK: may_lanh={ac_cnt} ({ac_files} files), "
        f"may_giat={w_cnt} ({w_files} files), tu_lanh={f_cnt} ({f_files} files), "
        f"cam_bien=(AC:{len(ac_sensors)}, Fridge:{len(fr_sensors)}, NTC:{len(ntc_table)}), "
        f"remote=(models:{remote_models_cnt}, brands:{remote_brands_cnt}), "
        f"meo_hay=(danh_muc:{tip_cat_cnt}, meo:{tip_cnt}), "
        f"moi_chat=(gas:{gas_cnt}, dong_pt:{pt_cnt})"
    )


# ==================== BUILD TREE EXCEL -> JS ====================
def _default_group(device_type, system_type, is_blink):
    if device_type == "washer":
        return "washer"
    if device_type == "fridge":
        return "fridge"
    if is_blink:
        return "ac_blink"
    if system_type in ("vrv", "chiller"):
        return "industrial"
    return "ac_extended"


def _parse_error_file(xlsx_path, device_type, mtype_meta, model_from_file, used_ids, brand_from_folder=""):
    sheets = read_xlsx(xlsx_path)
    items = []
    for rows in sheets.values():
        for idx, r in enumerate(rows, start=1):
            code = str(r.get("code", "")).strip()
            if not code:
                continue
            brand = str(r.get("brand", "")).strip() or brand_from_folder or "other"
            dev = str(r.get("deviceType", "")).strip() or device_type
            mtype = str(r.get("machineType", "")).strip() or mtype_meta["folder"]
            if mtype == "am_tram":
                mtype = "am_tran"
            sys_type = str(r.get("systemType", "")).strip() or mtype_meta["systemType"]
            model = str(r.get("model", "")).strip() or model_from_file

            raw_id = str(r.get("id", "")).strip()
            if not raw_id:
                raw_id = f"{_slug(brand)}-{dev}-{_slug(mtype)}-{_slug(code)}-{idx}"
            item_id = raw_id
            suffix = 2
            while item_id in used_ids:
                item_id = f"{raw_id}-{suffix}"
                suffix += 1
            used_ids.add(item_id)

            blink_pat = str(r.get("blinkPattern", "")).strip()
            is_blink = _to_bool(r.get("isBlink")) or bool(blink_pat)
            obj = {
                "id": item_id,
                "brand": brand,
                "deviceType": dev,
                "systemType": sys_type,
                "machineType": mtype,
            }
            if model:
                obj["model"] = model
            obj["code"] = code
            if is_blink:
                obj["isBlink"] = True
            if blink_pat:
                obj["blinkPattern"] = blink_pat
            obj["title"] = str(r.get("title", "")).strip()
            obj["severity"] = str(r.get("severity", "")).strip() or "warning"
            obj["component"] = str(r.get("component", "")).strip()
            obj["symptoms"] = _split_lines(r.get("symptoms"))
            obj["causes"] = _split_lines(r.get("causes"))
            obj["checkSteps"] = _split_lines(r.get("checkSteps"))
            obj["solutions"] = _split_lines(r.get("solutions"))

            grp = str(r.get("group", "")).strip() or _default_group(dev, sys_type, is_blink)
            items.append((grp, obj))
    return items


def _write_code_js(fname, var_name, header_comment, items):
    path = os.path.join(WWW_DATA_DIR, fname)
    lines = [
        "/**",
        f" * {header_comment}",
        " * Tự động sinh từ cây thư mục data_excel/ bởi scripts/excel_sync.py",
        " */",
        f"window.{var_name} = [",
    ]
    for i, obj in enumerate(items):
        comma = "," if i < len(items) - 1 else ""
        lines.append("  " + json.dumps(obj, ensure_ascii=False) + comma)
    lines.append("];\n")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def _scan_device_tree(device_folder, default_device, used_ids, taxonomy_machines, taxonomy_models):
    dev_dir = os.path.join(EXCEL_DIR, device_folder)
    collected = []
    if not os.path.isdir(dev_dir):
        return collected

    machine_targets = []
    top_dirs = sorted(
        d for d in os.listdir(dev_dir)
        if os.path.isdir(os.path.join(dev_dir, d)) and not d.startswith(".")
    )
    for d in top_dirs:
        d_path = os.path.join(dev_dir, d)
        child_dirs = sorted(
            c for c in os.listdir(d_path)
            if os.path.isdir(os.path.join(d_path, c)) and not c.startswith(".")
        )
        if d not in MACHINE_TYPE_CATALOG and child_dirs:
            brand_slug = _slug(d)
            for mt in child_dirs:
                machine_targets.append((brand_slug, mt, os.path.join(d_path, mt)))
        else:
            machine_targets.append(("", d, d_path))

    # Sắp xếp theo thứ tự ưu tiên loại máy trong catalog, sau đó theo hãng
    machine_targets.sort(
        key=lambda item: (_resolve_machine_meta(default_device, item[1])["order"], item[1], item[0])
    )

    for brand_from_folder, sub, sub_path in machine_targets:
        meta = _resolve_machine_meta(default_device, sub)
        m_key = meta["folder"]
        if m_key not in taxonomy_machines:
            taxonomy_machines[m_key] = {
                "id": m_key,
                "device": meta["device"],
                "systemType": meta["systemType"],
                "label": meta["label"],
                "color": meta["color"],
                "order": meta["order"],
                "count": 0,
            }

        def emit(parsed, file_label, count_models=True):
            for grp, obj in parsed:
                collected.append((grp, obj))
                taxonomy_machines[m_key]["count"] += 1
                model_name = obj.get("model", "")
                if model_name and count_models:
                    mk = (obj["deviceType"], obj["systemType"], m_key, model_name)
                    if mk not in taxonomy_models:
                        taxonomy_models[mk] = {
                            "model": model_name,
                            "file": file_label,
                            "device": obj["deviceType"],
                            "systemType": obj["systemType"],
                            "machineType": m_key,
                            "brands": set(),
                            "count": 0,
                        }
                    taxonomy_models[mk]["brands"].add(obj["brand"])
                    taxonomy_models[mk]["count"] += 1

        def obj_sig(obj):
            return json.dumps(
                {k: v for k, v in obj.items() if k not in ("id", "model")},
                ensure_ascii=False, sort_keys=True,
            )

        # Cấu trúc mới: <kieu_may>/<model>/bang_ma.xlsx (bảng đầy đủ từng model,
        # <chung> là bảng chung). Khử trùng khi sinh JS: chung sinh một lần,
        # model chỉ sinh dòng khác chung; taxonomy count = độ dài bảng đầy đủ.
        model_dirs = sorted(
            d for d in os.listdir(sub_path)
            if os.path.isdir(os.path.join(sub_path, d)) and not d.startswith(".")
            and os.path.isfile(os.path.join(sub_path, d, "bang_ma.xlsx"))
        ) if os.path.isdir(sub_path) else []
        if model_dirs:
            model_dirs.sort(key=lambda d: (d != "chung", d.lower()))
            common_sigs = set()
            for md in model_dirs:
                xlsx_path = os.path.join(sub_path, md, "bang_ma.xlsx")
                parsed = _parse_error_file(
                    xlsx_path, default_device, meta, "", used_ids,
                    brand_from_folder=brand_from_folder,
                )
                if md == "chung":
                    for grp, obj in parsed:
                        obj.pop("model", None)
                        common_sigs.add(obj_sig(obj))
                    emit(parsed, md)
                else:
                    # Đếm taxonomy theo bảng đầy đủ trước khi khử trùng.
                    full_counts = {}
                    for grp, obj in parsed:
                        mn = obj.get("model", "")
                        if mn:
                            full_counts[mn] = full_counts.get(mn, 0) + 1
                    delta = [(g, o) for g, o in parsed if obj_sig(o) not in common_sigs]
                    emit(delta, md, count_models=False)
                    for mn, cnt in full_counts.items():
                        sample = next(o for _, o in parsed if o.get("model") == mn)
                        mk = (sample["deviceType"], sample["systemType"], m_key, mn)
                        if mk not in taxonomy_models:
                            taxonomy_models[mk] = {
                                "model": mn, "file": md,
                                "device": sample["deviceType"],
                                "systemType": sample["systemType"],
                                "machineType": m_key, "brands": set(), "count": 0,
                            }
                        taxonomy_models[mk]["brands"].add(sample["brand"])
                        taxonomy_models[mk]["count"] += cnt
            continue

        # Cấu trúc cũ: file xlsx nằm trực tiếp trong thư mục kiểu máy.
        for xlsx_path in _sorted_xlsx_files(sub_path):
            stem = os.path.splitext(os.path.basename(xlsx_path))[0]
            model_from_file = _infer_model_from_filename(stem)
            parsed = _parse_error_file(
                xlsx_path, default_device, meta, model_from_file, used_ids,
                brand_from_folder=brand_from_folder,
            )
            emit(parsed, stem)
    return collected


def _read_sensor_folder(folder_path, cols, required_key):
    items = []
    for xlsx_path in _sorted_xlsx_files(folder_path):
        stem = os.path.splitext(os.path.basename(xlsx_path))[0]
        default_model = _infer_model_from_filename(stem)
        sheets = read_xlsx(xlsx_path)
        for rows in sheets.values():
            for r in rows:
                if not str(r.get(required_key, "")).strip():
                    continue
                obj = {c: str(r.get(c, "")).strip() for c in cols if c != "model"}
                model = str(r.get("model", "")).strip() or default_model
                if model:
                    obj["model"] = model
                items.append(obj)
    return items


def build_all():
    # Đọc + kiểm tra mẹo hay / môi chất trước khi ghi bất kỳ file JS nào,
    # để lỗi dữ liệu Excel không để lại JS sinh dở dang.
    # Chưa có file Excel tương ứng thì bỏ qua phần đó, giữ nguyên JS hiện tại.
    tips_data = load_tips_excel()
    refrigerants = load_refrigerants_excel()

    used_ids = set()
    taxonomy_machines = {}
    taxonomy_models = {}

    # 1. Máy lạnh
    ac_parsed = _scan_device_tree("may_lanh", "ac", used_ids, taxonomy_machines, taxonomy_models)
    buckets = {"residential": [], "industrial": [], "ac_blink": [], "ac_extended": []}
    for grp, obj in ac_parsed:
        target = grp if grp in buckets else "ac_extended"
        buckets[target].append(obj)

    _write_code_js("codes_residential.js", "HVAC_CODES_RESIDENTIAL", "Mã lỗi Điều hoà Dân dụng", buckets["residential"])
    _write_code_js("codes_industrial.js", "HVAC_CODES_INDUSTRIAL", "Mã lỗi Điều hoà Công nghiệp / VRV / Chiller", buckets["industrial"])
    _write_code_js("codes_ac_blink.js", "AC_BLINK_CODES", "Mã lỗi Đèn nháy Board / Mặt lạnh Điều hoà", buckets["ac_blink"])
    _write_code_js("codes_ac_extended.js", "AC_EXTENDED_CODES", "Mã lỗi Điều hoà mở rộng đa hãng", buckets["ac_extended"])

    # 2. Máy giặt
    w_parsed = _scan_device_tree("may_giat", "washer", used_ids, taxonomy_machines, taxonomy_models)
    washer_items = [obj for _, obj in w_parsed]
    _write_code_js("codes_washer.js", "WASHER_CODES", "Mã lỗi Máy giặt đa hãng", washer_items)

    # 3. Tủ lạnh
    f_parsed = _scan_device_tree("tu_lanh", "fridge", used_ids, taxonomy_machines, taxonomy_models)
    fridge_items = [obj for _, obj in f_parsed]
    _write_code_js("codes_fridge.js", "FRIDGE_CODES", "Mã lỗi Tủ lạnh đa hãng", fridge_items)

    # 4. Cảm biến (cam_bien/may_lanh/, cam_bien/tu_lanh/, cam_bien/bang_ntc/)
    cb_dir = os.path.join(EXCEL_DIR, "cam_bien")
    ac_sensors = _read_sensor_folder(os.path.join(cb_dir, "may_lanh"), AC_SENSOR_COLUMNS, "brand")
    fr_sensors = _read_sensor_folder(os.path.join(cb_dir, "tu_lanh"), FRIDGE_SENSOR_COLUMNS, "brand")
    ntc_rows = []
    for ntc_path in _sorted_xlsx_files(os.path.join(cb_dir, "bang_ntc")):
        for rows in read_xlsx(ntc_path).values():
            for r in rows:
                if not str(r.get("temp", "")).strip():
                    continue
                ntc_rows.append({c: _num_or_float(r.get(c, 0)) for c in NTC_COLUMNS})

    tools_path = os.path.join(WWW_DATA_DIR, "toolsData.js")
    tools_txt = open(tools_path, encoding="utf-8").read()

    def replace_var_block(text, var_name, data_list):
        formatted = ",\n  ".join(json.dumps(x, ensure_ascii=False) for x in data_list)
        replacement = f"window.{var_name} = [\n  {formatted}\n];"
        pattern = rf"window\.{re.escape(var_name)}\s*=\s*\[[\s\S]*?\];"
        if not re.search(pattern, text):
            raise ValueError(f"Không tìm thấy mảng window.{var_name} trong toolsData.js")
        return re.sub(pattern, lambda _: replacement, text, count=1)

    tools_txt = replace_var_block(tools_txt, "HVAC_NTC_TABLE", ntc_rows)
    tools_txt = replace_var_block(tools_txt, "AC_SENSOR_SPECS", ac_sensors)
    tools_txt = replace_var_block(tools_txt, "FRIDGE_SENSOR_SPECS", fr_sensors)
    if refrigerants is not None:
        tools_txt = replace_refrigerants_block(tools_txt, refrigerants)
    with open(tools_path, "w", encoding="utf-8") as f:
        f.write(tools_txt)

    # 5. Sinh taxonomy.js cho UI lọc loại máy & model
    machines_list = sorted(taxonomy_machines.values(), key=lambda x: (x["order"], x["id"]))
    models_list = []
    for m in sorted(taxonomy_models.values(), key=lambda x: (x["device"], x["machineType"], x["model"].lower())):
        models_list.append({
            "model": m["model"],
            "file": m["file"],
            "device": m["device"],
            "systemType": m["systemType"],
            "machineType": m["machineType"],
            "brands": sorted(m["brands"]),
            "count": m["count"],
        })

    taxonomy_payload = {"machineTypes": machines_list, "models": models_list}
    taxonomy_path = os.path.join(WWW_DATA_DIR, "taxonomy.js")
    with open(taxonomy_path, "w", encoding="utf-8") as f:
        f.write(
            "/**\n"
            " * Danh mục Loại máy & Model tự động sinh từ cây thư mục data_excel/\n"
            " */\n"
            f"window.HVAC_TAXONOMY = {json.dumps(taxonomy_payload, ensure_ascii=False, indent=2)};\n"
        )

    # 6. Sinh remoteCodes.js từ data_excel/remote/<hang_remote>/*.xlsx (nếu có)
    remote_dir = os.path.join(EXCEL_DIR, "remote")
    remote_models = []
    remote_brands = []
    if os.path.isdir(remote_dir):
        remote_files = []
        for fp in _sorted_xlsx_files(remote_dir):
            stem = os.path.splitext(os.path.basename(fp))[0]
            remote_files.append((stem, fp))
        for d in sorted(os.listdir(remote_dir)):
            dp = os.path.join(remote_dir, d)
            if os.path.isdir(dp) and not d.startswith("."):
                for fp in _sorted_xlsx_files(dp):
                    remote_files.append((d, fp))

        remote_models_map = {}
        brand_map = {}

        for folder_name, fp in remote_files:
            sheets = read_xlsx(fp)
            info_sheets = []
            code_sheets = []
            for sh_name, rows in sheets.items():
                if not rows:
                    continue
                sample_keys = set(rows[0].keys())
                is_info = (
                    sh_name.lower().startswith(("thongtin", "dong_remote"))
                    or ("name" in sample_keys and bool(sample_keys & {"manualGuide", "autoSearchGuide", "digits", "modelsIncluded"}))
                )
                is_code = (
                    sh_name.lower().startswith(("bangma", "ma_remote"))
                    or ("code" in sample_keys and "brand" in sample_keys)
                )
                if is_info:
                    info_sheets.append(rows)
                elif is_code:
                    code_sheets.append(rows)

            file_models = []
            for rows in info_sheets:
                for r in rows:
                    mid = str(r.get("id", "")).strip() or _file_slug(folder_name)
                    name = str(r.get("name", "")).strip() or _pretty_label(folder_name)
                    if not mid or not name:
                        continue
                    model_obj = {
                        "id": mid,
                        "name": name,
                        "shortName": str(r.get("shortName", "")).strip() or name,
                        "digits": str(r.get("digits", "")).strip(),
                        "modelsIncluded": str(r.get("modelsIncluded", "")).strip(),
                        "manualGuide": _split_lines(r.get("manualGuide")),
                        "autoSearchGuide": _split_lines(r.get("autoSearchGuide")),
                    }
                    file_models.append(model_obj)
                    remote_models_map[mid] = model_obj

            if not file_models and code_sheets:
                stem = os.path.splitext(os.path.basename(fp))[0]
                fallback_slug = _file_slug(folder_name if stem == "ma_remote" else stem)
                fallback_name = _pretty_label(folder_name if stem == "ma_remote" else stem)
                fallback_model = {
                    "id": fallback_slug,
                    "name": fallback_name,
                    "shortName": fallback_name,
                    "digits": "",
                    "modelsIncluded": "",
                    "manualGuide": [],
                    "autoSearchGuide": [],
                }
                file_models.append(fallback_model)
                remote_models_map.setdefault(fallback_slug, fallback_model)

            default_model = file_models[0] if file_models else None

            for rows in code_sheets:
                for r in rows:
                    code_val = str(r.get("code", "")).strip()
                    if not code_val:
                        continue
                    bname = str(r.get("brand", "")).strip() or "Khác"
                    if bname not in brand_map:
                        brand_map[bname] = {
                            "brand": bname,
                            "aliases": str(r.get("aliases", "")).strip(),
                            "popular": _to_bool(r.get("popular")),
                            "codes": [],
                            "tip": str(r.get("tip", "")).strip(),
                        }
                    entry = brand_map[bname]
                    if not entry["aliases"] and str(r.get("aliases", "")).strip():
                        entry["aliases"] = str(r.get("aliases", "")).strip()
                    if not entry["popular"] and _to_bool(r.get("popular")):
                        entry["popular"] = True
                    if not entry["tip"] and str(r.get("tip", "")).strip():
                        entry["tip"] = str(r.get("tip", "")).strip()

                    mid = str(r.get("modelId", "")).strip() or (default_model["id"] if default_model else _file_slug(folder_name))
                    m_meta = remote_models_map.get(mid) or default_model
                    label = str(r.get("label", "")).strip() or (m_meta["name"] if m_meta else mid)
                    if not any(c["modelId"] == mid and c["code"] == code_val for c in entry["codes"]):
                        entry["codes"].append({
                            "modelId": mid,
                            "label": label,
                            "code": code_val,
                        })

        remote_models = sorted(
            remote_models_map.values(),
            key=lambda m: (REMOTE_MODEL_ORDER.get(m["id"], 99), m["id"].lower()),
        )
        model_order_idx = {m["id"]: idx for idx, m in enumerate(remote_models)}
        for entry in brand_map.values():
            entry["codes"].sort(key=lambda c: (model_order_idx.get(c["modelId"], 999), c["label"].lower()))

        popular_order = {
            "daikin": 1, "panasonic": 2, "mitsubishi electric": 3, "mitsubishi heavy": 4,
            "lg": 5, "samsung": 6, "toshiba": 7, "gree": 8, "midea": 9,
            "casper": 10, "aqua / sanyo": 11,
        }
        remote_brands = sorted(
            brand_map.values(),
            key=lambda b: (
                0 if b["popular"] else 1,
                popular_order.get(b["brand"].lower(), 99),
                b["brand"].lower(),
            ),
        )

        if remote_models or remote_brands:
            remote_js_path = os.path.join(WWW_DATA_DIR, "remoteCodes.js")
            with open(remote_js_path, "w", encoding="utf-8") as f:
                f.write(
                    "/**\n"
                    " * Dữ liệu mã remote điều hòa đa năng (Universal AC Remote Codes)\n"
                    " * Tự động sinh từ cây thư mục data_excel/remote/ bởi scripts/excel_sync.py\n"
                    " */\n"
                    f"window.HVAC_REMOTE_MODELS = {json.dumps(remote_models, ensure_ascii=False, indent=2)};\n\n"
                    f"window.HVAC_REMOTE_BRANDS = {json.dumps(remote_brands, ensure_ascii=False, indent=2)};\n"
                )

    # 7. Sinh tipsData.js từ cây data_excel/meo_hay/ (nếu có)
    if tips_data is not None:
        write_tips_js(tips_data[0], tips_data[1])

    total = sum(len(v) for v in buckets.values()) + len(washer_items) + len(fridge_items)
    tips_msg = (
        f"danh_muc:{len(tips_data[0])}, meo:{len(tips_data[1])}"
        if tips_data is not None else "bo_qua_chua_co_excel"
    )
    gas_msg = (
        f"gas:{len(refrigerants)}, dong_pt:{sum(len(g['pt']) for g in refrigerants.values())}"
        if refrigerants is not None else "bo_qua_chua_co_excel"
    )
    print(
        f"BUILD_FROM_EXCEL_TREE_OK: total_codes={total} "
        f"(ac_res={len(buckets['residential'])}, ac_ind={len(buckets['industrial'])}, "
        f"ac_blink={len(buckets['ac_blink'])}, ac_ext={len(buckets['ac_extended'])}, "
        f"washer={len(washer_items)}, fridge={len(fridge_items)}), "
        f"machine_types={len(machines_list)}, models={len(models_list)}, "
        f"sensors=(AC:{len(ac_sensors)}, Fridge:{len(fr_sensors)}, NTC:{len(ntc_rows)}), "
        f"remote=(models:{len(remote_models)}, brands:{len(remote_brands)}), "
        f"meo_hay=({tips_msg}), moi_chat=({gas_msg})"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Đồng bộ dữ liệu cây thư mục Excel <-> JS cho Sổ Tay HVAC")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--export", action="store_true", help="Xuất dữ liệu JS hiện tại ra cây thư mục Excel")
    group.add_argument("--build", action="store_true", help="Quét cây thư mục Excel để sinh lại các file JS")
    args = parser.parse_args()
    try:
        if args.export:
            export_all()
        else:
            build_all()
    except ValueError as exc:
        raise SystemExit(f"LỖI DỮ LIỆU: {exc}")
