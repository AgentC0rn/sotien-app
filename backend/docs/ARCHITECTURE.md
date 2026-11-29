# Kiến trúc backend Sổ Tiền

`src/index.ts` đăng ký route Hono, áp dụng CORS và trả lỗi theo `ApiErrorPayload`. API yêu cầu Bearer JWT cho các route riêng tư. Middleware đọc lại trạng thái tài khoản từ D1 trên từng request.

| Module | Vai trò |
|---|---|
| `src/auth.ts` | Bootstrap admin, JWT HS256, hồ sơ, mã mời và quản trị tài khoản. Đăng ký và cấp quyền vào sổ được ghi cùng một giao dịch D1. |
| `src/ledgers.ts` | Phân quyền theo thành viên sổ, tạo sổ kèm danh mục mặc định, quản lý danh mục và tính tổng theo thành viên. |
| `src/transactions.ts` | Ghi lô nguyên tử, lọc giao dịch và tính tổng theo tháng GMT+7. Chuyển nội bộ có tổng riêng. |
| `src/receipts.ts` | Gọi Gemini với ảnh và schema đầu ra, chuẩn hóa bản nháp, tìm giao dịch trùng theo hash, mã tham chiếu và số tiền trong cửa sổ ±120 giây. Người dùng xác nhận trước khi lưu. |
| `src/core.ts` | Kiểm tra JSON, giá trị đầu vào và chuẩn hóa thời gian. |

Mật khẩu mới dùng PBKDF2-SHA256 10.000 vòng với salt 16 byte và HMAC-SHA256 bằng `PASSWORD_PEPPER` trước khi băm. Định dạng mới là `pbkdf2_sha256_peppered$<iterations>$<saltHex>$<hashHex>`. Worker đọc được dạng `pbkdf2_sha256` từ schema ban đầu. JWT dùng khóa riêng và hết hạn sau 7 ngày.

Schema lấy từ `migrations/0001_init.sql`. Đường dẫn, kiểu dữ liệu và danh mục mẫu lấy từ `../shared/api-contract.ts`. Worker dùng `parseVndAmount` từ `../shared/money.ts`.
