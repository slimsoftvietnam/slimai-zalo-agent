import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { dataRoot, readJson, loginClient } from './runtime.mjs';
import { bounded } from './journal.mjs';
let querySequence = 0;
// Separate read-only adapter, based on upstream PR #370; does not patch shared SDK.
export async function history({ senderId, groupId, text, count=50 },{ connect=loginClient }={}){
  if(typeof senderId!=='string'||typeof groupId!=='string'||!/^\d+$/.test(senderId)||!/^\d+$/.test(groupId)||!Number.isInteger(count)||count<1||count>150)throw Error('Cần senderId/groupId dạng chuỗi; count từ 1 đến 150.');
  const {api,ownId}=await connect();if(ownId!==senderId)throw Error('Tài khoản không khớp.');
  if(!Object.keys((await api.getAllGroups()).gridVerMap||{}).includes(groupId))throw Error('Không phải thành viên nhóm đã xác minh.');
  const digest=value=>createHash('sha256').update(value).digest('hex');
  const targetHash=typeof text==='string'?digest(text):null;
  const methodName = 'slimaiReadGroupHistoryPage' + (++querySequence);
  api.custom(methodName,async({ctx,utils,props})=>{
    const url=utils.makeURL(`${api.zpwServiceMap.group_cloud_message[0]}/api/cm/getrecentv2`);
    const params={groupId,globalMsgId:props.cursor,count:Math.min(50,count),msgIds:[],imei:ctx.imei,src:3};
    const encrypted=utils.encodeAES(JSON.stringify(params));if(!encrypted)throw Error('Không mã hóa được yêu cầu đọc.');
    const response=await bounded(utils.request(utils.makeURL(url,{params:encrypted,nretry:0}),{method:'GET'}));
    return utils.resolve(response,r=>typeof r.data==='string'?JSON.parse(r.data):r.data);
  });
  const pages=[],ownMessages=[],seen=new Set(),cursors=new Set();let cursor=0,total=0;
  for(let i=0;i<3&&total<count;i++){
    const data=await bounded(api[methodName]({cursor}));
    if(data?.error||!Array.isArray(data?.groupMsgs))throw Error('Lịch sử trả lỗi/schema không hỗ trợ.');
    pages.push({count:data.groupMsgs.length,hasMore:data.hasMore??null,isFiltered:data.isFiltered??null,isFilteredByTimeJoin:data.isFilteredByTimeJoin??null});
    for(const m of data.groupMsgs){if(seen.has(String(m.msgId))||total>=count)continue;seen.add(String(m.msgId));total++;
      if(![ownId,'0'].includes(String(m.uidFrom)))continue;
      const textHash=typeof m.content==='string'?digest(m.content):null;
      ownMessages.push({msgId:String(m.msgId),ts:m.ts,type:m.msgType,textHash,exactMatch:targetHash!==null&&textHash===targetHash});
    }
    if(!data.hasMore||!data.lastMsgId||cursors.has(String(data.lastMsgId)))break;
    cursor=data.lastMsgId;cursors.add(String(cursor));
  }
  return{readOnly:true,groupId,total,pages,ownMessages,targetHash,absenceProven:false,note:'Lịch sử có giới hạn/có thể lọc; không thấy không chứng minh chưa gửi. Không lưu nội dung người khác hoặc auth.'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{if(process.argv.length!==3)throw Error('Dùng history <query.json>');console.log(JSON.stringify(await history(readJson(resolve(process.argv[2])))));process.exit(0);}catch(e){console.error(e.message);process.exit(1);}}
