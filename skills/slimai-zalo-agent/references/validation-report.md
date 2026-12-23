# Biên bản kiểm tra SlimAI Zalo Agent

## 1.4.0

- Bộ cài chạy trong thư mục dữ liệu cách ly: npm ci cài44 gói theo lockfile, CLI báo1.4.0; không đăng nhập hoặc dùng phiên thật.
- Metadata, HTML/liên kết cục bộ và parser PowerShell đạt.

- Bộ kiểm thử công khai: 79/79 đạt. Kiểm thử mới gồm QR ghi ảnh không lộ base64, cổng chọn động và cổng bận, cache-busting ảnh, HTTP readiness, hướng dẫn mã123/114/251, nhóm đổi tên/phiên/QR và báo cáo legacy thiếu bằng chứng hai phần.
- Test dùng dữ liệu giả, server QR loopback và DPAPI fixture; không gửi tin, kết bạn hoặc đăng nhập tài khoản thật để kiểm thử bản phát hành.
- Login có kiểm tra expected-sender trước lưu phiên. Chức năng này cần user quét/xác nhận trên môi trường thực tế; bộ test không thay thế xác minh giao thức Zalo.
- Sổ tay và hướng dẫn công khai tổng quát hóa sự cố; không chứa dữ liệu khách, QR thật, cookie/token hay đường dẫn máy riêng.
- Không nâng SDK/dependency, không thay chiến dịch đang vận hành và không cam kết tăng tỷ lệ nhận tin hoặc tránh hạn chế tài khoản.

## 1.3.0 — 04/12/2026, Windows x64

- Bộ kiểm thử đầy đủ đạt **103/103**. Trong đó có 8 kiểm thử kho thông tin xác thực: chuyển đổi tại chỗ không tạo bản sao dạng rõ, giữ phiên cũ khi mã hóa/quyền truy cập thất bại, chặn sai ngữ cảnh tài khoản, khóa tiến trình và vòng mã hóa/giải mã DPAPI Windows với dữ liệu mẫu không bí mật.
- Kiểm thử phạm vi phản hồi mới xác minh người vừa được liên hệ có thể được nhận reply/receipt ngay theo sự kiện, không phải chờ nhịp health. Người ngoài phạm vi vẫn bị loại; thông báo kết bạn và nội dung chưa đọc được được phân loại riêng.
- Kiểm thử opt-out xác minh lời từ chối rõ ràng được lưu bền vững ngay vào SQLite và kiểm tra lại trước thao tác, kể cả khi đến trong lúc kiểm tra trạng thái kết bạn hoặc ngay trước gửi. Trích dẫn lời từ chối, tài khoản khác và thông báo kết bạn không tự tạo opt-out.
- Forward test độc lập trong thư mục fixture cách ly đạt: dùng client/CLI giả đã đăng nhập, onboarding nhận đúng binding và dùng lại phiên không yêu cầu QR; tìm người nhận mẫu và tạo preview đúng một tin. Cấu hình opt-out sai khiến onboarding dừng để rà soát; diagnostics tạo JSON hỗ trợ đã che dữ liệu và dẫn tới https://slim.vn/link/zalo.
- Forward test không đọc trạng thái/auth thật, không gọi mạng, không gửi, đăng nhập hay khởi động listener; không tạo auth, database hoặc nhật ký gửi. Gói hỗ trợ kiểm tra không chứa UID, nội dung tin hoặc đường dẫn tuyệt đối của fixture.
- Bộ cài runtime chạy thành công trong thư mục dữ liệu cách ly: `npm ci` cài 44 gói theo lockfile, CLI báo phiên bản 1.3.0. Không nâng SDK/dependency ngoài lockfile.
- Phiên Windows hiện có được chuyển tại chỗ sang `windows-dpapi-current-user` rồi xác minh lại đăng nhập và đúng tài khoản. Không sao chép auth hoặc yêu cầu quét QR mới.
- Bộ nhận hiện có được khởi động lại đúng một tiến trình và xác minh `connected`, `ready=true`. Đối chiếu lịch sử chỉ đọc có giới hạn đã kết thúc; không kết luận toàn bộ lịch sử trong khoảng mất kết nối đã được lấy lại.
- Parser PowerShell cho các script đạt. Hướng dẫn và gói phát hành được kiểm tra riêng bằng validator metadata, liên kết nội bộ và đối chiếu checksum sau giải nén.

Các sửa đổi này cải thiện việc thu thập bằng chứng, tuân thủ opt-out và xử lý trạng thái cục bộ. Chưa có bằng chứng lỗi server thiếu mã tin đã được khắc phục hoặc tỷ lệ gửi/nhận tin đã tăng. Kiểm thử API giả và DPAPI với dữ liệu mẫu không thay thế việc xác minh phiên/mạng thực tế; không cam kết tài khoản tránh bị hạn chế.

## 1.2.0 — 28/11/2026

- 30 kiểm thử đóng gói đạt, gồm SQLite/quota/import/reopen, chống trùng qua revision, hold giữa text-ảnh, snapshot ảnh và protocol readiness/timeout; thêm13testca và1testadapterlive.
- Bộ cài kiểm checksum, dùng staging/sao lưu khi đổi skill, runtime cài ở release mới và chỉ đổi installation.json sau npm/smoke test. Kiểm tra DataRoot trước ACL; không nâng dependency hoặc chép auth.
- Onboarding và5shortcut SlimAI, hướng dẫn từng bước, link hỗ trợ https://slim.vn/link/zalo. User vẫn tự quét QR/xác nhận và chỉ định mục tiêu; không tự gửi tin hay lập lịch sau cài.
- Số API acceptance không phải bằng chứng khách nhận/đọc/đăng ký. Báo cáo mới đếm receipt theo contact+msgId và đòi evidence cho conversion.
- Các test dùng API giả, chưa chứng minh giao thức server luôn ổn định. Kết quả đợt áp dụng thật được lưu ở dữ liệu riêng của chiến dịch, không đưa vào gói public. Không cam kết cải thiện tỷ lệ nhận tin từ chỉ một mẫu nhỏ.

## 1.1.1 — 28/11/2026

- 35 kiểm thử hồi quy đạt trước khôi phục monitor: chiến dịch hai ca, follow-up, timeout/dedup, metadata lịch sử, trạng thái riêng từng bước và 4 trường hợp controller recovery mới.
- Bộ test đóng gói đầy đủ có 23 kiểm thử đạt. Bộ test này dùng API/event giả; không chủ động tạo lỗi mạng hoặc gửi lời mời thử trên tài khoản thật.
- Bộ nhận riêng của dự án đã khởi động lại đúng một tiến trình và xác minh connected bằng phiên hiện có; không gửi tin hoặc lời mời test. Không tuyên bố toàn bộ lịch sử trong khoảng mất kết nối đã được lấy lại.
- Lỗi231 được xử lý theo đúng mã + thông báo đã quan sát. Không thử lại người bị từ chối hoặc thay nguồn gửi. Chưa chứng minh tài khoản bị khóa và không dùng thay đổi nhịp/tài khoản để dò hạn mức.
- Giữ SDK/dependency theo lockfile; kiểm thử fake event cho ngân sách reconnect, hủy timer và không lặp khi có xung đột phiên. Hành vi mạng thực tế chỉ xác minh trạng thái kết nối sau khởi động lại, không chủ động ngắt phiên thật để test.

## 1.1.0 — 27/11/2026, Windows x64

| Hạng mục | Kết quả |
|---|---|
| Skill metadata | quick_validate.py của skill-creator báo Skill is valid |
| Kiểm thử | 18 test API giả: preview, sai tài khoản/nhóm, timeout, ảnh lỗi, logicalId/revision, part dedup, opt-out, lời mời/lỗi riêng bước, account hold, đọc history metadata, external client không login lại, QR và bộ nhận |
| Bộ cài sạch, dữ liệu cách ly | Tự chuẩn bị Node 24.22.3, npm ci cài 44 gói, CLI báo 1.1.0; CheckOnly đạt |
| Dependency | npm audit production theo lockfile ngày 27/11 trả 0 lỗ hổng đã biết; không nâng SDK/dependency trong bản này |
| PowerShell | Kiểm tra parser tất cả script .ps1 đạt |
| Hướng dẫn | Cập nhật HTML, operations, monitoring, advanced, upgrade và CHANGELOG; parse HTML và kiểm tra liên kết nội bộ. Chưa render lại bản HTML mới: browser URL policy chặn file://; không dùng đường vòng để vượt chặn |
| Cài nâng cấp | Có sao lưu bản cũ; -SkipSetup không thay runtime/auth/listener/lịch. Kiểm tra trong thư mục cách ly trước khi cài vào skills thật |
| ZIP | Tạo checksum từng tệp và checksum ZIP theo phiên bản metadata; đối chiếu bản giải nén trước bàn giao |

Không gửi tin/kết bạn thật bằng bản đóng gói trong lượt cập nhật này. Những luồng tương ứng đã chạy trong helper riêng của dự án; đây không phải bằng chứng thay cho kiểm thử các script đóng gói. Chưa kiểm thử listener mới bằng tài khoản thật hoặc macOS/ARM64. Bản nâng cấp skill không chuyển journal/opt-out từ runner cũ và không mở lại chiến dịch đang paused. Audit dependency không phải kiểm toán toàn bộ giao thức.

## 1.0.0 — lưu kết quả cũ

Ngày kiểm tra 20/11/2026, Windows x64.

| Hạng mục | Kết quả |
|---|---|
| Cấu trúc và metadata | Vượt qua quick_validate.py của skill-creator |
| Bộ cài sạch trong thư mục dữ liệu riêng | Tự tải Node.js 24 LTS, kiểm SHA-256, npm ci và CLI --version thành công |
| Cài lặp lại | Dùng lại Node đã cài, npm ci theo lockfile thành công |
| Windows PowerShell 5.1 | Cài runtime vào thư mục SlimAI thật và chạy CheckOnly thành công; tiếng Việt hiển thị đúng |
| Phiên bản và trợ giúp CLI | Hiển thị SlimAI Zalo Agent 1.0.0 và các nhóm lệnh đã chọn |
| Bộ nhận chưa khởi động | Check trả not_started, không tạo phiên đăng nhập |
| 8 test tự động | Đạt, gồm preview, lỗi text, ảnh lỗi sau text, chống gửi trùng, opt-out, sai tài khoản, lọc reply, QR loopback và kiểm Host |
| Dependency production | 44 gói, npm audit báo 0 lỗ hổng đã biết sau cập nhật lockfile |
| Hướng dẫn HTML | Đã render và kiểm tra ở chiều rộng 1440px và 390px, không tràn ngang |
| Gói ZIP | Giải nén, đối chiếu checksum từng tệp và chạy status/monitor check thành công |

Bộ cài được thử trong dữ liệu cách ly. Test gửi dùng API giả, không gửi tin tới khách. Bộ skill mới chưa được đăng nhập hoặc gửi thật từ tài khoản người dùng; cần quét QR và gửi thử đúng người đã chọn khi bắt đầu sử dụng. Quy trình trước đây trên CLI gốc không thay thế kiểm thử phiên bản SlimAI đóng gói này.

Cookie, danh sách khách thật, ảnh chiến dịch, hàng đợi reply và lịch cá nhân không thuộc gói phát hành. Runtime cũ và bộ theo dõi đang có không được chuyển đổi hoặc dừng trong quá trình đóng gói.

Audit dependency và test tự động không thay thế đánh giá bảo mật toàn bộ upstream. Tài khoản vẫn có thể bị hạn chế do sử dụng giao thức Zalo không chính thức.
