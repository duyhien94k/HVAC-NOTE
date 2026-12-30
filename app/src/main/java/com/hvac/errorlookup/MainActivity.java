package com.hvac.errorlookup;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public class MainActivity extends Activity {

    private static final String OTA_PREFS = "hvac_ota_prefs";
    private static final String KEY_OTA_VER = "ota_version";
    private static final String KEY_OTA_CODE = "ota_code";
    // Trần dung lượng cập nhật: gói OTA hiện tại chỉ vài MB, các giới hạn
    // này đủ rộng cho tăng trưởng dữ liệu nhưng chặn tải/giải nén vô hạn
    // (zip bomb) làm đầy bộ nhớ máy.
    private static final long MAX_OTA_ZIP_BYTES = 20L * 1024L * 1024L;
    private static final long MAX_OTA_EXTRACTED_BYTES = 50L * 1024L * 1024L;
    private static final int MAX_OTA_ENTRIES = 500;
    private static final long MAX_APK_BYTES = 50L * 1024L * 1024L;
    private static final int REQUEST_FILE_CHOOSER = 1001;
    private static final int REQUEST_CAMERA_PERMISSION = 1002;
    private static final int REQUEST_LOCATION_PERMISSION = 1003;
    private static final int REQUEST_NOTIFICATION_PERMISSION = 1004;
    private static final String WORK_CHANNEL_ID = "nhac_cong_viec";
    private static final int WORK_NOTIFICATION_ID = 4201;
    // Lily 2026-12-22: bỏ thông báo chung "N việc cần chú ý" trong ngăn
    // thông báo. Chỉ còn thử badge qua provider/broadcast của launcher;
    // các id kênh cũ giữ lại để xoá kênh + huỷ thông báo cũ khi mở app.
    private static final String BADGE_CHANNEL_ID = "badge_cong_viec_v3";
    private static final String BADGE_OLD_CHANNEL_ID = "badge_cong_viec_v2";
    private static final String KEY_BADGE_COUNT = "app_badge_count";
    private static final int BADGE_NOTIFICATION_ID = 4202;
    private String pendingNotifTitle = null;
    private String pendingNotifBody = null;
    private int pendingNotifCount = 0;

    private WebView webView;
    private android.widget.FrameLayout rootView;
    private long lastBackPressTime = 0L;
    private volatile boolean isDownloadingApk = false;
    private volatile boolean pendingInstallAfterPermission = false;
    private volatile String currentApkFileName = null;
    private ValueCallback<Uri[]> filePathCallback = null;
    private PermissionRequest pendingPermissionRequest = null;
    private GeolocationPermissions.Callback pendingGeoCallback = null;
    private String pendingGeoOrigin = null;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        boolean initialDark = isDeviceInDarkMode(getResources().getConfiguration());
        applySystemBarsTheme(!initialDark);

        // Dọn các file APK tạm cũ trong cache
        clearUpdateCacheDir();

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor(initialDark ? "#071324" : "#F3F7FC"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        // The bundled/OTA pages only need their own file:// assets plus CORS-enabled
        // HTTPS JSON (GitHub Pages / GitHub API both send Access-Control-Allow-Origin: *).
        // Keep file origins isolated from other files and from arbitrary web origins,
        // especially because AndroidBridge exposes powerful native actions to JS.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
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
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams fileChooserParams) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
                    startActivityForResult(Intent.createChooser(intent, "Chọn file sao lưu (.json)"), REQUEST_FILE_CHOOSER);
                    return true;
                } catch (Exception e) {
                    if (filePathCallback != null) {
                        filePathCallback.onReceiveValue(null);
                        filePathCallback = null;
                    }
                    Toast.makeText(MainActivity.this, "Không mở được trình chọn tệp", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(final String origin,
                    final GeolocationPermissions.Callback callback) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        boolean granted = Build.VERSION.SDK_INT < 23
                                || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                        if (granted) {
                            callback.invoke(origin, true, false);
                            return;
                        }
                        if (pendingGeoCallback != null) {
                            pendingGeoCallback.invoke(pendingGeoOrigin, false, false);
                        }
                        pendingGeoCallback = callback;
                        pendingGeoOrigin = origin;
                        requestPermissions(new String[]{
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION},
                                REQUEST_LOCATION_PERMISSION);
                    }
                });
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        String[] resources = request.getResources();
                        boolean needsCamera = false;
                        for (int i = 0; i < resources.length; i++) {
                            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[i])) {
                                needsCamera = true;
                                break;
                            }
                        }
                        if (needsCamera && Build.VERSION.SDK_INT >= 23
                                && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                            if (pendingPermissionRequest != null) {
                                pendingPermissionRequest.deny();
                            }
                            pendingPermissionRequest = request;
                            requestPermissions(new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA_PERMISSION);
                            return;
                        }
                        request.grant(resources);
                    }
                });
            }
        });
        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");

        // targetSdk 35 enforces edge-to-edge; keep the WebView clear of the
        // status/navigation bars by padding a root container with the
        // system bar insets. getSystemWindowInset*() returns 0 under
        // enforced edge-to-edge, so use WindowInsets.Type on API 30+.
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        rootView = root;
        // The inset padding above/below the WebView exposes this root
        // background as the status/navigation bar strips (edge-to-edge,
        // targetSdk 35), so it must follow the app theme and match the
        // header/bottom-nav colour (--bg-elevated in styles.css).
        // applySystemBarsTheme() recolours it whenever JS applies a theme;
        // seed it from the device mode for the first frame.
        root.setBackgroundColor(Color.parseColor(initialDark ? "#0B1B33" : "#FFFFFF"));
        root.addView(webView, new android.widget.FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public android.view.WindowInsets onApplyWindowInsets(View v, android.view.WindowInsets insets) {
                int top;
                int bottom;
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    android.graphics.Insets bars = insets.getInsets(
                            android.view.WindowInsets.Type.systemBars());
                    top = bars.top;
                    bottom = bars.bottom;
                } else {
                    top = insets.getSystemWindowInsetTop();
                    bottom = insets.getSystemWindowInsetBottom();
                }
                v.setPadding(0, top, 0, bottom);
                // Consume the insets: otherwise the WebView also exposes
                // them as CSS env(safe-area-inset-*) and the header/bottom
                // nav get double padding.
                return android.view.WindowInsets.CONSUMED;
            }
        });

        setContentView(root);
        root.requestApplyInsets();
        String startUrl = resolveStartUrl();
        if (getIntent() != null && getIntent().getBooleanExtra("open_work_tab", false)) {
            startUrl += "?open=work";
        }
        webView.loadUrl(startUrl);
    }

    // Preview builds (package *.preview / versionName chứa "preview") không bao giờ
    // được nhận OTA/APK update: gói release sẽ ghi đè www đang thử nghiệm.
    private boolean isPreviewBuildInternal() {
        try {
            String pkg = getPackageName();
            if (pkg != null && pkg.endsWith(".preview")) return true;
            String ver = getPackageManager().getPackageInfo(pkg, 0).versionName;
            return ver != null && ver.toLowerCase().contains("preview");
        } catch (Exception e) {
            return false;
        }
    }

    private int getInstalledVersionCode() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private String resolveStartUrl() {
        try {
            SharedPreferences prefs = getSharedPreferences(OTA_PREFS, MODE_PRIVATE);
            int otaCode = prefs.getInt(KEY_OTA_CODE, 0);
            int apkCode = getInstalledVersionCode();
            File otaDir = new File(getFilesDir(), "ota_www");
            File otaIndex = new File(otaDir, "index.html");
            File otaAppJs = new File(otaDir, "app.js");

            if (isPreviewBuildInternal()) {
                // Preview luôn chạy www đóng gói trong APK; xoá OTA cũ nếu từng lỡ áp dụng.
                if (otaDir.exists()) deleteRecursive(otaDir);
                prefs.edit().remove(KEY_OTA_CODE).remove(KEY_OTA_VER).apply();
                return "file:///android_asset/www/index.html";
            }
            if (otaCode > apkCode && otaIndex.exists() && otaAppJs.exists()) {
                return Uri.fromFile(otaIndex).toString();
            }
            if (otaCode > 0 && apkCode >= otaCode && otaDir.exists()) {
                deleteRecursive(otaDir);
                prefs.edit().remove(KEY_OTA_CODE).remove(KEY_OTA_VER).apply();
            }
        } catch (Exception ignored) {}
        return "file:///android_asset/www/index.html";
    }

    private void deleteRecursive(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (int i = 0; i < children.length; i++) {
                    deleteRecursive(children[i]);
                }
            }
        }
        try {
            target.delete();
        } catch (Exception ignored) {}
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Áp lại số badge gần nhất mỗi lần app trở lại foreground (đồng
        // thời huỷ thông báo badge chung cũ nếu còn), JS sẽ đồng bộ số
        // mới ngay sau khi render.
        try {
            SharedPreferences prefs = getSharedPreferences(OTA_PREFS, MODE_PRIVATE);
            if (prefs.contains(KEY_BADGE_COUNT)) {
                setAppBadgeCountInternal(prefs.getInt(KEY_BADGE_COUNT, 0));
            }
        } catch (Exception ignored) {
        }
        if (pendingInstallAfterPermission && Build.VERSION.SDK_INT >= 26) {
            if (getPackageManager().canRequestPackageInstalls()) {
                pendingInstallAfterPermission = false;
                launchApkInstaller();
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE_CHOOSER) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null) {
                    Uri dataUri = data.getData();
                    if (dataUri != null) {
                        results = new Uri[]{dataUri};
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        results = new Uri[]{data.getClipData().getItemAt(0).getUri()};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQUEST_CAMERA_PERMISSION) {
            PermissionRequest req = pendingPermissionRequest;
            pendingPermissionRequest = null;
            if (req != null) {
                if (grantResults != null && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                    req.grant(req.getResources());
                } else {
                    req.deny();
                    Toast.makeText(this, "Cần cấp quyền Camera để quét mã QR", Toast.LENGTH_SHORT).show();
                }
            }
            return;
        }
        if (requestCode == REQUEST_LOCATION_PERMISSION) {
            GeolocationPermissions.Callback cb = pendingGeoCallback;
            String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            if (cb != null) {
                boolean granted = false;
                if (grantResults != null) {
                    for (int r : grantResults) {
                        if (r == PackageManager.PERMISSION_GRANTED) granted = true;
                    }
                }
                cb.invoke(origin, granted, false);
                if (!granted) {
                    Toast.makeText(this, "Cần cấp quyền Vị trí để định vị địa chỉ khách", Toast.LENGTH_SHORT).show();
                }
            }
            return;
        }
        if (requestCode == REQUEST_NOTIFICATION_PERMISSION) {
            boolean granted = grantResults != null && grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted && pendingNotifTitle != null) {
                postWorkNotificationInternal(pendingNotifTitle, pendingNotifBody, pendingNotifCount);
            } else if (!granted) {
                Toast.makeText(this, "Chưa cấp quyền Thông báo — nhắc việc vẫn hiện trong app", Toast.LENGTH_SHORT).show();
            }
            pendingNotifTitle = null;
            pendingNotifBody = null;
            pendingNotifCount = 0;
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    private boolean hasNotificationPermission() {
        return Build.VERSION.SDK_INT < 33
                || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    // Icon nhỏ cho thông báo phải là drawable đơn sắc hợp lệ; icon launcher
    // (mipmap/adaptive) có thể bị SystemUI/ColorOS loại bỏ khiến notify()
    // không để lại thông báo nào trong ngăn. Dùng ic_stat_badge riêng,
    // không tìm thấy thì lùi về icon hệ thống để không bao giờ bằng 0.
    private int notificationSmallIcon() {
        int id = getResources().getIdentifier("ic_stat_badge", "drawable", getPackageName());
        return id != 0 ? id : android.R.drawable.ic_dialog_info;
    }

    // Thông báo nhắc công việc trên điện thoại; chạm vào mở app (tab Công việc
    // hiện sẵn lịch + thẻ nhắc khi mở lại). Kênh riêng "Nhắc công việc" để
    // người dùng tắt/mở trong Cài đặt máy; bản preview dùng kênh của riêng nó
    // vì khác package.
    private PendingIntent openWorkPendingIntent(int requestCode) {
        Intent open = new Intent(this, MainActivity.class);
        open.putExtra("open_work_tab", true);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getActivity(this, requestCode, open, piFlags);
    }

    private boolean postWorkNotificationInternal(String title, String body, int count) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(
                        WORK_CHANNEL_ID, "Nhắc công việc", NotificationManager.IMPORTANCE_DEFAULT);
                channel.setDescription("Nhắc hẹn việc / bảo trì đến hạn");
                channel.setShowBadge(true);
                nm.createNotificationChannel(channel);
            }
            Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, WORK_CHANNEL_ID)
                    : new Notification.Builder(this);
            builder.setSmallIcon(notificationSmallIcon())
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setContentIntent(openWorkPendingIntent(WORK_NOTIFICATION_ID))
                    .setNumber(Math.max(count, 0))
                    .setAutoCancel(true);
            if (Build.VERSION.SDK_INT >= 26) {
                builder.setBadgeIconType(Notification.BADGE_ICON_SMALL);
            }
            Notification notification = builder.build();
            applyXiaomiBadge(notification, Math.max(count, 0));
            nm.notify(WORK_NOTIFICATION_ID, notification);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // Cập nhật số badge trên icon app qua provider/broadcast riêng của
    // từng launcher (Samsung, Sony, HTC, LG, Huawei, OPPO, vivo, Xiaomi).
    // Lily 2026-12-22: KHÔNG đăng thông báo chung "N việc cần chú ý" nữa
    // (xấu ngăn thông báo, ColorOS cũng không hiện số) — mỗi lần đồng bộ
    // đều huỷ thông báo badge cũ (4202) và xoá các kênh badge cũ để máy
    // đã cài bản trước tự sạch. Chuông trong app, nhắc việc và nhắc giờ
    // hẹn trước 1 giờ không đổi. count <= 0 thì xoá badge mọi nơi.
    private boolean setAppBadgeCountInternal(int count) {
        int badge = Math.max(count, 0);
        try {
            getSharedPreferences(OTA_PREFS, MODE_PRIVATE).edit()
                    .putInt(KEY_BADGE_COUNT, badge).apply();
        } catch (Exception ignored) {
        }
        boolean applied = applyLauncherBadges(badge);
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(BADGE_NOTIFICATION_ID);
                if (Build.VERSION.SDK_INT >= 26) {
                    try { nm.deleteNotificationChannel(BADGE_CHANNEL_ID); } catch (Exception ignored) {}
                    try { nm.deleteNotificationChannel(BADGE_OLD_CHANNEL_ID); } catch (Exception ignored) {}
                    try { nm.deleteNotificationChannel("badge_cong_viec"); } catch (Exception ignored) {}
                }
            }
        } catch (Exception ignored) {
        }
        return applied;
    }

    // Xiaomi/HyperOS: reflection vào Notification.extraNotification
    // .setMessageCount(n) — cách duy nhất launcher Xiaomi hiện số.
    private void applyXiaomiBadge(Notification notification, int count) {
        try {
            java.lang.reflect.Field field =
                    notification.getClass().getDeclaredField("extraNotification");
            Object extra = field.get(notification);
            java.lang.reflect.Method method = extra.getClass()
                    .getDeclaredMethod("setMessageCount", int.class);
            method.invoke(extra, count);
        } catch (Exception ignored) {
        }
    }

    private boolean applyLauncherBadges(int count) {
        boolean applied = false;
        String pkg = getPackageName();
        String cls = MainActivity.class.getName();
        // Samsung + LG: broadcast BADGE_COUNT_UPDATE.
        try {
            Intent intent = new Intent("android.intent.action.BADGE_COUNT_UPDATE");
            intent.putExtra("badge_count", count);
            intent.putExtra("badge_count_package_name", pkg);
            intent.putExtra("badge_count_class_name", cls);
            sendBroadcast(intent);
            applied = true;
        } catch (Exception ignored) {
        }
        // Samsung: badge provider.
        try {
            Uri uri = Uri.parse("content://com.sec.badge/apps");
            ContentValues values = new ContentValues();
            values.put("package", pkg);
            values.put("class", cls);
            values.put("badgecount", count);
            int updated = getContentResolver().update(uri, values,
                    "package=? AND class=?", new String[]{pkg, cls});
            if (updated == 0 && count > 0) {
                getContentResolver().insert(uri, values);
            }
            applied = true;
        } catch (Exception ignored) {
        }
        // Sony.
        try {
            Intent intent = new Intent("com.sonyericsson.home.action.UPDATE_BADGE");
            intent.putExtra("com.sonyericsson.home.intent.extra.badge.ACTIVITY_NAME", cls);
            intent.putExtra("com.sonyericsson.home.intent.extra.badge.SHOW_MESSAGE", count > 0);
            intent.putExtra("com.sonyericsson.home.intent.extra.badge.MESSAGE", String.valueOf(count));
            intent.putExtra("com.sonyericsson.home.intent.extra.badge.PACKAGE_NAME", pkg);
            sendBroadcast(intent);
            applied = true;
        } catch (Exception ignored) {
        }
        // HTC.
        try {
            Intent intent = new Intent("com.htc.launcher.action.UPDATE_SHORTCUT");
            intent.putExtra("packagename", pkg);
            intent.putExtra("count", count);
            sendBroadcast(intent);
            applied = true;
        } catch (Exception ignored) {
        }
        // vivo.
        try {
            Intent intent = new Intent("launcher.action.CHANGE_APPLICATION_NOTIFICATION_NUM");
            intent.putExtra("packageName", pkg);
            intent.putExtra("className", cls);
            intent.putExtra("notificationNum", count);
            sendBroadcast(intent);
            applied = true;
        } catch (Exception ignored) {
        }
        // Huawei: badge provider.
        try {
            Bundle extras = new Bundle();
            extras.putString("package", pkg);
            extras.putString("class", cls);
            extras.putInt("badgecount", count);
            getContentResolver().call(
                    Uri.parse("content://com.huawei.android.launcher.settings/badge/"),
                    "change_badge", null, extras);
            applied = true;
        } catch (Exception ignored) {
        }
        // OPPO/ColorOS: provider badge (update, chưa có dòng thì insert),
        // call setAppBadgeCount và broadcast unsettledevent — ColorOS các
        // đời nhận khác nhau, gửi cả ba, lỗi từng cách thì bỏ qua.
        try {
            Uri badgeUri = Uri.parse("content://com.android.badge/badge");
            ContentValues values = new ContentValues();
            values.put("app_badge_count", count);
            int updated = getContentResolver().update(badgeUri,
                    values, "package_name=?", new String[]{pkg});
            if (updated == 0) {
                ContentValues insert = new ContentValues();
                insert.put("package_name", pkg);
                insert.put("class_name", cls);
                insert.put("app_badge_count", count);
                getContentResolver().insert(badgeUri, insert);
            }
            applied = true;
        } catch (Exception ignored) {
        }
        try {
            Bundle extras = new Bundle();
            extras.putInt("app_badge_count", count);
            extras.putString("package_name", pkg);
            extras.putString("class_name", cls);
            getContentResolver().call(Uri.parse("content://com.android.badge/badge"),
                    "setAppBadgeCount", null, extras);
            applied = true;
        } catch (Exception ignored) {
        }
        try {
            Intent intent = new Intent("com.oppo.unsettledevent");
            intent.putExtra("packageName", pkg);
            intent.putExtra("className", cls);
            intent.putExtra("number", count);
            intent.putExtra("upgradeNumber", count);
            sendBroadcast(intent);
            applied = true;
        } catch (Exception ignored) {
        }
        // Xiaomi: launcher favorites provider (bổ trợ cho extraNotification).
        try {
            ContentValues values = new ContentValues();
            values.put("itemCount", count);
            getContentResolver().update(
                    Uri.parse("content://com.miui.home.launcher.settings/favorites"),
                    values, "intent LIKE ?", new String[]{"%" + pkg + "%"});
            applied = true;
        } catch (Exception ignored) {
        }
        return applied;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("open_work_tab", false) && webView != null) {
            webView.evaluateJavascript(
                    "window.__openWorkTab && window.__openWorkTab()", null);
        }
    }

    private boolean isDeviceInDarkMode(Configuration config) {
        if (config == null) return false;
        int nightModeFlags = config.uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightModeFlags == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applySystemBarsTheme(final boolean isLight) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                // Root background shows through the status/navigation bar
                // inset strips; match header/bottom-nav (--bg-elevated).
                int barColor = Color.parseColor(isLight ? "#FFFFFF" : "#0B1B33");
                if (rootView != null) {
                    rootView.setBackgroundColor(barColor);
                }
                Window window = getWindow();
                if (window != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    // No-ops under enforced edge-to-edge (targetSdk 35) but
                    // still effective on older Android versions.
                    window.setStatusBarColor(barColor);
                    window.setNavigationBarColor(barColor);
                    View decor = window.getDecorView();
                    if (decor != null) {
                        decor.setBackgroundColor(barColor);
                        int flags = decor.getSystemUiVisibility();
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            if (isLight) {
                                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            } else {
                                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                            }
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            if (isLight) {
                                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            } else {
                                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                            }
                        }
                        decor.setSystemUiVisibility(flags);
                    }
                    if (Build.VERSION.SDK_INT >= 30) {
                        android.view.WindowInsetsController controller =
                                window.getInsetsController();
                        if (controller != null) {
                            int appearance = isLight
                                    ? android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                            | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                                    : 0;
                            controller.setSystemBarsAppearance(appearance,
                                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                            | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
                        }
                    }
                }
                if (webView != null) {
                    webView.setBackgroundColor(Color.parseColor(isLight ? "#F3F7FC" : "#071324"));
                }
            }
        });
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean isDark = isDeviceInDarkMode(newConfig);
        evalJs("window.__onSystemThemeChanged && window.__onSystemThemeChanged(" + isDark + ");");
    }

    private void clearUpdateCacheDir() {
        try {
            File dir = new File(getCacheDir(), "updates");
            if (dir.exists() && dir.isDirectory()) {
                File[] files = dir.listFiles();
                if (files != null) {
                    for (int i = 0; i < files.length; i++) {
                        try {
                            files[i].delete();
                        } catch (Exception ignored) {}
                    }
                }
            }
        } catch (Exception ignored) {}
        currentApkFileName = null;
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
        String fname = currentApkFileName;
        if (fname == null || fname.length() == 0) {
            evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, 'Không tìm thấy file APK đã tải');");
            return;
        }
        File apkFile = new File(new File(getCacheDir(), "updates"), fname);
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
            Uri contentUri = Uri.parse("content://" + ApkFileProvider.AUTHORITY + "/" + fname);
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

    private HttpURLConnection openNoCacheConnection(String urlStr) throws Exception {
        if (!UpdatePolicy.isAllowedUpdateRedirect(urlStr)) {
            throw new Exception("Địa chỉ cập nhật không thuộc nguồn chính thức");
        }
        String currentUrl = urlStr;
        for (int hops = 0; hops < 6; hops++) {
            URL u = new URL(currentUrl);
            HttpURLConnection conn = (HttpURLConnection) u.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(25000);
            conn.setRequestProperty("Cache-Control", "no-cache, no-store");
            conn.setRequestProperty("Pragma", "no-cache");
            conn.setRequestProperty("User-Agent", "SoTayHVAC-Updater/1.2");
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
                if (!UpdatePolicy.isAllowedUpdateRedirect(currentUrl)) {
                    conn.disconnect();
                    throw new Exception("Chuyển hướng cập nhật tới nguồn không chính thức");
                }
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("HTTP " + code);
            }
            return conn;
        }
        throw new Exception("Quá nhiều lượt chuyển hướng");
    }

    public class AndroidBridge {
        private final Context context;

        public AndroidBridge(Context context) {
            this.context = context;
        }

        // ---- Validate tham số từ JS (bridge hardening) ----
        // Mọi chuỗi qua bridge đều có trần độ dài đủ rộng cho dữ liệu hợp
        // lệ (backup JSON tối đa ~10MB phía JS, báo giá PDF/Excel vài MB)
        // nhưng chặn payload khổng lồ làm treo/đầy bộ nhớ native, và chặn
        // ký tự điều khiển/CRLF ở các trường nhạy cảm (email, URL, tên file).
        private static final int MAX_CLIPBOARD_CHARS = 12 * 1024 * 1024;
        private static final int MAX_SHARE_TITLE_CHARS = 500;
        private static final int MAX_SHARE_TEXT_CHARS = 100000;
        private static final int MAX_EMAIL_ADDRESS_CHARS = 254;
        private static final int MAX_EMAIL_SUBJECT_CHARS = 200;
        private static final int MAX_EMAIL_BODY_CHARS = 20000;
        private static final int MAX_EXTERNAL_URL_CHARS = 2048;
        private static final int MAX_NOTIFICATION_TITLE_CHARS = 200;
        private static final int MAX_NOTIFICATION_BODY_CHARS = 2000;
        private static final int MAX_BADGE_COUNT = 9999;
        private static final int MAX_REMINDERS_JSON_CHARS = 512 * 1024;
        private static final int MAX_UPDATE_URL_CHARS = 2048;
        private static final int MAX_TARGET_VERSION_CHARS = 64;
        // versionCode hiện tại chỉ vài trăm và tăng theo commit; trần này
        // chặn targetCode phi lý (vd Integer.MAX_VALUE) khoá chết OTA vì
        // mọi bản thật sau đó đều bị coi là hạ cấp.
        private static final int MAX_TARGET_VERSION_CODE = 10000000;
        private static final int MAX_FILE_NAME_CHARS = 180;
        private static final int MAX_BACKUP_CONTENT_CHARS = 12 * 1024 * 1024;
        private static final int MAX_BASE64_IMAGE_CHARS = 16 * 1024 * 1024;
        private static final int MAX_BASE64_FILE_CHARS = 32 * 1024 * 1024;
        private static final int MAX_TOAST_CHARS = 500;
        private static final int MAX_MIME_CHARS = 128;

        private static boolean isValidText(String value, int maxChars, boolean allowEmpty) {
            if (value == null || value.length() > maxChars) return false;
            return allowEmpty || value.trim().length() > 0;
        }

        private static boolean hasControlChars(String value, boolean allowNewlineTab) {
            if (value == null) return true;
            for (int i = 0; i < value.length(); i++) {
                char c = value.charAt(i);
                if (allowNewlineTab && (c == '\n' || c == '\r' || c == '\t')) continue;
                if (c < 0x20 || c == 0x7F) return true;
            }
            return false;
        }

        private static boolean isValidEmailAddress(String to) {
            return isValidText(to, MAX_EMAIL_ADDRESS_CHARS, false)
                    && !hasControlChars(to, false)
                    && to.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
        }

        // Badge/count ngoài khoảng thì kẹp về [0, MAX_BADGE_COUNT] thay vì
        // từ chối: số âm vẫn nghĩa là xoá badge như trước, số khổng lồ
        // không tràn sang provider của launcher.
        private static int clampBadgeCount(int count) {
            if (count < 0) return 0;
            return Math.min(count, MAX_BADGE_COUNT);
        }

        private static boolean isValidTargetVersionCode(int targetCode) {
            return targetCode > 0 && targetCode <= MAX_TARGET_VERSION_CODE;
        }

        private static boolean isValidVersionLabel(String targetVer) {
            return isValidText(targetVer, MAX_TARGET_VERSION_CHARS, false)
                    && targetVer.matches("[A-Za-z0-9._+\\-]+");
        }

        private static boolean isValidUpdateUrl(String url) {
            return isValidText(url, MAX_UPDATE_URL_CHARS, false)
                    && !hasControlChars(url, false)
                    && url.indexOf(' ') < 0;
        }

        // Chỉ Google Maps: parse Uri rồi kiểm tra từng thành phần thay vì
        // so khớp tiền tố chuỗi (chặn userinfo/cổng lạ/host giả mạo).
        private static boolean isAllowedMapsUrl(String url) {
            if (!isValidText(url, MAX_EXTERNAL_URL_CHARS, false)
                    || hasControlChars(url, false) || url.indexOf(' ') >= 0) {
                return false;
            }
            try {
                Uri uri = Uri.parse(url);
                String path = uri.getPath();
                int port = uri.getPort();
                return "https".equalsIgnoreCase(uri.getScheme())
                        && "www.google.com".equalsIgnoreCase(uri.getHost())
                        && uri.getUserInfo() == null
                        && (port == -1 || port == 443)
                        && path != null && path.startsWith("/maps/");
            } catch (Exception e) {
                return false;
            }
        }

        // Tên file an toàn: bỏ ký tự lạ, bỏ dấu chấm dẫn đầu, chặn tên
        // toàn dấu chấm ("...", "..") hoặc rỗng sau khi làm sạch.
        private static String sanitizeFileName(String fileName) {
            if (!isValidText(fileName, MAX_FILE_NAME_CHARS, false)
                    || hasControlChars(fileName, false)) {
                return null;
            }
            String safe = fileName.trim().replaceAll("[^A-Za-z0-9._-]", "_");
            int start = 0;
            while (start < safe.length() && safe.charAt(start) == '.') start++;
            safe = safe.substring(start);
            if (safe.length() == 0 || safe.replace(".", "").length() == 0) return null;
            String base = safe;
            int dot = safe.lastIndexOf('.');
            if (dot > 0) base = safe.substring(0, dot);
            if (base.replace(".", "").replace("_", "").replace("-", "").length() == 0) {
                return null;
            }
            return safe;
        }

        // MIME theo allowlist: null/rỗng dùng mặc định như trước, giá trị
        // ngoài danh sách (vd text/html, APK) bị từ chối (trả null).
        private static String normalizeMimeType(String mimeType, String fallback,
                                                String[] allowed) {
            if (mimeType == null || mimeType.trim().length() == 0) return fallback;
            if (mimeType.length() > MAX_MIME_CHARS || hasControlChars(mimeType, false)) {
                return null;
            }
            String mime = mimeType.trim().toLowerCase();
            int semi = mime.indexOf(';');
            if (semi >= 0) mime = mime.substring(0, semi).trim();
            for (int i = 0; i < allowed.length; i++) {
                if (allowed[i].equals(mime)) return mime;
            }
            return null;
        }

        // Base64 (tuỳ chọn tiền tố data:...;base64,) có trần độ dài và chỉ
        // chứa bảng chữ base64, chặn chuỗi rác khổng lồ vào bộ giải mã.
        private static boolean isValidBase64Payload(String data, int maxChars) {
            if (!isValidText(data, maxChars, false)) return false;
            String payload = data;
            int comma = data.indexOf(',');
            if (comma >= 0) {
                String prefix = data.substring(0, comma);
                if (comma > MAX_MIME_CHARS + 16
                        || !prefix.toLowerCase().startsWith("data:")
                        || !prefix.toLowerCase().endsWith(";base64")) {
                    return false;
                }
                payload = data.substring(comma + 1);
            }
            if (payload.trim().length() == 0) return false;
            for (int i = 0; i < payload.length(); i++) {
                char c = payload.charAt(i);
                boolean ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')
                        || (c >= '0' && c <= '9') || c == '+' || c == '/'
                        || c == '=' || c == '\n' || c == '\r' || c == ' ' || c == '\t';
                if (!ok) return false;
            }
            return true;
        }

        @JavascriptInterface
        public void copyToClipboard(String text) {
            if (!isValidText(text, MAX_CLIPBOARD_CHARS, false)) return;
            ClipboardManager cm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("HVAC Error", text));
            }
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            if (!isValidText(text, MAX_SHARE_TEXT_CHARS, false)) return;
            if (title == null) title = "";
            if (!isValidText(title, MAX_SHARE_TITLE_CHARS, true)
                    || hasControlChars(title, false)) return;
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
            // Chặn CRLF/ký tự điều khiển trong địa chỉ + tiêu đề (header
            // injection khi app mail ghép mailto), trần độ dài subject/body.
            if (!isValidEmailAddress(to)) return false;
            if (subject == null) subject = "";
            if (body == null) body = "";
            if (!isValidText(subject, MAX_EMAIL_SUBJECT_CHARS, true)
                    || hasControlChars(subject, false)) return false;
            if (!isValidText(body, MAX_EMAIL_BODY_CHARS, true)
                    || hasControlChars(body, true)) return false;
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

        // Mở link ngoài (Google Maps tra địa chỉ) ở app/trình duyệt mặc định.
        // Chỉ cho phép link Google Maps để tránh mở URL tuỳ tiện từ nội dung OTA.
        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            try {
                if (!isAllowedMapsUrl(url)) return false;
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        // JS đẩy thông báo công việc; chưa có quyền (Android 13+) thì xin
        // quyền và giữ nội dung chờ, cấp xong tự đăng thông báo.
        @JavascriptInterface
        public boolean postWorkNotification(final String title, final String body) {
            return postWorkNotificationWithCount(title, body, 0);
        }

        // count = số việc đến hạn, hiện thành badge trên icon app.
        @JavascriptInterface
        public boolean postWorkNotificationWithCount(final String title, final String body,
                                                     final int count) {
            if (!isValidText(title, MAX_NOTIFICATION_TITLE_CHARS, false)
                    || hasControlChars(title, false)) return false;
            if (!isValidText(body, MAX_NOTIFICATION_BODY_CHARS, true)
                    || hasControlChars(body, true)) return false;
            final int safeCount = clampBadgeCount(count);
            if (!hasNotificationPermission()) {
                pendingNotifTitle = title;
                pendingNotifBody = body;
                pendingNotifCount = safeCount;
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},
                                REQUEST_NOTIFICATION_PERMISSION);
                    }
                });
                return true;
            }
            return postWorkNotificationInternal(title, body, safeCount);
        }

        // JS gọi mỗi khi số badge chuông thay đổi (mở app, lưu/hoàn thành
        // ca, Bỏ qua hôm nay) để số trên icon luôn khớp.
        @JavascriptInterface
        public boolean setAppBadgeCount(final int count) {
            return setAppBadgeCountInternal(clampBadgeCount(count));
        }

        // JS đẩy danh sách hẹn việc sắp tới (JSON) để native đặt báo
        // thức nhắc trước 1 giờ hẹn; gọi khi mở app và sau mỗi lần
        // lưu/sửa/xoá/hoàn thành hẹn. Chưa có quyền thông báo thì xin
        // quyền luôn để tới giờ còn hiện được.
        @JavascriptInterface
        public boolean scheduleAppointmentReminders(final String json) {
            if (!isValidText(json, MAX_REMINDERS_JSON_CHARS, false)) return false;
            String trimmed = json.trim();
            if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) return false;
            boolean ok = AppointmentReminderReceiver.scheduleAll(context, json);
            if (ok && json != null && json.length() > 2
                    && !hasNotificationPermission()) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        requestPermissions(
                                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                                REQUEST_NOTIFICATION_PERMISSION);
                    }
                });
            }
            return ok;
        }

        @JavascriptInterface
        public boolean requestNotificationPermission() {
            if (hasNotificationPermission()) return true;
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},
                            REQUEST_NOTIFICATION_PERMISSION);
                }
            });
            return false;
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
        public String getPackageName() {
            return context.getPackageName();
        }

        @JavascriptInterface
        public boolean isPreviewBuild() {
            return isPreviewBuildInternal();
        }

        @JavascriptInterface
        public int getAppVersionCode() {
            return getInstalledVersionCode();
        }

        @JavascriptInterface
        public boolean supportsOtaUpdate() {
            return !isPreviewBuildInternal();
        }

        /**
         * OTA with SHA-256 verification against the hash published in version.json.
         * This is the ONLY OTA entry point: the former unverified
         * downloadAndApplyOta() was removed so no JS (including injected
         * script) can apply a bundle without the hash check before unzip.
         */
        @JavascriptInterface
        public boolean downloadAndApplyOtaVerified(final String zipUrl, final String targetVer,
                                                   final int targetCode, final String expectedSha256) {
            if (isPreviewBuildInternal()) return false;
            if (!isValidUpdateUrl(zipUrl) || !isValidVersionLabel(targetVer)
                    || !isValidTargetVersionCode(targetCode)) {
                return false;
            }
            if (expectedSha256 == null || expectedSha256.length() > MAX_TARGET_VERSION_CHARS
                    || !expectedSha256.trim().matches("(?i)[0-9a-f]{64}")) {
                return false;
            }
            return startOtaDownload(zipUrl, targetVer, targetCode, expectedSha256.trim().toLowerCase());
        }

        private boolean startOtaDownload(final String zipUrl, final String targetVer,
                                         final int targetCode, final String expectedSha256) {
            if (isDownloadingApk) return false;
            if (!isValidUpdateUrl(zipUrl) || !isValidVersionLabel(targetVer)
                    || !isValidTargetVersionCode(targetCode)) return false;
            if (!UpdatePolicy.isAllowedOtaUrl(zipUrl)) return false;
            if (expectedSha256 == null
                    || !expectedSha256.matches("[0-9a-f]{64}")) return false;
            // Chặn hạ cấp ở native, không chỉ dựa vào JS: gói OTA phải mới
            // hơn cả APK đang cài lẫn OTA đang chạy.
            int currentOtaCode = context.getSharedPreferences(OTA_PREFS, MODE_PRIVATE)
                    .getInt(KEY_OTA_CODE, 0);
            if (targetCode <= Math.max(getInstalledVersionCode(), currentOtaCode)) {
                return false;
            }
            isDownloadingApk = true;

            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection conn = null;
                    InputStream in = null;
                    FileOutputStream out = null;
                    ZipInputStream zis = null;
                    File zipFile = null;
                    File stageDir = new File(context.getFilesDir(), "ota_www_stage");
                    File otaDir = new File(context.getFilesDir(), "ota_www");
                    File bakDir = new File(context.getFilesDir(), "ota_www_bak");
                    try {
                        File cacheDir = new File(context.getCacheDir(), "updates");
                        if (!cacheDir.exists()) cacheDir.mkdirs();
                        zipFile = new File(cacheDir, "ota-" + System.currentTimeMillis() + ".zip");

                        String fetchUrl = zipUrl + (zipUrl.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
                        conn = openNoCacheConnection(fetchUrl);

                        long totalBytes = conn.getContentLength();
                        if (totalBytes > MAX_OTA_ZIP_BYTES) {
                            throw new Exception("Gói cập nhật OTA quá lớn, đã hủy tải");
                        }
                        in = conn.getInputStream();
                        out = new FileOutputStream(zipFile);

                        byte[] buf = new byte[8192];
                        long downloaded = 0L;
                        int lastPct = -1;
                        long lastNotify = 0L;
                        int read;
                        while ((read = in.read(buf)) != -1) {
                            downloaded += read;
                            if (downloaded > MAX_OTA_ZIP_BYTES) {
                                throw new Exception("Gói cập nhật OTA quá lớn, đã hủy tải");
                            }
                            out.write(buf, 0, read);
                            int pct = (totalBytes > 0)
                                    ? (int) Math.min(85L, (downloaded * 85L) / totalBytes)
                                    : Math.min(80, (int) (downloaded / 6144));
                            long now = System.currentTimeMillis();
                            if (pct != lastPct && (now - lastNotify >= 60 || pct == 85)) {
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
                        conn.disconnect();
                        conn = null;

                        if (!expectedSha256.equals(UpdatePolicy.sha256Hex(zipFile))) {
                            throw new Exception("Gói cập nhật không khớp mã kiểm tra SHA-256, đã hủy áp dụng");
                        }

                        evalJs("window.__onApkDownloadProgress && window.__onApkDownloadProgress(90,"
                                + downloaded + "," + (totalBytes > 0 ? totalBytes : downloaded) + ");");

                        // Giải nén an toàn vào thư mục tạm ota_www_stage
                        deleteRecursive(stageDir);
                        if (!stageDir.mkdirs()) {
                            throw new Exception("Không tạo được thư mục cập nhật");
                        }
                        String stageCanon = stageDir.getCanonicalPath();
                        zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)));
                        ZipEntry entry;
                        int entryCount = 0;
                        long extractedBytes = 0L;
                        while ((entry = zis.getNextEntry()) != null) {
                            if (++entryCount > MAX_OTA_ENTRIES) {
                                throw new Exception("Gói cập nhật OTA chứa quá nhiều file");
                            }
                            String entryName = entry.getName();
                            if (entryName == null || entryName.length() == 0) continue;
                            File destFile = new File(stageDir, entryName);
                            String destCanon = destFile.getCanonicalPath();
                            if (!destCanon.equals(stageCanon) && !destCanon.startsWith(stageCanon + File.separator)) {
                                throw new Exception("Đường dẫn file cập nhật không hợp lệ");
                            }
                            if (entry.isDirectory()) {
                                destFile.mkdirs();
                            } else {
                                File parent = destFile.getParentFile();
                                if (parent != null && !parent.exists()) parent.mkdirs();
                                FileOutputStream fos = new FileOutputStream(destFile);
                                try {
                                    int n;
                                    while ((n = zis.read(buf)) != -1) {
                                        extractedBytes += n;
                                        if (extractedBytes > MAX_OTA_EXTRACTED_BYTES) {
                                            throw new Exception("Gói cập nhật OTA giải nén quá lớn");
                                        }
                                        fos.write(buf, 0, n);
                                    }
                                    fos.flush();
                                } finally {
                                    try { fos.close(); } catch (Exception ignored) {}
                                }
                            }
                            zis.closeEntry();
                        }
                        zis.close();
                        zis = null;

                        // Kiểm tra toàn vẹn các file cốt lõi trước khi hoán đổi
                        File checkIdx = new File(stageDir, "index.html");
                        File checkApp = new File(stageDir, "app.js");
                        File checkCss = new File(stageDir, "styles.css");
                        File checkVer = new File(stageDir, "version.js");
                        if (!checkIdx.exists() || checkIdx.length() == 0
                                || !checkApp.exists() || checkApp.length() == 0
                                || !checkCss.exists() || checkCss.length() == 0
                                || !checkVer.exists() || checkVer.length() == 0) {
                            deleteRecursive(stageDir);
                            throw new Exception("Gói cập nhật chưa đầy đủ");
                        }

                        // Hoán đổi nguyên tử (có rollback nếu lỗi)
                        deleteRecursive(bakDir);
                        boolean hadOld = otaDir.exists();
                        if (hadOld && !otaDir.renameTo(bakDir)) {
                            deleteRecursive(stageDir);
                            throw new Exception("Không sao lưu được bản cũ");
                        }
                        if (!stageDir.renameTo(otaDir)) {
                            if (hadOld) bakDir.renameTo(otaDir);
                            deleteRecursive(stageDir);
                            throw new Exception("Không áp dụng được bản cập nhật mới");
                        }
                        deleteRecursive(bakDir);

                        int saveCode = targetCode; // đã chặn hạ cấp ở startOtaDownload()
                        SharedPreferences prefs = context.getSharedPreferences(OTA_PREFS, MODE_PRIVATE);
                        prefs.edit()
                                .putString(KEY_OTA_VER, targetVer != null ? targetVer : "")
                                .putInt(KEY_OTA_CODE, saveCode)
                                .apply();

                        evalJs("window.__onApkDownloadProgress && window.__onApkDownloadProgress(100,"
                                + downloaded + "," + downloaded + ");");
                        evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(true, 'ota_applied');");

                        final String newUrl = Uri.fromFile(new File(otaDir, "index.html")).toString() + "?ota=" + saveCode;
                        if (webView != null) {
                            webView.postDelayed(new Runnable() {
                                @Override
                                public void run() {
                                    if (webView != null) {
                                        webView.clearCache(true);
                                        webView.loadUrl(newUrl);
                                    }
                                }
                            }, 550);
                        }
                    } catch (final Exception e) {
                        deleteRecursive(stageDir);
                        String msg = e.getMessage() != null ? e.getMessage().replace("'", "").replace("\n", " ") : "Lỗi cập nhật OTA";
                        evalJs("window.__onApkDownloadComplete && window.__onApkDownloadComplete(false, '" + msg + "');");
                    } finally {
                        try { if (zis != null) zis.close(); } catch (Exception ignored) {}
                        try { if (out != null) out.close(); } catch (Exception ignored) {}
                        try { if (in != null) in.close(); } catch (Exception ignored) {}
                        if (conn != null) conn.disconnect();
                        if (zipFile != null && zipFile.exists()) {
                            try { zipFile.delete(); } catch (Exception ignored) {}
                        }
                        isDownloadingApk = false;
                    }
                }
            }).start();
            return true;
        }

        @JavascriptInterface
        public String resolveLatestReleaseTag() {
            HttpURLConnection conn = null;
            try {
                URL u = new URL("https://github.com/duyhien94k/HVAC-NOTE/releases/latest");
                conn = (HttpURLConnection) u.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(7000);
                conn.setRequestMethod("HEAD");
                conn.setRequestProperty("Cache-Control", "no-cache, no-store");
                conn.setRequestProperty("Pragma", "no-cache");
                conn.setRequestProperty("User-Agent", "SoTayHVAC-Updater/1.2");
                int code = conn.getResponseCode();
                if (code >= 300 && code < 400) {
                    String loc = conn.getHeaderField("Location");
                    if (loc != null) {
                        int idx = loc.indexOf("/releases/tag/");
                        if (idx >= 0) {
                            String tag = loc.substring(idx + "/releases/tag/".length());
                            int q = tag.indexOf('?');
                            if (q >= 0) tag = tag.substring(0, q);
                            int h = tag.indexOf('#');
                            if (h >= 0) tag = tag.substring(0, h);
                            return tag.trim();
                        }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
            return "";
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(final String apkUrl) {
            if (isPreviewBuildInternal()) return false;
            if (isDownloadingApk) return false;
            if (!isValidUpdateUrl(apkUrl)) return false;
            if (!UpdatePolicy.isAllowedApkUrl(apkUrl)) return false;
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
                        clearUpdateCacheDir();

                        String safeBase = "SoTayHVAC";
                        try {
                            String pathPart = new URL(apkUrl).getPath();
                            int slash = pathPart.lastIndexOf('/');
                            if (slash >= 0 && slash + 1 < pathPart.length()) {
                                String rawName = pathPart.substring(slash + 1);
                                if (rawName.toLowerCase().endsWith(".apk")) {
                                    rawName = rawName.substring(0, rawName.length() - 4);
                                }
                                rawName = rawName.replaceAll("[^A-Za-z0-9._-]", "");
                                if (rawName.length() > 0) safeBase = rawName;
                            }
                        } catch (Exception ignored) {}

                        String uniqueName = safeBase + "-" + System.currentTimeMillis() + ".apk";
                        File tmpFile = new File(dir, uniqueName + ".part");
                        File finalFile = new File(dir, uniqueName);

                        conn = openNoCacheConnection(apkUrl);

                        long totalBytes = conn.getContentLength();
                        if (totalBytes > MAX_APK_BYTES) {
                            throw new Exception("File APK cập nhật quá lớn, đã hủy tải");
                        }
                        in = conn.getInputStream();
                        out = new FileOutputStream(tmpFile);

                        byte[] buf = new byte[8192];
                        long downloaded = 0L;
                        int lastPct = -1;
                        long lastNotify = 0L;
                        int read;
                        while ((read = in.read(buf)) != -1) {
                            downloaded += read;
                            if (downloaded > MAX_APK_BYTES) {
                                throw new Exception("File APK cập nhật quá lớn, đã hủy tải");
                            }
                            out.write(buf, 0, read);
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

                        PackageManager pm = context.getPackageManager();
                        PackageInfo dlInfo = pm.getPackageArchiveInfo(finalFile.getAbsolutePath(), 0);
                        PackageInfo curInfo = pm.getPackageInfo(context.getPackageName(), 0);
                        if (dlInfo == null || !context.getPackageName().equals(dlInfo.packageName)) {
                            finalFile.delete();
                            throw new Exception("File APK tải về không hợp lệ");
                        }
                        if (curInfo != null && dlInfo.versionCode <= curInfo.versionCode) {
                            String dlVer = dlInfo.versionName != null ? dlInfo.versionName : String.valueOf(dlInfo.versionCode);
                            String curVer = curInfo.versionName != null ? curInfo.versionName : String.valueOf(curInfo.versionCode);
                            finalFile.delete();
                            throw new Exception("File tải về vẫn là v" + dlVer + " (trùng bản đang cài v" + curVer + "). Hãy thử lại sau 1–2 phút.");
                        }

                        currentApkFileName = uniqueName;
                        evalJs("window.__onApkDownloadProgress && window.__onApkDownloadProgress(100,"
                                + finalFile.length() + "," + finalFile.length() + ");");
                        launchApkInstaller();
                    } catch (final Exception e) {
                        String msg = e.getMessage() != null ? e.getMessage().replace("'", "").replace("\n", " ") : "Lỗi tải APK";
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
            if (!isValidText(msg, MAX_TOAST_CHARS, false)) return;
            Toast.makeText(context, msg, Toast.LENGTH_SHORT).show();
        }

        @JavascriptInterface
        public boolean isSystemDarkMode() {
            return isDeviceInDarkMode(context.getResources().getConfiguration());
        }

        @JavascriptInterface
        public void setSystemBarsTheme(final boolean isLight) {
            applySystemBarsTheme(isLight);
        }

        @JavascriptInterface
        public boolean saveBackupFile(String fileName, String content, String mimeType) {
            String safeName = sanitizeFileName(fileName);
            if (safeName == null
                    || !isValidText(content, MAX_BACKUP_CONTENT_CHARS, true)) return false;
            String safeMime = normalizeMimeType(mimeType, "application/json",
                    new String[]{"application/json", "text/plain", "text/csv"});
            if (safeMime == null) return false;
            byte[] bytes;
            try {
                bytes = content.getBytes("UTF-8");
            } catch (Exception e) {
                bytes = content.getBytes();
            }
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);
                    values.put("relative_path", "Download/SoTayHVAC");
                    Uri uri = context.getContentResolver().insert(Uri.parse("content://media/external/downloads"), values);
                    if (uri == null) return false;
                    OutputStream os = context.getContentResolver().openOutputStream(uri);
                    if (os == null) return false;
                    try {
                        os.write(bytes);
                        os.flush();
                    } finally {
                        try { os.close(); } catch (Exception ignored) {}
                    }
                    return true;
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "SoTayHVAC");
                    if (!dir.exists() && !dir.mkdirs()) {
                        dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (dir != null && !dir.exists()) dir.mkdirs();
                    }
                    if (dir == null) return false;
                    File outFile = new File(dir, safeName);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        try { fos.close(); } catch (Exception ignored) {}
                    }
                    return true;
                }
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean saveBase64Image(String fileName, String base64Data, boolean shareAfter) {
            String safeName = sanitizeFileName(fileName);
            if (safeName == null
                    || !isValidBase64Payload(base64Data, MAX_BASE64_IMAGE_CHARS)) return false;
            try {
                String clean = base64Data;
                int comma = clean.indexOf(',');
                if (comma >= 0) clean = clean.substring(comma + 1);
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                Uri savedUri = null;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
                    values.put("relative_path", "Pictures/SoTayHVAC");
                    savedUri = context.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (savedUri == null) return false;
                    OutputStream os = context.getContentResolver().openOutputStream(savedUri);
                    if (os == null) return false;
                    try {
                        os.write(bytes);
                        os.flush();
                    } finally {
                        try { os.close(); } catch (Exception ignored) {}
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "SoTayHVAC");
                    if (!dir.exists() && !dir.mkdirs()) {
                        dir = context.getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                        if (dir != null && !dir.exists()) dir.mkdirs();
                    }
                    if (dir == null) return false;
                    File outFile = new File(dir, safeName);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        try { fos.close(); } catch (Exception ignored) {}
                    }
                    savedUri = Uri.fromFile(outFile);
                }
                if (shareAfter && savedUri != null && Build.VERSION.SDK_INT >= 29) {
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("image/png");
                    intent.putExtra(Intent.EXTRA_STREAM, savedUri);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    Intent chooser = Intent.createChooser(intent, "Gửi ảnh QR sao lưu");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(chooser);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
        /** Lưu file nhị phân (PDF/Excel báo giá) từ JS (base64) vào Download/SoTayHVAC, tuỳ chọn mở chia sẻ. */
        @JavascriptInterface
        public boolean saveBase64File(String fileName, String base64Data, String mimeType, boolean shareAfter) {
            String safeName = sanitizeFileName(fileName);
            if (safeName == null
                    || !isValidBase64Payload(base64Data, MAX_BASE64_FILE_CHARS)) return false;
            String safeMime = normalizeMimeType(mimeType, "application/octet-stream",
                    new String[]{"application/pdf",
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                            "application/vnd.ms-excel", "text/csv", "text/plain",
                            "application/json", "image/png", "image/jpeg",
                            "application/octet-stream"});
            if (safeMime == null) return false;
            try {
                String clean = base64Data;
                int comma = clean.indexOf(',');
                if (comma >= 0) clean = clean.substring(comma + 1);
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                Uri savedUri = null;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, safeMime);
                    values.put("relative_path", "Download/SoTayHVAC");
                    savedUri = context.getContentResolver().insert(
                            Uri.parse("content://media/external/downloads"), values);
                    if (savedUri == null) return false;
                    OutputStream os = context.getContentResolver().openOutputStream(savedUri);
                    if (os == null) return false;
                    try {
                        os.write(bytes);
                        os.flush();
                    } finally {
                        try { os.close(); } catch (Exception ignored) {}
                    }
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(
                            Environment.DIRECTORY_DOWNLOADS), "SoTayHVAC");
                    if (!dir.exists() && !dir.mkdirs()) {
                        dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                        if (dir != null && !dir.exists()) dir.mkdirs();
                    }
                    if (dir == null) return false;
                    File outFile = new File(dir, safeName);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        try { fos.close(); } catch (Exception ignored) {}
                    }
                    savedUri = Uri.fromFile(outFile);
                }
                if (shareAfter && savedUri != null && Build.VERSION.SDK_INT >= 29) {
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType(safeMime);
                    intent.putExtra(Intent.EXTRA_STREAM, savedUri);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    Intent chooser = Intent.createChooser(intent, "Gửi file báo giá");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(chooser);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

    }
}
