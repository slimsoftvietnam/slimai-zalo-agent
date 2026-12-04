# Kết bạn, bản tin nhiều phần và đối chiếu

## Lõi 1.2

Các thao tác gửi và kết bạn dùng SQLite `state.sqlite` (WAL, synchronous=FULL) cùng JSONL tương thích. Claim và quota được ghi giao dịch trước API; identity gồm tài khoản, người nhận, logicalId, partId và loại thao tác, không gồm revision. Thay text dưới cùng identity trả conflict, không tự gửi lại. Ảnh được snapshot theo hash trong thư mục dữ liệu và kiểm lại trước upload. Hold/opt-out được kiểm trước từng mutation, gồm giữa text và ảnh. Hạn mức mặc định cục bộ20người/ngày riêng cho tin và lời mời; không phải hạn mức Zalo công bố.

Import journal cũ giữ toàn bộ lượt đã thử, kể cả uncertain/refused; không dùng database mới để thử lại. Các adapter chiến dịch thực tế phải ghim cùng release đã kiểm thử và dùng cùng database. Runtime CLI/SDK và dữ liệu auth vẫn được chọn riêng; không sao chép auth.

Các lệnh chạy trong thư mục skill; trong tác vụ dùng đường dẫn tuyệt đối. Ví dụ là dữ liệu giả. Giới hạn do người dùng chọn không phải mức Zalo bảo đảm an toàn.

## Nhắn xong rồi kết bạn

Chỉ bật khi người dùng đã yêu cầu gửi lời mời. Giữ nguyên plan đã được phép của `campaign`; có thể thêm `"friendRequests": {"dailyLimit": 20}`. Đây là giới hạn vận hành cục bộ, không phải quy tắc nền tảng.

```powershell
# Nhắn theo plan; nếu đợt nhắn hoàn tất không lỗi, kết bạn với các liên hệ đủ điều kiện
& .\scripts\run.ps1 campaign 'C:\DuLieu\plan.json' --send --limit 10 --friend-after-send

# Xem trước hoặc xử lý bước kết bạn riêng, không gửi lại tin
& .\scripts\run.ps1 friends 'C:\DuLieu\plan.json'
& .\scripts\run.ps1 friends 'C:\DuLieu\plan.json' --send --limit 10
```

Runner chỉ chọn DM trong plan có text_accepted/accepted ghi trong ngày giờ Việt Nam. Người chỉ có attempted/thiếu mã text chưa được chọn. Bỏ qua đã là bạn, lời mời đang chờ cả hai chiều, opt-out và tất cả lời mời từng thử trong journal của runtime này. Không tự chấp nhận/hủy lời mời. Lời mời rỗng, không kèm quảng cáo mới.

`friend-requests.jsonl` ghi attempted trước API, sau đó kiểm tra trạng thái. Lỗi/timeout/chưa xác minh → dừng bước kết bạn và ghi `friend-state.json` với status needs_review. Không tự thử lại người đó. Lỗi chưa rõ phạm vi cần agent đọc bằng chứng, hỏi người dùng khi cần, và giữ nguyên mọi lịch vốn đang paused. Không xóa state chỉ để thử tiếp.

| Dấu hiệu | Xử lý |
|---|---|
| 231 đúng thông báo Block friend request from phone number | Ghi recipient_source_refused và bỏ qua người đó; không đổi nguồn reqsrc hoặc thử lại; chưa chứng minh khóa tài khoản |
| 231 với nội dung khác, 251 hoặc lời mời chưa rõ | Ghi nguyên mã, dừng bước kết bạn, không suy ra tài khoản bị khóa hay người nhận chắc chắn chặn |
| 120 hoặc cảnh báo tài khoản thực tế | Dừng, ghi account-hold, kiểm tra phạm vi trước mọi gửi tiếp |
| Mất mạng/timeout | Kết quả chưa rõ, giữ journal; không tự retry |
| Chỉ lỗi kết bạn chưa có bằng chứng ảnh hưởng nhắn | Lưu trạng thái riêng; agent xem xét trước khi tiếp tục, không tự mở lại chiến dịch đang paused |

`account-hold.json` active chặn cả campaign, friends và bulletin. Lịch tự động phải kiểm tra trạng thái/exit code và thông báo sự cố; không tự sửa state hoặc bật lại bằng lịch. Những lịch/script riêng đã có không được chuyển đổi tự động sang cơ chế mới.

## Bản tin vào nhóm: một phần cho mỗi hộp thư

```json
{
  "senderId": "100",
  "groupId": "999",
  "groupName": "Nhóm nội bộ mẫu",
  "logicalId": "email-bulletin-2026-12-01",
  "revision": "mailbox-v1",
  "parts": [
    {"id": "hop-thu-1", "text": "📬 Hộp thư 1\nViệc cần xử lý…\nWebmail: https://mail.example.com/"},
    {"id": "hop-thu-2", "text": "📬 Hộp thư 2\nKhông có thư mới.\nWebmail: https://mail.example.com/"}
  ]
}
```

```powershell
& .\scripts\run.ps1 bulletin 'C:\DuLieu\bulletin.json'
& .\scripts\run.ps1 bulletin 'C:\DuLieu\bulletin.json' --send --limit 2
```

Preview không kết nối. Trước gửi, runner kiểm tra tài khoản, membership và tên/ID nhóm. Nhóm phải là nhóm được người dùng chọn; không tự gia nhập/chuyển nhóm. Nếu cần tham gia qua link theo yêu cầu người dùng, xử lý quyền và xác minh membership trước runner.

Giữ `logicalId` cho cùng bản tin, kể cả khi người dùng yêu cầu biên tập lại; revision ghi phiên bản nội dung. Mỗi phần có id duy nhất. Ngưỡng biên tập cục bộ: tối đa 1.800 UTF-16 và 2.500 byte UTF-8/phần. Runner không tự cắt hoặc chia để vượt lỗi. Không gọi `socket.max_msg_size=4096` là giới hạn text HTTP của Zalo.

Các phần được gửi tuần tự, một lần/phần. accepted chỉ có khi API trả msgId; phần đã accepted không gửi lại. Lỗi hoặc thiếu mã dừng ngay và giữ những mã đã có. logicalId có attempted chưa accepted chặn cả revision mới. Muốn phục hồi cần đối chiếu và yêu cầu sửa cụ thể có audit; bản này không cung cấp nút tự xóa hold/retry. Khóa `dispatch.lock` dùng chung với campaign/friends.

Không hard-code hộp thư/tài khoản/nhóm thật vào skill phân phối. Tệp kế hoạch nằm ngoài skill. Khi tích hợp lịch email, đọc bản mới đúng ngày, preview trước, `--send` rõ ràng, kiểm tra exit code và kết quả từng phần; không tạo một lịch gửi thứ hai cho cùng bản tin.

## Đọc lịch sử nhóm để đối chiếu

Tạo query JSON ngoài skill: `{"senderId":"100","groupId":"999","count":50,"text":"Nguyên văn bản tin cần tìm"}`. Bỏ text nếu chỉ cần metadata tin tự gửi. Query có nội dung riêng cần giữ bảo mật.

```powershell
& .\scripts\run.ps1 history 'C:\DuLieu\history-query.json'
```

Adapter GET qua SDK hiện có, không tạo listener, không patch SDK chung hoặc in auth/header. Tối đa 3 trang/150 tin; trả hash/msgId/thời điểm của tin tự gửi và cờ lọc. Không có nội dung người khác. `absenceProven` luôn false: lịch sử giới hạn, có lọc hoặc dữ liệu chưa đồng bộ không đủ chứng minh chưa gửi. Một match hash cần đối chiếu đúng nhóm/người gửi/thời điểm để ghi nhận; không tự phát sinh gửi bù.

Nguồn primary: [PR #370 của zca-js](https://github.com/RFS-ADRENO/zca-js/pull/370) mô tả chuyển endpoint cũ trả 404 sang getrecentv2. PR đang được đề xuất tại thời điểm rà soát, không phải hợp đồng API chính thức từ Zalo. [sendMessage](https://zca-js.tdung.com/vi/apis/sendMessage) hỗ trợ string hoặc MessageContent; [PR #383](https://github.com/RFS-ADRENO/zca-js/pull/383) chỉ đánh dấu TTL không còn tác dụng, không chứng minh TTL gây lỗi 114.
