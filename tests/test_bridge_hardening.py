"""Static hardening tests for the Android JavascriptInterface bridge.

The bridge (MainActivity.AndroidBridge) is reachable from any JS running in
the WebView, including OTA-delivered content, so every parameter must be
validated natively: null/empty checks, length caps wide enough for legit
backup/quote payloads, count ranges, CRLF/control-char rejection for email,
parsed-Uri checks for external URLs, safe file names and MIME allowlists.

These tests parse MainActivity.java (no Android SDK needed) and pin:
  * the exact set of 25 @JavascriptInterface methods (none added/removed
    silently, and every one is still referenced from www),
  * the shared validation helpers exist and are actually called,
  * there is no unverified OTA entry point (SHA-256 checked before unzip).

Run from the repo root:

    python3 -m unittest tests.test_bridge_hardening -v
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN_ACTIVITY = (
    ROOT / "app/src/main/java/com/hvac/errorlookup/MainActivity.java"
)
WWW = ROOT / "app/src/main/assets/www"

EXPECTED_METHODS = [
    "copyToClipboard",
    "shareText",
    "openEmail",
    "openExternalUrl",
    "postWorkNotification",
    "postWorkNotificationWithCount",
    "setAppBadgeCount",
    "scheduleAppointmentReminders",
    "requestNotificationPermission",
    "getAppVersion",
    "getPackageName",
    "isPreviewBuild",
    "getAppVersionCode",
    "supportsOtaUpdate",
    "downloadAndApplyOtaVerified",
    "resolveLatestReleaseTag",
    "downloadAndInstallApk",
    "installCachedApk",
    "vibrate",
    "showToast",
    "isSystemDarkMode",
    "setSystemBarsTheme",
    "saveBackupFile",
    "saveBase64Image",
    "saveBase64File",
]

# helper name -> minimum number of call sites (excluding the definition)
EXPECTED_HELPERS = {
    "isValidText": 8,
    "hasControlChars": 5,
    "isValidEmailAddress": 1,
    "clampBadgeCount": 2,
    "isValidTargetVersionCode": 2,
    "isValidVersionLabel": 2,
    "isValidUpdateUrl": 3,
    "isAllowedMapsUrl": 1,
    "sanitizeFileName": 3,
    "normalizeMimeType": 2,
    "isValidBase64Payload": 2,
}


def bridge_methods(source):
    """Map @JavascriptInterface method name -> body text (brace matched)."""
    methods = {}
    pattern = re.compile(
        r"@JavascriptInterface\s+public\s+[\w<>\[\]]+\s+(\w+)\s*\([^)]*\)\s*\{"
    )
    for match in pattern.finditer(source):
        depth = 1
        i = match.end()
        while i < len(source) and depth:
            if source[i] == "{":
                depth += 1
            elif source[i] == "}":
                depth -= 1
            i += 1
        methods[match.group(1)] = source[match.end():i - 1]
    return methods


def int_constant(source, name):
    match = re.search(
        r"static final int %s = ([0-9 *]+);" % re.escape(name), source
    )
    if not match:
        return None
    return eval(match.group(1), {"__builtins__": {}}, {})  # digits and * only


class BridgeHardeningTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = MAIN_ACTIVITY.read_text(encoding="utf-8")
        cls.methods = bridge_methods(cls.source)

    def test_exactly_the_25_bridge_methods(self):
        self.assertEqual(sorted(self.methods), sorted(EXPECTED_METHODS))
        self.assertEqual(len(self.methods), 25)

    def test_every_bridge_method_still_used_by_www(self):
        www_text = "\n".join(
            p.read_text(encoding="utf-8", errors="ignore")
            for p in WWW.rglob("*")
            if p.suffix in (".js", ".html")
        )
        for name in EXPECTED_METHODS:
            self.assertIn(name, www_text, "%s not referenced in www" % name)

    def test_helpers_exist_and_are_called(self):
        for helper, min_calls in EXPECTED_HELPERS.items():
            definitions = len(re.findall(
                r"private static [\w<>\[\]]+ %s\s*\(" % helper, self.source))
            self.assertEqual(definitions, 1, helper)
            calls = len(re.findall(r"\b%s\s*\(" % helper, self.source)) - 1
            self.assertGreaterEqual(
                calls, min_calls,
                "%s called %d times, expected >= %d" % (helper, calls, min_calls))

    def test_length_caps_wide_enough_for_legit_payloads(self):
        # Backup JSON is capped at 10 MB on the JS side; native must accept
        # at least ~12M chars so a legit backup never fails to save.
        self.assertGreaterEqual(
            int_constant(self.source, "MAX_BACKUP_CONTENT_CHARS"),
            12 * 1024 * 1024)
        self.assertGreaterEqual(
            int_constant(self.source, "MAX_CLIPBOARD_CHARS"), 12 * 1024 * 1024)
        self.assertGreaterEqual(
            int_constant(self.source, "MAX_BASE64_IMAGE_CHARS"), 8 * 1024 * 1024)
        self.assertGreaterEqual(
            int_constant(self.source, "MAX_BASE64_FILE_CHARS"), 16 * 1024 * 1024)
        self.assertGreaterEqual(
            int_constant(self.source, "MAX_REMINDERS_JSON_CHARS"), 64 * 1024)
        # ...but every cap exists and is finite/sane.
        for name in (
            "MAX_SHARE_TITLE_CHARS", "MAX_SHARE_TEXT_CHARS",
            "MAX_EMAIL_ADDRESS_CHARS", "MAX_EMAIL_SUBJECT_CHARS",
            "MAX_EMAIL_BODY_CHARS", "MAX_EXTERNAL_URL_CHARS",
            "MAX_NOTIFICATION_TITLE_CHARS", "MAX_NOTIFICATION_BODY_CHARS",
            "MAX_UPDATE_URL_CHARS", "MAX_TARGET_VERSION_CHARS",
            "MAX_FILE_NAME_CHARS", "MAX_TOAST_CHARS", "MAX_MIME_CHARS",
        ):
            value = int_constant(self.source, name)
            self.assertIsNotNone(value, name)
            self.assertGreater(value, 0, name)
            self.assertLessEqual(value, 100000, name)

    def test_count_and_badge_clamped_to_range(self):
        self.assertEqual(int_constant(self.source, "MAX_BADGE_COUNT"), 9999)
        self.assertIn("clampBadgeCount(count)",
                      self.methods["postWorkNotificationWithCount"])
        self.assertIn("clampBadgeCount(count)",
                      self.methods["setAppBadgeCount"])
        self.assertIn("Math.min(count, MAX_BADGE_COUNT)", self.source)

    def test_text_entry_points_validate(self):
        self.assertIn("isValidText(text, MAX_CLIPBOARD_CHARS",
                      self.methods["copyToClipboard"])
        self.assertIn("isValidText(text, MAX_SHARE_TEXT_CHARS",
                      self.methods["shareText"])
        self.assertIn("isValidText(msg, MAX_TOAST_CHARS",
                      self.methods["showToast"])
        self.assertIn("MAX_NOTIFICATION_TITLE_CHARS",
                      self.methods["postWorkNotificationWithCount"])
        self.assertIn("MAX_NOTIFICATION_BODY_CHARS",
                      self.methods["postWorkNotificationWithCount"])
        self.assertIn("isValidText(json, MAX_REMINDERS_JSON_CHARS",
                      self.methods["scheduleAppointmentReminders"])

    def test_email_blocks_crlf_and_caps_fields(self):
        body = self.methods["openEmail"]
        self.assertIn("isValidEmailAddress(to)", body)
        self.assertIn("hasControlChars(subject, false)", body)
        self.assertIn("MAX_EMAIL_SUBJECT_CHARS", body)
        self.assertIn("MAX_EMAIL_BODY_CHARS", body)
        # Address helper itself rejects control chars and requires a dot.
        self.assertIn("hasControlChars(to, false)", self.source)

    def test_external_url_parses_uri_components(self):
        body = self.methods["openExternalUrl"]
        self.assertIn("isAllowedMapsUrl(url)", body)
        # Old raw prefix check must be gone.
        self.assertNotIn('url.startsWith("https://www.google.com/maps/")',
                         self.source)
        for token in (
            'uri.getScheme()', 'uri.getHost()', 'uri.getUserInfo()',
            'uri.getPort()', 'path.startsWith("/maps/")',
            '"www.google.com".equalsIgnoreCase(uri.getHost())',
        ):
            self.assertIn(token, self.source)

    def test_no_unverified_ota_entry_point(self):
        # The only OTA bridge method is the verified one (the javadoc
        # mentions the removed unverified name, so match definitions).
        self.assertIsNone(re.search(
            r"public\s+\w+\s+downloadAndApplyOta\s*\(", self.source))
        self.assertNotIn("downloadAndApplyOta", [
            name for name in self.methods
            if name != "downloadAndApplyOtaVerified"])
        ota = self.methods["downloadAndApplyOtaVerified"]
        self.assertIn("[0-9a-f]{64}", ota)
        # Hash comparison happens before the zip is opened for extraction.
        self.assertLess(
            self.source.index("UpdatePolicy.sha256Hex(zipFile)"),
            self.source.index("new ZipInputStream"))
        # Downgrade block stays in native code.
        self.assertIn(
            "targetCode <= Math.max(getInstalledVersionCode(), currentOtaCode)",
            self.source)

    def test_ota_and_apk_params_capped(self):
        ota = self.methods["downloadAndApplyOtaVerified"]
        for token in ("isValidUpdateUrl(zipUrl)",
                      "isValidVersionLabel(targetVer)",
                      "isValidTargetVersionCode(targetCode)"):
            self.assertIn(token, ota)
        self.assertIn("isValidUpdateUrl(apkUrl)",
                      self.methods["downloadAndInstallApk"])
        cap = int_constant(self.source, "MAX_TARGET_VERSION_CODE")
        self.assertIsNotNone(cap)
        self.assertGreater(cap, 1000)
        self.assertLess(cap, 2_147_483_647)

    def test_save_methods_sanitize_name_and_mime(self):
        for name in ("saveBackupFile", "saveBase64Image", "saveBase64File"):
            self.assertIn("sanitizeFileName(fileName)", self.methods[name], name)
        self.assertIn("normalizeMimeType(mimeType",
                      self.methods["saveBackupFile"])
        self.assertIn("normalizeMimeType(mimeType",
                      self.methods["saveBase64File"])
        self.assertIn("isValidBase64Payload(base64Data, MAX_BASE64_IMAGE_CHARS)",
                      self.methods["saveBase64Image"])
        self.assertIn("isValidBase64Payload(base64Data, MAX_BASE64_FILE_CHARS)",
                      self.methods["saveBase64File"])
        self.assertIn("MAX_BACKUP_CONTENT_CHARS",
                      self.methods["saveBackupFile"])
        # All-dots file names are rejected, leading dots stripped.
        self.assertIn('safe.replace(".", "").length() == 0', self.source)
        # MIME allowlists cover legit types, never HTML or APK installs.
        for mime in ('"application/json"', '"application/pdf"',
                     '"application/vnd.openxmlformats-officedocument'
                     '.spreadsheetml.sheet"'):
            self.assertIn(mime, self.source)
        bridge = self.source[self.source.index("class AndroidBridge"):]
        self.assertNotIn('"text/html"', bridge)
        self.assertNotIn('"application/vnd.android.package-archive"', bridge)


if __name__ == "__main__":
    unittest.main()
