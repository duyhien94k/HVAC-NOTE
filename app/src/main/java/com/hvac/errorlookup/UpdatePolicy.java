package com.hvac.errorlookup;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Trust policy for in-app updates, split out of MainActivity.
 *
 * Update downloads may only come from this project's own GitHub Pages /
 * Releases. The JS bridge must never turn an arbitrary HTTPS URL into an
 * OTA bundle or an APK install.
 */
final class UpdatePolicy {

    private UpdatePolicy() {
    }

    static boolean isAllowedOtaUrl(String urlStr) {
        try {
            URL u = new URL(urlStr);
            return "https".equalsIgnoreCase(u.getProtocol())
                    && "duyhien94k.github.io".equalsIgnoreCase(u.getHost())
                    && u.getPath() != null
                    && u.getPath().startsWith("/HVAC-NOTE/")
                    && u.getPath().toLowerCase().endsWith(".zip");
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isAllowedApkUrl(String urlStr) {
        try {
            URL u = new URL(urlStr);
            return "https".equalsIgnoreCase(u.getProtocol())
                    && "github.com".equalsIgnoreCase(u.getHost())
                    && u.getPath() != null
                    && u.getPath().startsWith("/duyhien94k/HVAC-NOTE/releases/download/")
                    && u.getPath().toLowerCase().endsWith(".apk");
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isAllowedUpdateRedirect(String urlStr) {
        try {
            URL u = new URL(urlStr);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            return host.equals("duyhien94k.github.io")
                    || host.equals("github.com")
                    || host.equals("objects.githubusercontent.com")
                    || host.equals("release-assets.githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    static String sha256Hex(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new BufferedInputStream(new FileInputStream(file));
        try {
            byte[] buf = new byte[8192];
            int read;
            while ((read = in.read(buf)) != -1) {
                md.update(buf, 0, read);
            }
        } finally {
            try { in.close(); } catch (Exception ignored) {}
        }
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (int i = 0; i < digest.length; i++) {
            sb.append(String.format("%02x", digest[i] & 0xff));
        }
        return sb.toString();
    }
}
