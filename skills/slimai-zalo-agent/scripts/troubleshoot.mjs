import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export function guidance(input={}) {
  const code=Number(input.code), stage=String(input.stage||''), kind=String(input.kind||'');
  let reason='unknown', message='Chưa phân loại được sự cố. Giữ nhật ký, đối chiếu bằng chứng và báo bước cần rà soát.', action='review_evidence';
  if(code===120){reason='account_review';message='Dừng gửi và kết bạn; kiểm tra cảnh báo tài khoản, giữ hold và nhật ký.';}
  else if(code===123){reason='unclassified_123';message=stage==='image'?'Text có thể đã được xác nhận; ảnh lỗi123 cần rà soát. Chưa có bằng chứng xác định phạm vi tài khoản hay người nhận.':'Mã123 chưa được phân loại; cần kiểm tra bước lỗi và bằng chứng.';}
  else if(code===114){reason='payload_review';message='Kiểm tra tham số, định dạng và độ dài; chưa đủ căn cứ kết luận do tin dài. Biên tập nhiều phần cần preview và audit cùng bản tin.';}
  else if([122,127].includes(code)){reason='recipient_refusal';message='Ghi nhận từ chối người nhận. Chỉ chuyển người kế tiếp nếu kế hoạch đã cho phép; giữ người này ngoài retry.';}
  else if(code===231&&input.exactSourceRefusal===true){reason='source_refusal';message='Giữ cách phân loại vận hành đã duyệt; không đổi nguồn lời mời hoặc thử lại. Chưa chứng minh phạm vi hạn chế tài khoản.';}
  else if([231,251].includes(code)){reason='friend_review';message='Dừng bước kết bạn và giữ kết quả; xác minh phạm vi ảnh hưởng trước khi xử lý phần nhắn.';}
  else if(kind==='not_logged_in'){reason='session_review';message='Kiểm tra client và phiên đã lưu. Nếu không đăng nhập được, tạo QR; user tự quét và xác nhận. Xác minh sender trước gửi.';action='verify_session_then_qr';}
  else if(kind==='qr_unreachable'){reason='qr_server';message='Kiểm tra đúng tiến trình, cổng và HTTP trang/ảnh; dùng loopback. Chưa truy cập được thì hiển thị ảnh QR mới trong câu trả lời.';action='verify_local_qr';}
  else if(kind==='qr_invisible'){reason='qr_image';message='Chèn ảnh QR mới bằng Markdown và link mở ảnh trong câu trả lời; chỉ output công cụ chưa bảo đảm user thấy ảnh.';action='show_current_qr';}
  else if(kind==='group_renamed'){reason='group_identity';message='Tra ID đã lưu và membership. Chỉ cập nhật tên có audit khi cùng ID, giữ danh sách và nội dung; tên trùng cần user chọn.';action='verify_same_group';}
  else if(kind==='missing_id'||kind==='timeout'){reason='uncertain';message='Giữ attempted, kiểm tra từng phần. Text thiếu mã thì không gửi ảnh; thiếu bằng chứng không chứng minh chưa gửi.';}
  return {reason,message,nextAction:action,retryAllowed:false,scheduleResumed:false,accountRestrictionConfirmed:false,supportUrl:'https://slim.vn/link/zalo',readOnly:true};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{const file=process.argv[2];if(!file||['--help','-h'].includes(file))console.log('SlimAI: run.ps1 troubleshoot <incident.json>\nFields: kind, code, stage, exactSourceRefusal. Local guidance only; no auth/API/send/hold or schedule changes.');else {let input;try{input=JSON.parse(readFileSync(resolve(file),'utf8').replace(/^\uFEFF/,''));}catch{throw Error('Không đọc được incident JSON; không hiển thị nội dung tệp.');}console.log(JSON.stringify(guidance(input),null,2));}}catch(e){console.error(e.message);process.exitCode=1;}
}
