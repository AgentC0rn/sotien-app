# Backend Sổ Tiền

API chạy trên Cloudflare Workers với Hono, lưu dữ liệu trong D1 và dùng Gemini Vision để đọc ảnh giao dịch. Worker dùng DTO, đường dẫn API và danh mục mặc định từ [hợp đồng dùng chung](../shared/api-contract.ts), cùng [schema D1](migrations/0001_init.sql).

## Chạy cục bộ

Cần Node.js 22.12 trở lên. Từ thư mục `backend/`, chạy:

```powershell
npm ci
Copy-Item .dev.vars.example .dev.vars
npm run db:migrate
```

Điền các giá trị sau trong `.dev.vars`:

- `JWT_SECRET` và `PASSWORD_PEPPER` là hai giá trị ngẫu nhiên riêng biệt, mỗi giá trị gồm 64 ký tự hex. Tạo mỗi giá trị bằng `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Giữ nguyên `PASSWORD_PEPPER` để các mật khẩu đã lưu tiếp tục dùng được.
- `BOOTSTRAP_ADMIN_USERNAME` và `BOOTSTRAP_ADMIN_PASSWORD` là thông tin đăng nhập quản trị viên đầu tiên. Lần đăng nhập đúng khi bảng người dùng còn trống sẽ tạo admin, Sổ Cá Nhân và danh mục mặc định. Có thể xóa hai giá trị bootstrap sau khi tạo xong.
- `GEMINI_API_KEY` dùng cho chức năng quét. Có thể để trống nếu chỉ kiểm tra đăng nhập và CRUD. `GEMINI_MODEL` mặc định là `gemini-3.5-flash-lite` và có thể cấu hình trong `wrangler.toml`. [Thông số model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

Chạy `npm run dev` để mở API tại `http://127.0.0.1:8787`. Nếu muốn kết nối frontend, dùng các giá trị sau trong `frontend/.env.local` rồi khởi động lại Vite.

```dotenv
VITE_USE_MOCK=false
VITE_API_BASE_URL=http://127.0.0.1:8787
```

Chạy frontend tại `http://localhost:5173` để trình duyệt hỗ trợ SHA-256 cho ảnh. Với PWA triển khai, thêm origin HTTPS của frontend vào `ALLOWED_ORIGINS`.

## Kiểm thử

`npm run check` chạy TypeScript, đóng gói Worker bằng Wrangler và chạy kiểm thử tích hợp trên Workerd với D1 cục bộ. Bộ kiểm thử mô phỏng HTTP của Gemini và dùng dữ liệu tổng hợp.

## Đưa lên Cloudflare

1. Đăng nhập bằng `npx wrangler login` và dùng `npx wrangler d1 create sotien-db` nếu cần tạo D1 mới. Thay UUID mẫu ở `database_id` trong `wrangler.toml` bằng ID của cơ sở dữ liệu đã chọn.
2. Đặt hai khóa xác thực và hai giá trị bootstrap bằng `npx wrangler secret put <TÊN_BIẾN>`. Đặt `GEMINI_API_KEY` theo cùng cách khi bật chức năng quét.
3. Chạy `npx wrangler d1 migrations apply sotien-db --remote`, rồi `npm run deploy`.
4. Dùng URL HTTPS của Worker cho `VITE_API_BASE_URL`. Đăng nhập bằng tài khoản bootstrap để tạo admin đầu tiên.

Ảnh, ghi chú và gợi ý tài khoản được gửi tới Google khi quét. Với Gemini API miễn phí, chỉ dùng ảnh tổng hợp hoặc dữ liệu đã loại bỏ thông tin cá nhân, nhạy cảm và bí mật theo điều khoản của Google. [Điều khoản sử dụng dữ liệu](https://aistudio.google.com/docs/terms#data-use-unpaid)
