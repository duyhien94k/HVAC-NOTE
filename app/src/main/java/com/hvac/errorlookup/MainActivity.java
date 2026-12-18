package com.hvac.errorlookup;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {

    private WebView webView;
    private long lastBackPressTime = 0L;
    private volatile boolean isDownloadingApk = false;
    private volatile boolean pendingInstallAfterPermission = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.setStatusBarColor(Color.parseColor("#111A2E"));
            window.setNavigationBarColor(Color.parseColor("#111A2E"));
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B1120"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("mailto".equalsIgnoreCase(scheme) || "tel".equalsIgnoreCase(scheme)
                        || "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (ActivityNotFoundException e) {
                        Toast.makeText(MainActivity.this, "Không tìm thấy ứng dụng phù hợp", Toast.LENGTH_SHORT).show();
                    }
                    return true;
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");

        setContentView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (pendingInstallAfterPermission && Build.VERSION.SDK_INT >= 26) {
            if (getPackageManager().canRequestPackageInstalls()) {
                pendingInstallAfterPermission = false;
                launchApkInstaller();
            }
        }
    }

    private void evalJs(final String script) {
        if (webView == null) return;
        webView.post(new Runnable() {
            @Override
            public void run() {
                if (webView != null) {
                    webView.evaluateJavascript(script, null);
                }
            }
        });
    }

    private void launchApkInstaller() {
        File apkFile = new File(new File(getCacheDir(), "updates"), "update.apk");
        if (!apkFile.exists()) {
            evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, 'Không tìm thấy file APK đã tải');");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            pendingInstallAfterPermission = true;
            evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(true, 'need_install_permission');");
            try {
                Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(permIntent);
            } catch (Exception e) {
                evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, 'Hãy bật quyền Cài đặt ứng dụng không xác định cho Sổ Tay HVAC');");
            }
            return;
        }
        try {
            Uri contentUri = Uri.parse("content://" + ApkFileProvider.AUTHORITY + "/update.apk");
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(true, 'installing');");
        } catch (Exception e) {
            evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, 'Không mở được trình cài đặt APK');");
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null) {
            webView.evaluateJavascript("window.handleAndroidBack ? window.handleAndroidBack() : 'exit';",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (value != null && value.contains("handled")) {
                            return;
                        }
                        long now = System.currentTimeMillis();
                        if (now - lastBackPressTime < 2000) {
                            finish();
                        } else {
                            lastBackPressTime = now;
                            Toast.makeText(MainActivity.this, "Nhấn Back lần nữa để thoát", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
        } else {
            super.onBackPressed();
        }
    }

    public class AndroidBridge {
        private final Context context;

        public AndroidBridge(Context context) {
            this.context = context;
        }

        @JavascriptInterface
        public void copyToClipboard(String text) {
            ClipboardManager cm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("HVAC Error", text));
            }
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_SUBJECT, title);
            intent.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(intent, "Chia sẻ mã lỗi HVAC");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(chooser);
        }

        @JavascriptInterface
        public boolean openEmail(String to, String subject, String body) {
            try {
                Intent intent = new Intent(Intent.ACTION_SENDTO);
                intent.setData(Uri.parse("mailto:"));
                intent.putExtra(Intent.EXTRA_EMAIL, new String[]{to});
                intent.putExtra(Intent.EXTRA_SUBJECT, subject);
                intent.putExtra(Intent.EXTRA_TEXT, body);
                Intent chooser = Intent.createChooser(intent, "Gửi góp ý qua Email");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String getAppVersion() {
            try {
                return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(final String apkUrl) {
            if (isDownloadingApk) return false;
            if (apkUrl == null || !apkUrl.startsWith("https://")) return false;
            isDownloadingApk = true;
            pendingInstallAfterPermission = false;

            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection conn = null;
                    InputStream in = null;
                    FileOutputStream out = null;
                    try {
                        File dir = new File(context.getCacheDir(), "updates");
                        if (!dir.exists()) dir.mkdirs();
                        File tmpFile = new File(dir, "update.apk.part");
                        File finalFile = new File(dir, "update.apk");

                        String currentUrl = apkUrl;
                        for (int hops = 0; hops < 6; hops++) {
                            URL u = new URL(currentUrl);
                            conn = (HttpURLConnection) u.openConnection();
                            conn.setInstanceFollowRedirects(false);
                            conn.setConnectTimeout(15000);
                            conn.setReadTimeout(25000);
                            conn.setRequestProperty("User-Agent", "SoTayHVAC-Updater/1.0");
                            int code = conn.getResponseCode();
                            if (code == HttpURLConnection.HTTP_MOVED_PERM
                                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                                    || code == HttpURLConnection.HTTP_SEE_OTHER
                                    || code == 307 || code == 308) {
                                String loc = conn.getHeaderField("Location");
                                conn.disconnect();
                                if (loc == null || loc.length() == 0) {
                                    throw new Exception("Redirect location empty");
                                }
                                currentUrl = new URL(u, loc).toString();
                                continue;
                            }
                            if (code < 200 || code >= 300) {
                                throw new Exception("HTTP " + code);
                            }
                            break;
                        }

                        long totalBytes = conn.getContentLength();
                        in = conn.getInputStream();
                        out = new FileOutputStream(tmpFile);

                        byte[] buf = new byte[8192];
                        long downloaded = 0L;
                        int lastPct = -1;
                        long lastNotify = 0L;
                        int read;
                        while ((read = in.read(buf)) != -1) {
                            out.write(buf, 0, read);
                            downloaded += read;
                            int pct = (totalBytes > 0)
                                    ? (int) Math.min(100L, (downloaded * 100L) / totalBytes)
                                    : Math.min(95, (int) (downloaded / 4096));
                            long now = System.currentTimeMillis();
                            if (pct != lastPct && (now - lastNotify >= 70 || pct == 100)) {
                                lastPct = pct;
                                lastNotify = now;
                                evalJs("window.__onApkDownloadProgress && window.__onApkDownloadProgress("
                                        + pct + "," + downloaded + "," + totalBytes + ");");
                            }
                        }
                        out.flush();
                        out.close();
                        out = null;
                        in.close();
                        in = null;

                        if (finalFile.exists()) finalFile.delete();
                        if (!tmpFile.renameTo(finalFile)) {
                            throw new Exception("Không lưu được file APK");
                        }
                        evalJs("window.__onApkDownloadProgress && window.__onApkDownloadProgress(100,"
                                + finalFile.length() + "," + finalFile.length() + ");");
                        launchApkInstaller();
                    } catch (final Exception e) {
                        String msg = e.getMessage() != null ? e.getMessage().replace("'", "") : "Lỗi tải APK";
                        evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, '" + msg + "');");
                    } finally {
                        try { if (out != null) out.close(); } catch (Exception ignored) {}
                        try { if (in != null) in.close(); } catch (Exception ignored) {}
                        if (conn != null) conn.disconnect();
                        isDownloadingApk = false;
                    }
                }
            }).start();
            return true;
        }

        @JavascriptInterface
        public void installCachedApk() {
            launchApkInstaller();
        }

        @JavascriptInterface
        public void vibrate() {
            Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(18);
                }
            }
        }

        @JavascriptInterface
        public void showToast(String msg) {
            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show();
        }
    }
}
