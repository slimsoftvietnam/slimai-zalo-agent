# SlimAI Zalo Agent 1.5.0

Điều khiển Zalo cá nhân bằng trợ lý AI: chuẩn bị lời nhắn và ảnh, gửi trong phạm vi đã được phép, kết bạn theo yêu cầu và theo dõi phản hồi có bằng chứng.

Bản 1.5 hỗ trợ Windows và macOS. Windows dùng DPAPI, macOS dùng Keychain để bảo vệ phiên. Tích hợp ChatGPT web hoặc Claude chưa được xác minh; gói này không kèm MCP server hay kết nối một chạm với các ứng dụng đó. Bộ cài Windows không yêu cầu Zalo PC, Git hoặc Python.

## Cài trên macOS

Cài Node.js 24+ và Xcode Command Line Tools (`xcode-select --install` nếu chưa có). Tải [ZIP 1.5.0](distributions/slimai-zalo-agent/downloads/slimai-zalo-agent-1.5.0.zip), giải nén rồi chạy trong thư mục skill.

```bash
bash install-macos.sh
```

Bộ cài xác minh checksum, cài runtime theo lockfile và hướng dẫn qua Codex. Khi cần đăng nhập, chạy `scripts/zalo.sh --json login --qr-url` trong thư mục skill và quét QR bằng điện thoại. Kiểm tra bằng `scripts/zalo.sh --json status`. Dữ liệu mặc định ở `~/Library/Application Support/SlimAI/ZaloAgent`. Linux chưa được hỗ trợ.

## Cài nhanh trên Windows

1. Tải [slimai-zalo-agent-1.5.0.zip](distributions/slimai-zalo-agent/downloads/slimai-zalo-agent-1.5.0.zip) và giải nén vào một thư mục riêng.
2. Mở thư mục `slimai-zalo-agent` vừa giải nén, chạy **INSTALL.cmd**. Bộ cài kiểm tra manifest, tự chuẩn bị Node 24 và thư viện theo lockfile, tạo 5 shortcut SlimAI rồi hướng dẫn bước tiếp theo.
3. Nếu chưa có phiên hợp lệ, dùng Zalo trên điện thoại quét QR và xác nhận. Nếu đã chọn client CLI có phiên hợp lệ, dùng lại cấu hình đó; không sao chép cookie/token.
4. Mở chat mới trong Codex và nhập: **“Dùng $slimai-zalo-agent, kiểm tra sẵn sàng và hướng dẫn tôi bắt đầu.”**

Giữ nguyên các tệp trong gói, kể cả `checksums.sha256`. Bộ cài dừng nếu checksum sai hoặc có tệp ngoài manifest. Dữ liệu vận hành phải nằm ngoài thư mục skill. Có thể đối chiếu thêm [SHA-256 của ZIP](distributions/slimai-zalo-agent/downloads/slimai-zalo-agent-1.5.0.zip.sha256).

## Có thể làm gì?

| Nhu cầu | Cách skill hỗ trợ |
|---|---|
| Nhắn cho khách đã đồng ý | Tìm đúng ID, xem trước nội dung và gửi theo giới hạn bạn chỉ định |
| Gửi lời nhắn kèm ảnh | Gửi text trước, ảnh sau; lưu kết quả riêng để nhận diện phần chưa rõ |
| Kết bạn sau nhắn | Khi bạn yêu cầu, chỉ xét người trong plan có text được API xác nhận trong ngày; kiểm tra bạn bè/lời mời hiện có và opt-out |
| Gửi bản tin vào nhóm | Xác minh nhóm, quản lý từng phần của bản tin và chống tự gửi lại phần chưa rõ |
| Theo dõi phản hồi | Bộ nhận riêng thu thập tin 1:1 trong phạm vi được phép và ghi yêu cầu ngừng nhận rõ ràng |
| Xem kết quả | Tách lượt thử, API xác nhận, receipt, phản hồi và chuyển đổi có bằng chứng |
| Kiểm tra sự cố | `doctor` đọc trạng thái cục bộ; `diagnostics` tạo JSON hỗ trợ đã che dữ liệu; `reconcile` đối chiếu bằng chứng text đã lưu |

Text và ảnh là các thao tác riêng, có thể chỉ một phần thành công. Yêu cầu kết bạn được gửi không đồng nghĩa người nhận đã chấp nhận. Tra số điện thoại có thể thất bại do quyền riêng tư hoặc số không có tài khoản Zalo.

## Giao việc bằng tiếng Việt

> Tìm nhóm “Nhóm nội bộ”, xác minh đúng nhóm rồi chuẩn bị xem trước bản tin này.

> Khách trong danh sách này đã đồng ý nhận thông tin. Chuẩn bị lời nhắn và ảnh cho 10 người, trước mắt chỉ xem trước.

> Gửi đúng một người đã chọn. Nếu text có mã tin, thực hiện thêm bước kết bạn theo quy trình; báo riêng kết quả text, ảnh và lời mời.

> Kiểm tra phản hồi trong phạm vi khách đã được phép theo dõi. Soạn bản nháp trả lời, chưa tự gửi.

> Tạo lịch kiểm tra lúc 9h và 14h giờ Việt Nam; kiểm tra tác vụ thật trong ứng dụng và báo bước còn thiếu.

Cập nhật skill không tự bật listener, lịch gửi hay chế độ tự trả lời. Muốn dùng các chức năng này, hãy chỉ định rõ phạm vi và lịch; máy phải bật và có mạng. Chỉ một listener cho mỗi tài khoản.

## Dữ liệu và giới hạn

- Tài khoản cá nhân kết nối qua SDK Zalo **không chính thức**; công cụ không được giới thiệu là sản phẩm được Zalo chứng nhận và không bảo đảm tránh hạn chế tài khoản.
- Chỉ gửi trong phạm vi đã được cho phép. Tham gia nhóm hoặc xem được danh sách thành viên không tự tạo sự đồng ý nhận quảng cáo riêng.
- Mã tin chứng minh API nhận yêu cầu, chưa chứng minh khách nhận, đọc hoặc đăng ký. Thiếu mã, timeout hay kết quả một phần phải đối chiếu; không tự thử lại.
- Dữ liệu riêng mặc định ở `%LOCALAPPDATA%\SlimAI\ZaloAgent`, ngoài skill và ZIP. Runtime Windows 1.3 bảo vệ phiên bằng DPAPI CurrentUser; client ngoài cần được kiểm tra riêng, không mặc định có cùng cơ chế.
- Giữ nhật ký, opt-out và hold khi nâng cấp. Không dùng kho mới trống, sửa nội dung hoặc thay revision để gửi lại lượt chưa rõ. Lịch cần scheduler thật của môi trường, không chỉ một tệp cấu hình.

## Tài liệu và mã nguồn

- [Hướng dẫn sử dụng tiếng Việt](docs/huong-dan-su-dung.md) — từ cài đặt đến preview, gửi và xử lý lỗi.
- [Nguồn skill hiện hành](skills/slimai-zalo-agent/SKILL.md), [bắt đầu nhanh](skills/slimai-zalo-agent/references/newstart.md) và [hướng dẫn trực quan HTML](skills/slimai-zalo-agent/references/huong-dan.html).
- [Nâng cấp/dùng lại phiên](skills/slimai-zalo-agent/references/upgrade.md), [vận hành](skills/slimai-zalo-agent/references/operations.md) và [kinh nghiệm xử lý sự cố](skills/slimai-zalo-agent/references/reliability.md).
- [Changelog](skills/slimai-zalo-agent/CHANGELOG.md), [bằng chứng kiểm thử](skills/slimai-zalo-agent/references/validation-report.md) và [nguồn gốc/giới hạn](skills/slimai-zalo-agent/references/provenance.md).
- [Thông tin bộ phân phối](distributions/slimai-zalo-agent/README.md).

Nguồn đóng gói chuẩn của bản 1.4.0 nằm ở `skills/slimai-zalo-agent`. `package.json`, `src/` và lệnh `slimai-zalo` tại thư mục gốc vẫn thuộc **CLI legacy 0.1.3**, không phải runtime của skill 1.4.0. Xem [tài liệu CLI 0.1.3](docs/legacy-cli-0.1.3.md) nếu đang bảo trì luồng cũ.

## Kiểm thử từ mã nguồn

Với Node 24 trên Windows, chạy tại gốc repository:

```powershell
node --test "skills/slimai-zalo-agent/scripts/*.test.mjs"
```

Bộ kiểm thử công khai của bản1.4 đạt **79/79**. Biên bản lịch sử1.3 có103 kiểm thử, gồm74 công khai và29 adapter riêng; con số đó không phải số test vừa chạy cho1.4. Các kiểm thử dùng fixture/API giả, không chứng minh mọi yêu cầu thực tế đều được server chấp nhận hay khách đã đọc.

Hỗ trợ chính thức: [Zalo SlimAI](https://slim.vn/link/zalo). Gửi mô tả lỗi, phiên bản và bản diagnostics đã che dữ liệu; không gửi QR, cookie/token, toàn bộ log hoặc danh sách khách. Xem [giấy phép skill](skills/slimai-zalo-agent/LICENSE) và [thông báo thành phần nguồn mở](skills/slimai-zalo-agent/THIRD_PARTY_NOTICES.md).

## Bản 1.4: xử lý sự cố và test lại

- [Sổ tay sự cố](skills/slimai-zalo-agent/references/troubleshooting.md): đăng nhập/QR, nhóm đổi tên, text/ảnh lỗi từng phần, mã114/123/231/251, listener, lịch, checksum và dữ liệu lịch sử.
- QR chỉ phát metadata ảnh, xác minh HTTP trước qr_ready; login có --expected-sender để tránh lưu nhầm tài khoản.
- troubleshoot là bộ hướng dẫn cục bộ, không tự gửi, bỏ hold hoặc bật lịch. Báo cáo thêm bằng chứng text+ảnh rõ ràng, giữ chỉ số accepted lịch sử tương thích.
- 79/79 kiểm thử công khai đạt cho bản 1.4. Test bằng fixture, không phải cam kết giao thức Zalo luôn hoạt động.

Test lại: tải ZIP1.4 → INSTALL.cmd → SlimAI - Bắt đầu → đăng nhập đúng tài khoản khi cần → chọn một người đã đồng ý và xem trước → yêu cầu gửi đúng1người → xem riêng text/ảnh → yêu cầu kết bạn nếu cần. Không bật lịch hoặc mở rộng danh sách chỉ vì cài bản mới.
