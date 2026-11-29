# Bàn giao backend, production Cloudflare & Android APK — Sổ Tiền

Cập nhật ngày 28/11/2026.

## 1. Trạng thái đã triển khai & xác minh

- **Cloudflare Workers Production (`verified-live`)**:
  - Worker URL: `https://sotien-api.sotien-backend.workers.dev` (Version `85d7f98f-9bd0-4d36-8968-00720e3b9aa8`, Startup `1 ms`, `[placement] region = "gcp:asia-southeast1"` định tuyến thực thi tại `remote-SIN` Singapore để tránh cụm Hong Kong `HKG` bị Google Gemini chặn địa lý).
  - D1 Remote (APAC): `sotien-db` (`8847cbeb-ed4f-434c-b901-1f2fd6c1c9ea`), đã chạy `0001_init.sql` (`✅`), đã tạo sẵn tài khoản `admin` + `Sổ Cá Nhân` và dọn sạch 2 secret `BOOTSTRAP_ADMIN_*`.
  - Secrets vận hành trên Cloudflare (3/3): `JWT_SECRET`, `PASSWORD_PEPPER`, `GEMINI_API_KEY`.
  - Xác minh trực tuyến HTTPS: `OPTIONS /api/auth/login` (`Origin: https://localhost`) → `204`; `GET /api/auth/me` → `401`; `POST /api/receipts/parse` (ảnh tổng hợp) → **`200 OK`** qua `CF_PLACEMENT=remote-SIN` trích xuất chính xác `185.000đ` / `Techcombank` / `Cafe & Trà`.
- **Android APK (`verified-local` build + `apksigner` + `aapt2`)**:
  - Đã cài đặt OpenJDK 21 (`C:\Program Files\Microsoft\jdk-21.0.13.102-hotspot`) và Android Command-Line Tools SDK 35 (`C:\Android\Sdk`).
  - Frontend (`frontend/.env.production` & `frontend/.env.local`) đã trỏ `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=https://sotien-api.sotien-backend.workers.dev`, build và đồng bộ qua `npx cap sync android` (5 plugin Capacitor).
  - Đã tích hợp cầu nối Android Share Sheet (`ACTION_SEND` & `ACTION_SEND_MULTIPLE`) trong `AndroidManifest.xml`, `MainActivity.java` và `shareIntent.ts`.
  - Đóng gói thành công bằng `gradlew.bat assembleDebug` (`BUILD SUCCESSFUL`, 220/220 tasks):
    - Đường dẫn tiện lấy: `D:\Projects\sotien-app\releases\SoTien-v1.0.0-debug.apk`
    - Đường dẫn Gradle gốc: `D:\Projects\sotien-app\frontend\android\app\build\outputs\apk\debug\app-debug.apk`
    - Dung lượng: `6,826,523 bytes` (~6,51 MB) · SHA-256: `AA398C5BD040ACADA1961BBEDF49F61F237ABB7295313AC54B9F2CE79148EFFD`
    - `apksigner verify`: Pass (`Android Debug`) · `aapt2`: `com.sotien.app`, nhãn `Sổ Tiền`, target SDK 35, đủ `android.intent.action.SEND` và `SEND_MULTIPLE`.
- **Kiểm định trước đó (`verified-local` + `verified-live` Gemini)**:
  - `frontend`: `typecheck` (0 lỗi), `vitest` (6/6 pass), `vite build` (pass).
  - `backend`: `npm run check` (`tsc`, `wrangler deploy --dry-run`, 8/8 Workerd/D1 integration tests pass).
  - E2E trình duyệt cục bộ + quét ảnh biên lai tổng hợp qua Gemini `gemini-3.5-flash-lite` thật: pass 100% (trích xuất chính xác `185.000đ`, tổng tháng khớp D1 `305.000đ`, quét lại trả đúng `duplicateWarning.reason = "image_hash"`).

## 2. Các mục chưa xác minh trên thiết bị thật (cần kiểm tra thủ công sau khi cài)
- Chưa cài đặt và test trực tiếp `SoTien-v1.0.0-debug.apk` trên điện thoại Android vật lý (vì chưa cắm cáp USB/`adb devices` trống), bao gồm thử nút **Chia sẻ (Share)** ảnh từ app ngân hàng thật vào `Sổ Tiền`.
- D1 production đang giữ sạch 100% (0 user) để bạn tự đăng nhập bootstrap admin lần đầu trực tiếp từ điện thoại bằng tài khoản trong `backend/.dev.vars`. Sau khi tạo xong tài khoản admin đầu tiên trên production, nên xóa 2 secret bootstrap bằng `npx wrangler secret delete BOOTSTRAP_ADMIN_USERNAME` và `npx wrangler secret delete BOOTSTRAP_ADMIN_PASSWORD`.
- APK hiện ký bằng Debug keystore (cài nội bộ trực tiếp bình thường trên mọi máy Android; chỉ cần Release keystore nếu sau này đưa lên Google Play).
