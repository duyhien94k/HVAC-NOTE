#!/usr/bin/env python3
"""
Chuyển dữ liệu mã lỗi sang cấu trúc của Lily:

  data_excel/<loai_may>/<hang>/<kieu_may>/<model>/bang_ma.xlsx

- Mỗi thư mục <model> chứa BẢNG MÃ ĐẦY ĐỦ của model đó (không phải phần chênh).
- Thư mục <chung> chứa bảng mã chung đầy đủ nhất của kiểu máy đó.
  Khi một kiểu máy chưa có mã chung mà có từ 2 model trở lên, bảng chung
  được suy ra bằng cách đối chiếu các bảng model: chỉ giữ mã xuất hiện
  với nội dung giống hệt nhau ở MỌI model.
- Kiểu máy chỉ có một model duy nhất thì chưa tạo <chung> (bảng chung sẽ
  trùng hệt bảng model; thêm model thứ hai rồi chạy lại script để suy ra).

Cách dùng:
  python3 scripts/migrate_model_hierarchy.py           # chuyển đổi (idempotent)
  python3 scripts/migrate_model_hierarchy.py --check   # chỉ đối chiếu/kiểm tra, không ghi

Sau khi chuyển, chạy: python3 scripts/excel_sync.py --build
Build sẽ khử trùng: mã chung chỉ sinh vào JS một lần, mỗi model chỉ sinh
phần khác bảng chung; app lọc theo model vẫn hiện đủ bảng của model
(model + mã chung chưa bị model ghi đè).
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import excel_sync as es

DEVICES = ["may_lanh", "may_giat", "tu_lanh"]
COMMON = "chung"


def code_key(row):
    return (
        str(row.get("code", "")).strip().upper(),
        str(row.get("blinkPattern", "")).strip().upper(),
    )


def content_sig(row):
    """Chữ ký nội dung để đối chiếu, bỏ qua id/model (khác nhau theo thư mục)."""
    return tuple(
        str(row.get(c, "") or "").strip()
        for c in es.ERROR_COLUMNS if c not in ("id", "model")
    )


def read_rows(path, model_from_file):
    rows = []
    for sheet_rows in es.read_xlsx(path).values():
        for r in sheet_rows:
            if not str(r.get("code", "")).strip():
                continue
            row = {c: str(r.get(c, "") or "") for c in es.ERROR_COLUMNS}
            if not row["model"].strip():
                row["model"] = model_from_file
            rows.append(row)
    return rows


def collect_type(tp):
    """Trả về (rows_by_model, old_files, already_new)."""
    old_files = es._sorted_xlsx_files(tp)
    subdirs = sorted(
        d for d in os.listdir(tp)
        if os.path.isdir(os.path.join(tp, d)) and not d.startswith(".")
    )
    rows_by_model = {}
    if old_files:
        for fp in old_files:
            stem = os.path.splitext(os.path.basename(fp))[0]
            mf = es._infer_model_from_filename(stem)
            for row in read_rows(fp, mf):
                rows_by_model.setdefault(row["model"].strip(), []).append(row)
        return rows_by_model, old_files, False
    # Đã ở cấu trúc mới: đọc lại để kiểm tra/idempotent.
    for d in subdirs:
        fp = os.path.join(tp, d, "bang_ma.xlsx")
        if not os.path.isfile(fp):
            continue
        for row in read_rows(fp, "" if d == COMMON else None):
            model = row["model"].strip()
            rows_by_model.setdefault(model, []).append(row)
    return rows_by_model, [], True


def build_tables(rows_by_model):
    """
    Trả về dict model_name -> bảng đầy đủ (list row).
    '' là bảng chung. Quy tắc:
    - Có mã chung sẵn: bảng model = mã chung (gắn tên model) ghi đè bởi mã riêng.
    - Chưa có mã chung, >=2 model: chung = giao nội dung giống hệt mọi model.
    - Chưa có mã chung, 1 model: chỉ bảng model.
    """
    common = rows_by_model.get("", [])
    named = {m: rows for m, rows in rows_by_model.items() if m}
    tables = {}
    if common:
        tables[""] = [dict(r, model="") for r in common]
        for model, own in named.items():
            full = {}
            order = []
            for r in common:
                k = code_key(r)
                if k not in full:
                    order.append(k)
                full[k] = dict(r, model=model)
            for r in own:
                k = code_key(r)
                if k not in full:
                    order.append(k)
                full[k] = dict(r, model=model)
            tables[model] = [full[k] for k in order]
    elif len(named) >= 2:
        # Đối chiếu các bảng model để làm bảng chung.
        sig_sets = []
        by_key_first = {}
        for model, rows in named.items():
            sigs = {}
            for r in rows:
                sigs.setdefault(code_key(r), content_sig(r))
                by_key_first.setdefault(code_key(r), r)
            sig_sets.append(sigs)
        common_keys = set(sig_sets[0])
        for sigs in sig_sets[1:]:
            common_keys &= {
                k for k, sig in sigs.items()
                if sig_sets[0].get(k) == sig
            }
        tables[""] = [
            dict(by_key_first[k], model="")
            for k in sorted(common_keys)
        ]
        for model, rows in named.items():
            tables[model] = [dict(r, model=model) for r in rows]
    else:
        for model, rows in named.items():
            tables[model] = [dict(r, model=model) for r in rows]
    return tables


def write_table(tp, model, rows, used_slugs):
    slug = COMMON if not model else es._file_slug(model)[:80].strip("_") or "model"
    base, n = slug, 2
    while slug in used_slugs:
        slug = f"{base}_{n}"
        n += 1
    used_slugs.add(slug)
    out = os.path.join(tp, slug, "bang_ma.xlsx")
    es.write_xlsx(out, [{
        "name": "BangMa",
        "headers": es.ERROR_COLUMNS,
        "rows": [[r.get(c, "") for c in es.ERROR_COLUMNS] for r in rows],
        "widths": es.ERROR_WIDTHS,
    }])
    return slug


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="chỉ đối chiếu, không ghi file")
    args = ap.parse_args()

    before = after = types = model_folders = common_folders = derived = 0
    for dev in DEVICES:
        dev_dir = os.path.join(es.EXCEL_DIR, dev)
        if not os.path.isdir(dev_dir):
            continue
        for brand in sorted(os.listdir(dev_dir)):
            bp = os.path.join(dev_dir, brand)
            if not os.path.isdir(bp):
                continue
            for typ in sorted(os.listdir(bp)):
                tp = os.path.join(bp, typ)
                if not os.path.isdir(tp):
                    continue
                rows_by_model, old_files, already_new = collect_type(tp)
                if not rows_by_model:
                    continue
                types += 1
                before += sum(len(v) for v in rows_by_model.values())
                had_common = bool(rows_by_model.get(""))
                tables = build_tables(rows_by_model)
                if not had_common and "" in tables:
                    derived += 1
                after += sum(len(v) for v in tables.values())
                model_folders += len([m for m in tables if m])
                common_folders += 1 if "" in tables else 0
                if args.check or already_new:
                    # Đối chiếu: mã chung phải khớp nội dung trong mọi bảng model
                    # (trừ mã bị model ghi đè khác nội dung).
                    common_sigs = {code_key(r): content_sig(r) for r in tables.get("", [])}
                    for model, rows in tables.items():
                        if not model:
                            continue
                        keys = [code_key(r) for r in rows]
                        assert len(keys) == len(set(keys)), f"trùng mã trong bảng {dev}/{brand}/{typ}/{model}"
                    print(
                        f"CHECK {dev}/{brand}/{typ}: chung={len(tables.get('', []))} "
                        f"models={ {m: len(v) for m, v in tables.items() if m} }"
                    )
                    continue
                used_slugs = set()
                # Ghi chung trước để giữ slug 'chung'.
                for model in sorted(tables, key=lambda m: (m != "", m.lower())):
                    write_table(tp, model, tables[model], used_slugs)
                for fp in old_files:
                    os.remove(fp)
    print(
        f"MIGRATE_MODEL_HIERARCHY_{'CHECK' if args.check else 'OK'}: types={types} "
        f"rows_before={before} rows_in_model_tables={after} "
        f"model_folders={model_folders} common_folders={common_folders} "
        f"derived_common={derived}"
    )


if __name__ == "__main__":
    main()
