# Sổ Tiền — App Android Quản Lý Chi Tiêu Nội Bộ

Ứng dụng quản lý chi tiêu cá nhân & sổ chung (gia đình/nhóm) qua ảnh chụp màn hình giao dịch ngân hàng/ví điện tử Việt Nam, giao diện **Dark-First OLED**, chạy trên **Cloudflare Workers + D1 + Gemini Vision (Free Tier)**.

## Cấu trúc dự án
- `shared/` — Hợp đồng API (`api-contract.ts`) và chuẩn hóa tiền tệ VNĐ (`money.ts`) dùng chung FE/BE.
- `frontend/` — App React + Vite + Tailwind + Capacitor Android (đã tích hợp Share ảnh Android trong `android/app/src/main/MainActivity.java` và `AndroidManifest.xml`).
- `backend/` — Cloudflare Workers (Hono) + D1 + Gemini Vision. Xem chi tiết vận hành tại [`backend/README.md`](backend/README.md) và trạng thái mới nhất tại [`backend/docs/HANDOFF.md`](backend/docs/HANDOFF.md).
- `releases/` — File cài đặt Android sẵn sàng dùng: `releases/SoTien-v1.0.0-debug.apk`.

## Lệnh thường dùng

### Chạy Frontend cục bộ
```powershell
cd D:\Projects\sotien-app\frontend
npm run dev
```

### Kiểm định & Deploy lại Backend Cloudflare
```powershell
cd D:\Projects\sotien-app\backend
npm run check
npm run deploy
```

### Build lại file `.apk` Android sau khi sửa Frontend
```powershell
cd D:\Projects\sotien-app\frontend
npm run cap:sync
cd android
.\gradlew.bat assembleDebug --no-daemon
```
File `.apk` xuất ra tại `frontend/android/app/build/outputs/apk/debug/app-debug.apk`.
