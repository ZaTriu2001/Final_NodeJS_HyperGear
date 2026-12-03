# Kiểm tra phiên bản đóng gói ngày 03/12/2026

## Kết quả thực thi

| Kiểm tra | Kết quả |
|---|---|
| Lint | Đạt |
| Frontend Vitest | 15 đạt |
| Workspace email API | 6 đạt |
| Workspace core | 3 đạt |
| Unit | 96 đạt |
| Integration MongoDB replica set | 12 đạt |
| Logic regression | 13 đạt |
| Gemini provider relay integration | 1 đạt |
| Build frontend | Đạt |
| Docker Compose config và build | Đạt |
| Docker full stack QA | Khởi động thành công trên cổng 18080, volume riêng |
| Docker smoke | Catalog → đăng nhập → giỏ → báo giá → đặt hàng → admin xác nhận → RabbitMQ → 3 email SMTP đạt |
| Docker scaling | 40 request qua cả gateway-a/gateway-b; 20 request phiên đăng nhập đều thành công |
| M3/M4 kết nối Redis và Elasticsearch của Docker QA | 12 đạt, 0 lỗi, 0 bỏ qua |
| Hosting acceptance | 40 đạt, 0 lỗi; sản phẩm và danh mục QA được ngừng hiển thị sau kiểm thử |
| Hosting gateway và provider health | HTTP thành công; providerReady=true, upstreamStatus=200 |
| Hosting gọi Gemini thật | provider=gemini, aiAvailable=true |
| Browser E2E | 10 ca chưa thực thi được: Chromium bị sandbox macOS chặn MachPortRendezvous khi khởi động |

Không coi lỗi khởi động Chromium là kết quả lỗi của luồng website, nhưng cũng không tính 10 ca này là đạt. Chưa xác nhận lại Gmail/Google consent thủ công trong phiên kiểm tra này; nghiệm thu nhận thư thật và OAuth trước đó ghi nhận ngày 02/12/2026.

## Phạm vi và dữ liệu

Docker QA dùng project `hypergear-qa`, catalog fixture và volume riêng, không dùng dữ liệu mua hàng hiện có. Hosting dùng tài khoản QA mới; bộ kiểm thử tạo và ngừng bán sản phẩm/danh mục riêng. Tài khoản QA được giữ lại; script không xóa vĩnh viễn dữ liệu.

Bản đóng gói lấy từ các file được Git theo dõi, bao gồm README.md và Rubric.docx. Không chứa .git, .env thật, node_modules, .local, cache hoặc dữ liệu volume. Sau giải nén cần cài dependency và tạo môi trường theo README.

Đây là bằng chứng cho các trường hợp đã thực thi, không phải bảo đảm phần mềm không thể có lỗi. Coupon độc lập chưa triển khai; hosting chưa nghiệm thu mở rộng ngang nhiều máy chủ và Redis/Elasticsearch. Kết quả Docker không tự chuyển thành kết quả nghiệm thu hosting của những hạng mục đó.
