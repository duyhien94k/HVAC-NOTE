"""P0 tests: storage.js (không nuốt lỗi), backup-crypto.js (AES-GCM/PBKDF2),
cảnh báo riêng tư backup, bỏ khóa zoom, render mã lỗi theo đợt.

Chạy logic thật bằng Node; kiểm tra wiring bằng đọc file tĩnh.
"""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "app/src/main/assets/www"

NODE_SCRIPT = r"""
const storage = require(process.argv[1]);
const cryptoApi = require(process.argv[2]);
const out = {};

function fakeBackend(behavior) {
  const map = new Map();
  return {
    map,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { if (behavior) behavior(k, v); map.set(k, String(v)); },
    removeItem: k => map.delete(k)
  };
}
function quotaError() {
  const e = new Error('quota'); e.name = 'QuotaExceededError'; e.code = 22; return e;
}

(async () => {
  // --- storage: lưu/đọc bình thường ---
  const okBackend = fakeBackend(null);
  const okStore = storage.createStorage(okBackend);
  out.saveOk = okStore.saveJSON('k', { a: 1 });
  out.loadOk = okStore.loadJSON('k', null);

  // --- storage: QuotaExceededError -> false + thông báo tiếng Việt riêng ---
  const quotaEvents = [];
  const quotaStore = storage.createStorage(fakeBackend(() => { throw quotaError(); }));
  quotaStore.setErrorHandler(d => quotaEvents.push(d));
  out.saveQuota = quotaStore.saveJSON('jobs', [1, 2, 3]);
  out.quotaDetail = quotaEvents[0] || null;
  out.quotaLastError = quotaStore.getLastError();

  // --- storage: lỗi thường -> false + thông báo khác quota ---
  const genericEvents = [];
  const genericStore = storage.createStorage(fakeBackend(() => {
    const e = new Error('boom'); e.name = 'SecurityError'; throw e;
  }));
  genericStore.setErrorHandler(d => genericEvents.push(d));
  out.saveGeneric = genericStore.saveJSON('jobs', []);
  out.genericDetail = genericEvents[0] || null;

  // --- storage: isQuotaError phân biệt đúng ---
  out.isQuotaName = storage.isQuotaError(quotaError());
  out.isQuotaCode1014 = storage.isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED', code: 1014 });
  out.isQuotaGeneric = storage.isQuotaError(new Error('x'));

  // --- storage: saveMany lỗi giữa chừng -> quay lui, không ghi một phần ---
  const partialBackend = fakeBackend(k => { if (k === 'b') throw quotaError(); });
  partialBackend.map.set('a', '"old-a"');
  const partialEvents = [];
  const partialStore = storage.createStorage(partialBackend);
  partialStore.setErrorHandler(d => partialEvents.push(d));
  out.saveManyOk = partialStore.saveMany([['a', 'new-a'], ['b', 'new-b'], ['c', 'new-c']]);
  out.saveManyA = partialBackend.map.get('a');       // phải quay về old-a
  out.saveManyCHas = partialBackend.map.has('c');    // chưa từng ghi
  out.saveManyEvents = partialEvents.length;         // báo lỗi đúng 1 lần

  // --- crypto: round-trip ---
  const plain = 'HVACZ1:du-lieu-khach-hang-0909000111';
  const token = await cryptoApi.encryptText(plain, 'mat-khau-dung');
  out.tokenPrefix = token.startsWith('HVACENC1:');
  out.tokenLeaksPlain = token.includes('0909000111');
  out.roundTrip = await cryptoApi.decryptText(token, 'mat-khau-dung');
  out.iterations = cryptoApi.ITERATIONS;
  // salt/iv ngẫu nhiên: mã hoá 2 lần cho token khác nhau
  const token2 = await cryptoApi.encryptText(plain, 'mat-khau-dung');
  out.randomSaltIv = token !== token2;

  // --- crypto: sai mật khẩu -> lỗi, không trả dữ liệu ---
  try {
    await cryptoApi.decryptText(token, 'mat-khau-sai');
    out.wrongPassword = 'NO-ERROR';
  } catch (e) { out.wrongPassword = e.code || e.message; }

  // --- crypto: sửa 1 byte ciphertext -> lỗi xác thực GCM ---
  const payload = cryptoApi.base64UrlToBytes(token.slice('HVACENC1:'.length));
  payload[payload.length - 1] ^= 0x01;
  const tampered = 'HVACENC1:' + cryptoApi.bytesToBase64Url(payload);
  try {
    await cryptoApi.decryptText(tampered, 'mat-khau-dung');
    out.tampered = 'NO-ERROR';
  } catch (e) { out.tampered = e.code || e.message; }

  // --- crypto: thiếu mật khẩu / token hỏng ---
  try { await cryptoApi.decryptText(token, ''); out.noPassword = 'NO-ERROR'; }
  catch (e) { out.noPassword = e.code || e.message; }
  try { await cryptoApi.decryptText('HVACENC1:!!!', 'x'); out.badToken = 'NO-ERROR'; }
  catch (e) { out.badToken = e.code || e.message; }

  console.log(JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
"""


@unittest.skipUnless(shutil.which("node"), "node not available")
class StorageCryptoNodeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        result = subprocess.run(
            ["node", "-e", NODE_SCRIPT,
             str(WWW / "storage.js"), str(WWW / "backup-crypto.js")],
            capture_output=True, text=True, timeout=120,
        )
        assert result.returncode == 0, result.stderr
        cls.out = json.loads(result.stdout)

    def test_save_load_ok(self):
        self.assertIs(self.out["saveOk"], True)
        self.assertEqual(self.out["loadOk"], {"a": 1})

    def test_quota_error_not_swallowed(self):
        self.assertIs(self.out["saveQuota"], False)
        detail = self.out["quotaDetail"]
        self.assertTrue(detail["quota"])
        self.assertIn("Bộ nhớ máy đã đầy", detail["message"])
        self.assertEqual(self.out["quotaLastError"]["errorName"],
                         "QuotaExceededError")

    def test_generic_error_distinguished(self):
        self.assertIs(self.out["saveGeneric"], False)
        detail = self.out["genericDetail"]
        self.assertFalse(detail["quota"])
        self.assertIn("Không lưu được dữ liệu", detail["message"])
        self.assertNotIn("đã đầy", detail["message"])

    def test_is_quota_error(self):
        self.assertTrue(self.out["isQuotaName"])
        self.assertTrue(self.out["isQuotaCode1014"])
        self.assertFalse(self.out["isQuotaGeneric"])

    def test_save_many_rolls_back(self):
        self.assertIs(self.out["saveManyOk"], False)
        self.assertEqual(self.out["saveManyA"], '"old-a"')
        self.assertFalse(self.out["saveManyCHas"])
        self.assertEqual(self.out["saveManyEvents"], 1)

    def test_crypto_round_trip(self):
        self.assertTrue(self.out["tokenPrefix"])
        self.assertFalse(self.out["tokenLeaksPlain"])
        self.assertEqual(self.out["roundTrip"],
                         "HVACZ1:du-lieu-khach-hang-0909000111")
        self.assertGreaterEqual(self.out["iterations"], 150000)
        self.assertTrue(self.out["randomSaltIv"])

    def test_crypto_wrong_password_and_tamper(self):
        self.assertEqual(self.out["wrongPassword"], "HVAC_DECRYPT_FAILED")
        self.assertEqual(self.out["tampered"], "HVAC_DECRYPT_FAILED")
        self.assertEqual(self.out["noPassword"],
                         "HVAC_ENCRYPTED_NEEDS_PASSWORD")
        self.assertEqual(self.out["badToken"], "HVAC_ENCRYPTED_FORMAT")


class WiringTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = (WWW / "index.html").read_text(encoding="utf-8")
        cls.app = (WWW / "app.js").read_text(encoding="utf-8")
        cls.jobs = (WWW / "jobs.js").read_text(encoding="utf-8")
        cls.quote = (WWW / "quote.js").read_text(encoding="utf-8")
        cls.sw = (WWW / "sw.js").read_text(encoding="utf-8")

    def test_storage_and_crypto_load_before_app_jobs_quote(self):
        pos = {name: self.index.index(f'src="{name}"')
               for name in ("storage.js", "backup-crypto.js",
                            "quote.js", "jobs.js", "app.js")}
        self.assertLess(pos["storage.js"], pos["quote.js"])
        self.assertLess(pos["storage.js"], pos["jobs.js"])
        self.assertLess(pos["storage.js"], pos["app.js"])
        self.assertLess(pos["backup-crypto.js"], pos["app.js"])

    def test_sw_caches_new_files(self):
        self.assertIn("'./storage.js'", self.sw)
        self.assertIn("'./backup-crypto.js'", self.sw)

    def test_no_zoom_lock(self):
        self.assertNotIn("maximum-scale", self.index)
        self.assertNotIn("user-scalable", self.index)

    def test_plaintext_backup_warning_on_every_export_path(self):
        self.assertIn("confirmPlaintextExport", self.app)
        self.assertIn("Cảnh báo riêng tư", self.app)
        # Mỗi đường xuất/chia sẻ đều qua cảnh báo: tạo QR, copy, tải file,
        # lưu/gửi ảnh QR (refreshBackupQrExport tự cảnh báo khi tạo QR).
        for handler in ("btnGenerateBackupQr", "btnCopyBackupCode",
                        "btnDownloadBackupJson", "btnSaveQrPng"):
            idx = self.app.index(handler)
            self.assertIn("confirmPlaintextExport",
                          self.app[idx:idx + 600], handler)
        # Không tự hiện QR văn bản thuần khi mở tab xuất.
        self.assertIn("if (tab === 'export') resetBackupExport(false);",
                      self.app)

    def test_encrypted_backup_ui_and_restore_password(self):
        for el_id in ("backupEncryptToggle", "backupEncryptPassword",
                      "backupEncryptPassword2", "backupRestorePassword",
                      "btnGenerateBackupQr"):
            self.assertIn(f'id="{el_id}"', self.index)
        self.assertIn("HVACENC1:", self.app)
        self.assertIn("decryptText", self.app)
        self.assertIn("encryptText", self.app)
        # Backup cũ vẫn đọc được.
        self.assertIn("HVACZ1:", self.app)
        self.assertIn("HVACB1:", self.app)

    def test_important_saves_check_result(self):
        self.assertIn("if (!saveJSON(JOBS_KEY, sortJobs(jobs)))", self.jobs)
        self.assertIn("if (!saveJSON(QUOTES_KEY, list.slice(0, 200)))",
                      self.quote)
        self.assertIn(
            "if (!saveJSON(CUSTOMER_KEY, upsertCustomer(savedCustomers(), cust, Date.now(), null)))",
            self.quote)
        self.assertIn("if (!applyBackupObject(", self.app)
        # applyBackupData của jobs/quote trả boolean cho app quay lui.
        self.assertIn("return false; // app.js", self.jobs)
        self.assertIn("saveMany", self.quote)

    def test_code_list_renders_in_batches_with_debounce(self):
        m = re.search(r"const CODE_RENDER_BATCH = (\d+);", self.app)
        self.assertIsNotNone(m)
        self.assertEqual(int(m.group(1)), 100)
        self.assertIn("filtered.slice(0, codeRenderLimit)", self.app)
        self.assertIn("btnCodeLoadMore", self.app)
        self.assertIn("Xem thêm mã lỗi", self.app)
        # Debounce tìm kiếm.
        self.assertIn("searchDebounceTimer", self.app)
        self.assertRegex(self.app, r"setTimeout\(\(\) => \{\s+"
                                   r"searchDebounceTimer = null;\s+"
                                   r"renderCodeList\(\);\s+\}, 180\)")


if __name__ == "__main__":
    unittest.main()
