package com.sotien.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (type == null || !type.startsWith("image/")) return;

        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            @SuppressWarnings("deprecation")
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri != null) uris.add(uri);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            @SuppressWarnings("deprecation")
            ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (list != null) uris.addAll(list);
        } else {
            return;
        }

        if (uris.isEmpty()) return;
        String caption = intent.getStringExtra(Intent.EXTRA_TEXT);

        new Thread(() -> {
            try {
                JSONArray items = new JSONArray();
                int idx = 0;
                for (Uri uri : uris) {
                    if (idx >= 10) break;
                    String b64 = readResizedJpegBase64(uri);
                    if (b64 != null) {
                        JSONObject obj = new JSONObject();
                        obj.put("name", "shared_bill_" + (++idx) + ".jpg");
                        obj.put("mimeType", "image/jpeg");
                        obj.put("base64", b64);
                        items.put(obj);
                    }
                }
                if (items.length() == 0) return;

                JSONObject payload = new JSONObject();
                payload.put("items", items);
                if (caption != null && !caption.trim().isEmpty()) {
                    payload.put("caption", caption.trim());
                }

                String jsonLiteral = JSONObject.quote(payload.toString());
                String js = "(function(){var p=JSON.parse(" + jsonLiteral + ");"
                        + "if(window.__sotienReceiveSharedImages){window.__sotienReceiveSharedImages(p);}"
                        + "else{window.__SOTIEN_PENDING_SHARED__=p;}})();";

                runOnUiThread(() -> {
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        getBridge().getWebView().postDelayed(
                                () -> getBridge().getWebView().evaluateJavascript(js, null),
                                450
                        );
                    }
                });
            } catch (Exception ignored) {
                // Bỏ qua lỗi đọc URI không hợp lệ
            }
        }).start();
    }

    private String readResizedJpegBase64(Uri uri) {
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                BitmapFactory.decodeStream(is, null, bounds);
            }

            int maxDim = 1280;
            int sampleSize = 1;
            int w = bounds.outWidth;
            int h = bounds.outHeight;
            while (w / sampleSize > maxDim * 2 || h / sampleSize > maxDim * 2) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap bitmap;
            try (InputStream is = getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                bitmap = BitmapFactory.decodeStream(is, null, decodeOpts);
            }
            if (bitmap == null) return null;

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out);
            bitmap.recycle();
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }
}
