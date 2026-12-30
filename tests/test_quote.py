"""Unit tests for the quote/materials feature (www/quote.js) via Node."""
import json
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUOTE_JS = ROOT / "app/src/main/assets/www/quote.js"

NODE_SCRIPT = """
const fs = require('fs');
const Q = require(process.argv[1]);
const q = {
  store: { name: 'Điện Lạnh ABC', phone: '0909 000 111', address: '1 Lê Lợi, Quận 1' },
  customer: { name: 'Anh Tuấn', phone: '0912 345 678', address: 'Thủ Đức' },
  date: '2026-12-21',
  items: [
    { name: 'Ống đồng', unit: 'm', qty: 3, price: 250000 },
    { name: 'Công lắp đặt', unit: 'lần', qty: 1, price: '500.000' },
    { name: 'Gas bổ sung', unit: 'kg', qty: 0.5, price: 0 }
  ],
  discount: 100000,
  warrantyMonths: 12,
  warrantyNote: 'phần thi công',
  note: 'Giá chưa gồm VAT'
};
const out = {
  totals: Q.calcTotals(q.items, q.discount),
  warranty12: Q.warrantyText(12, 'phần thi công'),
  warranty0: Q.warrantyText(0, ''),
  filename: Q.quoteFilename(q, 'xlsx'),
  presetPricesBlank: Q.PRESET_ITEMS.every(it => !('price' in it))
};
fs.writeFileSync(process.argv[2], Q.buildXlsx(q));
const pdf = Q.buildPdfFromJpegs([
  { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 1240, h: 1754 },
  { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 1240, h: 1754 }
]);
fs.writeFileSync(process.argv[3], pdf);
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(shutil.which("node"), "node not available")
class QuoteTest(unittest.TestCase):
    def run_node(self):
        tmp = tempfile.mkdtemp()
        xlsx = Path(tmp) / "bao-gia.xlsx"
        pdf = Path(tmp) / "bao-gia.pdf"
        result = subprocess.run(
            ["node", "-e", NODE_SCRIPT, str(QUOTE_JS), str(xlsx), str(pdf)],
            capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout), xlsx, pdf

    def test_totals_warranty_filename(self):
        out, _, _ = self.run_node()
        self.assertEqual(out["totals"]["subtotal"], 1250000)
        self.assertEqual(out["totals"]["total"], 1150000)
        self.assertEqual(out["warranty12"], "Bảo hành: 12 tháng — phần thi công")
        self.assertEqual(out["warranty0"], "Không bảo hành")
        self.assertEqual(out["filename"], "BaoGia-dien-lanh-abc-anh-tuan-2026-12-21.xlsx")
        self.assertTrue(out["presetPricesBlank"], "preset items must not hardcode prices")

    def test_xlsx_is_valid_and_contains_quote(self):
        _, xlsx, _ = self.run_node()
        with zipfile.ZipFile(xlsx) as zf:
            self.assertIsNone(zf.testzip())
            names = zf.namelist()
            for part in ("[Content_Types].xml", "xl/workbook.xml",
                         "xl/worksheets/sheet1.xml", "xl/styles.xml"):
                self.assertIn(part, names)
            sheet = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
        for text in ("Điện Lạnh ABC", "Anh Tuấn", "Ống đồng",
                     "Bảo hành: 12 tháng", "1150000"):
            self.assertIn(text, sheet)

    def test_pdf_structure(self):
        _, _, pdf = self.run_node()
        data = pdf.read_bytes()
        self.assertTrue(data.startswith(b"%PDF-1.4"))
        self.assertIn(b"/Count 2", data)
        self.assertIn(b"/DCTDecode", data)
        self.assertTrue(data.rstrip().endswith(b"%%EOF"))


CUSTOMER_SCRIPT = """
const Q = require(process.argv[1]);
let list = [];
list = Q.upsertCustomer(list, { name: 'Anh Tuấn', phone: '0912 345 678', address: 'Thủ Đức', note: 'máy Daikin' }, 1000);
list = Q.upsertCustomer(list, { name: 'Chị Hương', phone: '+84 988 111 222', address: 'Quận 7' }, 2000);
// Trùng SĐT (khác định dạng) -> gộp, không tạo bản ghi mới, trường trống không xoá dữ liệu cũ
list = Q.upsertCustomer(list, { name: 'Anh Tuấn Nguyễn', phone: '0912345678', address: '' }, 3000);
// Không SĐT: trùng tên+địa chỉ (không dấu) -> gộp
list = Q.upsertCustomer(list, { name: 'Bác Ba', phone: '', address: 'Bình Thạnh' }, 4000);
list = Q.upsertCustomer(list, { name: 'bac ba', phone: '', address: 'binh thanh', note: 'nhà 2 tầng' }, 5000);
const derived = Q.deriveCustomersFromQuotes([
  { customer: { name: 'Anh Tuấn', phone: '0912345678', address: 'Thủ Đức' } },
  { customer: { name: 'Cô Năm', phone: '0903 000 999', address: 'Gò Vấp' } }
]);
const out = {
  count: list.length,
  tuan: list.find(c => Q.normalizePhone(c.phone) === '0912345678'),
  byNameNoAccent: Q.searchCustomers(list, 'tuan').map(c => c.name),
  byPhonePartial: Q.searchCustomers(list, '98811').map(c => c.name),
  bySingleDigit: Q.searchCustomers(list, '6').map(c => c.name),
  byAddress: Q.searchCustomers(list, 'quan 7').map(c => c.name),
  byNote: Q.searchCustomers(list, '2 tang').map(c => c.name),
  merged: Q.mergeCustomers(list, derived).length,
  derivedCount: derived.length,
  emptyKey: Q.customerKey({ name: '', phone: '', address: 'x' })
};
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(shutil.which("node"), "node not available")
class CustomerMemoryTest(unittest.TestCase):
    def test_customer_memory_matching_and_dedupe(self):
        result = subprocess.run(
            ["node", "-e", CUSTOMER_SCRIPT, str(QUOTE_JS)],
            capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        out = json.loads(result.stdout)
        self.assertEqual(out["count"], 3)
        self.assertEqual(out["tuan"]["name"], "Anh Tuấn Nguyễn")
        self.assertEqual(out["tuan"]["address"], "Thủ Đức")  # không bị ghi đè bởi chuỗi trống
        self.assertEqual(out["byNameNoAccent"], ["Anh Tuấn Nguyễn"])
        self.assertEqual(out["byPhonePartial"], ["Chị Hương"])
        self.assertIn("Anh Tuấn Nguyễn", out["bySingleDigit"])
        self.assertEqual(out["byAddress"], ["Chị Hương"])
        self.assertEqual(out["byNote"], ["bac ba"])
        self.assertEqual(out["derivedCount"], 2)
        self.assertEqual(out["merged"], 4)  # Tuấn trùng SĐT, chỉ thêm Cô Năm
        self.assertIsNone(out["emptyKey"])


CATALOG_SCRIPT = """
const Q = require(process.argv[1]);
const seed = Q.seedCatalog();
let cat = Q.rememberCatalogItems([], [
  { name: 'Máy lạnh Aqua', unit: 'bộ', price: 6500000 },
  { name: 'Ống đồng', unit: 'm', price: 250000 },
  { name: '', unit: '', price: 999 }
], 1000);
// Dùng lại (gõ không dấu) -> gộp, cập nhật giá, tăng số lần dùng, giữ tên có dấu
cat = Q.rememberCatalogItems(cat, [{ name: 'may lanh aqua', unit: 'bộ', price: 6800000 }], 2000);
const derived = Q.deriveCatalog(
  [{ items: [{ name: 'Tụ điện máy lạnh', unit: 'cái', price: 120000 }] }],
  { 'ong dong': { price: 240000, unit: 'm' } });
const out = {
  seedCount: seed.length,
  seedNoPrices: seed.every(x => x.price === 0),
  aqua: Q.searchCatalog([], 'aqua').map(x => x.name),
  aquaAnyOrder: Q.searchCatalog([], 'aqua may lanh').map(x => x.name),
  noAccent: Q.searchCatalog([], 'tu dien').map(x => x.name),
  napGas: Q.searchCatalog([], 'nap gas r32').map(x => x.name),
  catCount: cat.length,
  aquaRemembered: cat.find(x => Q.normalizeName(x.name) === 'may lanh aqua'),
  ranked: Q.searchCatalog(cat, 'aqua').map(x => x.name + '|' + x.price + '|' + x.seed),
  derivedTuDien: derived.find(x => x.name === 'Tụ điện máy lạnh'),
  derivedOngDong: derived.find(x => x.name === 'Ống đồng'),
  merged: Q.mergeCatalog(cat, [{ name: 'Máy lạnh Aqua', price: 7000000, useCount: 5 }])
    .find(x => Q.normalizeName(x.name) === 'may lanh aqua')
};
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(shutil.which("node"), "node not available")
class CatalogMemoryTest(unittest.TestCase):
    def test_catalog_search_and_remember(self):
        result = subprocess.run(
            ["node", "-e", CATALOG_SCRIPT, str(QUOTE_JS)],
            capture_output=True, text=True,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        out = json.loads(result.stdout)
        self.assertGreaterEqual(out["seedCount"], 80)
        self.assertLessEqual(out["seedCount"], 200)
        self.assertTrue(out["seedNoPrices"], "seed suggestions must not hardcode prices")
        self.assertEqual(out["aqua"],
                         ["Máy lạnh Aqua", "Tủ lạnh Aqua", "Máy giặt Aqua"])
        self.assertEqual(out["aquaAnyOrder"], ["Máy lạnh Aqua"])
        self.assertIn("Tụ điện máy lạnh", out["noAccent"])
        self.assertEqual(out["napGas"], ["Nạp gas R32"])
        self.assertEqual(out["catCount"], 2)  # dòng trống bị bỏ, trùng tên gộp lại
        self.assertEqual(out["aquaRemembered"]["name"], "Máy lạnh Aqua")
        self.assertEqual(out["aquaRemembered"]["price"], 6800000)
        self.assertEqual(out["aquaRemembered"]["useCount"], 2)
        # Vật tư đã nhớ (kèm giá) xếp trước gợi ý sẵn
        self.assertEqual(out["ranked"][0], "Máy lạnh Aqua|6800000|false")
        self.assertTrue(out["ranked"][1].endswith("|true"))
        self.assertEqual(out["derivedTuDien"]["price"], 120000)
        self.assertEqual(out["derivedOngDong"]["price"], 240000)
        self.assertEqual(out["merged"]["price"], 7000000)
        self.assertEqual(out["merged"]["useCount"], 5)


class QuoteItemRowUiTest(unittest.TestCase):
    """✕ xoá trắng dòng tại chỗ (không render lại gây nhảy trang),
    nút 🗑 gọn riêng gỡ hẳn dòng; thao tác nhỏ giữ vị trí cuộn."""

    def test_clear_and_remove_row_behavior(self):
        src = QUOTE_JS.read_text(encoding="utf-8")
        self.assertIn("qi-clear", src)
        self.assertIn("qi-remove", src)
        self.assertIn("hvacIcon('trash')", src)
        self.assertNotIn(">Xoá dòng</button>", src)
        self.assertNotIn("qi-del", src)
        # Xoá trắng + focus không cuộn trang, không tự xổ gợi ý
        self.assertIn("suppressAc", src)
        self.assertIn("focus({ preventScroll: true })", src)
        # Xoá hẳn dòng chỉ gỡ DOM row, không render lại toàn form
        self.assertIn("row.remove()", src)
        # Thao tác nhỏ render lại nhưng giữ vị trí cuộn
        self.assertIn("renderQuoteToolPreservingScroll", src)


class CustomerCardDirectionsTest(unittest.TestCase):
    """Danh bạ thẻ full-width + nút Tìm đường/Gọi; vật tư hàng lưới gọn."""

    def test_directions_url_builder(self):
        addr = ROOT / "app/src/main/assets/www/address-tools.js"
        script = """
const A = require(process.argv[1]);
console.log(JSON.stringify({
  text: A.directionsUrl('12 Trần Phú, Phường 3, TP. Bạc Liêu'),
  coords: A.directionsUrl('12 Trần Phú (9.294100,106.727800)'),
  empty: A.directionsUrl('   '),
}));
"""
        out = subprocess.run(["node", "-e", script, str(addr)],
                             capture_output=True, text=True, check=True)
        data = json.loads(out.stdout)
        self.assertTrue(data["text"].startswith(
            "https://www.google.com/maps/dir/?api=1&destination=12%20"))
        self.assertEqual(
            data["coords"],
            "https://www.google.com/maps/dir/?api=1&destination=9.294100%2C106.727800")
        self.assertEqual(data["empty"], "")

    def test_customer_card_layout_and_allowlist(self):
        src = QUOTE_JS.read_text(encoding="utf-8")
        for needle in ("cust-card", "cust-head", "cust-addr", "mg-cust-dir",
                       "hvacIcon('navigation')", "cust-actions-main", "cust-actions-sub",
                       "href=\"tel:", "openDirections", "qcat-actions"):
            self.assertIn(needle, src)
        css = (ROOT / "app/src/main/assets/www/styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".cust-actions-main { grid-template-columns: 1.4fr 1fr; }", css)
        self.assertIn(".cust-actions-sub { grid-template-columns: repeat(3, minmax(0, 1fr));", css)
        # Allowlist native google.com/maps/ bao phủ cả /maps/dir/
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(encoding="utf-8")
        self.assertIn('"www.google.com".equalsIgnoreCase(uri.getHost())', java)
        self.assertIn('path.startsWith("/maps/")', java)


class QuoteMaterialsSpacingTest(unittest.TestCase):
    """Thẻ Vật tư báo giá ngay ngắn: nhịp dọc đều, nhãn Giảm giá/Tổng cộng
    không dính hàng nút, ô và số tổng cùng chiều cao."""

    def test_spacing_rhythm(self):
        css = (ROOT / "app/src/main/assets/www/styles-tools.css").read_text(encoding="utf-8")
        for needle in (
            ".quote-hint { font-size: 12px; line-height: 1.45;",
            "margin: 0 0 12px; }",
            ".quote-btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }",
            ".quote-btn-row .btn { flex: 1 1 0; min-height: 44px;",
            "#qItems, #jItems { display: flex; flex-direction: column; gap: 10px; }",
            "padding: 10px; margin-bottom: 0;",
            ".quote-totals-row { margin-top: 14px; align-items: start; }",
            ".quote-totals-row > .form-group { margin-bottom: 0; }",
            ".quote-totals-row .form-control { min-height: 44px; }",
            "display: flex; align-items: center; min-height: 44px; padding: 0;",
            ".quote-subtotal { font-size: 12.5px; line-height: 1.45;",
            "margin-top: 10px; }",
            "#jAddItem { width: 100%; min-height: 44px; margin-top: 12px; }",
        ):
            self.assertIn(needle, css)
        src = QUOTE_JS.read_text(encoding="utf-8")
        self.assertIn('class="form-row-2 quote-totals-row"', src)
        self.assertIn('class="quote-hint"', src)
        self.assertNotIn('margin-bottom:8px;">Gõ vài ký tự', src)


if __name__ == "__main__":
    unittest.main()
