# Quy trình làm việc — backend

<!-- ULTRA-HARNESS:BEGIN -->
Mã nguồn, bài kiểm thử, tài liệu kiến trúc và kết quả chạy thực tế là nguồn sự thật của dự án.

## Chọn hình thức công việc

### 1. Yêu cầu chỉ đọc (Read-Only)
- Chỉ đọc những tệp cần thiết để phân tích, giải đáp hoặc đánh giá; không chỉnh sửa tệp, không cài công cụ, không khởi chạy dịch vụ ngoài phạm vi.

### 2. Thay đổi giới hạn (Bounded Change)
- Xác minh quyền nguồn chân lý, thực hiện thay đổi nhỏ gọn nhất, thêm kiểm thử tương ứng, chạy lệnh kiểm định và cập nhật `docs/HANDOFF.md`.

### 3. Thay đổi dài hạn cần kế hoạch bền vững (Durable Planned Change)
- Dùng khi công việc kéo dài nhiều phiên, đụng nhiều phân hệ hoặc cần lộ trình hoàn tác rõ ràng.
- Duy trì một kế hoạch hoạt động duy nhất trong `docs/plans/active/` và chuyển sang `docs/plans/completed/` chỉ sau khi kiểm định đạt.

### 4. Mã hóa bất biến (Invariant Encoding)
- Chỉ mã hóa các quy tắc đã được chủ dự án hoặc tài liệu chuẩn chấp thuận; chứng minh bằng cả ca hợp lệ (positive) và ca vi phạm giả lập (negative).

## Tiêu chuẩn hoàn thành

- Mục tiêu đạt được hoặc nêu rõ điểm nghẽn cụ thể.
- Mọi bằng chứng gắn nhãn trung thực theo 5 cấp độ trong `docs/HANDOFF.md` (`verified-live`, `verified-local`, `static-only`, `blocked`, `not-run`).
<!-- ULTRA-HARNESS:END -->
