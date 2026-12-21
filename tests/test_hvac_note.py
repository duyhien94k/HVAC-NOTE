"""Unit tests for HVAC-NOTE build scripts and bundled data.

Standard library only. Run from the repo root:

    python3 -m unittest discover -s tests -v
"""
import collections
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"


def run_script(script: Path, *args: str, cwd: Path | None = None):
    return subprocess.run(
        [sys.executable, str(script), *args],
        cwd=str(cwd or ROOT),
        capture_output=True,
        text=True,
    )


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ResolveVersionTest(unittest.TestCase):
    def resolve(self, *args: str) -> dict:
        result = run_script(SCRIPTS / "resolve_version.py", *args)
        self.assertEqual(result.returncode, 0, result.stderr)
        values = {}
        for line in result.stdout.strip().splitlines():
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
        return values

    def test_version_format_and_code_follows_patch(self):
        values = self.resolve()
        self.assertIn("VERSION_NAME", values)
        self.assertIn("VERSION_CODE", values)

        name = values["VERSION_NAME"]
        self.assertRegex(name, r"^\d+\.\d+\.\d+$")
        code = int(values["VERSION_CODE"])
        self.assertGreater(code, 0)

        # versionCode must increase together with the patch component:
        # code = VERSION_CODE_BASE + PATCH_OFFSET + commit count, and the
        # patch is PATCH_OFFSET + commit count (unless a Release: line in
        # the commit message overrides the name).
        module = load_module("resolve_version", SCRIPTS / "resolve_version.py")
        commit_count = int(
            subprocess.check_output(
                ["git", "-C", str(ROOT), "rev-list", "--count", "HEAD"],
                text=True,
            ).strip()
        )
        patch = module.PATCH_OFFSET + commit_count
        self.assertEqual(code, module.VERSION_CODE_BASE + patch)
        # Without a Release: override the name ends with the same patch,
        # so code - patch is the constant base.
        if name.rsplit(".", 1)[-1] == str(patch):
            self.assertEqual(code - patch, module.VERSION_CODE_BASE)

    def test_input_version_override_keeps_code(self):
        default = self.resolve()
        overridden = self.resolve("--input-version", "9.8.7")
        self.assertEqual(overridden["VERSION_NAME"], "9.8.7")
        self.assertEqual(overridden["VERSION_CODE"], default["VERSION_CODE"])


class SignApkRequireExistingKeyTest(unittest.TestCase):
    def test_missing_key_fails_and_creates_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            aligned = tmp_path / "aligned.apk"
            aligned.write_bytes(b"dummy")
            signed = tmp_path / "signed.apk"
            key = tmp_path / "missing-key.json"

            result = run_script(
                SCRIPTS / "sign_apk_v2.py",
                str(aligned),
                str(signed),
                str(key),
                "--require-existing-key",
                cwd=tmp_path,
            )

            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(key.exists(), "must not generate a new signing key")
            self.assertFalse(signed.exists(), "must not produce a signed APK")


class GenerateVersionOtaHashTest(unittest.TestCase):
    def test_ota_sha256_matches_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "scripts").mkdir()
            shutil.copy(SCRIPTS / "generate_version.py", root / "scripts")
            www = root / "app" / "src" / "main" / "assets" / "www"
            www.mkdir(parents=True)
            (www / "index.html").write_text("<html></html>", encoding="utf-8")
            (www / "app.js").write_text("console.log(1);", encoding="utf-8")
            (www / "styles.css").write_text("body{}", encoding="utf-8")
            (www / "sw.js").write_text("// service worker", encoding="utf-8")

            result = run_script(
                root / "scripts" / "generate_version.py",
                "--version", "9.9.9",
                "--code", "999",
                "--notes", "test",
                "--build-ota",
                cwd=root,
            )
            self.assertEqual(result.returncode, 0, result.stderr)

            payload = json.loads((www / "version.json").read_text(encoding="utf-8"))
            self.assertEqual(payload["version"], "9.9.9")
            self.assertEqual(payload["versionCode"], 999)
            self.assertIn("otaSha256", payload)

            ota_zip = www / "ota-www.zip"
            self.assertTrue(ota_zip.exists())
            actual = hashlib.sha256(ota_zip.read_bytes()).hexdigest()
            self.assertEqual(payload["otaSha256"], actual)

            with zipfile.ZipFile(ota_zip) as zf:
                names = zf.namelist()
            self.assertIn("index.html", names)
            self.assertNotIn("sw.js", names)
            self.assertNotIn("ota-www.zip", names)


class TaxonomyDataTest(unittest.TestCase):
    def test_total_error_codes_is_1151(self):
        taxonomy_js = (
            ROOT / "app" / "src" / "main" / "assets" / "www" / "data" / "taxonomy.js"
        ).read_text(encoding="utf-8")
        match = re.search(r"window\.HVAC_TAXONOMY\s*=\s*(\{.*\});?\s*$",
                          taxonomy_js, re.S)
        self.assertIsNotNone(match, "taxonomy.js must assign window.HVAC_TAXONOMY")
        taxonomy = json.loads(match.group(1))

        total = sum(item["count"] for item in taxonomy["machineTypes"])
        self.assertEqual(total, 1151)

        by_device = {}
        for item in taxonomy["machineTypes"]:
            by_device[item["device"]] = by_device.get(item["device"], 0) + item["count"]
        self.assertEqual(by_device, {"ac": 780, "washer": 238, "fridge": 133})


class ExcelTipsRefrigerantsTest(unittest.TestCase):
    """Mẹo hay + môi chất: Excel tách theo thiết bị trong data_excel/ là nguồn."""

    @classmethod
    def setUpClass(cls):
        cls.es = load_module("excel_sync", SCRIPTS / "excel_sync.py")
        cls.data = ROOT / "app" / "src" / "main" / "assets" / "www" / "data"

    def _write_tip_tree(self, base: Path, rows_by_category=None):
        es = self.es
        rows_by_category = rows_by_category or {}
        es.write_xlsx(str(base / "danh_muc.xlsx"), [
            {"name": "DanhMuc", "headers": es.TIP_CATEGORY_COLUMNS,
             "rows": [["all", "Tất cả"]] + [[c, c] for c in es.TIP_GROUPS]},
        ])
        for category, (folder, fname) in es.TIP_GROUPS.items():
            es.write_xlsx(str(base / folder / fname), [
                {"name": "MeoHay", "headers": es.TIP_COLUMNS,
                 "rows": rows_by_category.get(category, [])},
            ])

    def _write_gas_tree(self, base: Path, gas_rows=None, pt_rows=None):
        es = self.es
        gas_rows = gas_rows or {}
        pt_rows = pt_rows or {}
        for category, folder, fname in es.REFRIGERANT_GROUPS:
            es.write_xlsx(str(base / folder / fname), [
                {"name": "MoiChat", "headers": es.REFRIGERANT_COLUMNS,
                 "rows": gas_rows.get(category, [])},
                {"name": "BangPT", "headers": es.PT_COLUMNS,
                 "rows": pt_rows.get(category, [])},
            ])

    @staticmethod
    def _gas_row(gid="R999"):
        # Cột MoiChat không còn category (thư mục quyết định).
        return [gid, f"{gid} (Test)", "#FFFFFF", "A1", "100", "0 °C", "FALSE",
                "Nạp lỏng", "1 PSI", "2 PSI", "3 PSI", "5 °C", "5 °C", "POE"]

    def test_excel_sources_exist_and_match_js(self):
        es = self.es
        tips_dir = ROOT / "data_excel" / "meo_hay"
        gas_dir = ROOT / "data_excel" / "moi_chat"
        self.assertFalse((tips_dir / "meo_hay.xlsx").exists())
        self.assertFalse((gas_dir / "moi_chat.xlsx").exists())
        self.assertTrue((tips_dir / "danh_muc.xlsx").exists())
        for folder, fname in es.TIP_GROUPS.values():
            self.assertTrue((tips_dir / folder / fname).exists(), folder)
        for _, folder, fname in es.REFRIGERANT_GROUPS:
            self.assertTrue((gas_dir / folder / fname).exists(), folder)

        categories, tips = es.load_tips_excel()
        tips_js = (self.data / "tipsData.js").read_text(encoding="utf-8")
        self.assertEqual(categories, es.parse_js_var(tips_js, "HVAC_TIP_CATEGORIES"))
        self.assertEqual(tips, es.parse_js_var(tips_js, "HVAC_TIPS"))
        self.assertEqual(len(tips), 48)
        self.assertEqual(
            collections.Counter(t["category"] for t in tips),
            {"ac": 12, "fridge": 9, "washer": 10, "gas": 8, "electric": 9},
        )

        refrigerants = es.load_refrigerants_excel()
        tools_js = (self.data / "toolsData.js").read_text(encoding="utf-8")
        self.assertEqual(refrigerants, es.parse_js_var(tools_js, "HVAC_REFRIGERANTS"))
        self.assertEqual(len(refrigerants), 24)
        self.assertEqual(
            collections.Counter(g["category"] for g in refrigerants.values()),
            {"ac": 8, "fridge": 5, "cold": 11},
        )
        for gas in refrigerants.values():
            self.assertIsInstance(gas["gwp"], str)
            self.assertIsInstance(gas["isBlend"], bool)
            self.assertTrue(gas["pt"])

    def test_round_trip_from_temp_excel(self):
        es = self.es
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            tips_dir = tmp_path / "meo_hay"
            self._write_tip_tree(tips_dir, {
                "ac": [["tip-test-01", "Mẹo thử", "Tóm tắt",
                        "Bước 1\nBước 2", "Lưu ý", "gas, áp suất"]],
            })
            categories, tips = es.load_tips_excel(str(tips_dir))
            self.assertEqual(categories[0]["id"], "all")
            self.assertEqual(tips[0]["category"], "ac")
            self.assertEqual(tips[0]["steps"], ["Bước 1", "Bước 2"])
            self.assertEqual(tips[0]["tags"], ["gas", "áp suất"])

            tips_js_path = tmp_path / "tipsData.js"
            es.write_tips_js(categories, tips, str(tips_js_path))
            generated = tips_js_path.read_text(encoding="utf-8")
            self.assertEqual(tips, es.parse_js_var(generated, "HVAC_TIPS"))

            gas_dir = tmp_path / "moi_chat"
            self._write_gas_tree(
                gas_dir,
                gas_rows={
                    "ac": [self._gas_row()],
                    "fridge": [self._gas_row("R998")],
                    "cold": [self._gas_row("R997")],
                },
                pt_rows={
                    "ac": [["R999", -20, 10.5, ""], ["R999", 0, 20, ""]],
                    "fridge": [["R998", 0, 15, ""]],
                    "cold": [["R997", 0, 25, ""]],
                },
            )
            refrigerants = es.load_refrigerants_excel(str(gas_dir))
            self.assertEqual(list(refrigerants), ["R999", "R998", "R997"])
            self.assertEqual(refrigerants["R999"]["category"], "ac")
            self.assertEqual(refrigerants["R998"]["category"], "fridge")
            self.assertEqual(refrigerants["R997"]["category"], "cold")
            self.assertEqual(refrigerants["R999"]["gwp"], "100")
            self.assertIs(refrigerants["R999"]["isBlend"], False)
            self.assertEqual(refrigerants["R999"]["pt"], {"-20": 10.5, "0": 20})
            self.assertNotIn("ptBubble", refrigerants["R999"])

            tools_text = (
                "/* header */\nwindow.HVAC_REFRIGERANTS = { OLD: {} };\n"
                "window.HVAC_NTC_TABLE = [];\n"
            )
            replaced = es.replace_refrigerants_block(tools_text, refrigerants)
            self.assertIn("/* header */", replaced)
            self.assertIn("window.HVAC_NTC_TABLE", replaced)
            self.assertEqual(
                refrigerants, es.parse_js_var(replaced, "HVAC_REFRIGERANTS"))

    def test_duplicate_tip_id_and_unknown_pt_gas_are_rejected(self):
        es = self.es
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            tips_dir = tmp_path / "meo_hay"
            row = ["tip-x", "Tiêu đề", "", "Bước 1", "", ""]
            self._write_tip_tree(tips_dir, {"ac": [row, list(row)]})
            with self.assertRaisesRegex(ValueError, "trùng"):
                es.load_tips_excel(str(tips_dir))

            gas_dir = tmp_path / "moi_chat"
            self._write_gas_tree(
                gas_dir,
                gas_rows={
                    "ac": [self._gas_row()],
                    "fridge": [self._gas_row("R998")],
                    "cold": [self._gas_row("R997")],
                },
                pt_rows={
                    # BangPT của nhóm máy lạnh chứa gas của nhóm khác -> lỗi.
                    "ac": [["R998", 0, 10, ""]],
                    "fridge": [["R998", 0, 15, ""]],
                    "cold": [["R997", 0, 25, ""]],
                },
            )
            with self.assertRaisesRegex(ValueError, "không có trong sheet MoiChat"):
                es.load_refrigerants_excel(str(gas_dir))

    def test_legacy_single_file_and_missing_group_are_rejected(self):
        es = self.es
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            tips_dir = tmp_path / "meo_hay"
            self._write_tip_tree(tips_dir)
            (tips_dir / "meo_hay.xlsx").write_bytes(b"legacy")
            with self.assertRaisesRegex(ValueError, "file cũ"):
                es.load_tips_excel(str(tips_dir))
            (tips_dir / "meo_hay.xlsx").unlink()
            missing = tips_dir / "may_giat" / "meo_may_giat.xlsx"
            missing.unlink()
            with self.assertRaisesRegex(ValueError, "thiếu file"):
                es.load_tips_excel(str(tips_dir))

            gas_dir = tmp_path / "moi_chat"
            self._write_gas_tree(gas_dir)
            (gas_dir / "moi_chat.xlsx").write_bytes(b"legacy")
            with self.assertRaisesRegex(ValueError, "file cũ"):
                es.load_refrigerants_excel(str(gas_dir))


class SystemBarsThemeTest(unittest.TestCase):
    """Regression: dark mode showed a light strip behind the status bar
    because the root container background was hardcoded light and
    applySystemBarsTheme never recoloured it."""

    def test_root_background_follows_theme(self):
        src = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(
            encoding="utf-8"
        )
        self.assertNotIn("#EEF4FA", src)
        self.assertIn("rootView.setBackgroundColor(barColor)", src)
        self.assertIn('initialDark ? "#0B1B33" : "#FFFFFF"', src)
        self.assertIn("APPEARANCE_LIGHT_STATUS_BARS", src)
        night = (ROOT / "app/src/main/res/values-night/styles.xml").read_text(encoding="utf-8")
        self.assertIn("#0B1B33", night)


class DualUpdateOptionsTest(unittest.TestCase):
    """Regression: native update modal must offer both OTA-only and APK
    options; OTA disabled when native upgrade is required."""

    def test_two_update_buttons_and_handlers(self):
        html = (ROOT / "app/src/main/assets/www/index.html").read_text(encoding="utf-8")
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        self.assertIn('id="btnOtaUpdate"', html)
        self.assertIn(">Cập nhật nhanh</button>", html)
        self.assertNotIn("Cập nhật nhanh (OTA)", html + js)
        self.assertIn("function startOtaUpdate()", js)
        self.assertIn("function startApkUpdate()", js)
        self.assertIn("updateState.activeMode = 'ota'", js)
        self.assertIn("updateState.activeMode = 'apk'", js)
        self.assertIn("otaBtn.disabled = !updateState.otaAvailable", js)
        self.assertIn("minNativeCode > nativeCode ? 'native'", js)
        self.assertIn("downloadAndInstallApk(apkUrl)", js)
        self.assertIn("SoTayHVAC-v${ver}.apk", js)


class NativeBehindUpdateTest(unittest.TestCase):
    """Regression: old APK (native v2.0.2) after OTA web is latest must
    still offer Cập nhật APK; OTA button disabled as already applied."""

    def _extract(self, js: str, name: str) -> str:
        start = js.index(f"function {name}(")
        nxt = js.index("\n    function ", start + 10)
        return js[start:nxt]

    def test_compute_update_availability(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        snippet = "\n".join(
            self._extract(js, n)
            for n in ("normalizeVer", "compareSemVer",
                      "computeUpdateAvailability", "deriveLatestCode")
        )
        script = snippet + """
const cases = [
  // web latest, native ancient -> nativeOnly, hasUpdate
  [{isNative:true, nativeCode:112, latestCode:143, currentVer:'2.0.33', latestVer:'2.0.33'},
   {webNewer:false, nativeBehind:true, nativeOnly:true, hasUpdate:true}],
  // web newer + native behind -> both
  [{isNative:true, nativeCode:112, latestCode:143, currentVer:'2.0.2', latestVer:'2.0.33'},
   {webNewer:true, nativeBehind:true, nativeOnly:false, hasUpdate:true}],
  // everything latest -> no update
  [{isNative:true, nativeCode:143, latestCode:143, currentVer:'2.0.33', latestVer:'2.0.33'},
   {webNewer:false, nativeBehind:false, nativeOnly:false, hasUpdate:false}],
  // PWA never native-behind
  [{isNative:false, nativeCode:0, latestCode:143, currentVer:'2.0.33', latestVer:'2.0.33'},
   {webNewer:false, nativeBehind:false, nativeOnly:false, hasUpdate:false}],
  // preview native code ahead -> no false prompt
  [{isNative:true, nativeCode:217, latestCode:143, currentVer:'2.0.33', latestVer:'2.0.33'},
   {webNewer:false, nativeBehind:false, nativeOnly:false, hasUpdate:false}],
];
for (const [input, want] of cases) {
  const got = computeUpdateAvailability(input);
  for (const k of Object.keys(want)) {
    if (got[k] !== want[k]) throw new Error(k + ' ' + JSON.stringify({input, got, want}));
  }
}
if (deriveLatestCode('2.0.33', 0) !== 143) throw new Error('derive 2.0.33');
if (deriveLatestCode('2.0.33', 999) !== 999) throw new Error('derive keeps code');
console.log('native-behind ok');
"""
        result = subprocess.run(
            ["node", "-e", script], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("native-behind ok", result.stdout)

    def test_native_behind_wiring(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        # separate dismissal key so OTA prompt cannot suppress APK prompt
        self.assertIn("`${remote.latestVer}:apk`", js)
        self.assertIn("avail.nativeOnly", js)
        self.assertIn("Cần cập nhật APK", js)
        self.assertIn("đã áp dụng xong", js)
        self.assertIn("otaBlockedReason === 'applied'", js)
        # early-return path must give direct APK url, not releases page
        self.assertIn(
            "downloadUrl: `https://github.com/duyhien94k/HVAC-NOTE/releases/download/v${pwaVer}/SoTayHVAC-v${pwaVer}.apk`",
            js)
        # indicators reflect native-behind
        self.assertIn("Cần APK", js)


class ProCalcLayoutTest(unittest.TestCase):
    """Chuyên dụng: nhãn 2 dòng không lệch hàng, select không cắt chữ."""

    def test_pro_panel_alignment_css(self):
        css = (ROOT / "app/src/main/assets/www/styles-tools.css").read_text(
            encoding="utf-8")
        # scoped to the pro panel so other tool cards are untouched
        self.assertIn("#roomProPanel .form-row-2 { align-items: start; }", css)
        self.assertIn("#roomProPanel .form-row-2 > .form-group { min-width: 0; }",
                      css)
        # label reserves exactly two lines -> paired inputs align
        self.assertIn("min-height: 2.7em", css)
        # consistent control height across inputs and selects
        self.assertIn("#roomProPanel .form-control {", css)
        self.assertIn("height: 46px", css)
        # custom compact chevron, text not overlapped/truncated early
        self.assertIn("#roomProPanel select.form-control {", css)
        self.assertIn("appearance: none", css)
        self.assertIn("padding-right: 26px", css)
        self.assertIn("text-overflow: ellipsis", css)

    def test_pro_select_option_labels_fit(self):
        html = (ROOT / "app/src/main/assets/www/index.html").read_text(
            encoding="utf-8")
        # full direction label kept (fits after CSS fix)
        self.assertIn("Hướng Đông / Tây", html)
        # over-long half-column options shortened, values unchanged
        self.assertIn('<option value="none">Không nắng</option>', html)
        self.assertIn('<option value="external">Lam che ngoài</option>', html)
        self.assertIn('<option value="leaky">Hở nhiều</option>', html)
        self.assertNotIn("Không nắng trực tiếp", html)
        self.assertNotIn("Hở nhiều / mở cửa thường xuyên", html)


class CustomSelectTest(unittest.TestCase):
    """Menu chọn tùy biến thay menu mặc định Android cho mọi <select>."""

    WWW = ROOT / "app/src/main/assets/www"

    def test_all_selects_covered(self):
        html = (self.WWW / "index.html").read_text(encoding="utf-8")
        quote = (self.WWW / "quote.js").read_text(encoding="utf-8")
        # 7 select tĩnh + 2 select động trong báo giá
        self.assertEqual(html.count("<select"), 7)
        for sid in ("proGlassType", "proSun", "proShade", "proWallType",
                    "proRoofType", "proInfiltration", "tfCategory"):
            self.assertIn(f'<select id="{sid}"', html)
        self.assertIn('<select id="qStoreProfile"', quote)
        self.assertIn('<select id="qWarranty"', quote)
        # module được nạp trước quote/app và có trong cache offline
        self.assertLess(html.index("src=\"custom-select.js\""), html.index("src=\"quote.js\""))
        self.assertIn("custom-select.css", html)
        sw = (self.WWW / "sw.js").read_text(encoding="utf-8")
        self.assertIn("./custom-select.js", sw)
        self.assertIn("./custom-select.css", sw)

    def test_enhancer_behavior_hooks(self):
        js = (self.WWW / "custom-select.js").read_text(encoding="utf-8")
        # select thật vẫn trong DOM làm nguồn dữ liệu, chỉ ẩn đi
        self.assertIn("cs-native", js)
        self.assertIn("aria-haspopup", js)
        self.assertIn("'listbox'", js)
        # chọn mục -> bắn input + change như select gốc
        self.assertIn("new Event('input'", js)
        self.assertIn("new Event('change'", js)
        # gán value bằng code + option dựng lại + select tạo sau đều đồng bộ
        self.assertIn("Object.defineProperty(select, prop", js)
        self.assertIn("MutationObserver", js)
        self.assertIn("window.HvacCustomSelect", js)
        # đóng bằng chạm ngoài / Escape, một menu tại một thời điểm
        self.assertIn("onDocPointerDown", js)
        self.assertIn("Escape", js)
        self.assertIn("closePanel(false)", js)
        # mục đang chọn có dấu tích + tô sáng, option disabled bị khoá
        self.assertIn("cs-selected", js)
        self.assertIn("cs-check", js)
        self.assertIn("row.disabled = !!opt.disabled", js)
        css = (self.WWW / "custom-select.css").read_text(encoding="utf-8")
        self.assertIn(".cs-panel", css)
        self.assertIn("var(--surface-solid", css)  # tối navy / sáng trắng theo theme
        self.assertIn("min-height: 48px", css)

    def test_room_calc_mode_tabs_equal_width(self):
        css = (self.WWW / "styles-tools.css").read_text(encoding="utf-8")
        # Cơ bản / Chuyên dụng chia đều 50/50 thay lưới 3 cột gốc
        self.assertIn("#roomCalcModeTabs { grid-template-columns: 1fr 1fr; }", css)
        self.assertIn("#roomCalcModeTabs .sub-tab-btn { flex: 1; width: 100%;", css)


if __name__ == "__main__":
    unittest.main()
