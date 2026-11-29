# Hướng dẫn Agent cho dự án backend

<!-- ULTRA-HARNESS:BEGIN -->
## Hợp đồng cộng tác & Vận hành (2026.11.20-r9.0.0)

- Đọc `docs/HANDOFF.md`, `docs/WORKFLOW.md` và `docs/ARCHITECTURE.md` trước khi sửa mã.
- Agent tự thực hiện mọi thao tác kỹ thuật an toàn (kiểm tra, chạy lệnh, kiểm thử, xác minh). Chỉ hỏi chủ sở hữu khi có hai lựa chọn sản phẩm khác biệt rõ rệt, cần đăng nhập bên thứ ba, hoặc thao tác có rủi ro phá hủy/chi phí.
- Giao tiếp rõ ràng bằng tiếng Việt dễ hiểu: báo cáo điều đã làm, ý nghĩa thực tế, mức bằng chứng và bước tiếp theo.

## Quy tắc bảo mật & xác minh bắt buộc

- Tuyệt đối không commit tệp `.env` thật, khóa API, private key hoặc thông tin nhạy cảm. Giữ `.env.example` không chứa giá trị thật.
- Ranh giới kiến trúc (Node.js / TypeScript): Kiểm tra dữ liệu đầu vào tại ranh giới giao tiếp và tách biệt logic nghiệp vụ khỏi lớp transport/I/O.
- Lệnh kiểm định chất lượng chính: `npm run check`
- Không đánh dấu hoàn thành nếu chưa có bằng chứng thực thi trực tiếp; cập nhật `docs/HANDOFF.md` trong cùng lần thay đổi.

## Bản đồ nguồn chân lý

- Quy trình làm việc: `docs/WORKFLOW.md`
- Kiến trúc & ranh giới: `docs/ARCHITECTURE.md`
- Trạng thái đã xác minh: `docs/HANDOFF.md`
<!-- ULTRA-HARNESS:END -->

## Ghi chú riêng của chủ dự án

Bổ sung các quy tắc nghiệp vụ riêng của dự án bên ngoài cặp thẻ `ULTRA-HARNESS` để được bảo toàn 100% khi cập nhật khung harness.
