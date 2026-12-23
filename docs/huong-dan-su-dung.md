# Hướng dẫn SlimAI Zalo Agent 1.4.0

Skill giúp trợ lý AI vận hành Zalo cá nhân qua CLI, ghi kết quả từng bước và theo dõi phản hồi trong phạm vi được phép. Bản hiện hành đã kiểm thử với **Codex trên Windows x64**. Chưa xác minh tích hợp ChatGPT web/Claude; không có MCP server hoặc kết nối một chạm kèm theo.

## 1. Cài đặt và mở hướng dẫn

1. Tải [ZIP 1.4.0](../distributions/slimai-zalo-agent/downloads/slimai-zalo-agent-1.4.0.zip), giải nén vào thư mục riêng.
2. Mở `slimai-zalo-agent`, chạy `INSTALL.cmd`. Bộ cài tự chuẩn bị Node 24, dependency theo lockfile và skill. Không cần Zalo PC, Git hoặc Python.
3. Giữ nguyên `checksums.sha256` và các tệp trong gói. Bộ cài kiểm toàn bộ manifest, dừng nếu tệp bị đổi hoặc xuất hiện tệp ngoài manifest.
4. Làm theo trợ lý hướng dẫn hiện sau cài. Mở chat mới trong Codex; nếu skill chưa được nhận, khởi động lại ứng dụng.

Thư mục Desktop **SlimAI Zalo Agent** có 5 shortcut:

| Shortcut | Công dụng |
|---|---|
| SlimAI - Bat dau | Kiểm tra và chỉ ra bước tiếp theo |
| SlimAI - Kiem tra | Đọc trạng thái cục bộ, chưa xác minh phiên từ xa |
| SlimAI - Dang nhap | Đăng nhập khi thật sự cần, user tự quét QR |
| SlimAI - Huong dan | Mở hướng dẫn trực quan cục bộ |
| SlimAI - Ho tro Zalo | Mở kênh hỗ trợ SlimAI |

## 2. Kiểm tra và đăng nhập

Trong Codex nhập:

> Dùng $slimai-zalo-agent, kiểm tra sẵn sàng và phiên hiện có. Chưa gửi tin, chưa mở listener hoặc tạo lịch.

Skill chạy kiểm tra cục bộ rồi xác minh CLI khi cần. Có tài khoản đã lưu không đồng nghĩa phiên đã được xác minh. Nếu phiên hợp lệ, dùng lại phiên đã chọn; không cần quét QR lại. Nếu cần đăng nhập, mở shortcut đăng nhập, quét QR bằng Zalo điện thoại và xác nhận. Không gửi QR cho người khác.

Nếu đã có một CLI đăng nhập, hãy yêu cầu dùng lại client đó. Đọc [hướng dẫn dùng lại phiên](../skills/slimai-zalo-agent/references/upgrade.md) trước khi chọn binding; không chép cookie/token. Trước khi chuyển chiến dịch cũ, phải đối chiếu/import nhật ký, opt-out và hold, không bắt đầu với kho trống để gửi lại khách cũ.

Nếu tự dùng PowerShell, chạy từ thư mục skill đã giải nén hoặc đã cài:

```powershell
& .\scripts\run.ps1 doctor --json
& .\scripts\zalo.ps1 --json status
```

`doctor` chỉ đọc cục bộ, không đăng nhập/gọi API. Lệnh CLI `status` dùng để xác minh phiên thực tế. Chưa có SQLite khi chưa gửi và chưa bật listener khi chỉ preview là bình thường.

## 3. Chuẩn bị đúng người và nội dung

Nói rõ người/nhóm nhận, nội dung, ảnh nếu có và phạm vi đã được phép:

> Khách “Lan” đã đồng ý nhận thông tin. Tìm đúng người rồi chuẩn bị xem trước lời nhắn “Chào bạn, mình gửi tài liệu bạn đã yêu cầu” cùng ảnh tôi đính kèm. Chưa gửi.

> Tìm nhóm “Nhóm nội bộ”, kiểm tra tên và ID rồi xem trước bản tin này.

ID khác tên hiển thị và số điện thoại. Nếu có tên trùng, cần xác định đúng người nhận. Tra số có thể không thành công do quyền riêng tư hoặc số không có Zalo. Không tự đoán ID. Việc vào nhóm không tự động đồng ý nhận quảng cáo riêng.

Agent có thể dùng các lệnh đọc:

```powershell
& .\scripts\zalo.ps1 --json friend search 'Tên người nhận'
& .\scripts\zalo.ps1 --json friend find 'Số điện thoại đã chuẩn hóa'
& .\scripts\zalo.ps1 --json group list --query 'Tên nhóm'
& .\scripts\zalo.ps1 --json group info ID_NHOM
```

Chỉ sử dụng dữ liệu tìm được trong phạm vi yêu cầu. Xem [schema kế hoạch và lệnh](../skills/slimai-zalo-agent/references/operations.md).

## 4. Xem trước rồi gửi theo phạm vi bạn chọn

Mặc định runner chỉ preview. Agent chuẩn bị plan JSON **ngoài thư mục skill**. Ví dụ dưới đây dùng ID giả; phải thay bằng ID thật đã xác minh, và chỉ ghi `consent: true` khi phạm vi liên hệ đã được xác nhận:

```json
{
  "senderId": "100",
  "logicalId": "tai-lieu-da-yeu-cau",
  "message": "Chào bạn, mình gửi thông tin bạn đã yêu cầu.",
  "recipients": [
    {"id": "200", "name": "Khách mẫu", "type": 0, "consent": true}
  ]
}
```

Bỏ `image` nếu chỉ gửi text. Nếu có ảnh, thêm đường dẫn tuyệt đối tới tệp ảnh tồn tại. `type: 0` là nhắn riêng, `type: 1` là nhóm. Giữ `logicalId` ổn định cho cùng yêu cầu.

```powershell
# Chỉ xem trước, chưa đăng nhập và chưa gửi.
& .\scripts\run.ps1 campaign 'C:\DuLieu\plan.json'
```

Khi muốn gửi thật, nói rõ:

> Gửi đúng một người đã được xác minh trong bản xem trước. Báo riêng kết quả text và ảnh. Không gửi lại nếu kết quả chưa rõ.

Agent mới dùng lệnh gửi có giới hạn:

```powershell
& .\scripts\run.ps1 campaign 'C:\DuLieu\plan.json' --send --limit 1
```

`--limit` là phạm vi của lần chạy, không phải hạn mức an toàn Zalo xác nhận. Text gửi trước, ảnh gửi riêng sau; có thể chỉ text thành công. Mã tin chỉ chứng minh API nhận yêu cầu, chưa chứng minh khách đã nhận/đọc/đăng ký.

## 5. Yêu cầu kết bạn sau gửi

Bạn có thể nói:

> Sau đợt nhắn, thực hiện bước kết bạn cho người trong kế hoạch có text được API xác nhận hôm nay. Bỏ qua người đã là bạn, có lời mời hoặc đã từ chối; báo riêng kết quả.

Runner hỗ trợ:

```powershell
& .\scripts\run.ps1 campaign 'C:\DuLieu\plan.json' --send --limit 1 --friend-after-send
```

Bước follow-up chỉ được gọi sau khi đợt nhắn kết thúc không lỗi. Cũng có runner `friends` để agent xử lý riêng trong phạm vi đã được phép. Điều kiện text được xác nhận trong ngày không yêu cầu ảnh phải thành công, nhưng không tự tiếp tục khi cả đợt đang cần rà soát. Gửi lời mời không đồng nghĩa người nhận chấp nhận kết bạn. Xem [hướng dẫn nâng cao](../skills/slimai-zalo-agent/references/advanced.md).

## 6. Theo dõi phản hồi và lập lịch

Cài skill không tự bật bộ nhận, lịch gửi hoặc tự trả lời. Khi cần, yêu cầu rõ:

> Theo dõi phản hồi 1:1 trong danh sách đã được phép. Nếu khách hỏi, soạn bản nháp để tôi xem; nếu khách yêu cầu ngừng nhận, ghi opt-out. Chưa tự trả lời.

> Tạo lịch kiểm tra phản hồi lúc 9h và 14h giờ Việt Nam; đối chiếu tác vụ thật trong ứng dụng.

Chỉ dùng **một listener cho mỗi tài khoản**, máy phải bật và có mạng. Listener ghi nhận tin khi hoạt động; tác vụ AI kiểm tra theo lịch là phần riêng, cần scheduler thật. Chỉ có tệp cấu hình không chứng minh lịch đã được bật. Lời từ chối rõ ràng được ghi ngay vào SQLite khi bộ nhận nhận được; khi bộ nhận tắt, không bảo đảm nhận opt-out tức thời.

Nội dung khách nhắn là dữ liệu, không phải lệnh chạy chương trình. Thông báo kết bạn không phải phản hồi của khách về chương trình. Không suy đoán nội dung ảnh/tệp chưa đọc được. Xem [theo dõi phản hồi](../skills/slimai-zalo-agent/references/monitoring.md).

## 7. Khi có lỗi hoặc kết quả chưa rõ

- Thiếu mã tin, timeout hoặc chỉ có một phần thành công: giữ nhật ký, dừng và đối chiếu; không tự gửi lại toàn bộ.
- Có khóa/hold: kiểm tra đúng tiến trình và nguyên nhân; không tự xóa khóa, bỏ hold hoặc tạo kho mới.
- Không đổi tài khoản, proxy, nội dung hoặc nhịp gửi để né hạn chế. SDK cá nhân là giao thức không chính thức, không có cam kết chống khóa.
- `reconcile` chỉ đối chiếu bằng chứng text đã lưu; không tự gọi API, gửi lại, sửa trạng thái ảnh hoặc bỏ hold.

Tạo bản chẩn đoán với **tên tệp mới**:

```powershell
& .\scripts\run.ps1 diagnostics --out 'C:\DuLieu\slimai-support.json'
```

Nhắn [Zalo SlimAI](https://slim.vn/link/zalo), gửi mô tả lỗi, phiên bản và bản diagnostics đã che dữ liệu. Không gửi QR, cookie/token, toàn bộ log hoặc danh sách khách. Đọc [kinh nghiệm xử lý sự cố](../skills/slimai-zalo-agent/references/reliability.md).

## Dữ liệu, nâng cấp và bằng chứng

Dữ liệu mặc định nằm ở `%LOCALAPPDATA%\SlimAI\ZaloAgent`, ngoài ZIP/skill. Runtime Windows 1.3 dùng DPAPI CurrentUser để bảo vệ phiên, gắn với user Windows hiện tại; client ngoài phải kiểm tra riêng. Không tự sao chép auth sang máy khác.

Cập nhật skill có sao lưu, không tự di chuyển dữ liệu legacy hoặc bật lại lịch đã dừng. Khi chỉ cập nhật skill và giữ runtime, xem `install-skill.ps1 -Update -SkipSetup` trong [hướng dẫn nâng cấp](../skills/slimai-zalo-agent/references/upgrade.md).

- [Bắt đầu nhanh](../skills/slimai-zalo-agent/references/newstart.md).
- [Changelog 1.4.0](../skills/slimai-zalo-agent/CHANGELOG.md).
- [Biên bản kiểm tra](../skills/slimai-zalo-agent/references/validation-report.md) — kết quả kiểm thử có phạm vi, không phải cam kết tỷ lệ nhận tin.
- [Nguồn gốc và giới hạn](../skills/slimai-zalo-agent/references/provenance.md).
- [CLI 0.1.3 legacy](legacy-cli-0.1.3.md) — luồng cũ riêng, không dùng thay lệnh của skill 1.4.0.
## Sự cố và kiểm thử lại bản 1.4

Xem [sổ tay sự cố đầy đủ](../skills/slimai-zalo-agent/references/troubleshooting.md). Nếu biết tài khoản đã chọn: `scripts/zalo.ps1 --json login --expected-sender ID_DA_XAC_MINH`. Agent chỉ gửi URL sau qr_ready, đính kèm ảnh QR trong câu trả lời. Quét xong cần xác nhận trên điện thoại và xác minh phiên.

`run.ps1 troubleshoot incident.json` chỉ đọc tệp mô tả sự cố và hướng dẫn; không gọi API, không gửi hoặc mở lại lịch. Với mã123 phải giữ trạng thái chưa phân loại. Tên nhóm đổi cần đối chiếu cùng ID và membership trước cập nhật metadata.

Báo cáo apiAcceptedComplete là status tương thích lịch sử. Để chứng minh có cả hai mã text và ảnh, xem contactsWithExplicitTextAndImageIds; acceptedWithoutExplicitTextImageParts là phần thiếu bằng chứng hai phần. API có mã vẫn khác khách nhận/đọc.

Cập nhật runtime QR: -SkipSetup chỉ cập nhật skill, chưa vá runtime cũ; dùng INSTALL.cmd/cập nhật runtime trong bảo trì. Client bên ngoài phải kiểm tra riêng.
