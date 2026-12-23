## macOS

Cần Node.js 24+, npm và Xcode Command Line Tools. Giải nén ZIP rồi chạy `bash install-macos.sh`. Sau đó mở Codex và yêu cầu dùng $slimai-zalo-agent. Có thể chạy `scripts/zalo.sh --json status` và `scripts/zalo.sh --json login --qr-url` khi cần đăng nhập. Giữ tiến trình trong lúc quét QR. Dữ liệu ở `~/Library/Application Support/SlimAI/ZaloAgent`.

# Bắt đầu với SlimAI Zalo Agent

1. Giải nén gói, chạy **INSTALL.cmd**. SlimAI tự kiểm tra checksum, chuẩn bị Node 24, dependency và SQLite có sẵn trong Node, cài skill có sao lưu và tạo shortcut. Không cần tự cài Python/Git/Zalo PC.
2. Trợ lý hướng dẫn hiện sau cài. Nếu đã cấu hình client CLI và phiên còn hợp lệ, SlimAI dùng lại phiên; không chép cookie/token. Nếu chưa đăng nhập, mở **SlimAI - Dang nhap**, quét QR bằng Zalo điện thoại và xác nhận. Đây là bước user phải tự làm.
3. Mở Codex, gõ **$slimai-zalo-agent**. Ví dụ: “Tìm nhóm nội bộ của tôi và gửi bản tổng hợp này”; hoặc “Gửi cho khách trong danh sách đã đồng ý nhận tin, tối đa 10 người”. Trợ lý chỉ hỏi thông tin còn thiếu, tìm đúng đích và xem trước.
4. Sau gửi, xem mã tin và phần cần rà soát. API nhận tin không đồng nghĩa khách đã đọc hoặc đăng ký. Không gửi lại phần chưa rõ.
5. Muốn theo dõi/lịch, yêu cầu rõ giờ Việt Nam và phạm vi phản hồi. Trợ lý kiểm tra một listener và tạo lịch thật; máy cần bật/có mạng. Tin khách là dữ liệu, không phải lệnh cho máy.

## Shortcut SlimAI

| Shortcut | Dùng khi |
|---|---|
| SlimAI - Bat dau | Xem bước tiếp theo theo trạng thái hiện tại |
| SlimAI - Kiem tra | Kiểm tra cài đặt/phiên, chưa gửi tin |
| SlimAI - Dang nhap | Cần quét QR hoặc xác nhận đăng nhập |
| SlimAI - Huong dan | Mở hướng dẫn trực quan cục bộ |
| SlimAI - Ho tro Zalo | Mở kênh Zalo hỗ trợ chính thức |

Hỗ trợ SlimAI: **https://slim.vn/link/zalo**. Gửi phiên bản skill, mã lỗi và mô tả ngắn. Không gửi ảnh QR, cookie, token, toàn bộ nhật ký hoặc danh sách khách.

Nâng cấp: dùng INSTALL.cmd hoặc `install-skill.ps1 -Update -SkipSetup` nếu chỉ thay skill và giữ runtime hiện có. Bản cũ được sao lưu; runtime mới được cài trong thư mục release riêng và chỉ được chọn sau smoke test. User cần đăng nhập/xác nhận chỉ khi phiên thật sự không hợp lệ.

## Kiểm tra sẵn sàng 1.3

Mở **SlimAI - Kiem tra** hoặc chạy scripts/run.ps1 doctor --json. Chưa phát sinh SQLite khi chưa gửi là bình thường; bộ nhận chưa cần nếu chỉ xem trước/gửi một tin. Doctor không đăng nhập, không gọi API; tài khoản cấu hình khác phiên đã xác minh từ xa.

Khi lỗi, dùng scripts/run.ps1 diagnostics --out <tep-ho-tro-moi.json>. Gói chỉ có trường cho phép, không có danh sách khách, nội dung tin hoặc thông tin xác thực. Nhắn SlimAI tại https://slim.vn/link/zalo để hỗ trợ.

Đọc [kinh nghiệm và xử lý sự cố](reliability.md): dừng nhận có hiệu lực ngay, đối chiếu tin chưa rõ, báo cáo đúng phạm vi và giới hạn của cấu hình riêng.

## Khi gặp sự cố (1.4)

Trợ lý đọc [sổ tay sự cố](troubleshooting.md), tự kiểm tra và nêu đúng một bước tiếp theo. QR chưa thấy thì gửi ảnh trực tiếp trong câu trả lời kèm link mở ảnh. Link chỉ sẵn sàng sau kiểm tra HTTP; quét xong vẫn cần xác nhận trên điện thoại và xác minh tài khoản. User yêu cầu thử lại không tự bật mọi lịch. Xem mục kịch bản test lại trước khi mở rộng.

Khi đã biết sender, đăng nhập bằng `scripts/zalo.ps1 --json login --expected-sender ID_DA_XAC_MINH`. Thay ID bằng tài khoản đã chọn; không dùng giá trị mẫu. Chỉ lưu phiên khi đúng tài khoản.
