package com.sotien.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String[] ALLOWED_PREFIXES = {
        "https://github.com/",
        "https://objects.githubusercontent.com/",
        "https://release-assets.githubusercontent.com/"
    };

    private static boolean isAllowed(String url) {
        if (url == null) return false;
        for (String p : ALLOWED_PREFIXES) {
            if (url.startsWith(p)) return true;
        }
        return false;
    }

    @PluginMethod
    public void downloadAndInstall(final PluginCall call) {
        final String url = call.getString("url");
        String name = call.getString("fileName", "SoTien-update.apk");
        if (!isAllowed(url)) {
            call.reject("URL cập nhật không hợp lệ.");
            return;
        }
        final String safeName = name.replaceAll("[^A-Za-z0-9._-]", "_");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settings);
            JSObject res = new JSObject();
            res.put("status", "permission_required");
            call.resolve(res);
            return;
        }

        new Thread(() -> {
            try {
                File base = getContext().getExternalCacheDir() != null
                    ? getContext().getExternalCacheDir()
                    : getContext().getCacheDir();
                File dir = new File(base, "updates");
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("Không tạo được thư mục tải về.");
                    return;
                }
                File out = new File(dir, safeName);
                download(url, out);

                if (!out.exists() || out.length() < 100_000) {
                    call.reject("File tải về không hợp lệ (quá nhỏ).");
                    return;
                }
                try (InputStream in = new FileInputStream(out)) {
                    int b1 = in.read();
                    int b2 = in.read();
                    if (b1 != 0x50 || b2 != 0x4B) {
                        call.reject("File tải về không phải APK hợp lệ.");
                        return;
                    }
                }

                Uri uri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    out
                );
                Intent install = new Intent(Intent.ACTION_VIEW);
                install.setDataAndType(uri, "application/vnd.android.package-archive");
                install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getContext().startActivity(install);

                JSObject res = new JSObject();
                res.put("status", "installing");
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Tải bản cập nhật thất bại: " + e.getMessage());
            }
        }).start();
    }

    private void download(String startUrl, File out) throws Exception {
        String current = startUrl;
        HttpURLConnection conn = null;
        for (int hop = 0; hop <= 5; hop++) {
            if (!isAllowed(current)) throw new Exception("Chuyển hướng tới địa chỉ không được phép.");
            conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "SoTien-Android/2.0.0");
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null) throw new Exception("Chuyển hướng không hợp lệ.");
                current = loc;
                conn = null;
                continue;
            }
            if (code != 200) {
                conn.disconnect();
                throw new Exception("HTTP " + code);
            }
            break;
        }
        if (conn == null) throw new Exception("Quá nhiều lần chuyển hướng.");

        long total = conn.getContentLengthLong();
        long downloaded = 0;
        int lastPercent = -1;
        try (InputStream in = conn.getInputStream(); OutputStream os = new FileOutputStream(out)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                os.write(buf, 0, n);
                downloaded += n;
                if (total > 0) {
                    int percent = (int) (downloaded * 100 / total);
                    if (percent >= lastPercent + 2 || percent == 100) {
                        lastPercent = percent;
                        JSObject ev = new JSObject();
                        ev.put("percent", percent);
                        ev.put("downloadedBytes", downloaded);
                        ev.put("totalBytes", total);
                        notifyListeners("downloadProgress", ev);
                    }
                }
            }
        } finally {
            conn.disconnect();
        }
    }
}
