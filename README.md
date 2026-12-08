# Sổ Tiền v2.0 — Quản lý chi tiêu offline qua ảnh chụp màn hình

App Android quản lý chi tiêu cá nhân, giao diện **Dark-First OLED**, **không cần đăng nhập**. Dữ liệu lưu 100% trên máy (xoá app là mất dữ liệu — hãy dùng Sao lưu JSON). Quét ảnh bill ngân hàng/ví điện tử bằng Gemini AI qua Cloudflare Worker (cần mạng); nhập nhanh chữ (`cafe 45k`) và nhập tay hoạt động offline.

## Cấu trúc dự án
- `shared/` — Hợp đồng API và chuẩn hóa tiền VNĐ dùng chung.
- `frontend/` — React + Vite + Tailwind + Capacitor Android (IndexedDB local, Share ảnh Android, tự cập nhật APK).
- `backend/` — Cloudflare Worker (Hono) chỉ còn cần cho quét ảnh AI (`POST /api/public/receipts/parse`). Chi tiết: [`backend/README.md`](backend/README.md), trạng thái: [`backend/docs/HANDOFF.md`](backend/docs/HANDOFF.md).
- `releases/` — APK build cục bộ (không commit; bản phát hành nằm ở GitHub Releases).

## Tự động cập nhật
Khi mở app, app kiểm tra GitHub Releases mới nhất của repo này; có bản cao hơn sẽ hiện hộp thoại "Cập nhật ngay / Để sau". Mỗi bản phát hành phải đính kèm 1 file `.apk` và tag dạng `vX.Y.Z`, ký **cùng keystore**.

## Lệnh thường dùng
```powershell
# Frontend
cd frontend; npm run dev; npm run typecheck; npm test

# Backend
cd backend; npm run check; npm run deploy

# Build APK release (cần frontend/android/keystore.properties + sotien-release.jks, gitignored)
cd frontend; npm run cap:sync
cd android; .\gradlew.bat assembleRelease
```
APK: `frontend/android/app/build/outputs/apk/release/app-release.apk`. Khi phát hành: tăng `version` trong `frontend/package.json`, `versionCode`/`versionName` trong `frontend/android/app/build.gradle`.
