# SlimAI: vận hành có bằng chứng

## Kiểm tra trước khi sử dụng

Chạy INSTALL.cmd, mở **SlimAI - Bat dau**. Bộ cài tự chuẩn bị thành phần; trợ lý kiểm tra và chỉ đúng bước còn thiếu. Phiên còn hợp lệ được dùng lại; chỉ quét QR khi cần đăng nhập.

`scripts/run.ps1 doctor --json` chỉ đọc dữ liệu cục bộ, không gọi API. Cấu hình tài khoản không chứng minh server đang chấp nhận phiên. Bộ nhận cần tiến trình còn sống, heartbeat mới và ready=true. Lịch cấu hình không chứng minh ca đã chạy: đối chiếu journal, múi giờ Việt Nam và cửa sổ bắt đầu.

Khi mới dùng, xác định tài khoản, đúng người nhận, quyền liên hệ và nội dung; xem trước. Nếu yêu cầu thử một người, chỉ thử đúng người đã chọn, kiểm tra kết quả rồi mới mở rộng trong phạm vi được giao. Không có số tin/ngày hoặc nhịp nghỉ nào bảo đảm tránh hạn chế.

## Kết quả chưa rõ

Giữ lịch sử attempted và trạng thái chưa rõ. Không gửi ảnh sau text thiếu mã; không đổi revision/nội dung hoặc tạo database trống để gửi lại.

`reconcile` đối chiếu đúng tài khoản, người nhận, hash nội dung và thời điểm với metadata/receipt đã có. Match thiếu hoặc mơ hồ vẫn cần rà soát. Không thấy match trong dữ liệu có giới hạn không chứng minh chưa gửi. Không mở listener thứ hai; yêu cầu lịch sử giới hạn qua bộ nhận đang có nếu adapter hỗ trợ. Kết quả đối chiếu không tự bỏ hold hoặc cấp quyền gửi lại.

Xem cú pháp: `scripts/run.ps1 reconcile --help`.

## Ngừng nhận và kết bạn

Lời từ chối rõ ràng được bộ nhận ghi ngay vào SQLite, không chờ AI kiểm tra. Nhắn, gửi ảnh và kết bạn kiểm tra trạng thái mới nhất trước thao tác. Câu hỏi nguồn liên hệ hoặc lời mơ hồ cần đưa người dùng quyết định; không tự xem đó là đồng ý hay từ chối.

Lời mời có hạn mức riêng. verifiedPendingAtSend là trạng thái ở thời điểm kiểm tra sau gửi, không phải quan hệ hiện tại. Khi hết hạn mức, báo số chưa xử lý; không tự chuyển sang hôm sau nếu chưa được giao phạm vi. Đã kết bạn không phải quan tâm/đăng ký khóa học.

## Đo đúng kết quả

- API có mã: API nhận yêu cầu, chưa chứng minh nhận/đọc.
- Receipt khớp người + mã tin: bằng chứng cho mã tin đó, chưa chứng minh cả text và ảnh.
- Phản hồi: tách hội thoại, thông báo hệ thống và nội dung không đọc được.
- Quan tâm/đăng ký: cần bằng chứng có nguồn, định danh và thời điểm kiểm chứng.
- Báo cáo nhóm người được thử khác báo cáo sự kiện trong ngày; đọc nhãn phạm vi trước so sánh.

Mẫu lượt 6–10 liên tục thiếu mã từng xuất hiện trong một thử nghiệm riêng. Đây là dấu hiệu cần chẩn đoán, không phải ngưỡng Zalo. Không đổi tài khoản/proxy/nguồn hoặc ngụy trang nhịp gửi để dò giới hạn.

## Mặc định và cấu hình riêng

Skill công khai dừng khi kết quả chưa rõ, có preview, số lượng cụ thể và chống trùng. Mức mặc định là giới hạn vận hành. 40/ngày hoặc tiếp tục người kế tiếp trong một chiến dịch riêng phải giữ đúng ủy quyền của chiến dịch; không tự áp dụng cho người mới.

Ghi nguồn và phạm vi quyền liên hệ, xác nhận/thời điểm thực tế hoặc tham chiếu hội thoại đã có. Không bịa ngày đồng ý hoặc yêu cầu nhập lại dữ liệu đã cung cấp. Tham gia nhóm/kết bạn không tự thay quyền nhận quảng cáo riêng.

## Hỗ trợ và phiên Windows

DPAPI CurrentUser gắn phiên với người dùng Windows hiện tại. Phiên cũ chuyển tại chỗ sau khi mã hóa và đọc lại thành công, không tạo bản sao cookie/token dạng rõ. Máy/người dùng Windows khác có thể cần đăng nhập lại; vẫn cần bảo vệ tài khoản Windows.

`scripts/run.ps1 diagnostics --help` tạo gói hỗ trợ theo danh sách trường cho phép. Không gửi QR, cookie, token, danh sách khách, nội dung hội thoại hoặc cả thư mục dữ liệu. Giữ journal/SQLite cho chống trùng; không tự xóa lịch sử để làm sạch trạng thái. Checksum kiểm tra toàn vẹn, chưa thay chữ ký nhà phát hành.

Hỗ trợ: [Zalo SlimAI](https://slim.vn/link/zalo), kèm phiên bản, mã lỗi và chẩn đoán đã che dữ liệu.

## Sổ tay 1.4

Đọc [toàn bộ tình huống và hướng dẫn khắc phục](troubleshooting.md). Chỉ số accepted cũ không đủ chứng minh text+ảnh; báo cáo 1.4 thêm contactsWithExplicitTextAndImageIds, giữ ý nghĩa status cũ để tương thích.
