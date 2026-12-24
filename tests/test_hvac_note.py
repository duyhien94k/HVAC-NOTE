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
    def test_total_error_codes_is_2833_table_rows_2708_real(self):
        taxonomy_js = (
            ROOT / "app" / "src" / "main" / "assets" / "www" / "data" / "taxonomy.js"
        ).read_text(encoding="utf-8")
        match = re.search(r"window\.HVAC_TAXONOMY\s*=\s*(\{.*\});?\s*$",
                          taxonomy_js, re.S)
        self.assertIsNotNone(match, "taxonomy.js must assign window.HVAC_TAXONOMY")
        taxonomy = json.loads(match.group(1))

        total = sum(item["count"] for item in taxonomy["machineTypes"])
        self.assertEqual(total, 2833)

        by_device = {}
        for item in taxonomy["machineTypes"]:
            by_device[item["device"]] = by_device.get(item["device"], 0) + item["count"]
        self.assertEqual(by_device, {"ac": 2275, "washer": 392, "fridge": 166})

    def test_real_unique_code_count_and_mitsubishi_brands_split(self):
        # Mã THỰC = khử trùng hãng+thiết bị+mã+nghĩa qua mọi nhánh/model,
        # không cộng dồn mọi bảng mã (2833 dòng bảng -> 2708 mã thực).
        data = ROOT / "app" / "src" / "main" / "assets" / "www" / "data"
        items = []
        for path in sorted(data.glob("codes_*.js")):
            for line in path.read_text(encoding="utf-8").splitlines():
                line = line.strip().rstrip(",")
                if line.startswith("{"):
                    items.append(json.loads(line))
        norm = lambda s: " ".join(str(s or "").strip().lower().split())
        real = {(c["brand"], c.get("deviceType"), norm(c["code"]), norm(c.get("title")))
                for c in items}
        self.assertEqual(len(items), 2833)
        self.assertEqual(len(real), 2708)

        # Mitsubishi Electric / Mitsubishi Heavy là hai hãng riêng: pill
        # model dưới mỗi hãng chỉ là tên series, không mang tên hãng kia.
        models_by_brand = {}
        for c in items:
            if c.get("model"):
                models_by_brand.setdefault(c["brand"], set()).add(c["model"])
        self.assertNotIn("Mitsubishi Heavy", models_by_brand.get("mitsubishi", set()))
        self.assertNotIn("Mitsubishi Electric", models_by_brand.get("mitsubishi", set()))
        self.assertFalse(any("Heavy" in m for m in models_by_brand.get("mitsubishi", set())))
        self.assertIn("FDT/FDU", models_by_brand.get("mhi", set()))
        self.assertIn("Mr.Slim", models_by_brand.get("mitsubishi", set()))

        app_js = (ROOT / "app" / "src" / "main" / "assets" / "www" / "app.js").read_text(encoding="utf-8")
        self.assertIn("function countRealCodes(codes)", app_js)
        self.assertIn("countRealCodes(all)", app_js)

    def test_every_brand_has_logo_file_and_precache(self):
        www = ROOT / "app" / "src" / "main" / "assets" / "www"
        brands_js = (www / "data" / "brands.js").read_text(encoding="utf-8")
        brand_ids = re.findall(r"\bid:\s*'([^']+)'", brands_js)
        self.assertEqual(len(brand_ids), 34)
        app_js = (www / "app.js").read_text(encoding="utf-8")
        mapping = dict(re.findall(r"^\s*(\w+):\s*'(logos/[^']+)'", app_js, re.M))
        sw_js = (www / "sw.js").read_text(encoding="utf-8")
        for brand in brand_ids:
            self.assertIn(brand, mapping, f"{brand} missing logo mapping")
            self.assertTrue((www / mapping[brand]).is_file(),
                            f"{brand} logo file missing: {mapping[brand]}")
            self.assertIn(f"./{mapping[brand]}", sw_js,
                          f"{brand} logo not precached in sw.js")
        # Hai hãng Mitsubishi tách riêng cả logo.
        self.assertNotEqual(mapping["mitsubishi"], mapping["mhi"])

    def test_new_brands_present(self):
        brands_js = (ROOT / "app" / "src" / "main" / "assets" / "www" / "data" / "brands.js").read_text(encoding="utf-8")
        for brand in ("funiki", "tcl", "comfee", "sumikura", "kangaroo", "hikawa", "asanzo", "akito"):
            self.assertIn(f"id: '{brand}'", brands_js)
        codes = ""
        for name in ("codes_residential.js", "codes_ac_extended.js", "codes_washer.js", "codes_fridge.js"):
            codes += (ROOT / "app" / "src" / "main" / "assets" / "www" / "data" / name).read_text(encoding="utf-8")
        for brand in ("funiki", "tcl", "comfee", "sumikura", "kangaroo", "electrolux"):
            self.assertIn(f'"brand": "{brand}"', codes)


class ModelHierarchyTest(unittest.TestCase):
    """Loại máy -> hãng -> kiểu máy -> model -> bang_ma.xlsx (bảng đầy đủ)."""

    def test_hierarchy_layout_and_full_model_tables(self):
        base = ROOT / "data_excel"
        bang_ma = []
        for dev in ("may_lanh", "may_giat", "tu_lanh"):
            for path in (base / dev).rglob("*.xlsx"):
                rel = path.relative_to(base / dev)
                # <hang>/<kieu_may>/<model>/bang_ma.xlsx — không còn file ở cấp kiểu máy.
                self.assertEqual(len(rel.parts), 4, str(rel))
                self.assertEqual(rel.name, "bang_ma.xlsx", str(rel))
                bang_ma.append(path)
        self.assertEqual(len(bang_ma), 197)  # 116 model + 81 chung

        es = load_module("excel_sync", SCRIPTS / "excel_sync.py")

        def rows_of(path):
            out = []
            for sheet in es.read_xlsx(str(path)).values():
                out.extend(r for r in sheet if str(r.get("code", "")).strip())
            return out

        # Bảng model đầy đủ: Electrolux EWX chứa cả mã chung áp dụng (19) + riêng.
        ewx = rows_of(base / "may_giat/electrolux/cua_ngang/electrolux_ewx11_ewx13_ewx14/bang_ma.xlsx")
        chung = rows_of(base / "may_giat/electrolux/cua_ngang/chung/bang_ma.xlsx")
        self.assertGreater(len(ewx), 113)
        self.assertEqual(len(chung), 19)
        # App lọc model hiện bảng đầy đủ: mã riêng + mã chung chưa bị ghi đè.
        app_js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        self.assertIn("isInheritedCommon", app_js)
        self.assertIn("fullModelCounts", app_js)
        # Script chuyển đổi/đối chiếu bảng chung được giữ lại để dùng tiếp.
        self.assertTrue((SCRIPTS / "migrate_model_hierarchy.py").exists())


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
        # 7 select tĩnh + 1 select động trong báo giá (bảo hành)
        self.assertEqual(html.count("<select"), 7)
        for sid in ("proGlassType", "proSun", "proShade", "proWallType",
                    "proRoofType", "proInfiltration", "tfCategory"):
            self.assertIn(f'<select id="{sid}"', html)
        self.assertNotIn('qStoreProfile', quote)  # cửa hàng bỏ khỏi form báo giá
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


class ShscJobsTest(unittest.TestCase):
    """Quá nhiệt/quá lạnh + gas bổ sung; nhật ký + nhắc bảo hành."""

    def test_shsc_and_gas_pipe_are_separate_cards(self):
        shsc = (ROOT / "app/src/main/assets/www/shsc.js").read_text(encoding="utf-8")
        self.assertIn('<div class="tool-card" id="shscCard">', shsc)
        self.assertIn("<span>Quá nhiệt / Quá lạnh</span>", shsc)
        self.assertIn('<div class="tool-card" id="gasPipeCard">', shsc)
        self.assertIn(
            "<span>Tính toán lượng nạp gas bổ sung theo chiều dài ống</span>", shsc)
        self.assertNotIn("Quá nhiệt / Quá lạnh &amp; gas bổ sung", shsc)
        # Khung gas nằm sau kết quả SH/SC, hai khung tách hẳn nhau
        self.assertLess(shsc.index('id="shscResult"'), shsc.index('id="gasPipeCard"'))
        self.assertLess(shsc.index('id="gasPipeCard"'), shsc.index('id="shscPipeLen"'))

    def test_calc_helpers_via_node(self):
        script = """
global.window = {};
require(process.argv[1] + '/data/toolsData.js');
const S = require(process.argv[1] + '/shsc.js');
const J = require(process.argv[1] + '/jobs.js');
const r32 = window.HVAC_REFRIGERANTS.R32;
const approx = (a, b, msg) => { if (Math.abs(a - b) > 0.6) throw new Error(msg + ' ' + a + ' vs ' + b); };
// nội suy PT: 132 psi R32 = 7°C đúng mốc; giữa mốc nội suy tuyến tính
approx(S.satTempFromPsi(r32.pt, 132), 7, 'sat exact');
approx(S.satTempFromPsi(r32.pt, 141), 9, 'sat interp');
// đơn vị
approx(S.toPsi(10, 'bar'), 145, 'bar->psi');
approx(S.fromPsi(S.toPsi(900, 'kpa'), 'kpa'), 900, 'kpa roundtrip');
// SH chuẩn, SC chuẩn -> bình thường (420psi sat ~47.9, ống lỏng 41 -> SC ~6.9)
let r = S.calcShSc(r32, {suctionPsi: 132, suctionTemp: 14, liquidPsi: 420, liquidTemp: 41});
approx(r.sh, 7, 'sh'); approx(r.sc, 6.9, 'sc');
if (r.verdict !== 'Bình thường') throw new Error('verdict ok ' + r.verdict);
// thiếu gas: SH cao + SC thấp
r = S.calcShSc(r32, {suctionPsi: 100, suctionTemp: 20, liquidPsi: 350, liquidTemp: 40});
if (r.verdict !== 'Thiếu gas') throw new Error('verdict thieu ' + r.verdict + ' ' + r.sh + ' ' + r.sc);
// thừa gas: SH thấp + SC cao
r = S.calcShSc(r32, {suctionPsi: 145.8, suctionTemp: 11, liquidPsi: 440.9, liquidTemp: 38});
if (r.verdict !== 'Thừa gas') throw new Error('verdict thua ' + r.verdict + ' ' + r.sh + ' ' + r.sc);
// gas hỗn hợp dùng ptBubble cho quá lạnh
const blend = Object.values(window.HVAC_REFRIGERANTS).find(g => g.ptBubble);
if (!blend) throw new Error('no blend data');
r = S.calcShSc(blend, {suctionPsi: NaN, suctionTemp: NaN, liquidPsi: blend.ptBubble['40'], liquidTemp: 34});
approx(r.sc, 6, 'blend bubble sc');
// gas bổ sung theo ống
if (S.gasGrams(12, 7.5, 15) !== 68) throw new Error('grams 68');
if (S.gasGrams(7.5, 7.5, 30) !== 0) throw new Error('grams 0');
if (S.gasGrams(5, 7.5, 30) !== 0) throw new Error('grams shorter');
if (S.PIPE_RATES['6'] !== 15 || S.PIPE_RATES['19'] !== 130) throw new Error('pipe rates');
// bảo hành: cộng tháng kẹp cuối tháng
if (J.warrantyEndIso('2026-01-31', 1) !== '2026-02-28') throw new Error('warranty clamp');
if (J.warrantyEndIso('2026-12-21', 6) !== '2027-06-21') throw new Error('warranty 6m');
if (J.warrantyEndIso('2026-12-21', 0) !== '') throw new Error('warranty none');
const job = J.sanitizeJob({id: 'j1', date: '2026-12-01', customerName: 'Anh Tuấn', warrantyMonths: 1, total: '1.500.000'});
if (job.warrantyEnd !== '2027-01-01' || job.total !== 1500000) throw new Error('sanitize job');
const now = new Date(2026, 11, 21).getTime();
if (J.warrantyDaysLeft(job, now) !== 11) throw new Error('days left');
// Sắp hết BH không còn nhắc nữa (chỉ chip/lọc Còn BH)
if (J.jobReminders([job], now).length !== 0) throw new Error('no warranty reminder');
if (J.filterJobs([job], 'tuan', 'active', now).length !== 1) throw new Error('filter active');
if (J.filterJobs([job], 'khongco', 'all', now).length !== 0) throw new Error('filter search');
const st = J.monthStats([job], now);
if (st.count !== 1 || st.revenue !== 1500000) throw new Error('month stats');
// merge backup: bản mới hơn thắng
const merged = J.mergeJobs([job], [{...job, work: 'mới', updatedAt: 99}]);
if (merged.length !== 1 || merged[0].work !== 'mới') throw new Error('merge jobs');
// prefill từ báo giá
const pre = J.jobFromQuote({id: 'q1', date: '2026-12-21', customer: {name: 'A', phone: '0909'},
  items: [{name: 'Công lắp đặt', qty: 1, price: 500000}, {name: 'Ống đồng', qty: 3, price: 100000}],
  discount: 50000, warrantyMonths: 12});
if (pre.total !== 750000 || pre.labor !== 500000 || pre.warrantyEnd !== '2027-12-21') throw new Error('jobFromQuote');
console.log('shsc-jobs ok');
"""
        www = str(ROOT / "app/src/main/assets/www")
        result = subprocess.run(["node", "-e", script, www],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("shsc-jobs ok", result.stdout)

    def test_wiring(self):
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        self.assertIn('data-tool="jobs"', html)
        self.assertIn('id="tool-jobs"', html)
        self.assertIn('data-tool="history"', html)
        self.assertIn('id="shscHost"', html)
        self.assertIn('id="jobsTabBadge"', html)
        self.assertLess(html.index('src="quote.js"'), html.index('src="shsc.js"'))
        self.assertLess(html.index('src="jobs.js"'), html.index('src="app.js"'))
        sw = (www / "sw.js").read_text(encoding="utf-8")
        self.assertIn("'./shsc.js'", sw)
        self.assertIn("'./jobs.js'", sw)
        app = (www / "app.js").read_text(encoding="utf-8")
        # backup/restore gồm nhật ký
        self.assertIn("HVAC_JOBS.getBackupData()", app)
        self.assertIn("HVAC_JOBS.applyBackupData(parsed.jobs, mode)", app)
        self.assertIn("initShscTool", app)
        self.assertIn("initJobsTool", app)
        quote = (www / "quote.js").read_text(encoding="utf-8")
        self.assertIn("qs-job", quote)
        self.assertIn("HVAC_JOBS.prefillFromQuote(sq)", quote)
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn("hvac_jobs_v1", jobs)
        self.assertIn("hvac_quote_customers_v1", jobs)  # khách dùng chung báo giá
        shsc = (www / "shsc.js").read_text(encoding="utf-8")
        self.assertIn("ptBubble", shsc)
        self.assertIn("Quá nhiệt / Quá lạnh", shsc)


class JobsCalendarTest(unittest.TestCase):
    """Lịch 7 ngày tới + bảo trì sau X tháng, nhắc lên lịch."""

    def test_calendar_maintenance_helpers_via_node(self):
        script = """
const J = require(process.argv[1] + '/jobs.js');
const now = new Date(2026, 11, 21).getTime();  // Thứ 2, 21/12/2026
// lịch 7 ngày: bắt đầu hôm nay, đủ 7, qua tháng/năm đúng
const d7 = J.next7Days(now);
if (d7.length !== 7 || d7[0].iso !== '2026-12-21' || !d7[0].isToday) throw new Error('7days start');
if (d7[0].weekday !== 'T2' || d7[6].iso !== '2026-12-27' || d7[6].weekday !== 'CN') throw new Error('7days labels');
const ny = J.next7Days(new Date(2026, 11, 30).getTime());
if (ny[2].iso !== '2027-01-01') throw new Error('7days new year');
// bảo trì: ngày kế tiếp = ngày làm + tháng, kẹp cuối tháng
if (J.nextMaintenanceIso('2026-08-31', 6) !== '2027-02-28') throw new Error('maint clamp');
const job = J.sanitizeJob({id: 'm1', date: '2026-06-25', customerName: 'Anh Tuấn',
  warrantyMonths: 12, maintenanceMonths: 6});
if (job.nextMaintenanceDate !== '2026-12-25') throw new Error('maint date ' + job.nextMaintenanceDate);
if (J.maintenanceDaysLeft(job, now) !== 4) throw new Error('maint days left');
// ca cũ không có trường bảo trì -> không lịch, không nhắc bảo trì
const old = J.sanitizeJob({id: 'o1', date: '2026-06-25', warrantyMonths: 6});
if (old.maintenanceMonths !== 0 || old.nextMaintenanceDate !== '') throw new Error('old job maint');
if (J.maintenanceDaysLeft(old, now) !== null) throw new Error('old maint null');
// gom theo ngày: bảo trì 25/12 vào đúng ô; quá hạn dồn về hôm nay
const overdue = J.sanitizeJob({id: 'm2', date: '2026-06-01', maintenanceMonths: 6});
const byDay = J.itemsByDay([job, overdue], now);
if (byDay['2026-12-25'].length !== 1 || byDay['2026-12-25'][0].type !== 'maintenance') throw new Error('byday maint');
if (byDay['2026-12-21'].length !== 1 || byDay['2026-12-21'][0].daysLeft !== -20) throw new Error('byday overdue');
if (byDay['2026-12-22'].length !== 0) throw new Error('byday empty');
// nhắc chung: bảo trì sắp tới + bảo trì quá hạn, bảo hành còn xa không nhắc
const rems = J.jobReminders([job, overdue], now);
if (rems.length !== 2 || rems[0].jobId !== 'm2' || rems[1].type !== 'maintenance') throw new Error('reminders ' + JSON.stringify(rems.map(r => r.type + r.daysLeft)));
// đã bảo trì: dời lịch từ hôm nay, sanitize giữ ngày đã dời
const rolled = J.rollMaintenance(job, now);
if (rolled.nextMaintenanceDate !== '2027-06-21') throw new Error('roll maint');
if (J.sanitizeJob(rolled).nextMaintenanceDate !== '2027-06-21') throw new Error('roll kept');
// backup merge giữ trường bảo trì
const merged = J.mergeJobs([old], [{...job, updatedAt: 5}]);
const m1 = merged.find(j => j.id === 'm1');
if (!m1 || m1.maintenanceMonths !== 6 || m1.nextMaintenanceDate !== '2026-12-25') throw new Error('merge maint');
console.log('jobs-calendar ok');
"""
        www = str(ROOT / "app/src/main/assets/www")
        result = subprocess.run(["node", "-e", script, www],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("jobs-calendar ok", result.stdout)

    def test_calendar_maintenance_wiring(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn("Lịch 7 ngày tới", jobs)
        self.assertIn("job-cal-day", jobs)
        self.assertNotIn("job-cal-panel", jobs)  # bỏ panel Lịch hôm nay (Lily 2026-12-23)
        self.assertIn("job-cal-summary", jobs)
        self.assertIn('id="jMaintenance"', jobs)
        self.assertIn(">Bảo trì</label>", jobs)
        self.assertNotIn("Bảo trì sau (tháng)", jobs)
        self.assertIn("hvacIcon('check')", jobs)
        self.assertIn("Nhắc bảo trì (", jobs)
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".job-cal-strip { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr));", css)
        self.assertIn(".job-cal-day.selected", css)
        self.assertIn(".job-badge.maint", css)


class PreviewGuardTest(unittest.TestCase):
    """Regression: preview v22 saw release v2.0.36 as newer, Cập nhật nhanh
    OTA overwrote preview www and new features vanished. Preview builds must
    never check/apply updates (JS + native bridge)."""

    def test_is_preview_build_info(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        start = js.index("function isPreviewBuildInfo(")
        snippet = js[start:js.index("\n    function ", start + 10)]
        script = snippet + """
const cases = [
  [['2.0.36-preview23', 'com.hvac.errorlookup.preview', false], true],
  [['2.0.36', 'com.hvac.errorlookup.preview', false], true],
  [['2.0.29-preview22', '', false], true],
  [['2.0.36', 'com.hvac.errorlookup', true], true],
  [['2.0.36', 'com.hvac.errorlookup', false], false],
  [['', '', false], false],
];
for (const [args, want] of cases) {
  if (isPreviewBuildInfo(...args) !== want) throw new Error(JSON.stringify(args));
}
console.log('preview guard ok');
"""
        result = subprocess.run(["node", "-e", script], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("preview guard ok", result.stdout)

    def test_preview_guard_wiring(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        self.assertIn("Bản preview — không kiểm tra cập nhật", js)
        self.assertIn("typeof b.isPreviewBuild === 'function'", js)
        self.assertIn("typeof b.getPackageName === 'function'", js)
        self.assertGreaterEqual(js.count("if (isPreviewBuild()) return;"), 2)
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(encoding="utf-8")
        self.assertIn("public boolean isPreviewBuild()", java)
        self.assertIn("public String getPackageName()", java)
        self.assertIn("return !isPreviewBuildInternal();", java)  # supportsOtaUpdate
        self.assertGreaterEqual(java.count("if (isPreviewBuildInternal()) return false;"), 3)

class JobsPolishTest(unittest.TestCase):
    """Polish Nhật ký: ô Tự nhập không tràn cột, lịch 7 ngày có khoảng ngày
    + dòng số ca, địa chỉ có Định vị/Bản đồ."""

    def test_calendar_range_and_summary_via_node(self):
        script = """
const J = require(process.argv[1] + '/jobs.js');
const A = require(process.argv[1] + '/address-tools.js');
const now = new Date(2026, 11, 21).getTime();  // 21/12/2026
const d7 = J.next7Days(now);
if (J.calendarRangeLabel(d7) !== '21/12 – 27/12') throw new Error('range ' + J.calendarRangeLabel(d7));
const ny = J.next7Days(new Date(2026, 11, 30).getTime());
if (J.calendarRangeLabel(ny) !== '30/12 – 5/1') throw new Error('range ny');
const job = J.sanitizeJob({id: 'm1', date: '2026-06-25', warrantyMonths: 6, maintenanceMonths: 6});
const byDay = J.itemsByDay([job], now);  // chỉ bảo trì 25/12, hết BH không lên lịch
if (byDay['2026-12-25'].length !== 1) throw new Error('one item same day');
if (J.countJobsInItems(byDay['2026-12-25']) !== 1) throw new Error('distinct ca');
if (J.calSummaryText(d7, byDay, '2026-12-25') !== 'Ngày 25/12: 1 ca sắp tới')
  throw new Error('summary selected ' + J.calSummaryText(d7, byDay, '2026-12-25'));
if (J.calSummaryText(d7, byDay, null) !== '7 ngày tới: 1 ca sắp tới — chạm một ngày để xem')
  throw new Error('summary total ' + J.calSummaryText(d7, byDay, null));
if (J.calSummaryText(d7, byDay, '2026-12-21') !== 'Hôm nay 21/12: 0 ca sắp tới')
  throw new Error('summary today');
// địa chỉ: URL Maps mã hoá, toạ độ, ghép không ghi đè
if (A.mapsUrl('12 Lê Lợi, Quận 1') !==
    'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('12 Lê Lợi, Quận 1'))
  throw new Error('maps url');
if (A.mapsUrl('  ') !== '') throw new Error('maps empty');
if (A.formatCoords(10.776889123, 106.700806456) !== '10.776889,106.700806') throw new Error('coords');
if (A.mergeCoords('', '10.1,106.2') !== '10.1,106.2') throw new Error('merge empty');
if (A.mergeCoords('12 Lê Lợi', '10.1,106.2') !== '12 Lê Lợi (10.1,106.2)') throw new Error('merge append');
if (A.mergeCoords('12 Lê Lợi (10.1,106.2)', '10.1,106.2') !== '12 Lê Lợi (10.1,106.2)') throw new Error('merge dup');
console.log('jobs-polish ok');
"""
        www = str(ROOT / "app/src/main/assets/www")
        result = subprocess.run(["node", "-e", script, www],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("jobs-polish ok", result.stdout)

    def test_polish_wiring(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        # nhãn ngắn + không còn nhãn dài gây tràn
        self.assertIn("'Tuỳ chỉnh...'", jobs)
        self.assertIn("'Tuỳ chỉnh...'", quote)
        self.assertNotIn("Tự nhập số tháng", jobs + quote)
        # lịch: khoảng ngày, ô Thứ/số ngày, dòng số ca, ngày chọn tô màu
        self.assertIn("calendarRangeLabel(days7)", jobs)
        self.assertIn("job-cal-num", jobs)
        self.assertIn("calSummaryText(days7, byDay, selectedDay)", jobs)
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".job-cal-day.selected { background: var(--primary-gradient", css)
        self.assertIn(".job-cal-day.today {", css)
        self.assertIn(".job-cal-summary", css)
        self.assertIn(".addr-tools", css)
        # custom-select + lưới 2 cột không tràn cột
        cs = (www / "custom-select.css").read_text(encoding="utf-8")
        self.assertIn("max-width: 100%", cs)
        self.assertIn("min-width: 0; box-sizing: border-box; overflow: hidden", cs)
        base = (www / "styles.css").read_text(encoding="utf-8")
        self.assertIn("grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)", base)
        self.assertIn(".form-row-2 > * { min-width: 0; }", base)
        # địa chỉ: nút ở nhật ký + báo giá, địa chỉ trong danh sách bấm mở maps
        self.assertIn("HVAC_ADDRESS.bind('jCustAddress'", jobs)
        self.assertIn("job-addr-map", jobs)
        self.assertIn("addrField('Địa chỉ khách', 'qCustAddress'", quote)
        self.assertIn("addrField('Địa chỉ cửa hàng', 'setStoreAddress'", quote)
        html = (www / "index.html").read_text(encoding="utf-8")
        self.assertLess(html.index('src="custom-select.js"'), html.index('src="address-tools.js"'))
        self.assertLess(html.index('src="address-tools.js"'), html.index('src="quote.js"'))
        self.assertIn("address-tools.js", (www / "sw.js").read_text(encoding="utf-8"))
        # native: quyền vị trí + prompt geolocation + bridge mở Maps
        app_js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        self.assertIn("showToast('Có ' + jobReminders + ' việc cần chú ý')", app_js)
        self.assertNotIn("việc cần chú ý — xem ở Công cụ", app_js)
        html = (ROOT / "app/src/main/assets/www/index.html").read_text(encoding="utf-8")
        self.assertNotIn('id="settingsBadgeDebug"', html)
        self.assertNotIn("getBadgeDebug", app_js)
        manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
        self.assertIn("ACCESS_FINE_LOCATION", manifest)
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(encoding="utf-8")
        self.assertIn("setGeolocationEnabled(true)", java)
        self.assertIn("onGeolocationPermissionsShowPrompt", java)
        self.assertIn("REQUEST_LOCATION_PERMISSION", java)
        self.assertIn("public boolean openExternalUrl(String url)", java)
        self.assertIn('url.startsWith("https://www.google.com/maps/")', java)

    def test_today_cell_no_overflow_label(self):
        # Ô hôm nay hiện Thứ như các ô khác + chấm nhỏ, không chữ "Hôm nay" tràn ô.
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn("'<span class=\"job-cal-wd\">' + d.weekday + '</span>'", jobs)
        self.assertNotIn("(d.isToday ? 'Hôm nay' : d.weekday)", jobs)
        self.assertIn("job-cal-dot", jobs)
        self.assertIn('aria-label="Hôm nay, ngày ', jobs)
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".job-cal-day.today .job-cal-dot { background: var(--primary); }", css)
        self.assertIn(".job-cal-day.today.selected .job-cal-dot { background: #fff; }", css)


    def test_reminder_item_layout_and_show_more(self):
        # Thẻ nhắc: mục full-width, nút hàng riêng; mặc định 5 + Xem thêm.
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn("function scheduleItemHtml(it, actionsHtml)", jobs)
        self.assertIn('class="job-item-actions"', jobs)
        self.assertIn("const REMINDER_PAGE = 5;", jobs)
        self.assertIn("visibleMaintenanceReminders(otherReminders, remindersExpanded, REMINDER_PAGE)", jobs)
        self.assertIn("job-reminders-toggle", jobs)
        self.assertIn("'Xem thêm ' + hiddenOther + ' nhắc nữa'", jobs)
        # Không còn dùng hàng flex quote-saved-row cho nhắc/lịch/danh sách ca
        self.assertNotIn("quote-saved-row", jobs)
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".job-item-actions { display: flex; flex-wrap: wrap;", css)
        self.assertIn(".job-item-actions .btn { flex: 1 1 0; min-width: 96px;", css)
        self.assertIn(".job-item-head { display: flex;", css)
        self.assertIn(".job-reminders-toggle { width: 100%;", css)

    def test_json_backup_export_includes_jobs(self):
        # File .json tải xuống phải có cả nhật ký như sao lưu QR.
        app = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        self.assertIn("jobs: window.HVAC_JOBS ? window.HVAC_JOBS.getBackupData() : null", app)
        self.assertIn("j: window.HVAC_JOBS ? window.HVAC_JOBS.getBackupData() : null", app)

    def test_manage_tab_and_quote_types(self):
        # Danh bạ / Vật tư là tab riêng ở Sổ tay, cửa hàng ở Cài đặt;
        # Công cụ chỉ còn Báo giá với 3 loại Ráp máy / Bảo trì / Sửa chữa.
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        app = (www / "app.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn('data-sub="customers"', html)
        self.assertIn('data-sub="materials"', html)
        self.assertIn("<span>Danh bạ</span>", html)
        self.assertNotIn("Danh bạ khách", html + quote)
        self.assertNotIn('data-sub="manage"', html)
        self.assertIn("sub-tabs-6", html)
        self.assertIn('data-tool="quote">Báo giá<', html)
        self.assertIn("state.activeNotebookSub === 'customers'", app)
        self.assertIn("HVAC_QUOTE.renderCustomers(listEl)", app)
        self.assertIn("HVAC_QUOTE.renderMaterials(listEl)", app)
        # Thẻ quản lý không còn trong tab báo giá, có lối tắt sang Sổ tay
        render = quote[quote.index("function renderQuoteTool()"):quote.index("function collectQuote()")]
        self.assertNotIn("Vật tư đã nhớ", render)
        self.assertNotIn("Khách hàng đã nhớ", render)
        self.assertNotIn("qSaveProfile", render)
        # Bỏ hẳn phần Cửa hàng khỏi form báo giá (tự lấy mặc định trong Cài đặt)
        for marker in ("qStoreProfile", "qStoreName", "qStorePhone", "qStoreAddress",
                       "<span>Cửa hàng</span>", "Hồ sơ cửa hàng đã lưu"):
            self.assertNotIn(marker, render)
        self.assertIn("Danh bạ - Vật tư</button>", render)
        self.assertNotIn("Danh bạ / Vật tư → Sổ tay", render)
        self.assertIn("qOpenManage", render)
        self.assertNotIn("qTypeTabs", render)
        self.assertNotIn("Loại báo giá", render)
        # Danh bạ/Vật tư CRUD đầy đủ, cùng storage keys cũ; không còn thẻ cửa hàng ở Sổ tay
        self.assertNotIn("mgSaveStore", quote)
        self.assertNotIn("renderManage", quote)
        for marker in ("mgSaveCustomer", "mg-cust-quote", "mgCatalogSearch", "qcat-price"):
            self.assertIn(marker, quote)
        for key in ("hvac_quote_stores_v1", "hvac_quote_customers_v1",
                    "hvac_quote_catalog_v1", "hvac_quotes_v1"):
            self.assertIn(key, quote)
        # Loại báo giá: helpers chạy thật bằng Node
        script = """
const Q = require(process.argv[1]);
const out = {
  titles: ['rap','baotri','suachua',undefined].map(t => Q.quoteTitle({type:t})),
  rapFirst: Q.presetItemsFor('rap', {})[0],
  baotriNames: Q.presetItemsFor('baotri', {}).map(i => i.name),
  remembered: Q.presetItemsFor(null, {'ong dong': {price: 180000}})[0].price,
  presetCounts: ['rap','baotri','suachua'].map(t => Q.presetItemsFor(t, {}).length),
  untouched: Q.itemsAreUntouchedPresets(Q.presetItemsFor('rap', {}), {}),
  edited: Q.itemsAreUntouchedPresets([{name:'Ống đồng', qty:3, price:150000}], {}),
  custom: Q.itemsAreUntouchedPresets([{name:'Máy lạnh Aqua 1HP', qty:1, price:0}], {}),
  filename: Q.quoteFilename({type:'baotri', store:{name:'Điện Lạnh ABC'},
    customer:{name:'Anh Tuấn'}, date:'2026-12-22'}, 'pdf'),
};
console.log(JSON.stringify(out));
"""
        res = subprocess.run(["node", "-e", script, str(www / "quote.js")],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        # Báo giá cũ giữ tiêu đề loại cũ; báo giá mới (không type) là BÁO GIÁ
        self.assertEqual(out["titles"], ["BÁO GIÁ RÁP MÁY", "BÁO GIÁ BẢO TRÌ",
                                         "BÁO GIÁ SỬA CHỮA", "BÁO GIÁ"])
        # Mẫu mới: 2 dòng trống cho mọi trường hợp, không còn mẫu theo loại
        self.assertEqual(out["rapFirst"]["name"], "")
        self.assertEqual(out["baotriNames"], ["", ""])
        self.assertEqual(out["remembered"], "")
        self.assertEqual(out["presetCounts"], [2, 2, 2])  # chỉ 2 dòng mẫu ban đầu
        self.assertTrue(out["untouched"])
        self.assertFalse(out["edited"])
        self.assertFalse(out["custom"])
        self.assertEqual(out["filename"], "BaoGia-bao-tri-dien-lanh-abc-anh-tuan-2026-12-22.pdf")
        # Tạo nhật ký mang theo loại báo giá
        self.assertIn("baotri: ' bảo trì'", jobs)
        self.assertIn("suachua: ' sửa chữa'", jobs)

    def test_quote_store_from_settings_default(self):
        # Báo giá không còn ô cửa hàng: báo giá mới tự lấy hồ sơ mặc định
        # trong Cài đặt; báo giá đã lưu mở lại giữ snapshot cửa hàng của nó;
        # chưa đặt mặc định thì để trống + nhắc khi xuất.
        www = ROOT / "app/src/main/assets/www"
        quote = (www / "quote.js").read_text(encoding="utf-8")
        self.assertIn("resolveQuoteStore(editingQuoteId ? current : null, defaultStoreProfile())", quote)
        self.assertIn("hintIfNoStore(q)", quote)
        self.assertIn("Chưa đặt tên cửa hàng — vào Cài đặt > Cửa hàng", quote)
        self.assertNotIn("refreshStoreSelector", quote)
        script = """
const Q = require(process.argv[1]);
const def = {id:'store_1', name:'Điện Lạnh Bạc Liêu', phone:'0901 234 500',
             address:'100 Trần Phú, Phường 3, TP. Bạc Liêu'};
const saved = {store:{name:'Điện Lạnh Cũ', phone:'0912 000 000', address:'Địa chỉ cũ'},
               storeProfileId:'store_old'};
const savedBlank = {store:{name:'', phone:'', address:''}, storeProfileId:''};
const out = {
  newQuote: Q.resolveQuoteStore(null, def),
  savedKeepsSnapshot: Q.resolveQuoteStore(saved, def),
  savedBlankUsesDefault: Q.resolveQuoteStore(savedBlank, def),
  noneBlank: Q.resolveQuoteStore(null, null),
  filename: Q.quoteFilename({type:'rap',
    store: Q.resolveQuoteStore(null, def).store,
    customer:{name:'Anh Tuấn'}, date:'2026-12-22'}, 'pdf'),
};
console.log(JSON.stringify(out));
"""
        res = subprocess.run(["node", "-e", script, str(www / "quote.js")],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertEqual(out["newQuote"]["store"]["name"], "Điện Lạnh Bạc Liêu")
        self.assertEqual(out["newQuote"]["storeProfileId"], "store_1")
        self.assertEqual(out["savedKeepsSnapshot"]["store"]["name"], "Điện Lạnh Cũ")
        self.assertEqual(out["savedKeepsSnapshot"]["storeProfileId"], "store_old")
        self.assertEqual(out["savedBlankUsesDefault"]["store"]["name"], "Điện Lạnh Bạc Liêu")
        self.assertEqual(out["noneBlank"]["store"], {"name": "", "phone": "", "address": ""})
        self.assertEqual(out["noneBlank"]["storeProfileId"], "")
        self.assertEqual(out["filename"],
                         "BaoGia-rap-may-dien-lanh-bac-lieu-anh-tuan-2026-12-22.pdf")

    def test_material_edit_does_not_change_saved_quotes(self):
        # Sửa tên/đơn vị/giá vật tư trong tab Vật tư không được đổi báo giá
        # đã lưu: báo giá giữ snapshot hạng mục (tên/đơn vị/số lượng/giá).
        www = ROOT / "app/src/main/assets/www"
        quote = (www / "quote.js").read_text(encoding="utf-8")
        # Đường sửa vật tư chỉ ghi catalog + giá nhớ, không ghi hvac_quotes_v1
        mat = quote[quote.index("function bindMaterialEvents"):quote.index("function initQuoteTool")]
        self.assertNotIn("QUOTES_KEY", mat)
        self.assertIn("saveJSON(CATALOG_KEY, res.list)", mat)
        script = """
const Q = require(process.argv[1]);
// 1) Lưu báo giá với Ống đồng 180.000đ/m x3 (snapshot JSON như localStorage)
const saved = JSON.parse(JSON.stringify([{
  id: 'quote_1', type: 'rap', date: '2026-12-22', discount: 0,
  store: {name: 'Điện Lạnh Bạc Liêu', phone: '', address: ''},
  customer: {name: 'Anh Tuấn', phone: '', address: '', note: ''},
  items: [{name: 'Ống đồng', unit: 'm', qty: 3, price: 180000},
          {name: 'Công lắp đặt', unit: 'lần', qty: 1, price: 800000}],
  warrantyMonths: 12, warrantyNote: '', note: ''
}]));
// 2) Vật tư đã nhớ ban đầu cùng giá, rồi sửa giá + đổi tên + đổi đơn vị
let catalog = Q.saveCatalogEntry([],
  {name: 'Ống đồng', unit: 'm', price: 180000}, null, 1000).list;
catalog = Q.saveCatalogEntry(catalog,
  {name: 'Ống đồng Thái', unit: 'cuộn', price: 220000}, 'Ống đồng', 2000).list;
// 3) Mở lại báo giá cũ (deep-copy như qs-open) và tính lại tổng để xuất
const reopened = JSON.parse(JSON.stringify(saved[0]));
const totals = Q.calcTotals(reopened.items, reopened.discount);
console.log(JSON.stringify({
  catalogAfter: catalog[0],
  itemAfter: reopened.items[0],
  totalAfter: totals.total,
}));
"""
        res = subprocess.run(["node", "-e", script, str(www / "quote.js")],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        # Catalog đã đổi thật...
        self.assertEqual(out["catalogAfter"]["name"], "Ống đồng Thái")
        self.assertEqual(out["catalogAfter"]["unit"], "cuộn")
        self.assertEqual(out["catalogAfter"]["price"], 220000)
        # ...nhưng báo giá cũ giữ nguyên tên/đơn vị/giá và tổng tiền
        self.assertEqual(out["itemAfter"],
                         {"name": "Ống đồng", "unit": "m", "qty": 3, "price": 180000})
        self.assertEqual(out["totalAfter"], 3 * 180000 + 800000)

    def test_store_and_version_in_settings_not_drawer(self):
        # Cửa hàng + phiên bản/Update nằm trong Cài đặt; drawer chỉ còn tên app.
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        app = (www / "app.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        drawer = html[html.index('id="sideDrawer"'):html.index('class="drawer-menu"')]
        self.assertNotIn("drawerVersionText", drawer)
        self.assertNotIn("btnCheckUpdate", drawer)
        self.assertNotIn("Update", drawer)
        settings = html[html.index('id="settingsModal"'):html.index('id="updateModal"')]
        for marker in ("btnSettingsStore", "settingsStoreName", "Chưa đặt tên cửa hàng",
                       "settingsStorePanel", "btnSettingsUpdate", "settingsVersionTag",
                       "Kiểm tra cập nhật"):
            self.assertIn(marker, settings)
        # Panel nhỏ điền thông tin cửa hàng, lưu làm mặc định dùng mọi nơi
        for marker in ("renderStoreSettings", "setStoreName", "setStorePhone",
                       "setStoreAddress", "Lưu làm mặc định", "saveDefaultStore",
                       "defaultStoreName", "sd.defaultId = p.id"):
            self.assertIn(marker, quote)
        self.assertIn("HVAC_QUOTE.renderStoreSettings(panel", app)
        self.assertIn("refreshSettingsStoreName", app)
        self.assertIn("curVerText + ' · Preview'", app)

    def test_drawer_store_name_settings_row_materials_crud(self):
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        app = (www / "app.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        # 1) Drawer: tên cửa hàng mặc định thay chỗ phiên bản/Update, chạm mở Cài đặt
        drawer = html[html.index('id="sideDrawer"'):html.index('class="drawer-menu"')]
        for marker in ("btnDrawerStore", "drawerStoreName", "Chưa đặt tên cửa hàng"):
            self.assertIn(marker, drawer)
        self.assertNotIn("settingsVersionTag", drawer)
        for marker in ("drawerStoreName", "btnDrawerStore", "openStoreSettingsPanel",
                       "openModal('settingsModal')"):
            self.assertIn(marker, app)
        self.assertIn(".drawer-store-name", css)
        # 2) Hàng Kiểm tra cập nhật gọn: chữ phiên bản 1 dòng + chevron, không pill
        settings = html[html.index('id="settingsModal"'):html.index('id="updateModal"')]
        self.assertIn('class="settings-version-text" id="settingsVersionTag"', settings)
        self.assertIn("settings-menu-right", settings)
        self.assertNotIn('class="drawer-count" id="settingsVersionTag"', settings)
        self.assertIn("split('-')[0]", app)  # bỏ hậu tố -previewNN
        self.assertIn("curVerText + ' · Preview'", app)
        self.assertIn(".settings-version-text", css)
        self.assertIn("white-space: nowrap", css)
        # 3) Vật tư: form thêm/sửa, nút Sửa, xoá có xác nhận, gợi ý sửa thành đã nhớ
        for marker in ("mgMatName", "mgMatUnit", "mgMatPrice", "mgSaveMaterial",
                       "mgCancelEditMaterial", "Thêm vật tư", "Cập nhật vật tư",
                       "qcat-edit", "qcat-seed-chip", "saveCatalogEntry",
                       "appConfirm('Xoá vật tư"):
            self.assertIn(marker, quote)
        script = """
const Q = require(process.argv[1]);
let r = Q.saveCatalogEntry([], {name:'Ống đồng 6mm', unit:'m', price:180000}, null, 1000);
const added = r.list;
r = Q.saveCatalogEntry(added, {name:'ong dong 6mm', unit:'', price:190000}, null, 2000);
const merged = r;
r = Q.saveCatalogEntry([{name:'Tụ điện', unit:'cái', price:50000, useCount:3, lastUsed:5}],
  {name:'Tụ điện máy lạnh', unit:'cái', price:0}, 'Tụ điện', 3000);
const renamed = r;
const seed = Q.seedCatalog().find(i => i.name === 'Máy lạnh Aqua');
r = Q.saveCatalogEntry([], {name:seed.name, unit:seed.unit, price:6500000}, seed.name, 4000);
const fromSeed = r;
r = Q.saveCatalogEntry([{name:'A', unit:'cái', price:1, useCount:2, lastUsed:1},
  {name:'B', unit:'bộ', price:2, useCount:5, lastUsed:2}],
  {name:'b', unit:'', price:9}, 'A', 5000);
const mergeRename = r;
console.log(JSON.stringify({added, merged, renamed, fromSeed, mergeRename,
  empty: Q.saveCatalogEntry([], {name:'  '}, null, 1)}));
"""
        res = subprocess.run(["node", "-e", script, str(www / "quote.js")],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertEqual(out["added"][0]["price"], 180000)
        self.assertTrue(out["merged"]["merged"])
        self.assertEqual(len(out["merged"]["list"]), 1)
        self.assertEqual(out["merged"]["list"][0]["price"], 190000)
        self.assertEqual(out["merged"]["list"][0]["unit"], "m")  # giữ đơn vị khi gộp
        self.assertEqual(out["renamed"]["list"][0]["name"], "Tụ điện máy lạnh")
        self.assertEqual(out["renamed"]["list"][0]["price"], 0)  # xoá giá được
        self.assertEqual(out["renamed"]["list"][0]["useCount"], 3)
        self.assertFalse(out["fromSeed"]["list"][0]["seed"])
        self.assertEqual(out["fromSeed"]["list"][0]["price"], 6500000)
        self.assertTrue(out["mergeRename"]["merged"])
        self.assertEqual(len(out["mergeRename"]["list"]), 1)
        self.assertEqual(out["mergeRename"]["list"][0]["useCount"], 7)
        self.assertFalse(out["empty"]["saved"])


class ConfirmDialogInlineEditTest(unittest.TestCase):
    def test_no_native_dialogs_and_custom_confirm_wiring(self):
        www = ROOT / "app/src/main/assets/www"
        native = re.compile(r"(?<![\w$])(?:window\.)?(?:confirm|alert|prompt)\s*\(")
        for path in sorted(www.glob("*.js")) + [www / "index.html"]:
            text = path.read_text(encoding="utf-8")
            self.assertIsNone(native.search(text), f"native dialog còn ở {path.name}")
        dialog = (www / "confirm-dialog.js").read_text(encoding="utf-8")
        css = (www / "confirm-dialog.css").read_text(encoding="utf-8")
        html = (www / "index.html").read_text(encoding="utf-8")
        sw = (www / "sw.js").read_text(encoding="utf-8")
        for marker in ("appConfirm", "HVAC_CONFIRM", "normalizeOpts", "Escape",
                       "app-confirm-overlay", "btn-danger"):
            self.assertIn(marker, dialog)
        self.assertIn(".app-confirm-box", css)
        self.assertIn("var(--surface-solid", css)
        self.assertIn("confirm-dialog.css", html)
        self.assertIn("confirm-dialog.js", html)
        # Nạp trước quote/jobs/app để mọi module dùng được appConfirm
        self.assertLess(html.index('src="confirm-dialog.js"'), html.index('src="quote.js"'))
        self.assertLess(html.index('src="confirm-dialog.js"'), html.index('src="jobs.js"'))
        self.assertLess(html.index('src="confirm-dialog.js"'), html.index('src="app.js"'))
        self.assertIn("./confirm-dialog.js", sw)
        self.assertIn("./confirm-dialog.css", sw)
        # Mọi luồng xoá/ghi đè đều qua hộp thoại app
        app = (www / "app.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertGreaterEqual(app.count("appConfirm("), 6)
        self.assertGreaterEqual(quote.count("appConfirm("), 3)
        self.assertGreaterEqual(jobs.count("appConfirm("), 1)
        # normalizeOpts chạy thật bằng Node
        script = """
const C = require(process.argv[1]);
console.log(JSON.stringify({
  del: C.normalizeOpts('Xoá vật tư?', {danger: true}),
  plain: C.normalizeOpts('Tiếp tục?'),
  obj: C.normalizeOpts({title: 'Đổi loại', message: 'Mất dòng đã nhập',
    confirmText: 'Đổi loại', danger: true}),
}));
"""
        res = subprocess.run(["node", "-e", script, str(www / "confirm-dialog.js")],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        out = json.loads(res.stdout)
        self.assertEqual(out["del"]["confirmText"], "Xoá")
        self.assertEqual(out["del"]["cancelText"], "Huỷ")
        self.assertTrue(out["del"]["danger"])
        self.assertEqual(out["plain"]["confirmText"], "Đồng ý")
        self.assertFalse(out["plain"]["danger"])
        self.assertEqual(out["obj"]["title"], "Đổi loại")
        self.assertEqual(out["obj"]["confirmText"], "Đổi loại")

    def test_inline_edit_panels_under_rows(self):
        www = ROOT / "app/src/main/assets/www"
        quote = (www / "quote.js").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        # Vật tư: bảng sửa ngay dưới dòng, form Thêm vẫn ở cuối
        for marker in ("mgMatEditPanel", "mgEditMatName", "mgEditMatUnit",
                       "mgEditMatPrice", "mgSaveEditMaterial", "mgCancelEditMaterial",
                       "mgMatName", "mgSaveMaterial", "Thêm vật tư"):
            self.assertIn(marker, quote)
        # Khách: cùng mẫu sửa ngay tại dòng
        for marker in ("mgCustEditPanel", "mgEditCustName", "mgEditCustPhone",
                       "mgEditCustAddress", "mgSaveEditCustomer",
                       "mgCancelEditCustomer", "mgCustName", "Thêm khách"):
            self.assertIn(marker, quote)
        self.assertIn(".mg-inline-edit", css)
        self.assertIn(".mg-row-wrap", css)
        # Chỉ một dòng sửa tại một thời điểm (một biến trạng thái mỗi danh sách)
        self.assertIn("manageMaterialKey = same ? null : btn.dataset.name", quote)
        self.assertIn("manageCustomerId = manageCustomerId === btn.dataset.id ? null", quote)
        # Bảng sửa nằm trong cùng wrap với hàng (ngay dưới dòng), không ở cuối form
        self.assertIn("'<div class=\"mg-row-wrap' + (editing ? ' mg-editing' : '') + '\">' + row + panel", quote)


class HistoryTabRestructureTest(unittest.TestCase):
    """Vật tư báo giá gọn 2 dòng, mẫu ban đầu chỉ 2 dòng, tiêu đề "Vật tư";
    tab Công việc chỉ lịch 7 ngày + nhắc (bỏ thẻ thống kê, bỏ form ghi ca);
    tab Lịch sử có 2 tab nhỏ Ca đã lưu / Báo giá đã lưu, sửa ca qua bảng panel."""

    def test_compact_item_and_history_subtabs(self):
        www = ROOT / "app/src/main/assets/www"
        quote = (www / "quote.js").read_text(encoding="utf-8")
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        app = (www / "app.js").read_text(encoding="utf-8")
        html = (www / "index.html").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        modals_css = (www / "styles-modals.css").read_text(encoding="utf-8")
        # Dòng vật tư 2 dòng: tên + ✕ + 🗑 / ĐVT-SL-giá-thành tiền một hàng
        self.assertIn("quote-item-main", quote)
        self.assertIn("quote-item-sub", quote)
        self.assertIn("qi-total-wrap", quote)
        self.assertIn("grid-template-columns: 0.55fr 0.7fr 1.25fr 1.1fr", css)
        self.assertNotIn("grid-column: 1 / -1", css.split(".quote-item-sub")[1][:400])
        # Tiêu đề Vật tư không còn "(giá tự điền)", mẫu chỉ 2 dòng đầu
        self.assertIn("<span>Vật tư</span>", quote)
        self.assertNotIn("Vật tư (giá tự điền)", quote)
        self.assertIn("presetItemsFor(null, prices)", quote)
        # 6 tab Công cụ đúng thứ tự, badge nhắc trên Công việc
        order = ['data-tool="pt"', 'data-tool="btu"', 'data-tool="ntc"',
                 'data-tool="quote"', 'data-tool="jobs"', 'data-tool="history"']
        positions = [html.index(x) for x in order]
        self.assertEqual(positions, sorted(positions))
        self.assertIn('data-tool="jobs">Công việc <span class="jobs-tab-badge"', html)
        self.assertIn('data-tool="history">Lịch sử</button>', html)
        self.assertIn('id="tool-jobs"', html)
        self.assertIn('id="tool-history"', html)
        # Toast/shortcut đúng tab đích
        self.assertIn("Công cụ > Công việc", app)       # nhắc bảo hành/bảo trì
        self.assertIn("Đã lưu báo giá — xem ở Công cụ > Lịch sử", quote)
        # Không còn nút "Báo giá đã lưu → Lịch sử" ở thẻ hành động báo giá
        self.assertNotIn("qOpenHistory", quote)
        self.assertNotIn("→ Lịch sử</button>", quote)
        self.assertNotIn("openHistory", quote + app)
        # Công việc: chỉ lịch + nhắc, KHÔNG thẻ thống kê, KHÔNG form ghi ca
        self.assertIn("workHost.innerHTML = createBtn + (panelLocation === 'work' ? editPanel : '') + calendar + banner;", jobs)
        self.assertIn("Lịch 7 ngày tới", jobs)
        self.assertIn("Nhắc bảo trì (", jobs)
        for absent in ("job-stats", "<span>Công việc</span>", "Đã lưu: <strong>",
                       "Ghi ca mới"):
            self.assertNotIn(absent, jobs)
        # Lịch sử: 2 tab nhỏ Ca đã lưu / Báo giá đã lưu, không lịch/nhắc/form
        history_render = jobs.split("historyHost.innerHTML")[1].split("bindJobEvents();")[0]
        self.assertIn("(panelLocation === 'history' ? editPanel : '') + subTabs +", history_render)
        self.assertIn("panelOpen", jobs)
        self.assertIn("Sửa ca đã lưu", jobs)
        self.assertIn("Tạo công việc từ báo giá", jobs)
        self.assertIn("historySub === 'quotes' ? savedQuotesCard : jobsCard", history_render)
        for marker in ("historySubTabs", "data-hsub", "'Ca đã lưu'", "'Báo giá đã lưu'",
                       "sub-tabs-2"):
            self.assertIn(marker, jobs)
        self.assertIn(".sub-tabs-2 { grid-template-columns: repeat(2, 1fr); }", modals_css)
        for absent in ("Lịch 7 ngày tới", "Nhắc bảo hành / bảo trì"):
            self.assertNotIn(absent, history_render)
        self.assertIn("bindSavedQuotesEvents(historyHost", jobs)
        # Mở ca / Tạo công việc mở bảng sửa trong tab Lịch sử
        self.assertIn("if (openJobsFn) openJobsFn();", jobs)
        self.assertIn("mở bảng điền sẵn ở tab Lịch sử", jobs)
        self.assertIn("openToolTab('history')", app)
        # Báo giá đã lưu render ở Lịch sử, không ở tab Báo giá
        self.assertIn("savedQuotesCardHtml", quote)
        render_quote = quote.split("function renderQuoteTool()")[1].split("function collectQuote")[0]
        self.assertNotIn("Báo giá đã lưu</span></h3>", render_quote)
        self.assertNotIn("qOpenHistory", render_quote)
        for marker in ("qs-open", "qs-pdf", "qs-xlsx", "qs-job", "qs-del", "qs-toggle"):
            self.assertIn(marker, quote)
        # Hàng báo giá đã lưu: nút lưới 3 cột, không tràn thẻ
        self.assertIn("quote-saved-row qs-row", quote)
        self.assertIn("qs-meta", quote)
        self.assertIn(".qs-row .quote-saved-actions", css)
        self.assertIn("grid-template-columns: repeat(3, minmax(0, 1fr))", css)
        self.assertIn(".qs-row .qs-job { grid-column: span 2; }", css)


class FontFixTest(unittest.TestCase):
    def test_placeholder_and_fonts(self):
        www = ROOT / "app/src/main/assets/www"
        quote = (www / "quote.js").read_text(encoding="utf-8")
        css = (www / "styles.css").read_text(encoding="utf-8")
        self.assertIn('placeholder="Đơn giá"', quote)
        self.assertNotIn("Tự điền giá", quote)
        # Excel dùng Arial, không Calibri
        self.assertIn('<name val="Arial"/>', quote)
        self.assertNotIn("Calibri", quote)
        # PDF canvas nét hơn + font có Roboto/Noto cho dấu tiếng Việt
        self.assertIn("const SCALE = 1.5", quote)
        self.assertIn("ctx.scale(SCALE, SCALE)", quote)
        self.assertIn('Roboto, "Noto Sans", Arial, sans-serif', quote)
        # Nhãn tổng tiền căn phải trước số tiền, không dính/overlap
        self.assertIn("right - vw - ctx.measureText(label).width - 28", quote)
        # Font app + input/nút kế thừa font
        self.assertIn('font-family: Roboto, "Noto Sans"', css)
        self.assertIn("input, select, textarea, button", css)


class CreateJobEntryTest(unittest.TestCase):
    """Nút Tạo công việc: chính full-width đầu tab Công việc (trên lịch 7 ngày),
    nhỏ ở header Ca đã lưu trong Lịch sử; panel ghi ca dùng chung mở tại tab bấm."""

    def test_create_job_buttons_and_panel(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        # Nút chính ở Công việc, render trước lịch + nhắc
        self.assertIn('id="jCreateWork">+ Tạo công việc</button>', jobs)
        self.assertIn("btn btn-primary job-create-btn", jobs)
        work_render = jobs.split("workHost.innerHTML")[1].split(";")[0]
        self.assertLess(work_render.index("createBtn"), work_render.index("calendar"))
        self.assertLess(work_render.index("calendar"), work_render.index("banner"))
        # Nút nhỏ ở header Ca đã lưu (Lịch sử)
        self.assertIn('id="jCreateHistory">+ Tạo công việc</button>', jobs)
        self.assertIn("jobs-card-head", jobs)
        jobs_card = jobs.split("const jobsCard")[1].split("historyHost.innerHTML")[0]
        self.assertIn("jCreateHistory", jobs_card)
        self.assertLess(jobs_card.index("Ca đã lưu ("), jobs_card.index("jCreateHistory"))
        # CSS: nút chính full-width, nút nhỏ gọn, header flex
        self.assertIn(".job-create-btn { width: 100%;", css)
        self.assertIn(".job-create-btn-small", css)
        self.assertIn(".jobs-card-head { display: flex;", css)
        # Header Ca đã lưu ngay ngắn: một hàng nowrap căn giữa, tiêu đề hết
        # margin-bottom !important gây lệch, nút cao cố định 36px không tràn
        self.assertIn("flex-wrap: nowrap; min-height: 36px;", css)
        self.assertIn(".jobs-card-head .tool-heading-icon { margin: 0 !important;", css)
        self.assertIn("text-overflow: ellipsis; white-space: nowrap;", css)
        small = css.split(".job-create-btn-small {")[1].split("}")[0]
        for rule in ("flex: 0 0 auto;", "height: 36px;", "padding: 0 14px;",
                     "border-radius: 10px;", "line-height: 1;",
                     "white-space: nowrap;"):
            self.assertIn(rule, small)
        main_btn = css.split(".job-create-btn {")[1].split("}")[0]
        for rule in ("height: 48px;", "padding: 0 16px;",
                     "border-radius: var(--radius-sm);", "line-height: 1;",
                     "white-space: nowrap;"):
            self.assertIn(rule, main_btn)
        # Panel dùng chung: mở trống (blankDraft) tại đúng tab, tiêu đề Tạo công việc
        self.assertIn("function openCreatePanel(location)", jobs)
        self.assertIn("openCreatePanel('work')", jobs)
        self.assertIn("openCreatePanel('history')", jobs)
        create_fn = jobs.split("function openCreatePanel(location)")[1].split("function bindJobEvents")[0]
        self.assertIn("editingId = null;", create_fn)
        self.assertIn("draft = blankDraft('hen');", create_fn)
        self.assertIn("panelLocation = location;", create_fn)
        self.assertIn("'Tạo công việc'", jobs)
        # Panel chỉ render ở một tab tại một thời điểm (id không trùng)
        self.assertIn("panelLocation === 'work' ? editPanel : ''", jobs)
        self.assertIn("panelLocation === 'history' ? editPanel : ''", jobs)
        # Lưu/Huỷ đóng panel; lưu xong toast chỉ Lịch sử, lịch/nhắc render lại
        self.assertIn("Đã lưu ca — xem ở Công cụ > Lịch sử", jobs)
        # Tạo công việc từ báo giá giữ nguyên: panel ở Lịch sử, nguồn quote
        prefill = jobs.split("function prefillFromQuote")[1].split("function initJobsTool")[0]
        self.assertIn("panelLocation = 'history';", prefill)
        self.assertIn("panelSource = 'quote';", prefill)
        self.assertIn("Tạo công việc từ báo giá", jobs)
        # Không quay lại form thường trực / thẻ thống kê
        for absent in ("Ghi ca mới", "job-stats", "<span>Công việc</span>"):
            self.assertNotIn(absent, jobs)


class WorkBellNotificationTimeTest(unittest.TestCase):
    """Chuông thông báo công việc + thông báo điện thoại + giờ hẹn + địa chỉ."""

    def test_bell_is_work_not_update(self):
        www = ROOT / "app/src/main/assets/www"
        index = (www / "index.html").read_text(encoding="utf-8")
        app = (www / "app.js").read_text(encoding="utf-8")
        self.assertIn('id="btnWorkBell"', index)
        self.assertIn('id="headerWorkBadge"', index)
        self.assertNotIn("btnUpdateBell", index + app)
        self.assertNotIn("headerUpdateDot", index + app)
        bell = app.split("btnWorkBell")[1].split("btnSettingsUpdate")[0]
        self.assertIn("openToolTab('jobs')", bell)
        self.assertIn("requestNotificationPermission", bell)
        self.assertNotIn("checkForAppUpdate", bell)
        # Cập nhật vẫn còn trong Cài đặt
        self.assertIn("btnSettingsUpdate", app)

    def test_native_notification_bridge(self):
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(encoding="utf-8")
        manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
        self.assertIn("android.permission.POST_NOTIFICATIONS", manifest)
        self.assertIn('"Nhắc công việc"', java)
        self.assertIn("postWorkNotification", java)
        self.assertIn("requestNotificationPermission", java)
        self.assertIn("REQUEST_NOTIFICATION_PERMISSION", java)
        self.assertIn("open_work_tab", java)
        self.assertIn("onNewIntent", java)

    def test_address_delegation_and_time_and_summary_node(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        # Delegation một lần trên document, mở chỉ đường ưu tiên toạ độ
        self.assertIn("document.addEventListener('click'", jobs)
        self.assertIn("closest('.job-addr-map')", jobs)
        self.assertIn("openDirections(btn.dataset.address", jobs)
        self.assertNotIn("querySelectorAll('.job-addr-map')", jobs)
        # Giờ hẹn trong form + hiển thị
        self.assertIn("Giờ hẹn <span", jobs)
        self.assertNotIn("Giờ hẹn (để trống = cả ngày)", jobs)
        self.assertIn("'jTime'", jobs)
        self.assertIn("formatJobDateTime(j)", jobs)
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
// Giờ hẹn: hợp lệ giữ, sai bỏ, ca cũ không giờ vẫn ổn
assert.strictEqual(J.sanitizeJob({date:'2026-12-22', time:'08:30'}).time, '08:30');
assert.strictEqual(J.sanitizeJob({date:'2026-12-22', time:'25:99'}).time, '');
assert.strictEqual(J.sanitizeJob({date:'2026-12-22'}).time, '');
assert.strictEqual(J.formatJobDateTime({date:'2026-12-22', time:'08:30'}), '22/12/2026 08:30');
assert.strictEqual(J.formatJobDateTime({date:'2026-12-22'}), '22/12/2026');
// Sắp xếp trong ngày theo giờ (lịch): 08:00 trước 14:00, không giờ cuối
const today = J.todayIso();
const mk = (id, time) => ({id, date: today, time, customerName: id,
  maintenanceMonths: 3, nextMaintenanceDate: today, warrantyMonths: 0});
const byDay = J.itemsByDay([mk('c',''), mk('b','14:00'), mk('a','08:00')]);
assert.deepStrictEqual(byDay[today].map(it => it.jobId), ['a','b','c']);
// Tóm tắt thông báo + khoá chống lặp
const rems = [
  {jobId:'1', type:'maintenance', daysLeft:-2},
  {jobId:'2', type:'maintenance', daysLeft:-1},
  {jobId:'3', type:'maintenance', daysLeft:5}];
const s = J.notificationSummary(rems);
assert.strictEqual(s.count, 3);
assert.ok(s.body.includes('3 việc cần chú ý'));
assert.ok(s.body.includes('2 quá hạn bảo trì'));
assert.ok(s.body.includes('1 sắp tới hạn bảo trì'));
assert.ok(!s.body.includes('bảo hành'));
assert.strictEqual(J.notificationSummary([]), null);
assert.strictEqual(J.notificationDedupeKey(rems, '2026-12-22'),
  J.notificationDedupeKey([...rems].reverse(), '2026-12-22'));
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)


class AppointmentFlowTest(unittest.TestCase):
    """Hẹn việc chưa rõ nội dung + không nhắc đã hết bảo hành + form ngay ngắn
    + báo giá gọn một form."""

    def test_appointment_and_warranty_reminders_node(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const now = new Date(2026, 11, 22).getTime();  // 22/12/2026
// Hẹn việc: chưa biết sửa gì, không tiền/bảo hành vẫn lưu được
const hen = J.sanitizeJob({id:'h1', status:'hen', plannedType:'baotri',
  plannedNote:'Bảo trì, tới kiểm tra mới biết sửa gì', date:'2026-12-24', time:'08:30',
  customerName:'Anh Tuấn', warrantyMonths:6, maintenanceMonths:6});
assert.strictEqual(hen.status, 'hen');
assert.strictEqual(hen.warrantyEnd, '');        // chưa làm -> chưa tính BH
assert.strictEqual(hen.nextMaintenanceDate, '');
assert.strictEqual(J.plannedTypeLabel(hen.plannedType), 'Bảo trì');
// Ca cũ không status = hoàn thành
assert.strictEqual(J.sanitizeJob({id:'o1', date:'2026-12-01'}).status, 'done');
// Lịch: hẹn 24/12 vào đúng ô, loại appointment
const byDay = J.itemsByDay([hen], now);
assert.strictEqual(byDay['2026-12-24'].length, 1);
assert.strictEqual(byDay['2026-12-24'][0].type, 'appointment');
// Nhắc: hẹn trong 7 ngày có nhắc; badge chỉ tính hẹn hôm nay/quá hẹn
const rems = J.jobReminders([hen], now);
assert.strictEqual(rems.length, 1);
assert.strictEqual(J.badgeCount(rems), 0);
assert.strictEqual(J.notificationItems(rems).length, 0);
const henToday = J.sanitizeJob({...hen, id:'h2', date:'2026-12-22'});
const henLate = J.sanitizeJob({...hen, id:'h3', date:'2026-12-20'});
const rems2 = J.jobReminders([henToday, henLate], now);
assert.strictEqual(J.badgeCount(rems2), 2);
const sum = J.notificationSummary(J.notificationItems(rems2));
assert.ok(sum.body.includes('1 việc đã hẹn quá hẹn'));
assert.ok(sum.body.includes('1 việc đã hẹn hôm nay'));
// Lọc Đã hẹn + tìm theo việc dự kiến
assert.strictEqual(J.filterJobs([hen, henToday], '', 'hen', now).length, 2);
assert.strictEqual(J.filterJobs([hen], 'kiem tra', 'all', now).length, 1);
// Hoàn thành: status done, BH/bảo trì tính từ ngày hoàn thành
const done = J.sanitizeJob({...hen, status:'done', date:'2026-12-24',
  work:'Vệ sinh + nạp gas', warrantyMonths:6, maintenanceMonths:6});
assert.strictEqual(done.warrantyEnd, '2027-06-24');
assert.strictEqual(done.nextMaintenanceDate, '2027-06-24');
// Đã hết bảo hành: không nhắc/lịch/badge/thông báo, vẫn lọc Hết BH được
const expired = J.sanitizeJob({id:'e1', date:'2026-06-01', warrantyMonths:6,
  customerName:'Chị Mai'});  // hết BH 01/12/2026, quá 21 ngày
assert.strictEqual(J.jobReminders([expired], now).length, 0);
assert.strictEqual(J.scheduleItemsForJob(expired, now).length, 0);
assert.strictEqual(J.filterJobs([expired], '', 'expired', now).length, 1);
// Sắp hết BH (còn 5 ngày) KHÔNG nhắc/lịch/badge nữa, vẫn lọc Còn BH
const soon = J.sanitizeJob({id:'s1', date:'2026-06-27', warrantyMonths:6});
assert.strictEqual(J.jobReminders([soon], now).length, 0);
assert.strictEqual(J.scheduleItemsForJob(soon, now).length, 0);
assert.strictEqual(J.badgeCount(J.jobReminders([soon], now)), 0);
assert.strictEqual(J.filterJobs([soon], '', 'active', now).length, 1);
// Bảo trì quá hạn vẫn nhắc
const maintLate = J.sanitizeJob({id:'m1', date:'2026-06-01', maintenanceMonths:6});
assert.strictEqual(J.jobReminders([maintLate], now)[0].type, 'maintenance');
// Thống kê tháng không tính việc đã hẹn
assert.strictEqual(J.monthStats([henToday], now).count, 0);
// Backup merge giữ status/planned
const merged = J.mergeJobs([], [{...hen, updatedAt: 5}]);
assert.strictEqual(merged[0].status, 'hen');
assert.strictEqual(merged[0].plannedType, 'baotri');
// Tạo từ báo giá: có sẵn planned để chuyển sang Hẹn việc
const pre = J.jobFromQuote({id:'q1', type:'baotri', date:'2026-12-22',
  customer:{name:'A'}, items:[{name:'Vệ sinh máy lạnh', qty:1, price:200000}],
  warrantyMonths:6});
assert.strictEqual(pre.status, 'done');
assert.strictEqual(pre.plannedType, 'baotri');
assert.ok(pre.plannedNote.includes('bảo trì'));
console.log('appointment ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertIn("appointment ok", res.stdout)

    def test_appointment_ui_and_quote_simplified(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        # Segmented Hẹn việc / Ghi ca đã làm + chip loại dự kiến + Hoàn thành
        for marker in ("jModeTabs", "hvacIcon('pin')", "hvacIcon('check')",
                       "job-planned-chip", "Việc dự kiến", "job-complete",
                       "Hoàn thành", "Hoàn thành việc đã hẹn",
                       "Việc đã hẹn", "job-directions", "hvacIcon('navigation')",
                       "['hen', 'Đã hẹn']", "sub-tabs-4", "['active', 'Còn BH']", "['expired', 'Hết BH']"):
            self.assertIn(marker, jobs)
        # Bỏ cột Sắp hết BH + không nhắc/thông báo sắp hết bảo hành
        self.assertNotIn("Sắp hết BH", jobs)
        self.assertNotIn("sắp hết bảo hành", jobs)
        self.assertNotIn("warrantyReminders", jobs)
        self.assertIn("Nhắc bảo trì (", jobs)
        # Form ngay ngắn: nhãn ngắn + hint nhỏ + CSS căn hàng
        self.assertIn("Giờ hẹn <span", jobs)
        self.assertIn("job-form-row", jobs)
        self.assertIn(".job-form-row .form-label {", css)
        self.assertIn("white-space: nowrap;", css.split(".job-form-row .form-label {")[1].split("}")[0])
        self.assertIn(".job-badge.appt {", css)
        # Báo giá gọn: không chọn loại, shortcut còn, tiêu đề BÁO GIÁ
        render = quote[quote.index("function renderQuoteTool()"):quote.index("function collectQuote()")]
        self.assertNotIn("qTypeTabs", render)
        self.assertNotIn("Loại báo giá", render)
        self.assertIn("Danh bạ - Vật tư</button>", render)
        self.assertIn("return t ? QUOTE_TYPES[t].title : 'BÁO GIÁ';", quote)
        # Báo giá cũ giữ chip loại; báo giá mới không chip
        self.assertIn("quoteTypeOf(sq)", quote)
        self.assertIn("quote-type-chip", quote)


class MaintenanceCompleteItemsTest(unittest.TestCase):
    """Đã hoàn thành bảo trì mở bảng điền; vật tư đã thay dạng dòng như
    Báo giá; bỏ placeholder Tự điền."""

    def test_completion_and_items_via_node(self):
        script = """
const J = require(process.argv[1] + '/jobs.js');
const now = new Date(2026, 11, 22).getTime();  // 22/12/2026
const orig = J.sanitizeJob({id:'m1', date:'2026-06-20', customerName:'Anh Hùng',
  customerPhone:'0910', customerAddress:'15 Bà Triệu', device:'Máy lạnh Toshiba 1HP',
  maintenanceMonths:6, nextMaintenanceDate:'2026-12-20', parts:'Tụ 35uF, cảm biến dàn lạnh'});
// ca cũ chữ vật tư tự do -> dòng vật tư
if (orig.items.length !== 2 || orig.items[0].name !== 'Tụ 35uF') throw new Error('legacy items');
if (J.partsSummary(orig) !== 'Tụ 35uF, cảm biến dàn lạnh') throw new Error('legacy summary');
// bảng điền hoàn thành: hôm nay, loại Bảo trì, điền sẵn khách/máy, giữ chu kỳ
const draft = J.maintenanceCompletionDraft(orig, now);
if (draft.date !== '2026-12-22' || draft.plannedType !== 'baotri' ||
    draft.customerName !== 'Anh Hùng' || draft.device !== 'Máy lạnh Toshiba 1HP' ||
    draft.maintenanceMonths !== 6 || draft.status !== 'done') throw new Error('draft ' + JSON.stringify(draft));
const items = [{name:'Tụ 35uF', unit:'cái', qty:1, price:150000},
               {name:'Gas R32', unit:'kg', qty:0.5, price:200000}];
if (J.jobItemsTotal(items) !== 250000) throw new Error('items total');
if (J.suggestedJobTotal(items, 200000) !== 450000) throw new Error('suggested total');
const done = J.sanitizeJob({...draft, id:'m2', items, labor:200000, total:450000});
if (done.parts !== 'Tụ 35uF, Gas R32 x0.5') throw new Error('parts derived ' + done.parts);
if (done.nextMaintenanceDate !== '2027-06-22') throw new Error('next maint');
// ca mới đã hẹn bảo trì kế tiếp -> ca gốc tắt lịch, không nhắc trùng
let jobs = J.applyMaintenanceCompletion([orig, done], 'm1', done, now);
const o1 = jobs.find(j => j.id === 'm1');
if (o1.maintenanceMonths !== 0 || o1.nextMaintenanceDate !== '') throw new Error('orig cleared');
if (J.jobReminders(jobs, now).length !== 0) throw new Error('no duplicate reminder');
// ca mới không hẹn bảo trì -> ca gốc dời lịch từ ngày hoàn thành
const done2 = J.sanitizeJob({...draft, id:'m3', maintenanceMonths:0});
jobs = J.applyMaintenanceCompletion([orig, done2], 'm1', done2, now);
if (jobs.find(j => j.id === 'm1').nextMaintenanceDate !== '2027-06-22') throw new Error('orig rolled');
// từ báo giá: vật tư thành dòng, công tách riêng, tổng giữ nguyên
const q = J.jobFromQuote({id:'q1', date:'2026-12-20', customer:{name:'A'},
  items:[{name:'Ống đồng', unit:'m', qty:3, price:180000},
         {name:'Công lắp đặt', qty:1, price:500000}],
  discount:0, warrantyMonths:12}, now);
if (q.items.length !== 1 || q.items[0].name !== 'Ống đồng' || q.labor !== 500000 ||
    q.total !== 1040000) throw new Error('from quote ' + JSON.stringify(q));
// backup merge giữ items
const merged = J.mergeJobs([], [{...done, updatedAt:5}]);
if (merged[0].items.length !== 2 || J.jobItemsTotal(merged[0].items) !== 250000)
  throw new Error('merge items');
console.log('maint-complete items ok');
"""
        www = str(ROOT / "app/src/main/assets/www")
        result = subprocess.run(["node", "-e", script, www],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("maint-complete items ok", result.stdout)

    def test_wiring_and_placeholders(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        self.assertIn("hvacIcon('check')", jobs)
        self.assertNotIn(">Đã bảo trì</button>", jobs)
        self.assertIn("maintenanceCompletionDraft(job)", jobs)
        self.assertIn("panelSource = 'maint-complete'", jobs)
        self.assertIn("applyMaintenanceCompletion(jobs, maintSourceId, d)", jobs)
        # vật tư dạng dòng như báo giá
        self.assertIn('id="jItems"', jobs)
        self.assertIn("job-item-row", jobs)
        self.assertIn('placeholder="Đơn giá"', jobs)
        self.assertIn('id="jAddItem"', jobs)
        self.assertIn("Tổng vật tư:", jobs)
        self.assertIn("searchCatalog(loadJSON(CATALOG_KEY", jobs)
        self.assertNotIn('id="jParts"', jobs)
        # bỏ chữ Tự điền
        self.assertIn('placeholder="Nhập tiền công"', jobs)
        self.assertIn('placeholder="Nhập tổng thu"', jobs)
        self.assertNotIn("Tự điền", jobs)
        self.assertNotIn("Tự điền", quote)


class JobReceiptExportTest(unittest.TestCase):
    """Nhãn bảo hành gọn + mặc định Không bảo hành; xuất phiếu công việc
    PDF/Excel gửi khách từ form ca và Ca đã lưu."""

    def test_receipt_doc_and_xlsx_via_node(self):
        import tempfile, zipfile
        script = """
const fs = require('fs');
const J = require(process.argv[1] + '/jobs.js');
const Q = require(process.argv[1] + '/quote.js');
const now = new Date(2026, 11, 22).getTime();
// mặc định Không bảo hành ở bảng điền hoàn thành bảo trì
const orig = J.sanitizeJob({id:'m1', date:'2026-06-20', customerName:'Anh Hùng',
  maintenanceMonths:6, nextMaintenanceDate:'2026-12-20'});
if (J.maintenanceCompletionDraft(orig, now).warrantyMonths !== 0)
  throw new Error('maint draft warranty default');
const job = J.sanitizeJob({id:'j1', date:'2026-12-22', time:'08:30',
  customerName:'Anh Tuấn', customerPhone:'0912 345 678',
  customerAddress:'12 Trần Phú, Phường 3, TP. Bạc Liêu',
  device:'Máy lạnh Aqua 1HP', work:'Vệ sinh + nạp gas R32',
  items:[{name:'Gas R32', unit:'kg', qty:0.5, price:200000},
         {name:'Tụ 35uF', unit:'cái', qty:1, price:150000}],
  labor:200000, total:450000, warrantyMonths:6, maintenanceMonths:3,
  note:'Khách hẹn kiểm tra lại'});
const doc = J.jobExportDoc(job, {name:'Điện Lạnh Bạc Liêu', phone:'0909 000 111',
  address:'Phường 3, TP. Bạc Liêu'});
if (doc.title !== 'PHIẾU CÔNG VIỆC' || doc.itemsTotal !== 250000 ||
    doc.labor !== 200000 || doc.total !== 450000 ||
    doc.warrantyEnd !== '2027-06-22' || doc.nextMaintenanceDate !== '2027-03-22' ||
    doc.customer.name !== 'Anh Tuấn' || doc.store.name !== 'Điện Lạnh Bạc Liêu')
  throw new Error('doc ' + JSON.stringify(doc));
if (Q.jobFilename(doc, 'pdf') !== 'PhieuCongViec-anh-tuan-2026-12-22.pdf')
  throw new Error('filename ' + Q.jobFilename(doc, 'pdf'));
if (Q.jobFilename(doc, 'xlsx') !== 'PhieuCongViec-anh-tuan-2026-12-22.xlsx')
  throw new Error('filename xlsx');
if (Q.jobWarrantyLine(doc) !== 'Bảo hành: 6 tháng (tới ngày 22/06/2027)')
  throw new Error('warranty line ' + Q.jobWarrantyLine(doc));
if (Q.jobWarrantyLine({...doc, warrantyMonths:0, warrantyEnd:''}) !== 'Bảo hành: Không bảo hành')
  throw new Error('no warranty line');
if (Q.jobMaintenanceLine(doc) !== 'Bảo trì kế tiếp: 22/03/2027 (sau 3 tháng)')
  throw new Error('maint line ' + Q.jobMaintenanceLine(doc));
// tổng thu trống -> vật tư + tiền công
const doc2 = J.jobExportDoc({...job, total:0}, null);
if (doc2.total !== 450000 || doc2.store.name !== '') throw new Error('doc2 total/store');
fs.writeFileSync(process.argv[2], Q.buildJobXlsx(doc));
console.log('job receipt ok');
"""
        www = str(ROOT / "app/src/main/assets/www")
        xlsx = Path(tempfile.mkdtemp()) / "phieu.xlsx"
        result = subprocess.run(["node", "-e", script, www, str(xlsx)],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("job receipt ok", result.stdout)
        with zipfile.ZipFile(xlsx) as zf:
            self.assertIsNone(zf.testzip())
            sheet = zf.read("xl/worksheets/sheet1.xml").decode("utf-8")
            workbook = zf.read("xl/workbook.xml").decode("utf-8")
        self.assertIn("Phieu cong viec", workbook)
        for text in ("Điện Lạnh Bạc Liêu", "PHIẾU CÔNG VIỆC", "Anh Tuấn",
                     "Máy lạnh Aqua 1HP", "Vệ sinh + nạp gas R32", "Gas R32",
                     "Tổng vật tư", "Tiền công", "TỔNG THU", "450000",
                     "Bảo hành: 6 tháng (tới ngày 22/06/2027)",
                     "Bảo trì kế tiếp: 22/03/2027",
                     "Cảm ơn quý khách"):
            self.assertIn(text, sheet)

    def test_labels_defaults_and_export_wiring(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        quote = (www / "quote.js").read_text(encoding="utf-8")
        # nhãn chọn bảo hành gọn, hiện đủ chữ (không còn "Bảo hành 6 th...")
        for src in (jobs, quote):
            self.assertIn("[0, 'Không bảo hành'], [3, '3 tháng'], [6, '6 tháng']", src)
            self.assertIn("[24, '24 tháng'], [-1, 'Tuỳ chỉnh...']", src)
            self.assertNotIn("'Bảo hành 3 tháng'", src)
            self.assertNotIn("'Bảo hành 6 tháng'", src)
        # nhãn Bảo trì gọn
        self.assertIn(">Bảo trì</label>", jobs)
        self.assertNotIn("Bảo trì sau (tháng)", jobs)
        # mặc định Không bảo hành: ca mới, hoàn thành hẹn, hoàn thành bảo trì
        self.assertIn("warrantyMonths: 0 });", jobs)
        self.assertIn("warrantyMonths: 0, maintenanceMonths: j.maintenanceMonths", jobs)
        self.assertIn("warrantyMonths: job.warrantyMonths || 0", jobs)
        self.assertNotIn("warrantyMonths = 6", jobs)
        self.assertNotIn("warrantyMonths: 6", jobs)
        # xuất phiếu từ form ca (chưa lưu) + Ca đã lưu, validate khách
        self.assertIn('id="jExportPdf"', jobs)
        self.assertIn('id="jExportXlsx"', jobs)
        self.assertIn("Xuất PDF gửi khách", jobs)
        self.assertIn("job-export", jobs)
        self.assertIn("exportJob(collectDraft(), 'pdf')", jobs)
        self.assertIn("Điền tên hoặc SĐT khách trước khi xuất phiếu", jobs)
        self.assertIn("quote.exportJobReceipt(jobExportDoc(d, store), ext)", jobs)
        self.assertIn("quote.defaultStoreProfile()", jobs)
        # bộ tạo file dùng chung saveFile (Android lưu+chia sẻ, PWA share/download)
        self.assertIn("async function exportJobReceipt(doc, ext)", quote)
        self.assertIn("saveFile(await buildJobPdf(doc), jobFilename(doc, 'pdf')", quote)
        self.assertIn("saveFile(buildJobXlsx(doc), jobFilename(doc, 'xlsx')", quote)
        self.assertIn("PHIẾU CÔNG VIỆC", jobs)


class MotionPolishTest(unittest.TestCase):
    """Hiệu ứng mượt mà trên giao diện v46: lớp styles-motion.css + motion.js,
    chỉ transform/opacity, tôn trọng prefers-reduced-motion, không đổi bố cục."""

    def test_motion_assets_wired_and_cached(self):
        www = ROOT / "app/src/main/assets/www"
        index = (www / "index.html").read_text(encoding="utf-8")
        sw = (www / "sw.js").read_text(encoding="utf-8")
        # nạp sau cùng để phủ animation cũ; motion.js sau app.js
        self.assertLess(index.index("confirm-dialog.css"), index.index("styles-motion.css"))
        self.assertLess(index.index('src="app.js"'), index.index('src="motion.js"'))
        self.assertIn("'./styles-motion.css'", sw)
        self.assertIn("'./motion.js'", sw)

    def test_motion_css_effects_and_reduced_motion(self):
        www = ROOT / "app/src/main/assets/www"
        css = (www / "styles-motion.css").read_text(encoding="utf-8")
        for token in ("@keyframes motion-fade-up", "@keyframes motion-pop",
                      "@keyframes motion-sheet-up", "@keyframes motion-ripple",
                      ".tab-panel.active", ".tool-section.active",
                      ".motion-enter .job-item", ".motion-enter .mg-row-wrap",
                      ".motion-enter .quote-saved-row",
                      "animation-delay: 175ms",  # stagger chặn ở 8 dòng
                      "transform: scale(0.98)",  # nhấn nút
                      ".btn-primary", "box-shadow",
                      ".modal-overlay.open .modal-sheet",
                      ".toast.show", ".cs-panel", ".app-confirm-box",
                      ".job-cal-day.selected",
                      ".mg-inline-edit", "#jFormCard",
                      "@media (prefers-reduced-motion: reduce)"):
            self.assertIn(token, css)
        # chỉ transform/opacity: không animate width/height/top/left gây nhảy bố cục
        for bad in ("transition: width", "transition: height",
                    "transition: all", "@keyframes motion-fade-up {\n  from { width"):
            self.assertNotIn(bad, css)

    def test_motion_js_hooks(self):
        www = ROOT / "app/src/main/assets/www"
        js = (www / "motion.js").read_text(encoding="utf-8")
        for token in ("prefers-reduced-motion", "motion-enter", "motion-ripple",
                      ".nav-item[data-tab]", ".tool-tab-btn[data-tool]",
                      "#notebookSubTabs .sub-tab-btn", "#historySubTabs .sub-tab-btn",
                      "pointerdown"):
            self.assertIn(token, js)


class BounceCollapseStretchTest(unittest.TestCase):
    """Hiệu ứng nảy/thu gọn/kéo giãn: spring overshoot cho hộp thoại/icon/
    lịch/chip, squash-stretch khi nhấn nút/thẻ, panel bung chiều cao bằng
    WAAPI rồi xoá style tạm; tôn trọng prefers-reduced-motion, badge lịch
    không bị cắt."""

    def test_bounce_stretch_css(self):
        www = ROOT / "app/src/main/assets/www"
        css = (www / "styles-motion.css").read_text(encoding="utf-8")
        for token in ("--motion-spring: cubic-bezier(0.34, 1.56, 0.64, 1)",
                      "@keyframes motion-bounce-pop",
                      "@keyframes motion-icon-bounce",
                      "@keyframes motion-chip-in",
                      "@keyframes motion-rise-stretch",
                      "@keyframes motion-expand-in",
                      "@keyframes motion-day-pop",
                      "@keyframes motion-badge-bounce",
                      "@keyframes motion-indicator-stretch",
                      ".app-confirm-box", ".nav-item.active::before",
                      "transform: scale(1.015, 0.94)",  # nút bẹp khi nhấn
                      "transform: scale(0.985, 1.012)",  # thẻ giãn khi chạm
                      ".job-cal-day.selected .job-cal-count",
                      ".filter-row-enter .chip",
                      ".mg-add-panel",
                      "@media (prefers-reduced-motion: reduce)"):
            self.assertIn(token, css)
        # ô ngày vẫn overflow visible để badge không bị cắt
        self.assertIn(".job-cal-day {\n  overflow: visible;", css)

    def test_collapse_expand_js(self):
        www = ROOT / "app/src/main/assets/www"
        js = (www / "motion.js").read_text(encoding="utf-8")
        for token in ("expandIn", "MutationObserver", "el.animate",
                      ".mg-inline-edit, .mg-add-panel, #jFormCard",
                      "filter-row-enter", "prefers-reduced-motion"):
            self.assertIn(token, js)
        # xoá overflow tạm sau khi bung xong, không để lại height cố định
        self.assertIn("el.style.overflow = prevOverflow", js)


class CalendarBadgeClipTest(unittest.TestCase):
    """Badge số ca trên lịch 7 ngày không bị cắt mép (lỗi ảnh Lily v51):
    ô ngày không overflow:hidden, dải lịch có đệm trên/phải, badge nổi
    trên ô chọn phóng; badge chuông cũng không bị cha cắt."""

    def test_calendar_badge_not_clipped(self):
        www = ROOT / "app/src/main/assets/www"
        motion = (www / "styles-motion.css").read_text(encoding="utf-8")
        tools = (www / "styles-tools.css").read_text(encoding="utf-8")
        js = (www / "motion.js").read_text(encoding="utf-8")
        # ô ngày overflow visible, không nằm trong nhóm overflow:hidden (ripple)
        self.assertIn(".job-cal-day {\n  overflow: visible;", motion)
        self.assertNotIn(".chip,\n.job-cal-day {\n  position: relative;\n  overflow: hidden;", motion)
        self.assertIn(".job-cal-day.selected {\n  transform: scale(1.04);\n  z-index: 1;", motion)
        # ripple không gắn vào ô ngày
        self.assertNotIn(".chip, .job-cal-day'", js)
        # dải lịch đệm trên/phải cho badge tràn mép + badge z-index
        self.assertIn(".job-cal-strip {", tools)
        self.assertIn("overflow: visible; padding: 9px 5px 3px;", tools)
        self.assertIn(".job-cal-count { position: absolute; top: -7px; right: -5px; z-index: 2;", tools)
        # badge chuông: nút cha overflow visible
        self.assertIn("#btnWorkBell { overflow: visible; }", tools)
        self.assertIn(".header-work-badge { position: absolute; z-index: 2;", tools)


class IconConsistencyTest(unittest.TestCase):
    """Icon đồng bộ: nút/chip/dòng thông tin dùng SVG nét mảnh hvacIcon,
    không còn emoji; bộ icon đủ phone/navigation/map/calendar/bell..."""

    def test_no_emoji_icons_in_buttons(self):
        www = ROOT / "app/src/main/assets/www"
        for name in ("jobs.js", "quote.js", "address-tools.js"):
            src = (www / name).read_text(encoding="utf-8")
            for emoji in ("📌", "🧭", "📞", "🗑", "📍", "🗺", "🕐"):
                self.assertNotIn(emoji, src, f"{name} còn emoji {emoji}")
            self.assertIn("window.hvacIcon", src)
        icons = (www / "icons.js").read_text(encoding="utf-8")
        for key in ("phone:", "navigation:", "map:", "calendar:", "bell:",
                    "users:", "package:", "file:", "gauge:", "history:",
                    "store:", "window.hvacIcon"):
            self.assertIn(key, icons)
        tools = (www / "styles-tools.css").read_text(encoding="utf-8")
        self.assertIn(".ui-svg-btn { width: 16px; height: 16px; stroke-width: 2; }", tools)


class ManageAddFormToggleTest(unittest.TestCase):
    """Danh bạ/Vật tư: form thêm ẩn, nút + Thêm ở đầu thẻ bấm mới hiện;
    Lưu/Huỷ đóng panel; sửa khách/vật tư vẫn panel inline dưới dòng."""

    def test_add_forms_hidden_until_toggle(self):
        www = ROOT / "app/src/main/assets/www"
        js = (www / "quote.js").read_text(encoding="utf-8")
        for token in ("let showAddCustomer = false", "let showAddMaterial = false",
                      "mgToggleAddCustomer", "mgToggleAddMaterial",
                      "mgAddCustPanel", "mgAddMatPanel",
                      "mgCancelAddCustomer", "mgCancelAddMaterial",
                      "aria-expanded", "mg-card-head", "mg-add-btn",
                      "showAddCustomer = false;", "showAddMaterial = false;",
                      "window.hvacIcon('plus')"):
            self.assertIn(token, js)
        # form thêm chỉ render khi showAdd* (panel điều kiện), không còn
        # form luôn hiện ở cuối danh sách / chữ hướng dẫn cũ
        self.assertIn("const addPanel = showAddCustomer", js)
        self.assertIn("const addPanel = showAddMaterial", js)
        self.assertNotIn("Thêm khách bằng form dưới", js)
        self.assertNotIn("Thêm bằng form dưới", js)
        # nút thêm nằm ở header trên ô tìm kiếm, panel trên danh sách
        self.assertLess(js.index("mgToggleAddCustomer"), js.index("mgCustSearch"))
        self.assertLess(js.index("mgToggleAddMaterial"), js.index("mgCatalogSearch"))
        # sửa inline giữ nguyên
        for token in ("mgCustEditPanel", "mgMatEditPanel",
                      "mgSaveEditCustomer", "mgSaveEditMaterial"):
            self.assertIn(token, js)
        tools = (www / "styles-tools.css").read_text(encoding="utf-8")
        for token in (".mg-card-head {", ".mg-add-btn {", ".mg-add-panel {"):
            self.assertIn(token, tools)


class BoardWordingTest(unittest.TestCase):
    """Dữ liệu dùng "board" thay "bo" (Lily 2026-12-22): không còn "bo"
    đứng riêng trong data JS; từ chứa bo (bộ/bảo/bơm/Bosch) giữ nguyên."""

    def test_no_standalone_bo_in_data(self):
        data_dir = ROOT / "app/src/main/assets/www/data"
        pat = re.compile(r"(?<!\w)[Bb][Oo](?!\w)")
        for path in sorted(data_dir.glob("*.js")):
            hits = pat.findall(path.read_text(encoding="utf-8"))
            self.assertEqual([], hits, f"{path.name} còn 'bo' đứng riêng")
        fridge = (data_dir / "codes_fridge.js").read_text(encoding="utf-8")
        self.assertIn("LED Đỏ board Inverter Samsung", fridge)
        self.assertIn("Board công suất", (data_dir / "brands.js").read_text(encoding="utf-8") + fridge)


class SamsungOutdoorLedTest(unittest.TestCase):
    """Bảng LED dàn nóng Samsung treo tường 12K/18K/24K (Lily 2026-12-22):
    25 kiểu đèn Vàng/Xanh lá/Đỏ trong nhóm Mã đèn nháy."""

    def test_samsung_outdoor_led_entries(self):
        blink = (ROOT / "app/src/main/assets/www/data/codes_ac_blink.js").read_text(
            encoding="utf-8")
        self.assertEqual(blink.count('"id": "blink-sam-dn-'), 25)
        for token in ("LED DN ○⊙●", "LED DN ⊙⊙⊙", "Vàng TẮT | Xanh lá NHÁY | Đỏ SÁNG",
                      "Treo tường Inverter 12K/18K/24K",
                      "Rò rỉ gas / van EEV đóng"):
            self.assertIn(token, blink)


class ProgressiveFilterTest(unittest.TestCase):
    """Tra cứu tối ưu diện tích (Lily 2026-12-22): nhãn "Tất cả" ngắn,
    hàng lọc hiện dần thiết bị → hãng → loại máy → model."""

    def test_short_all_labels_and_progressive_rows(self):
        www = ROOT / "app/src/main/assets/www"
        js = (www / "app.js").read_text(encoding="utf-8")
        html = (www / "index.html").read_text(encoding="utf-8")
        for old in ("Tất cả thiết bị", "Tất cả hãng", "Tất cả loại máy", "Tất cả model"):
            self.assertNotIn(old, js)
            self.assertNotIn(old, html)
        self.assertIn('data-device="all">Tất cả</button>', js)
        self.assertIn('data-brand="all">Tất cả</button>', js)
        # hàng sâu ẩn mặc định trong HTML
        for row in ('id="brandChips"', 'id="systemFilters"', 'id="modelFilters"'):
            self.assertIn("filter-row-hidden", html[html.index(row) - 60:html.index(row)])
        # logic hiện dần theo cấp đã chọn + preset từ Hãng/trang chủ
        for token in ("function updateFilterRowsVisibility()",
                      "state.selectedDevice !== 'all' || state.selectedBrand !== 'all'",
                      "state.selectedBrand !== 'all'",
                      "(state.selectedSystem !== 'all' || state.blinkOnly)",
                      "filter-row-enter"):
            self.assertIn(token, js)
        # chọn hãng reset loại máy/model; chọn thiết bị reset đèn nháy
        self.assertIn("state.selectedBrand = btn.dataset.brand;\n        state.selectedSystem = 'all';", js)
        # tóm tắt lựa chọn ở dòng kết quả
        self.assertIn("summaryParts.join(' › ')", js)
        css = (www / "styles-motion.css").read_text(encoding="utf-8")
        for token in (".filter-row-hidden { display: none !important; }",
                      ".filter-row-enter", "#tab-search .chip { padding: 5px 11px;"):
            self.assertIn(token, css)


class GasSelectorOneRowTest(unittest.TestCase):
    """Áp suất Gas tối ưu diện tích (Lily 2026-12-22): chọn gas thu gọn
    1 dòng vuốt ngang, gas đang chọn lên đầu; nút Chọn gas trượt ra lưới
    đầy đủ kèm lọc nhóm, chọn xong tự thu lại; nhớ thứ tự/lựa chọn."""

    def test_one_row_selector(self):
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        js = (www / "app.js").read_text(encoding="utf-8")
        for token in ('id="gasSelector"', 'class="gas-pills gas-pills-row" id="gasPills"',
                      'id="gasExpandBtn"', 'aria-expanded="false"',
                      'id="gasExpandPanel" hidden', 'id="gasPillsGrid"',
                      "<span>Chọn gas</span>"):
            self.assertIn(token, html)
        # panel lưới chứa lọc nhóm + lưới gas; thanh 1 dòng nằm ngoài panel
        self.assertLess(html.index('id="gasPills"'), html.index('id="gasExpandPanel"'))
        self.assertLess(html.index('id="gasExpandPanel"'), html.index('id="gasCatTabs"'))
        self.assertLess(html.index('id="gasCatTabs"'), html.index('id="gasPillsGrid"'))
        for token in ("function orderedGases(allGases)", "push(state.selectedGas);",
                      "function selectGas(gas)",
                      "state.gasSelectorOpen = false; // chọn xong thu lại 1 dòng",
                      "row.scrollLeft = 0;",
                      "GAS_ORDER: 'hvac_gas_order_v1'",
                      "GAS_SELECTED: 'hvac_gas_selected_v1'",
                      "saveJSON(STORAGE_KEYS.GAS_ORDER, state.gasOrder);",
                      "saveJSON(STORAGE_KEYS.GAS_SELECTED, gas);",
                      "state.gasSelectorOpen = !state.gasSelectorOpen;",
                      "'Thu gọn' : 'Chọn gas'",
                      "chỉ lọc lưới, giữ gas đang chọn"):
            self.assertIn(token, js)
        tools = (www / "styles-tools.css").read_text(encoding="utf-8")
        for token in ("#gasPills.gas-pills-row {", "flex-wrap: nowrap; overflow-x: auto;",
                      ".gas-expand-btn {", ".gas-expand-btn.open .gas-expand-chevron",
                      ".gas-expand-panel[hidden] { display: none; }",
                      # Lily: gần nút chọn xấu — chip không cắt cụt sát nút,
                      # mờ dần ở mép phải, khoảng cách rõ, cao bằng nhau
                      ".gas-bar { display: flex; align-items: stretch; gap: 10px; }",
                      "padding: 2px 20px 2px 2px; scroll-padding-right: 20px;",
                      "mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent 100%);",
                      "height: 36px; box-sizing: border-box;",
                      "height: 40px; box-sizing: border-box; margin: 0;"):
            self.assertIn(token, tools)
        motion = (www / "styles-motion.css").read_text(encoding="utf-8")
        self.assertIn(".gas-expand-panel:not([hidden]) { animation: motion-expand-in", motion)


class HeaderCreateWorkTest(unittest.TestCase):
    """Lily 2026-12-22: dấu + trên header là Tạo công việc (mở Công cụ >
    Công việc, panel Hẹn việc/Ghi ca), không còn thêm mã riêng; bỏ nút
    chụp/quét QR trong thanh tìm kiếm trang chủ (dẫn về sao lưu), giữ nút
    đèn nháy; tìm giọng nói để sau, chưa thêm."""

    def test_header_plus_and_search(self):
        www = ROOT / "app/src/main/assets/www"
        html = (www / "index.html").read_text(encoding="utf-8")
        js = (www / "app.js").read_text(encoding="utf-8")
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn('id="btnCreateWorkQuick" title="Tạo công việc" '
                      'aria-label="Tạo công việc"', html)
        self.assertNotIn("btnAddCustomQuick", html + js)
        self.assertIn("getElementById('btnCreateWorkQuick')", js)
        self.assertIn("openToolTab('jobs');", js)
        self.assertIn("window.HVAC_JOBS.openCreateWork()", js)
        self.assertIn("openCreateWork: () => openCreatePanel('work')", jobs)
        # bỏ nút camera/quét QR trong tìm kiếm, giữ nút đèn nháy
        self.assertNotIn("btnHomeScanQr", html + js)
        self.assertIn('id="btnHomeQuickBlinkIcon"', html)
        # chưa thêm tìm giọng nói
        self.assertNotIn("SpeechRecognition", js)


class AppIconBadgeTest(unittest.TestCase):
    """Lily 2026-12-22: số trên icon app chỉ qua provider/broadcast của
    launcher; bỏ thông báo chung "N việc cần chú ý" trong ngăn thông báo
    (huỷ id 4202 + xoá kênh badge cũ), chuông trong app giữ nguyên."""

    def test_native_badge(self):
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java").read_text(encoding="utf-8")
        for token in ('BADGE_CHANNEL_ID = "badge_cong_viec_v3"',
                      'BADGE_OLD_CHANNEL_ID = "badge_cong_viec_v2"',
                      "deleteNotificationChannel(BADGE_OLD_CHANNEL_ID)",
                      "BADGE_NOTIFICATION_ID = 4202",
                      "notificationSmallIcon()",
                      '"ic_stat_badge"',
                      'KEY_BADGE_COUNT = "app_badge_count"',
                      "setAppBadgeCountInternal(prefs.getInt(KEY_BADGE_COUNT, 0))",
                      ".setNumber(Math.max(count, 0))",
                      "Notification.BADGE_ICON_SMALL",
                      "nm.cancel(BADGE_NOTIFICATION_ID)",
                      "public boolean setAppBadgeCount(final int count)",
                      "public boolean postWorkNotificationWithCount",
                      "pendingNotifCount = count",
                      # đa launcher: Xiaomi/Samsung/Sony/HTC/vivo/Huawei/OPPO
                      "applyLauncherBadges(badge)",
                      "extraNotification",
                      "setMessageCount",
                      "android.intent.action.BADGE_COUNT_UPDATE",
                      '"badge_count_package_name"',
                      "content://com.sec.badge/apps",
                      "com.sonyericsson.home.action.UPDATE_BADGE",
                      "com.htc.launcher.action.UPDATE_SHORTCUT",
                      "launcher.action.CHANGE_APPLICATION_NOTIFICATION_NUM",
                      "com.huawei.android.launcher.settings/badge",
                      "content://com.android.badge/badge",
                      'values.put("app_badge_count", count)',
                      'insert.put("app_badge_count", count)',
                      'extras.putString("package_name", pkg)',
                      'extras.putString("class_name", cls)',
                      '"setAppBadgeCount"',
                      '"app_badge_count"',
                      "com.oppo.unsettledevent",
                      '"upgradeNumber"',
                      'insert.put("package_name", pkg)',
                      "content://com.miui.home.launcher.settings/favorites"):
            self.assertIn(token, java)
        self.assertTrue((ROOT / "app/src/main/res/drawable/ic_stat_badge.xml").exists())
        self.assertNotIn(".setDefaults(0)", java)
        # bỏ thông báo chung: không đăng id 4202, không tạo kênh badge,
        # nhưng vẫn huỷ thông báo cũ + xoá kênh cũ khi đồng bộ/mở app
        self.assertNotIn("nm.notify(BADGE_NOTIFICATION_ID", java)
        self.assertNotIn("createNotificationChannel(channel)", java.split(
            "private boolean setAppBadgeCountInternal")[1].split(
            "private void applyXiaomiBadge")[0])
        self.assertIn("deleteNotificationChannel(BADGE_CHANNEL_ID)", java)
        self.assertNotIn('badge + " việc cần chú ý"', java)

    def test_js_syncs_badge_with_bell_count(self):
        jobs = (ROOT / "app/src/main/assets/www/jobs.js").read_text(encoding="utf-8")
        self.assertIn("function syncAppBadge(n)", jobs)
        self.assertIn("bridge.setAppBadgeCount(n)", jobs)
        # updateJobsBadge (mở app/render sau lưu, hoàn thành, bỏ qua) đồng bộ icon
        upd = jobs.split("function updateJobsBadge()")[1].split("const NOTIF_KEY")[0]
        self.assertIn("syncAppBadge(n)", upd)
        # thông báo nhắc việc gửi kèm số
        self.assertIn("postWorkNotificationWithCount(summary.title, summary.body, summary.count)", jobs)
        manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(encoding="utf-8")
        self.assertIn("com.sec.android.provider.badge.permission.WRITE", manifest)


class AppointmentReminder1hTest(unittest.TestCase):
    """Lily 2026-12-22: sắp tới giờ hẹn thì thông báo riêng trước 1 giờ
    (không chỉ thông báo chung "N việc cần chú ý" khi mở app)."""

    def test_appointment_reminders_node(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const now = new Date(2026, 11, 22, 7, 0).getTime();  // 22/12/2026 07:00
const r = J.appointmentReminders([
  {id:'a', status:'hen', date:'2026-12-22', time:'08:30',
   customerName:'Anh Tuấn', plannedType:'baotri', device:'Daikin 1.5HP',
   customerAddress:'Bạc Liêu'},
  {id:'b', status:'hen', date:'2026-12-22', time:'07:30',
   customerName:'Chị Mai'},
  {id:'c', status:'hen', date:'2026-12-22', time:'',
   customerName:'Không giờ'},
  {id:'d', status:'done', date:'2026-12-22', time:'09:00',
   customerName:'Đã xong'},
  {id:'e', status:'hen', date:'2026-12-22', time:'06:00',
   customerName:'Đã qua'}], now);
assert.strictEqual(r.length, 2);  // bỏ không-giờ / đã xong / đã qua
assert.strictEqual(r[0].id, 'b');  // xếp theo giờ hẹn
assert.ok(r[0].remindAt <= now);   // trong vòng 1h -> nhắc ngay
assert.strictEqual(r[1].title, 'Sắp tới giờ hẹn: Anh Tuấn lúc 08:30');
assert.ok(r[1].body.includes('Bảo trì'));
assert.ok(r[1].body.includes('Daikin 1.5HP'));
assert.ok(r[1].body.includes('Bạc Liêu'));
assert.strictEqual(r[1].at - r[1].remindAt, 3600000);  // trước đúng 1 giờ
assert.strictEqual(J.APPT_REMIND_BEFORE_MS, 3600000);
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_native_alarm_and_bridge(self):
        java = (ROOT / "app/src/main/java/com/hvac/errorlookup/"
                "AppointmentReminderReceiver.java").read_text(encoding="utf-8")
        for token in ("extends BroadcastReceiver",
                      "canScheduleExactAlarms()",
                      "setExactAndAllowWhileIdle",
                      "setAndAllowWhileIdle",
                      "ACTION_BOOT_COMPLETED",
                      "ACTION_MY_PACKAGE_REPLACED",
                      "rescheduleStored(context)",
                      "KEY_LIST",
                      "alreadyNotified",
                      '"Nhắc giờ hẹn"',
                      "IMPORTANCE_HIGH",
                      '"open_work_tab"',
                      "findStored(context, id, at)"):
            self.assertIn(token, java)
        main = (ROOT / "app/src/main/java/com/hvac/errorlookup/"
                "MainActivity.java").read_text(encoding="utf-8")
        self.assertIn("public boolean scheduleAppointmentReminders", main)
        manifest = (ROOT / "app/src/main/AndroidManifest.xml").read_text(
            encoding="utf-8")
        for token in ("SCHEDULE_EXACT_ALARM", "RECEIVE_BOOT_COMPLETED",
                      ".AppointmentReminderReceiver",
                      "android.intent.action.BOOT_COMPLETED"):
            self.assertIn(token, manifest)
        jobs = (ROOT / "app/src/main/assets/www/jobs.js").read_text(
            encoding="utf-8")
        self.assertIn("bridge.scheduleAppointmentReminders(", jobs)
        # đồng bộ lịch nhắc từ updateJobsBadge: mở app + lưu/sửa/xoá/hoàn thành
        upd = jobs.split("function updateJobsBadge()")[1].split("const NOTIF_KEY")[0]
        self.assertIn("syncAppointmentReminders()", upd)
        # không nhắc bảo hành trong lịch nhắc giờ hẹn
        self.assertNotIn("warranty", jobs.split(
            "function appointmentReminders")[1].split("function rollMaintenance")[0])


class CustomTimePickerTest(unittest.TestCase):
    """Lily 2026-12-22: "đồng hồ xấu" — bộ chọn giờ riêng của app thay
    đồng hồ hệ thống; giờ hẹn đứng trước ngày tháng trong form tạo việc."""

    def test_time_picker_assets_and_field(self):
        www = ROOT / "app/src/main/assets/www"
        picker = (www / "time-picker.js").read_text(encoding="utf-8")
        css = (www / "time-picker.css").read_text(encoding="utf-8")
        html = (www / "index.html").read_text(encoding="utf-8")
        sw = (www / "sw.js").read_text(encoding="utf-8")
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        for token in ("appTimePicker", "buildColumn(23, 'Giờ')",
                      "buildColumn(59, 'Phút')", "app-time-clear",
                      "app-time-cancel", "app-time-ok", ">Xoá<",
                      ">Huỷ<", ">Đặt<", "Trống = cả ngày"):
            self.assertIn(token, picker)
        self.assertIn(".app-time-col", css)
        self.assertIn("scroll-snap-type: y mandatory", css)
        self.assertIn("time-picker.css", html)
        self.assertIn("time-picker.js", html)
        self.assertLess(html.index('src="time-picker.js"'),
                        html.index('src="jobs.js"'))
        self.assertIn("./time-picker.js", sw)
        self.assertIn("./time-picker.css", sw)
        # không còn đồng hồ hệ thống; ô giờ là nút mở picker + hidden value
        self.assertNotIn('type="time"', jobs)
        self.assertIn('id="jTimeBtn"', jobs)
        self.assertIn('<input id="jTime" type="hidden"', jobs)
        self.assertIn("window.appTimePicker(hidden ? hidden.value : '')", jobs)
        # giờ trước, ngày tháng sau (cả Hẹn việc lẫn Ghi ca đã làm dùng
        # chung commonFields)
        self.assertLess(jobs.index('id="jTimeBtn"'), jobs.index("'jDate'"))

    def test_time_picker_helpers_node(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const T = require(process.argv[1] + '/time-picker.js');
const assert = require('assert');
assert.deepStrictEqual(T.normalizeTime('08:30'), {hour: 8, minute: 30});
assert.deepStrictEqual(T.normalizeTime('23:59'), {hour: 23, minute: 59});
const now = new Date(2026, 11, 22, 9, 5).getTime();
assert.deepStrictEqual(T.normalizeTime('', now), {hour: 9, minute: 5});
assert.deepStrictEqual(T.normalizeTime('25:99', now), {hour: 9, minute: 5});
assert.strictEqual(T.formatTime(8, 5), '08:05');
assert.strictEqual(T.formatTime(0, 0), '00:00');
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)


class RescheduleDismissTest(unittest.TestCase):
    """Lily 2026-12-22: thêm Hẹn lại, tách khung Việc đã hẹn / Nhắc bảo
    trì, Bỏ qua hôm nay thì ngày sau vẫn nhắc lại."""

    def test_reschedule_and_dismiss_node(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const job = {id:'a', status:'hen', date:'2026-12-22', time:'10:06',
  customerName:'Anh Phúc', plannedType:'rap', createdAt: 1};
const r = J.rescheduleAppointment(job, '2026-12-25', '14:30',
  new Date(2026, 11, 22, 9, 0).getTime());
assert.strictEqual(r.status, 'hen');            // vẫn Đã hẹn
assert.strictEqual(r.date, '2026-12-25');
assert.strictEqual(r.time, '14:30');
assert.strictEqual(r.customerName, 'Anh Phúc'); // thông tin khác giữ nguyên
assert.strictEqual(r.plannedType, 'rap');
// hẹn lại không giờ = cả ngày; ngày sai thì giữ ngày cũ
assert.strictEqual(J.rescheduleAppointment(job, '2026-12-26', '').time, '');
assert.strictEqual(J.rescheduleAppointment(job, 'sai', '08:00').date, '2026-12-22');
// lịch nhắc 1h đi theo giờ hẹn mới
const rems = J.appointmentReminders([r], new Date(2026, 11, 22, 9, 0).getTime());
assert.strictEqual(rems.length, 1);
assert.strictEqual(rems[0].title, 'Sắp tới giờ hẹn: Anh Phúc lúc 14:30');
assert.strictEqual(rems[0].at - rems[0].remindAt, 3600000);
// Bỏ qua hôm nay: ẩn đúng hôm nay, ngày sau nhắc lại
const dismissed = {};
dismissed[J.dismissKeyOf('a', 'appointment')] = '2026-12-22';
assert.strictEqual(J.isDismissedOn(dismissed, 'a', 'appointment', '2026-12-22'), true);
assert.strictEqual(J.isDismissedOn(dismissed, 'a', 'appointment', '2026-12-23'), false);
assert.strictEqual(J.isDismissedOn(dismissed, 'a', 'maintenance', '2026-12-22'), false);
assert.strictEqual(J.isDismissedOn({}, 'a', 'appointment', '2026-12-22'), false);
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_reschedule_button_and_split_cards(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        css = (www / "styles-tools.css").read_text(encoding="utf-8")
        # nút Hẹn lại nằm trong appointmentActions: hiện ở thẻ Việc đã hẹn,
        # panel lịch 7 ngày và Ca đã lưu (đều dùng chung appointmentActions)
        actions = jobs.split("function appointmentActions")[1].split(
            "function scheduleActions")[0]
        self.assertIn("job-reschedule", actions)
        self.assertIn("Hẹn lại", actions)
        self.assertGreaterEqual(jobs.count("appointmentActions("), 3)
        # hộp thoại: giờ trước ngày, bộ chọn giờ của app, lưu + toast
        modal = jobs.split("function openReschedule")[1].split(
            "function bindJobEvents")[0]
        self.assertLess(modal.index("job-reschedule-time"),
                        modal.index("job-reschedule-date"))
        self.assertIn("window.appTimePicker(time)", modal)
        self.assertIn("rescheduleAppointment(j, date, time)", modal)
        self.assertIn("Đã hẹn lại ", modal)
        self.assertIn("delete m[dismissKeyOf(job.id, 'appointment')]", modal)
        self.assertIn("document.querySelectorAll('.job-reschedule')", jobs)
        # hai khung riêng
        self.assertIn("tool-card job-reminder-card job-appt-card", jobs)
        self.assertIn("tool-card job-reminder-card job-maint-card", jobs)
        self.assertIn(".job-appt-card, .job-maint-card", css)
        # Bỏ qua hôm nay ghi ngày hôm nay, lọc theo đúng ngày đó
        self.assertIn("m[btn.dataset.id + ':' + (btn.dataset.type || 'maintenance')] = todayIso();", jobs)
        self.assertIn("dismissed[dismissKeyOf(jobId, type)] === today", jobs)

    def test_cancel_appointment_button(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        actions = jobs.split("function appointmentActions")[1].split(
            "function scheduleActions")[0]
        self.assertIn("job-cancel-appt", actions)
        self.assertIn("Huỷ hẹn", actions)
        # Hẹn lại đứng trước Huỷ hẹn, Hoàn thành sau cùng
        self.assertLess(actions.index("Hẹn lại"), actions.index("Huỷ hẹn"))
        self.assertLess(actions.index("Huỷ hẹn"), actions.index("Hoàn thành"))
        handler = jobs.split("'.job-cancel-appt'")[1].split(
            "'.job-reschedule'")[0]
        self.assertIn("appConfirm('Huỷ hẹn của '", handler)
        self.assertIn("danger: true", handler)
        self.assertIn("savedJobs().filter(j => j.id !== job.id)", handler)
        self.assertIn("Đã huỷ hẹn ", handler)


class DismissTomorrowScrollTest(unittest.TestCase):
    """Lily 2026-12-22 video: Bấm Bỏ qua hôm nay nó nhảy lên việc hôm
    nay, ngày mai không thấy nhắc."""

    def test_dismiss_today_tomorrow_node(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
// Ca bảo trì quá hạn 4 ngày (như Anh Hùng trong video)
const job = {id:'h', status:'done', date:'2026-06-18', customerName:'Anh Hùng',
  maintenanceMonths:6, nextMaintenanceDate:'2026-12-18', createdAt:1};
const today = new Date(2026, 11, 22, 11, 30).getTime();
const tomorrow = new Date(2026, 11, 23, 8, 0).getTime();
const dismissed = {};
dismissed[J.dismissKeyOf('h', 'maintenance')] = '2026-12-22';
// Hôm nay: ẩn khỏi thẻ nhắc/chuông VÀ ô/panel lịch hôm nay
assert.strictEqual(J.activeRemindersOn([job], dismissed, today).length, 0);
assert.strictEqual(J.badgeCount(J.activeRemindersOn([job], dismissed, today)), 0);
const byDay = J.itemsByDay([job], today, dismissed);
assert.strictEqual(byDay['2026-12-22'].length, 0);
// Ngày mai: nhắc lại ở thẻ nhắc, chuông và lịch hôm nay (23/12)
const rems = J.activeRemindersOn([job], dismissed, tomorrow);
assert.strictEqual(rems.length, 1);
assert.strictEqual(rems[0].daysLeft, -5);
assert.strictEqual(J.badgeCount(rems), 1);
assert.strictEqual(J.itemsByDay([job], tomorrow, dismissed)['2026-12-23'].length, 1);
// Dọn dấu ngày cũ
assert.deepStrictEqual(J.pruneDismissed(dismissed, '2026-12-23'), {});
assert.deepStrictEqual(J.pruneDismissed(dismissed, '2026-12-22'), dismissed);
// Hẹn không còn Bỏ qua hôm nay (Lily 2026-12-23): dấu cũ bị bỏ qua,
// hẹn vẫn nhắc và hiện trên lịch ngày mai
const appt = {id:'a', status:'hen', date:'2026-12-23', time:'09:00',
  customerName:'Anh Phúc', createdAt:1};
const d2 = {}; d2[J.dismissKeyOf('a', 'appointment')] = '2026-12-22';
assert.strictEqual(J.activeRemindersOn([appt], d2, today).length, 1);
assert.strictEqual(J.itemsByDay([appt], today, d2)['2026-12-23'].length, 1);
assert.strictEqual(J.activeRemindersOn([appt], d2, tomorrow).length, 1);
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_no_scroll_jump_and_day_rollover(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        # không còn panel Lịch hôm nay gây nhảy trang khi render lại
        self.assertNotIn("job-cal-panel", jobs)
        self.assertNotIn("calPanel", jobs)
        # giữ vị trí cuộn cả sau frame/layout
        self.assertIn("requestAnimationFrame(() => window.scrollTo(0, y))", jobs)
        # qua ngày mới tự làm mới + nhắc lại
        self.assertIn("lastRenderDay === todayIso()", jobs)
        self.assertIn("setInterval(checkDay, 60000)", jobs)
        self.assertIn("visibilitychange", jobs)


class DismissMaintenanceReturnsWednesdayTest(unittest.TestCase):
    """Lily 2026-12-22: 'Đáng lý bỏ qua thì qua hôm sau vẫn còn nhắc bảo
    trì. Sáng Thứ 4 quay lại hôm nay hiện thành lịch hôm nay' — mục bảo
    trì đến hạn Thứ 4 bị Bỏ qua Thứ 3 phải trở lại sáng Thứ 4 ở cả thẻ
    Nhắc bảo trì, chuông và panel Lịch hôm nay, không bị nút Xem thêm
    (chỉ hiện 5 mục đầu) đẩy khuất sau các mục quá hạn khác."""

    def test_tue_dismiss_wed_return_all_three_places(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
// 6 ca bảo trì quá hạn (đứng trước trong thẻ nhắc) + 1 ca đến hạn
// đúng Thứ 4 23/12 bị Bỏ qua hôm Thứ 3 22/12.
const jobs = [];
for (let i = 0; i < 6; i++) jobs.push({id:'old'+i, status:'done',
  date:'2026-06-1'+i, customerName:'Quá hạn '+i, maintenanceMonths:6,
  nextMaintenanceDate:'2026-12-1'+i, createdAt:1});
jobs.push({id:'wed', status:'done', date:'2026-06-23',
  customerName:'Đến hạn Thứ 4', maintenanceMonths:6,
  nextMaintenanceDate:'2026-12-23', createdAt:1});
const tue = new Date(2026, 11, 22, 12, 51).getTime();
const wed = new Date(2026, 11, 23, 8, 0).getTime();
const dismissed = {};
dismissed[J.dismissKeyOf('wed', 'maintenance')] = '2026-12-22';
// Thứ 3: mục Thứ 4 ẩn khỏi thẻ nhắc/chuông, nhưng panel lịch Thứ 4
// (ngày tương lai) vẫn hiện bình thường.
const tueRems = J.activeRemindersOn(jobs, dismissed, tue);
assert.ok(!tueRems.some(it => it.jobId === 'wed'));
assert.strictEqual(J.itemsByDay(jobs, tue, dismissed)['2026-12-23']
  .filter(it => it.jobId === 'wed').length, 1);
// Sáng Thứ 4: trở lại cả 3 nơi — thẻ nhắc (kể cả phần hiện mặc định
// 5 mục), chuông/badge và panel Lịch hôm nay.
const wedRems = J.activeRemindersOn(jobs, dismissed, wed);
const wedItem = wedRems.find(it => it.jobId === 'wed');
assert.ok(wedItem && wedItem.daysLeft === 0);
assert.strictEqual(J.badgeCount(wedRems), 7);
assert.strictEqual(J.itemsByDay(jobs, wed, dismissed)['2026-12-23']
  .filter(it => it.jobId === 'wed').length, 1);
const maint = wedRems.filter(it => it.type === 'maintenance');
const shown = J.visibleMaintenanceReminders(maint, false, 5);
assert.ok(shown.some(it => it.jobId === 'wed'),
  'mục đến hạn hôm nay phải hiện trong thẻ Nhắc bảo trì, không chờ Xem thêm');
assert.strictEqual(J.visibleMaintenanceReminders(maint, true, 5).length, 7);
// Mục tương lai (chưa tới hạn) vẫn bị giới hạn 5 như cũ.
const future = [];
for (let i = 0; i < 7; i++) future.push({jobId:'f'+i, type:'maintenance', daysLeft:i+1});
assert.strictEqual(J.visibleMaintenanceReminders(future, false, 5).length, 5);
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_day_rollover_refresh_paths(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        # thẻ nhắc dùng helper luôn hiện mục quá hạn/đến hạn hôm nay
        self.assertIn("visibleMaintenanceReminders(otherReminders", jobs)
        # qua ngày mới: interval + visibility + focus + pageshow, và
        # updateJobsBadge (chuông/tab) cũng kích hoạt render lại
        self.assertIn("refreshIfDayChanged", jobs)
        self.assertIn("window.addEventListener('pageshow', checkDay)", jobs)
        self.assertIn("setInterval(checkDay, 60000)", jobs)


class CalendarAllButtonThresholdTest(unittest.TestCase):
    """Lily 2026-12-22: 'Quá hạn quá lâu là bao nhiêu ngày? Bấm tất cả
    là mất tiu trong clip' — nút Tất cả trong panel Lịch hôm nay trước
    đây bỏ chọn ngày nên panel biến mất; nay Tất cả mở hết mục của ngày
    đang chọn, Thu gọn quay lại 5 mục đầu. Ngưỡng nhắc bảo trì: đến hạn
    trong 14 ngày tới hoặc quá hạn tối đa 30 ngày."""

    def test_maintenance_reminder_threshold_boundaries(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const now = new Date(2026, 11, 22, 13, 14).getTime();  // 22/12/2026
const mk = (id, next) => J.sanitizeJob({id, status: 'done',
  date: '2026-06-22', customerName: id, maintenanceMonths: 6,
  nextMaintenanceDate: next, createdAt: 1});
const jobs = [
  mk('due14', '2027-01-05'),    // còn đúng 14 ngày -> nhắc
  mk('due15', '2027-01-06'),    // còn 15 ngày -> chưa nhắc
  mk('over30', '2026-11-22'),   // quá hạn đúng 30 ngày -> còn nhắc
  mk('over31', '2026-11-21'),   // quá hạn 31 ngày -> thôi nhắc
  mk('over57', '2026-10-26'),   // quá hạn 57 ngày -> thôi nhắc
];
const ids = J.jobReminders(jobs, now).map(it => it.jobId).sort();
assert.deepStrictEqual(ids, ['due14', 'over30'], JSON.stringify(ids));
// Quá hạn >30 ngày vẫn nằm trong Lịch hôm nay (gom quá hạn về hôm nay).
const today = J.itemsByDay(jobs, now, {})['2026-12-22'].map(it => it.jobId);
assert.ok(today.includes('over57') && today.includes('over31'));
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)

    def test_no_calendar_day_panel(self):
        # Lily 2026-12-23: "Bỏ tab lịch hôm nay" — bỏ panel danh sách
        # theo ngày; lịch 7 ngày + dòng tóm tắt + hai khung nhắc còn.
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        for gone in ("job-cal-panel", "job-cal-all", "calPanel",
                     "visibleCalendarDayItems", "dayPanel"):
            self.assertNotIn(gone, jobs)
        for kept in ("Lịch 7 ngày tới", "job-cal-strip", "job-cal-count",
                     "calSummaryText(days7, byDay, selectedDay)",
                     "Việc đã hẹn (", "Nhắc bảo trì ("):
            self.assertIn(kept, jobs)
        # Bấm ngày chỉ đổi ngày chọn (tô màu + tóm tắt), giữ cuộn.
        start = jobs.index("document.querySelectorAll('.job-cal-day')")
        handler = jobs[start:jobs.index(
            "document.querySelectorAll('.job-reminders-toggle')", start)]
        self.assertIn("selectedDay = btn.dataset.day;", handler)
        self.assertIn("renderJobsPreservingScroll()", handler)
        # CSS/motion cũng sạch panel.
        for fn in ("styles-tools.css", "styles-motion.css", "motion.js"):
            self.assertNotIn("job-cal-panel",
                             (www / fn).read_text(encoding="utf-8"), fn)


class CalendarTodayPanelDefaultTest(unittest.TestCase):
    """Lily 2026-12-22: 'Bấm qua thứ 4 xong về thứ 3 thì mới có lịch
    hôm nay' — vào Công việc ô hôm nay trông như đã chọn (tô màu .today)
    nhưng selectedDay còn null nên panel Lịch hôm nay không hiện. Nay
    mặc định chọn hôm nay, panel hiện ngay lần render đầu; bấm lại ngày
    đang chọn không ẩn panel; qua ngày mới/phục hồi dữ liệu quay về
    hôm nay thay vì null."""

    def test_today_selected_by_default_no_panel(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        self.assertIn("let selectedDay = todayIso();", jobs)
        self.assertNotIn("selectedDay = null", jobs)
        self.assertIn(
            "if (!selectedDay || !byDay[selectedDay]) selectedDay = todayIso();",
            jobs)
        self.assertIn(
            "if (!selectedDay || selectedDay < todayIso()) selectedDay = todayIso();",
            jobs)
        self.assertNotIn("job-cal-panel", jobs)

    def test_summary_for_today_selection(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const now = new Date(2026, 11, 22, 13, 36).getTime();  // Thứ 3 22/12/2026
const d7 = J.next7Days(now);
const job = J.sanitizeJob({id: 'a', status: 'hen',
  date: '2026-12-22', time: '15:00', customerName: 'Anh Phúc',
  createdAt: 1});
const byDay = J.itemsByDay([job], now, {});
// Chọn mặc định hôm nay -> tóm tắt ghi Hôm nay.
assert.strictEqual(J.calSummaryText(d7, byDay, '2026-12-22'),
  'Hôm nay 22/12: 1 ca sắp tới');
assert.strictEqual(byDay['2026-12-22'].length, 1);
// Ngày mai chọn riêng vẫn đúng.
assert.strictEqual(J.calSummaryText(d7, byDay, '2026-12-23'),
  'Ngày 23/12: 0 ca sắp tới');
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)


class CalendarPanelActionsChipLagTest(unittest.TestCase):
    """Lily 2026-12-22: 'Lịch hôm nay thêm các phần giống như đã hẹn.
    Bấm vào rất lag giống video' — thẻ nhắc phải có đủ nút; chip Loại việc trước đây render lại toàn
    bộ hai tab + chạy lại animation bung form mỗi lần bấm nên lag và
    chữ chồng/ghost."""

    def test_calendar_panel_full_actions(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        # Thẻ nhắc truyền withDismiss=true.
        self.assertIn("scheduleItemHtml(it, scheduleActions(it, true))", jobs)
        self.assertNotIn("scheduleActions(it, false)", jobs)
        # Bảo trì có Tìm đường/Gọi trước Đã hoàn thành/Mở/Bỏ qua.
        start = jobs.index("function scheduleActions")
        fn = jobs[start:jobs.index("function renderJobs()", start)]
        maint = fn[fn.index("directionsCallBtns(it.job)"):]
        order = [maint.index(s) for s in (
            "directionsCallBtns(it.job)", "maintDoneBtn(it.job)",
            "openBtn(it.job)", "dismissBtn")]
        self.assertEqual(order, sorted(order))
        # Hẹn giữ đủ Tìm đường/Gọi/Hẹn lại/Huỷ hẹn/Hoàn thành.
        appt = jobs[jobs.index("function appointmentActions"):start]
        for cls in ("directionsCallBtns(j)", "job-reschedule",
                    "job-cancel-appt", "job-complete"):
            self.assertIn(cls, appt)
        # Tìm đường/Gọi dùng chung một helper.
        self.assertIn("function directionsCallBtns(j)", jobs)
        self.assertIn("job-directions", jobs)
        self.assertIn("href=\"tel:' + esc(tel)", jobs)

    def test_planned_chip_tap_no_full_rerender(self):
        www = ROOT / "app/src/main/assets/www"
        jobs = (www / "jobs.js").read_text(encoding="utf-8")
        start = jobs.index("document.querySelectorAll('.job-planned-chip')")
        handler = jobs[start:jobs.index(
            "document.querySelectorAll('.job-directions')", start)]
        # Chỉ đổi draft + class/aria tại chỗ: không render, không collect.
        self.assertIn("draft.plannedType =", handler)
        self.assertIn("classList.toggle('active', on)", handler)
        self.assertIn("setAttribute('aria-pressed'", handler)
        self.assertNotIn("renderJobs", handler)
        self.assertNotIn("collectDraft", handler)
        # Chip có aria-pressed ngay từ markup.
        self.assertIn("aria-pressed=\"' + (draft.plannedType === v)", jobs)
        # Form đang mở render lại không bung animation mở form nữa.
        self.assertIn("const formCardWasOpen = !!document.getElementById('jFormCard');",
                      jobs)
        self.assertIn("formCardWasOpen ? ' data-motion-expanded=\"1\"' : ''", jobs)


class AppointmentNoDismissTest(unittest.TestCase):
    """Lily 2026-12-23: 'Việc đã hẹn tắt tab bỏ qua hôm nay' — Bỏ qua
    hôm nay chỉ còn ở Nhắc bảo trì; việc đã hẹn luôn hiện ở thẻ Việc
    đã hẹn và chuông không trừ hẹn bị bỏ qua (dấu cũ)."""

    def test_no_dismiss_button_for_appointments(self):
        jobs = (ROOT / "app/src/main/assets/www/jobs.js").read_text(
            encoding="utf-8")
        self.assertIn(
            "const dismissBtn = withDismiss && it.type !== 'appointment'",
            jobs)
        # Handler cũng chặn ghi dấu bỏ qua cho hẹn.
        self.assertIn(
            "if (btn.dataset.type === 'appointment') return;", jobs)
        # Ca đã lưu hẹn dùng appointmentActions (không có nút bỏ qua).
        self.assertIn("appt ? appointmentActions(j) : ''", jobs)

    def test_old_appointment_dismiss_mark_ignored(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
const J = require(process.argv[1] + '/jobs.js');
const assert = require('assert');
const now = new Date(2026, 11, 23, 8, 0).getTime();  // Thứ 4 23/12/2026
const appt = J.sanitizeJob({id: 'a', status: 'hen', date: '2026-12-23',
  time: '10:00', customerName: 'Anh Phúc', createdAt: 1});
const maint = J.sanitizeJob({id: 'm', status: 'done',
  date: '2026-09-23', customerName: 'Chị Ngọc',
  nextMaintenanceDate: '2026-12-23', createdAt: 1});
const dismissed = {};
dismissed[J.dismissKeyOf('a', 'appointment')] = '2026-12-23';
dismissed[J.dismissKeyOf('m', 'maintenance')] = '2026-12-23';
// Hẹn vẫn nhắc + tính chuông dù có dấu bỏ qua cũ; bảo trì vẫn ẩn.
const rems = J.activeRemindersOn([appt, maint], dismissed, now);
assert.deepStrictEqual(rems.map(it => it.type), ['appointment']);
assert.strictEqual(J.badgeCount(rems), 1);
// Lịch 7 ngày: hẹn hiện, bảo trì đã bỏ qua ẩn khỏi hôm nay.
const byDay = J.itemsByDay([appt, maint], now, dismissed);
assert.deepStrictEqual(byDay['2026-12-23'].map(it => it.type),
  ['appointment']);
// Dọn dấu: bỏ dấu hẹn cũ, giữ dấu bảo trì hôm nay.
assert.deepStrictEqual(J.pruneDismissed(dismissed, '2026-12-23'),
  {[J.dismissKeyOf('m', 'maintenance')]: '2026-12-23'});
console.log('ok');
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr)


class BrandEntryFilterTest(unittest.TestCase):
    """Bấm thẻ hãng vào Tra cứu (Lily 2026-12-24): hãng chỉ điều hoà
    như Mitsubishi Electric không được hiện loại máy giặt/tủ lạnh
    (Cửa ngang, Inverter/SBS, Tủ đông...); hãng nhiều thiết bị chỉ
    hiện loại máy hãng thực có; số đếm là mã thực khử trùng."""

    def test_brand_entry_and_system_scope_tokens(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        for token in ("function brandDeviceTypes(brandId)",
                      "function enterBrandSearch(brandId, deviceType)",
                      "state.selectedDevice = devices.length === 1 ? devices[0] : 'all';",
                      "enterBrandSearch(card.dataset.brand)",
                      "enterBrandSearch(btn.dataset.homeBrand)",
                      "enterBrandSearch(b.id)",
                      # hàng loại máy lọc theo thiết bị + hãng đang chọn
                      "(state.selectedBrand === 'all' || c.brand === state.selectedBrand)",
                      "const usedSystems = new Set(scopedCodes.map(c => c.systemType)",
                      # số đếm mã thực ở pill model/chung + dòng kết quả
                      "const commonCount = countRealCodes(",
                      "fullModelCounts[m] = countRealCodes([...own, ...inherited]);",
                      "${countRealCodes(filtered)} mã phù hợp"):
            self.assertIn(token, js)
        # lối vào thẻ hãng không còn đặt thiết bị Tất cả vô điều kiện
        self.assertNotIn("state.selectedBrand = card.dataset.brand;", js)

    def test_brand_systems_from_bundled_data(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
global.window = {};
const fs = require('fs');
const path = process.argv[1];
for (const f of ['data/taxonomy.js','data/brands.js','data/codes_residential.js',
  'data/codes_industrial.js','data/codes_ac_blink.js','data/codes_ac_extended.js',
  'data/codes_washer.js','data/codes_fridge.js']) {
  eval(fs.readFileSync(path + '/' + f, 'utf8'));
}
const assert = require('assert');
const infer = c => c.deviceType || (['front_load','top_load'].includes(c.systemType)
  ? 'washer' : ['inverter_fridge','mono_fridge'].includes(c.systemType) ? 'fridge' : 'ac');
const all = [...(window.HVAC_CODES_RESIDENTIAL||[]), ...(window.HVAC_CODES_INDUSTRIAL||[]),
  ...(window.AC_BLINK_CODES||[]), ...(window.AC_EXTENDED_CODES||[]),
  ...(window.WASHER_CODES||[]), ...(window.FRIDGE_CODES||[])]
  .map(c => ({...c, deviceType: infer(c)}));
const devicesOf = b => [...new Set(all.filter(c => c.brand === b).map(c => c.deviceType))].sort();
const systemsOf = b => [...new Set(all.filter(c => c.brand === b).map(c => c.systemType))];
// AC-only: vào hãng chọn luôn Điều Hoà, không loại máy giặt/tủ lạnh
for (const b of ['mitsubishi', 'mhi', 'daikin']) {
  assert.deepStrictEqual(devicesOf(b), ['ac'], b);
  for (const s of ['front_load','top_load','inverter_fridge','mono_fridge','freezer'])
    assert.ok(!systemsOf(b).includes(s), b + ' ' + s);
}
// Nhiều thiết bị: giữ Tất cả nhưng loại máy chỉ của hãng đó
assert.deepStrictEqual(devicesOf('samsung'), ['ac','fridge','washer']);
assert.ok(systemsOf('samsung').includes('front_load'));
// Kangaroo giặt + tủ đông, không điều hoà
assert.ok(!devicesOf('kangaroo').includes('ac'));
console.log('ok', devicesOf('mitsubishi'), devicesOf('samsung'), devicesOf('kangaroo'));
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr + res.stdout)


class BrandDeviceFilterTest(unittest.TestCase):
    """Đang ở Panasonic bấm Máy giặt ra máy giặt Panasonic; hãng không
    có máy giặt/tủ lạnh như Mitsubishi thì ẩn pill thiết bị đó
    (Lily 2026-12-24)."""

    def test_keep_brand_and_hide_device_pills_tokens(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        for token in (
                # hàng thiết bị lọc theo hãng đang chọn
                "const brandDevices = state.selectedBrand !== 'all'",
                "? brandDeviceTypes(state.selectedBrand)",
                "!brandDevices.length || brandDevices.includes(d.id)",
                # đổi thiết bị giữ hãng, chỉ bỏ khi hãng không có thiết bị đó
                "&& !brandDeviceTypes(state.selectedBrand).includes(state.selectedDevice)) {",
                # hàng hãng lọc theo thiết bị bằng dữ liệu mã thực
                "const brandsWithDevice = new Set(codes",
                "if (brandsWithCodes.has(b.id)) return brandsWithDevice.has(b.id);"):
            self.assertIn(token, js)
        # handler pill thiết bị không còn xoá hãng vô điều kiện
        device_handler = js.split("container.querySelectorAll('.sys-pill').forEach(btn => {", 1)[1]
        device_handler = device_handler.split("function updateDevicePillsUI", 1)[0]
        self.assertNotIn("state.selectedBrand = 'all';\n        state.selectedSystem", device_handler)

    def test_panasonic_washer_and_mitsubishi_ac_only_from_data(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
global.window = {};
const fs = require('fs');
const path = process.argv[1];
for (const f of ['data/taxonomy.js','data/brands.js','data/codes_residential.js',
  'data/codes_industrial.js','data/codes_ac_blink.js','data/codes_ac_extended.js',
  'data/codes_washer.js','data/codes_fridge.js']) {
  eval(fs.readFileSync(path + '/' + f, 'utf8'));
}
const assert = require('assert');
const infer = c => c.deviceType || (['front_load','top_load'].includes(c.systemType)
  ? 'washer' : ['inverter_fridge','mono_fridge'].includes(c.systemType) ? 'fridge' : 'ac');
const all = [...(window.HVAC_CODES_RESIDENTIAL||[]), ...(window.HVAC_CODES_INDUSTRIAL||[]),
  ...(window.AC_BLINK_CODES||[]), ...(window.AC_EXTENDED_CODES||[]),
  ...(window.WASHER_CODES||[]), ...(window.FRIDGE_CODES||[])]
  .map(c => ({...c, deviceType: infer(c)}));
const devicesOf = b => [...new Set(all.filter(c => c.brand === b).map(c => c.deviceType))].sort();
// Panasonic đủ 3 thiết bị: bấm Máy giặt giữ hãng vẫn có mã giặt Panasonic
assert.deepStrictEqual(devicesOf('panasonic'), ['ac','fridge','washer']);
assert.ok(all.some(c => c.brand === 'panasonic' && c.deviceType === 'washer'));
// Mitsubishi chỉ điều hoà: pill Máy giặt/Tủ lạnh phải ẩn
assert.deepStrictEqual(devicesOf('mitsubishi'), ['ac']);
assert.deepStrictEqual(devicesOf('mhi'), ['ac']);
console.log('ok', devicesOf('panasonic'), devicesOf('mitsubishi'));
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr + res.stdout)


class BrandDeviceEverywhereTest(unittest.TestCase):
    """Logic hãng/thiết bị áp dụng mọi lối vào, mọi hãng (Lily
    2026-12-24: "Làm cho các hãng luôn đâu phải chỉ ở đó"): thẻ thiết
    bị trang chủ/menu kéo/đèn nháy giữ hãng, nhãn hãng trên thẻ mã ở
    mọi danh sách, picker form lọc chéo hãng-thiết bị, tìm từ trang
    chủ không xoá hãng."""

    def test_all_entry_points_tokens(self):
        js = (ROOT / "app/src/main/assets/www/app.js").read_text(encoding="utf-8")
        for token in (
                # goToDeviceCategory giữ hãng tương thích
                "const hasBlink = getAllCodes().some(c => c.brand === state.selectedBrand",
                "|| (blinkOnly && !hasBlink)) {",
                # nhãn hãng trên thẻ mã bấm được mọi danh sách
                'data-brand-tag="${escapeHtml(item.brand)}"',
                "enterBrandSearch(tag.dataset.brandTag, tag.dataset.brandDevice);",
                "if (deviceType && devices.includes(deviceType)) state.selectedDevice = deviceType;",
                # picker form lọc chéo + đếm mã thực
                "function buildDevicePickerOptions(brandId, selectedValue)",
                "function buildBrandPickerOptions(deviceId, selectedValue)",
                "buildBrandPickerOptions(document.getElementById('cfDevice').value",
                "buildDevicePickerOptions(document.getElementById('cfBrand').value",
                "buildBrandPickerOptions(document.getElementById('sfDevice').value",
                "buildDevicePickerOptions(document.getElementById('sfBrand').value",
                "const realCount = countRealCodes(allCodes.filter(c => c.brand === b.id));",
                # form mặc định khớp hãng đang chọn
                "if (brandDevices.length && !brandDevices.includes(defDev)) defDev = brandDevices[0];"):
            self.assertIn(token, js)
        # goToDeviceCategory + tìm trang chủ không xoá hãng vô điều kiện
        go = js.split("function goToDeviceCategory", 1)[1].split("function switchTab", 1)[0]
        self.assertNotIn("state.selectedBrand = 'all';\n    state.selectedSystem", go)
        home = js.split("homeSearch.addEventListener('keydown'", 1)[1].split("Bottom Navigation", 1)[0]
        self.assertNotIn("state.selectedBrand = 'all';", home)

    def test_every_brand_device_scope_from_data(self):
        www = ROOT / "app/src/main/assets/www"
        script = """
global.window = {};
const fs = require('fs');
const path = process.argv[1];
for (const f of ['data/taxonomy.js','data/brands.js','data/codes_residential.js',
  'data/codes_industrial.js','data/codes_ac_blink.js','data/codes_ac_extended.js',
  'data/codes_washer.js','data/codes_fridge.js']) {
  eval(fs.readFileSync(path + '/' + f, 'utf8'));
}
const assert = require('assert');
const infer = c => c.deviceType || (['front_load','top_load'].includes(c.systemType)
  ? 'washer' : ['inverter_fridge','mono_fridge'].includes(c.systemType) ? 'fridge' : 'ac');
const all = [...(window.HVAC_CODES_RESIDENTIAL||[]), ...(window.HVAC_CODES_INDUSTRIAL||[]),
  ...(window.AC_BLINK_CODES||[]), ...(window.AC_EXTENDED_CODES||[]),
  ...(window.WASHER_CODES||[]), ...(window.FRIDGE_CODES||[])]
  .map(c => ({...c, deviceType: infer(c)}));
const brands = window.HVAC_BRANDS || [];
assert.ok(brands.length >= 34, brands.length);
for (const b of brands) {
  const devices = [...new Set(all.filter(c => c.brand === b.id).map(c => c.deviceType))];
  assert.ok(devices.length >= 1, b.id + ' no codes');
  for (const d of devices)
    assert.ok(['ac','washer','fridge'].includes(d), b.id + ' ' + d);
}
console.log('ok brands', brands.length);
"""
        res = subprocess.run(["node", "-e", script, str(www)],
                             capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, res.stderr + res.stdout)
