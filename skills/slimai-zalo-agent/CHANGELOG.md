# 1.5.0

- Thêm bộ cài và các lệnh shell cho macOS.
- Bảo vệ phiên macOS bằng AES-256-GCM với khóa trong Keychain.
- Giữ luồng Windows DPAPI và PowerShell.
- Kiểm thử cài runtime macOS trong thư mục riêng và kiểm tra mã hóa Keychain.

# Changelog

## 1.4.0

- Thêm sổ tay toàn bộ nhóm sự cố đã gặp và hướng dẫn chủ động theo bước; bộ phân loại troubleshoot cục bộ không gửi/API.
- QR chỉ in đường dẫn ảnh/metadata, không raw base64; kiểm HTTP trang/ảnh trước qr_ready, hỗ trợ cổng tùy chọn và lỗi cổng bận.
- Login thêm --expected-sender, kiểm đúng tài khoản trước lưu phiên.
- Báo cáo bổ sung bằng chứng text+ảnh rõ ràng, không gán accepted legacy thành đủ hai phần.
- Bổ sung hướng dẫn nhóm đổi tên, phục hồi lượt thử khác bật lại lịch, mã123 chưa phân loại và giữ dedup/hold.
- Giữ SDK/dependency và dữ liệu ngoài gói; không cam kết tăng tỷ lệ nhận tin hoặc tránh khóa.

## 1.3.0 — 2026-12-03

- Làm mới phạm vi liên hệ theo sự kiện, giữ đúng plan/nhật ký được phép; tránh chờ chu kỳ health mới nhận reply/receipt.
- Ghi lời từ chối rõ ràng ngay vào SQLite; kiểm tra mới nhất trước lời mời, kể cả khi lời từ chối đến giữa kiểm trạng thái và gửi.
- Đối chiếu tin chưa rõ chỉ đọc, giữ riêng phản hồi API và bằng chứng hội thoại/receipt; không sửa ledger cũ, bỏ hold hoặc tự gửi lại.
- Báo cáo tách cohort/sự kiện trong ngày, thông báo kết bạn, nội dung không đọc được và bằng chứng quan tâm/đăng ký có cấu trúc; đối chiếu ca dự kiến với thực tế.
- Thêm doctor cục bộ không gọi API, gói chẩn đoán theo trường cho phép và hướng dẫn bước tiếp theo. Giữ 5 shortcut và kênh hỗ trợ SlimAI.
- Phiên Windows dùng DPAPI CurrentUser; chuyển tại chỗ sau kiểm tra mã hóa/đọc lại, không tạo bản sao thông tin xác thực dạng rõ. Client ngoài cần nâng đúng module và xác minh riêng.
- Giữ SDK/dependency, nhật ký, hạn mức và điều kiện dừng đã giao. Cấu hình riêng 40/ngày không trở thành mặc định công khai hay ngưỡng an toàn Zalo.

## 1.2.0 — 2026-11-28

- Dùng SQLite WAL/FULL để giữ claim, trạng thái, quota, opt-out và hold; import nhật ký cũ có chống lặp, không reset quyền thử lại.
- Lõi dispatch chung cho skill và chiến dịch thực tế: kiểm tra hold/opt-out trước từng text/ảnh/lời mời, giữ ảnh snapshot theo hash; sửa gửi trùng khi chỉ đổi revision.
- Theo dõi protocol-ready qua cipher_key thay vì chỉ socket-open, có hạn chờ handshake/cửa sổ phục hồi và một listener duy nhất. Hàng đợi live ghi fsync, scope dựa trên lượt đã liên hệ.
- Thêm báo cáo phễu phân biệt attempted/API acceptance/delivery/seen/reply/interest/registration; chỉ ghi chuyển đổi khi có bằng chứng, không xem lời mời kết bạn là đăng ký.
- Cài đặt/nâng cấp kiểm manifest, staging và sao lưu/rollback; DataRoot phải là thư mục riêng, chặn root/home/reparse, ACL riêng và runtime release chỉ được chọn sau smoke test.
- Onboarding SlimAI chủ động sau cài, 5 shortcut có thương hiệu; START.cmd, SUPPORT.cmd; link hỗ trợ chính thức https://slim.vn/link/zalo. Tự chuẩn bị Node/dependency, user chỉ làm bước QR/xác minh/mục tiêu bắt buộc.
- Không nâng SDK, không tăng giới hạn chiến dịch20người/ngày, không dò hạn mức hoặc retry người/nhật ký chưa rõ.

## 1.1.1 — 2026-11-28

- Thêm controller khôi phục WebSocket `1006` trên cùng listener: tối đa 3 lần với khoảng chờ 2/5/15 giây; chỉ đặt lại ngân sách sau 60 giây kết nối ổn định. Không tự nối lại khi đóng/xung đột phiên 3000/3003 hoặc mã chưa phân loại. Dừng thủ công hủy lịch thử lại.
- Bỏ phụ thuộc vào retryOnClose mặc định của SDK cho monitor; cấu hình server đã quan sát không có 1006 trong close_and_retry_codes.
- Phân loại chỉ đúng cặp `231 + Block friend request from phone number` là từ chối nguồn của lời mời: ghi nhận/bỏ qua người đó, không đổi reqsrc hay thử lại. Mã 231 có nội dung khác, 251, timeout và lỗi tài khoản vẫn cần rà soát.
- Áp dụng cùng bản vá cho helper riêng của dự án, giữ nguyên journal/opt-out/giới hạn; không đưa dữ liệu tài khoản thật vào gói.
- Thêm kiểm thử mất kết nối, ngân sách retry, hủy retry, xung đột phiên và phân loại lỗi. Không nâng dependency SDK hoặc thay mô hình AI trong bản vá.

## 1.1.0 — 2026-11-27

### Added

- Runner `friends`: kết bạn sau text đã có mã tin, phạm vi plan/ngày, bỏ qua bạn bè/lời mời hiện có/opt-out/lượt đã thử; kiểm tra trạng thái sau gửi và giới hạn riêng.
- `campaign --friend-after-send`: thực hiện bước kết bạn khi người dùng yêu cầu, sau đợt nhắn kết thúc không lỗi.
- Runner `bulletin`: bản tin nhiều phần tới một nhóm đã xác minh, `logicalId`/revision/part ID, preview, giới hạn biên tập và chống gửi trùng từng phần.
- Adapter nhóm `history` dùng `getrecentv2`, chỉ đọc tối đa 150 tin; trả metadata/hash của tin tự gửi, không trả nội dung người khác và không kết luận chắc chắn chưa gửi khi thiếu match.
- `SLIMAI_ZALO_CLIENT`: dùng client CLI đã đăng nhập do người dùng chọn, không sao chép thông tin xác thực; wrappers bỏ qua cài runtime riêng khi dùng chế độ này.
- Nâng cấp skill có sao lưu và `-SkipSetup` để cập nhật tài liệu/script mà chưa đụng runtime đang dùng.
- Hướng dẫn nâng cấp, ví dụ nhiều phần/kết bạn/đối chiếu lịch sử và cập nhật hướng dẫn HTML.

### Changed

- Nhật ký gửi được `fsync` trước network mutation. Campaign hỗ trợ `logicalId` để không dùng nội dung/revision mới vượt qua lượt chưa rõ.
- Trạng thái kết bạn `friend-state.json` tách khỏi `account-hold.json`; lỗi 231/251 chưa xác định phạm vi không tự trở thành kết luận khóa tài khoản. Không tự mở lại các lịch cũ.
- Bản tin áp dụng ngưỡng biên tập cục bộ 1.800 UTF-16/2.500 byte mỗi phần, không tự chia hoặc cắt text, không tuyên bố đây là hạn mức server.
- Đóng gói theo phiên bản metadata thay vì hard-code tên ZIP 1.0.0.

### Validation and limitations

- Kiểm thử API giả, bộ cài cách ly và kiểm tra gói được ghi trong `references/validation-report.md`.
- Không nâng SDK/dependency, không đổi auth/listener/lịch/chiến dịch đang hoạt động. Các runner mới không mặc định áp dụng vào chiến dịch cũ.
- Lỗi gửi 114 chưa xác định chắc chắn nguyên nhân; không tự giảm TTL, đổi tài khoản hoặc chia tin để dò giới hạn. API msgId không chứng minh đã đọc.

## 1.0.0 — 2026-11-20

- Phát hành skill Windows: tự chuẩn bị Node/runtime, đăng nhập QR loopback, gửi text/ảnh có preview/lock/dedup/opt-out, nhận phản hồi, hướng dẫn HTML và checksum ZIP.
- Runtime cô lập, dependency theo lockfile; giữ giấy phép và thông báo nguồn mở.
