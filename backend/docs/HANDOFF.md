# Bàn giao backend, Cloudflare & Android APK — Sổ Tiền v2.0

Cập nhật ngày 08/12/2026.

## 1. Kiến trúc v2.0
- App **không đăng nhập**, dữ liệu 100% lưu trên máy (IndexedDB, `android:allowBackup="false"` → gỡ app là mất dữ liệu). Có Sao lưu/Khôi phục JSON trong Cài đặt.
- Chỉ **quét ảnh bill AI** cần mạng: app gọi endpoint ẩn danh, stateless `POST /api/public/receipts/parse` (không đụng D1; app tự kiểm tra trùng 3 tầng trên máy).
- Các route v1 có xác thực (`/api/auth/*`, `/api/ledgers/*`, `/api/receipts/parse`, `/api/admin/*`) vẫn còn trên Worker để tương thích ngược nhưng app v2.0 không dùng.
- Tự cập nhật: app kiểm tra `https://api.github.com/repos/AgentC0rn/sotien-app/releases/latest` khi mở (repo Public), tải APK và mở trình cài đặt Android (`AppUpdaterPlugin.java`).

## 2. Đã xác minh
- `backend`: `npm run check` → typecheck + 12/12 test pass (gồm 4 test mới cho endpoint public: có/không header Authorization, hash sai, ảnh không phải biên lai).
- Cloudflare Worker deploy: Version `92cd1cfb-e9d6-46ed-bf24-09ae28ba3efc`, `[placement] region = "gcp:asia-southeast1"` (tránh HKG bị Gemini chặn). `POST /api/public/receipts/parse` (ảnh PNG 1x1, không token) → `HTTP 200` (`verified-live`).
- `frontend`: `typecheck` sạch, `vitest` 12/12 (compareSemver, localDb khởi tạo/CRUD/thống kê, trùng lặp 3 tầng, sao lưu/khôi phục/xoá), `vite build` + `cap sync` pass.
- APK: xem mục 3.

## 3. APK v2.0.0
- Build: `gradlew.bat assembleRelease`, ký bằng keystore cố định `frontend/android/sotien-release.jks` (gitignored, cùng `keystore.properties`). **Hãy sao lưu 2 file này**: mất keystore thì không thể cập nhật đè các bản sau.
- Kết quả `apksigner`/`aapt2`/SHA-256: điền sau khi build xong (xem walkthrough).

## 4. Chưa xác minh (cần kiểm tra trên điện thoại thật)
- Cài `SoTien-v2.0.0.apk`, thử Share ảnh từ app ngân hàng thật.
- Luồng OTA: bản `v2.0.0` → release cao hơn (tải, quyền "cài từ nguồn này", trình cài đặt).
- Cài v2.0 release phải gỡ v1.0 debug trước một lần (khác chữ ký).
