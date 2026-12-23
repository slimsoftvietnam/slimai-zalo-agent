# Nâng cấp và dùng lại phiên CLI

## Nâng cấp lên 1.4.0

Giải nén bản mới ở thư mục khác rồi chạy:

```powershell
& 'C:\DuLieu\slimai-zalo-agent\scripts\install-skill.ps1' -Update -SkipSetup
```

Installer kiểm checksum toàn bộ gói, chuẩn bị bản mới ở staging rồi chuyển thư mục skill. Bản cũ được giữ dưới `.codex/skill-backups`; nếu chuyển bản mới thất bại, installer trả bản cũ về vị trí ban đầu. `-SkipSetup` giữ runtime/auth/listener/lịch. Năm shortcut SlimAI được cập nhật; dùng `-NoShortcuts` nếu không cần. Những tùy chỉnh cũ có trong bản sao lưu, không tự ghép mã tùy chỉnh vào bản mới. Mở chat mới hoặc khởi động lại Codex nếu ứng dụng còn giữ nội dung skill cũ.

Khi bảo trì runtime riêng của skill, dừng đúng listener/đợt gửi của runtime đó, kiểm tra lock và chạy `scripts/setup.ps1`. Bộ cài xác minh DataRoot riêng, kiểm quyền truy cập và cài runtime vào một thư mục release mới. Chỉ sau khi `npm ci` và kiểm tra CLI đạt, nó mới thay `installation.json`; runtime cũ và bản con trỏ `.previous` được giữ để đối chiếu/phục hồi. Không tắt mọi node.exe hoặc dừng công cụ khác. Cập nhật skill không tự nâng SDK hoặc khôi phục chiến dịch paused. Không bỏ nhật ký/hold cũ để chạy lại.

Lần cài thông thường tự chuẩn bị các thành phần cần thiết và mở hướng dẫn SlimAI. Người dùng tiếp tục bằng shortcut **SlimAI - Bat dau**; chỉ quét QR nếu chưa có phiên hợp lệ. Hỗ trợ: [Zalo SlimAI](https://slim.vn/link/zalo).

## CLI đã đăng nhập trên máy

Nếu đang có CLI và phiên hợp lệ, có thể dùng adapter trỏ tới module client đã có. Người dùng/agent chọn đường dẫn thực tế, không đưa đường dẫn máy mình vào gói phát hành:

```powershell
$env:SLIMAI_ZALO_CLIENT = 'C:\CongCu\zalo-agent-cli\src\core\zalo-client.js'
& .\scripts\zalo.ps1 --json status
# Xác minh loggedIn và ownId trước khi dùng senderId trong plan
& .\scripts\run.ps1 campaign 'C:\DuLieu\plan.json'
```

Node phải có sẵn cho chế độ này. Module tương thích cần export isLoggedIn/autoLogin/getApi/getOwnId; CLI status lấy index.js cùng src. Đây là nạp mã cục bộ đáng tin do người dùng chọn, không phải nhập URL module từ người khác. Không chép/xuất cookie/token, không sửa auth/runtime của repo gốc. Mỗi tiến trình chỉ chọn một client trước khi login; không đổi env để chuyển tài khoản giữa một đợt.

`SLIMAI_ZALO_DATA` quyết định nơi lưu journal/opt-out/hold và `state.sqlite`. Với cấu hình dùng lại phiên, agent có thể lưu `client-binding.json` tại thư mục dữ liệu SlimAI mặc định, gồm `clientModule` tuyệt đối và `stateRoot` đã xác minh; các shortcut sẽ dùng lại cấu hình này. Tệp binding không chứa cookie/token. Không ghim tài khoản hoặc đường dẫn của máy phát triển vào gói công khai.

Trước khi chuyển chiến dịch cũ, cần sao lưu và đối chiếu/import các lượt đã thử, hạn mức từng ngày, opt-out và hold. `StateStore.importLegacy` bảo toàn các lượt chưa rõ, không biến chúng thành người có thể gửi lại. SQLite dùng WAL và chống trùng theo tài khoản, người nhận, logicalId, partId và loại thao tác; đổi revision không tạo quyền gửi lại. Không dùng kho trạng thái mới trống để liên hệ lại khách cũ. Giữ runner cũ cho đến khi chuyển đổi có biên bản và kiểm tra đủ dữ liệu.

Nếu dùng `monitor listen` với external client, vẫn chỉ được có một listener cho tài khoản. Kiểm tra process/lock hiện có trước; adapter không tự phát hiện listener ở mọi công cụ khác. Không khởi động listener thứ hai để lấy lại lịch sử; dùng `history` chỉ đọc khi thích hợp.

Để trở về runtime riêng cho tác vụ mới, bỏ biến trong phiên PowerShell sau khi tác vụ kết thúc: `Remove-Item Env:SLIMAI_ZALO_CLIENT`. Không làm vậy giữa đợt đang chạy.

## Phiên Windows trong 1.3

Runtime được cài mới ghi phiên bằng DPAPI CurrentUser. Phiên cũ chuyển tại chỗ sau mã hóa và đọc lại thành công; không tạo bản sao cookie/token dạng rõ. Khi có client CLI ngoài, skill không mặc định thay mã nguồn của client đó hoặc chép phiên sang nơi khác. Cần nâng đúng module bảo vệ và xác minh lại trạng thái khi người dùng yêu cầu bảo vệ phiên ngoài.

Sau chuyển DPAPI, runtime cũ chưa hỗ trợ định dạng này có thể không đọc được phiên. Giữ kho mã hóa và module tương thích; không xuất phiên dạng rõ để hạ cấp. Máy/người dùng Windows khác có thể cần đăng nhập lại. Khóa có chủ sở hữu còn sống không tự gỡ; khóa thiếu metadata hoặc khóa phục hồi còn sót cần xác minh tiến trình trước khi sửa.

Dùng doctor để kiểm tra trạng thái cục bộ; CLI status xác minh phiên thật. Xem [hướng dẫn vận hành có bằng chứng](reliability.md).

## Áp dụng bản vá QR 1.4

Bản này có thay đổi runtime CLI. Chỉ -SkipSetup chưa cập nhật phần QR của runtime cũ. Dùng INSTALL.cmd/cập nhật runtime trong cửa sổ bảo trì theo quy trình trên. Client CLI bên ngoài không tự được vá; cần xác minh đúng phiên bản và cổng thực tế. Đọc [sổ tay sự cố](troubleshooting.md) và test bằng người nhận đã chọn trước khi mở rộng.
