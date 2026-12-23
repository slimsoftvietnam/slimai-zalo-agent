import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { dataRoot, readJson, loginClient } from './runtime.mjs';
import { readLines, durableRecord, acquireLock, bounded } from './journal.mjs';
import { StateStore } from './store.mjs';
import { sendOperation } from './dispatch-core.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const norm=value=>String(value).normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi');
export function validateBulletin(plan) {
  if(!/^\d+$/.test(plan.senderId)||typeof plan.senderId!=='string'||typeof plan.groupId!=='string'||!/^\d+$/.test(plan.groupId)||!plan.groupName?.trim())throw Error('Thiếu senderId/groupId dạng chuỗi hoặc tên nhóm.');
  if(!/^[A-Za-z0-9._:-]{1,100}$/.test(plan.logicalId||'')||!/^[A-Za-z0-9._:-]{1,60}$/.test(plan.revision||''))throw Error('Cần logicalId/revision ổn định.');
  if(!Array.isArray(plan.parts)||!plan.parts.length)throw Error('Chưa có phần bản tin.');
  const ids=new Set();
  for(const part of plan.parts){
    if(!/^[A-Za-z0-9._:@-]{1,100}$/.test(part.id||'')||ids.has(part.id))throw Error('Part id thiếu hoặc trùng.');ids.add(part.id);
    if(typeof part.text!=='string'||!part.text.trim())throw Error('Nội dung phần tin đang trống.');
    if(part.text.length>1800||Buffer.byteLength(part.text)>2500)throw Error('Vượt ngưỡng biên tập cục bộ 1800 UTF-16/2500 byte; biên tập trước khi gửi. Đây không phải hạn mức chính thức Zalo.');
  }
  return plan;
}
export async function bulletin(plan,{root=dataRoot,send=false,limit=0,connect=loginClient,timeoutMs=60000}={}){
  validateBulletin(plan);
  if(send&&(!Number.isSafeInteger(limit)||limit<plan.parts.length))throw Error('Cần --limit ít nhất bằng số phần đã xem trước.');
  mkdirSync(root,{recursive:true});const journal=join(root,'dispatch.jsonl');
  const scoped=rows=>rows.filter(r=>r.kind==='bulletin'&&r.senderId===plan.senderId&&r.id===plan.groupId&&r.logicalId===plan.logicalId);
  const parts=plan.parts.map(part=>({...part,key:hash(JSON.stringify([plan.senderId,plan.groupId,plan.logicalId,part.id,part.text]))}));
  function review(rows){const current=scoped(rows);return current.find(r=>r.status==='attempted'&&!current.some(a=>a.key===r.key&&a.status==='accepted'));}
  const before=readLines(journal), unresolved=review(before);
  if(unresolved)return{mode:'needs_review',reason:'Có phần đã thử chưa rõ kết quả; không đổi revision để thử lại.',partId:unresolved.partId};
  const tried=new Set(before.filter(r=>r.status==='accepted').map(r=>r.key));
  const pending=parts.filter(p=>!tried.has(p.key));
  const summary={mode:'preview',groupId:plan.groupId,groupName:plan.groupName,logicalId:plan.logicalId,revision:plan.revision,total:parts.length,pending:pending.length,parts:parts.map(p=>({id:p.id,text:p.text,characters:p.text.length,bytes:Buffer.byteLength(p.text),sha256:hash(p.text),alreadyAccepted:tried.has(p.key)}))};
  if(!send)return summary;
  const release=acquireLock(join(root,'dispatch.lock'));const results=[];let store;
  try{
    if(readJson(join(root,'account-hold.json'),null)?.active)throw Error('Account hold; cần rà soát trước khi gửi.');
    const latest=readLines(journal);if(review(latest))return{mode:'needs_review',reason:'Có phần đang cần rà soát.',results};
    const accepted=new Set(latest.filter(r=>r.status==='accepted').map(r=>r.key));
    store=new StateStore(root);store.importLegacy(latest,{senderId:plan.senderId,logicalId:plan.logicalId,threadType:1});
    const {api,ownId}=await connect();if(ownId!==plan.senderId)throw Error('Tài khoản không khớp senderId.');
    if(!Object.keys((await api.getAllGroups()).gridVerMap||{}).includes(plan.groupId))throw Error('Chưa xác minh tư cách thành viên nhóm.');
    const group=(await api.getGroupInfo(plan.groupId)).gridInfoMap?.[plan.groupId];
    if(!group||norm(group.name)!==norm(plan.groupName))throw Error('Tên/ID nhóm không khớp.');
    for(const part of parts){
      if(accepted.has(part.key)){results.push({id:part.id,status:'already_accepted'});continue;}
      const record=value=>durableRecord(journal,{kind:'bulletin',senderId:ownId,id:plan.groupId,type:1,logicalId:plan.logicalId,revision:plan.revision,partId:part.id,key:part.key,contentSha256:hash(part.text),...value});
      record({status:'attempted'});
      try{
        const response=await sendOperation(api,{senderId:ownId,recipientId:plan.groupId,type:1,logicalId:plan.logicalId,partId:part.id,text:part.text,quotaLimit:20},{store,timeoutMs});
        const msgId=String(response.message.msgId);record({status:'accepted',msgId});results.push({id:part.id,status:'accepted',msgId});
      }catch(error){record({status:'needs_review',code:error.code??null,reason:String(error.message).replace(/\+?\d{8,}/g,'[ẩn]')});if(Number(error.code)===120)writeFileSync(join(root,'account-hold.json'),JSON.stringify({active:true,senderId:ownId,code:120,reason:'API code120; cần rà soát tài khoản.'})+'\n');return{mode:'needs_review',accepted:results.filter(r=>r.status==='accepted').length,results,code:error.code??null,reason:error.message};}
    }
    return{mode:'finished',accepted:results.filter(r=>r.status==='accepted').length,alreadyAccepted:results.filter(r=>r.status==='already_accepted').length,results,note:'API acceptance, chưa chứng minh đã đọc.'};
  }finally{store?.close();release();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{const[file,...flags]=process.argv.slice(2);let limit=0;for(let i=0;i<flags.length;i++){if(flags[i]==='--limit')limit=Number(flags[++i]);else if(flags[i]!=='--send')throw Error('Tham số không hỗ trợ');}const r=await bulletin(readJson(resolve(file)),{send:flags.includes('--send'),limit});console.log(JSON.stringify(r));process.exit(r.mode==='needs_review'?1:0);}catch(e){console.error(e.message);process.exit(1);}
}
