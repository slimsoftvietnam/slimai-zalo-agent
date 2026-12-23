# Bộ phân phối SlimAI Zalo Agent 1.5.0

## Cài trên macOS

Tải ZIP 1.5.0 bên dưới, giải nén và chạy `bash install-macos.sh` trong thư mục skill. Cần Node.js 24+, npm và Xcode Command Line Tools. Phiên được bảo vệ bằng macOS Keychain. Xem [README](../../README.md) để biết cách đăng nhập và vận hành.

## Tải và cài trên Windows

- [ZIP 1.5.0](downloads/slimai-zalo-agent-1.5.0.zip).
- [SHA-256 của ZIP](downloads/slimai-zalo-agent-1.5.0.zip.sha256).
- [Hướng dẫn sử dụng tiếng Việt](../../docs/huong-dan-su-dung.md).

Giải nén ZIP vào thư mục riêng, mở `slimai-zalo-agent` và chạy **INSTALL.cmd**. Bộ cài kiểm manifest, tự chuẩn bị Node 24 và thư viện theo lockfile, cài skill và tạo 5 shortcut SlimAI. Giữ nguyên mọi tệp trong gói, kể cả `checksums.sha256`; checksum sai hoặc tệp ngoài manifest khiến bộ cài dừng. Không lưu dữ liệu vận hành vào thư mục skill.

Mở chat mới trong Codex và nhập:

> Dùng $slimai-zalo-agent, kiểm tra sẵn sàng và hướng dẫn tôi bắt đầu.

User tự quét QR bằng Zalo điện thoại khi cần đăng nhập; phiên hợp lệ đã chọn được dùng lại. Không cần Zalo PC, Git hoặc Python. Bản hiện hành hỗ trợ Windows và macOS, chưa xác minh tích hợp ChatGPT web/Claude và không kèm MCP server/kết nối một chạm.

## Mã nguồn và tài liệu chuẩn

Nguồn hiện hành nằm ở **[skills/slimai-zalo-agent](../../skills/slimai-zalo-agent/SKILL.md)**. ZIP được tạo từ cây skill này, không dùng CLI legacy tại thư mục gốc.

- [Bắt đầu nhanh và shortcut](../../skills/slimai-zalo-agent/references/newstart.md).
- [Hướng dẫn trực quan HTML](../../skills/slimai-zalo-agent/references/huong-dan.html) — mở sau khi tải/giải nén.
- [Vận hành và schema plan](../../skills/slimai-zalo-agent/references/operations.md).
- [Kết bạn, bản tin nhiều phần và đối chiếu](../../skills/slimai-zalo-agent/references/advanced.md).
- [Theo dõi phản hồi](../../skills/slimai-zalo-agent/references/monitoring.md).
- [Nâng cấp/dùng lại phiên](../../skills/slimai-zalo-agent/references/upgrade.md).
- [Changelog](../../skills/slimai-zalo-agent/CHANGELOG.md), [bằng chứng kiểm thử](../../skills/slimai-zalo-agent/references/validation-report.md), [nguồn gốc và giới hạn](../../skills/slimai-zalo-agent/references/provenance.md).
- [MIT](../../skills/slimai-zalo-agent/LICENSE) và [thông báo thành phần nguồn mở](../../skills/slimai-zalo-agent/THIRD_PARTY_NOTICES.md).

Các tệp 1.0.0 còn lưu ở thư mục phân phối này là bản lịch sử, không phải nguồn chuẩn 1.5.0. `package.json`/`src/` tại gốc repo thuộc CLI 0.1.3 riêng; cài skill mới không tự nâng CLI cũ hoặc chuyển dữ liệu. Xem [tài liệu legacy](../../docs/legacy-cli-0.1.3.md).

## Vận hành có kiểm soát

Mặc định chỉ xem trước. Gửi thật cần phạm vi/người nhận/nội dung được phép và giới hạn lần chạy. Text gửi trước ảnh, mỗi phần có kết quả riêng. Kết bạn sau gửi cần được yêu cầu và chỉ xét người có text được API xác nhận trong ngày. Không tự gửi lại lượt thiếu mã, timeout hoặc chưa rõ kết quả.

Listener, lịch và tự trả lời không tự bật sau cài. Muốn theo dõi cần chỉ định phạm vi, dùng một listener/tài khoản và giữ máy bật/có mạng; lịch cần Automation thực tế trong môi trường.

SDK Zalo cá nhân là **không chính thức**, không có bảo đảm chống hạn chế tài khoản. Người vào nhóm không tự đồng ý nhận quảng cáo riêng. Mã tin API không chứng minh khách nhận, đọc hoặc đăng ký.

## Dữ liệu và hỗ trợ SlimAI

Dữ liệu riêng mặc định ở `%LOCALAPPDATA%\SlimAI\ZaloAgent`, ngoài gói phân phối. Runtime Windows 1.3 dùng DPAPI CurrentUser; client ngoài cần kiểm tra riêng. Không đưa cookie/token, danh sách khách, ảnh chiến dịch, lịch cá nhân hoặc nhật ký thật vào repository/ZIP.

Khi cần hỗ trợ, dùng `scripts/run.ps1 diagnostics --out <tep-moi.json>` từ thư mục skill để tạo bản chẩn đoán đã che dữ liệu, rồi nhắn [Zalo SlimAI](https://slim.vn/link/zalo). Không gửi QR hoặc cả thư mục trạng thái.