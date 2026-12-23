import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dataRoot, readJson, loginClient } from './runtime.mjs';
import { validatePlan } from './campaign.mjs';
import { readLines, durableRecord, acquireLock, bounded } from './journal.mjs';
import { classifyFriendError } from './friend-error.mjs';
import { StateStore } from './store.mjs';
import { applyOptOutSources, readOptOutIds } from './contact-policy.mjs';
const dateAt = time => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(time));
const valid = value => value && ['is_friend','is_requested','is_requesting'].every(key => [0,1].includes(value[key] == null ? null : Number(value[key])));
export async function followUp(plan, { root = dataRoot, send = false, limit = 0, connect = loginClient, now = Date.now(), timeoutMs = 60000, guard = () => {} } = {}) {
  validatePlan(plan);
  if (send && (!Number.isSafeInteger(limit) || limit < 1)) throw Error('Gửi lời mời cần --send --limit N.');
  const configuredDailyLimit = plan.friendRequests?.dailyLimit ?? 20;
  if (!Number.isSafeInteger(configuredDailyLimit) || configuredDailyLimit < 1) throw Error('dailyLimit lời mời không hợp lệ.');
  mkdirSync(root, {recursive:true});
  const journal = join(root,'friend-requests.jsonl'), stateFile = join(root,'friend-state.json');
  const date = dateAt(now);
  const allowed = new Set(plan.recipients.filter(r=>r.type===0 && r.consent===true).map(r=>r.id));
  const contacted = [...new Set(readLines(join(root,'dispatch.jsonl')).filter(r=>r.senderId===plan.senderId && r.type===0 && ['text_accepted','accepted'].includes(r.status) && dateAt(r.at)===date && allowed.has(r.id)).map(r=>r.id))];
  function exclusions() { return new Set(readOptOutIds({ root, senderId: plan.senderId })); }
  const history = readLines(journal), tried = new Set(history.filter(r=>r.senderId===plan.senderId && r.status==='attempted').map(r=>r.id));
  const today = new Set(history.filter(r=>r.senderId===plan.senderId && r.status==='attempted' && dateAt(r.at)===date).map(r=>r.id));
  const queue = contacted.filter(id=>!tried.has(id)&&!exclusions().has(id));
  const summary = { mode:'preview', scope:contacted.length, queued:queue.length, allowance:Math.max(0,configuredDailyLimit-today.size), attempted:0, pending:0, nowFriends:0, skipped:0, recipientRefused:0, optedOut:0, cancelledOptOut:0 };
  if (!send) return summary;
  const release = acquireLock(join(root,'dispatch.lock'));
  let store;
  const record = value=>durableRecord(journal,{senderId:plan.senderId,...value});
  try {
    if (readJson(join(root,'account-hold.json'),null)?.active) return {...summary,mode:'needs_review',reason:'account_hold'};
    if (readJson(stateFile,null)?.status==='needs_review') return {...summary,mode:'needs_review',reason:'friend_stage_requires_review'};
    const fresh=readLines(journal), already=new Set(fresh.filter(r=>r.senderId===plan.senderId && r.status==='attempted').map(r=>r.id));
    store=new StateStore(root);store.importLegacy(fresh,{senderId:plan.senderId,logicalId:'friend-invitation',kind:'friend_request'});
    applyOptOutSources({ root, store, senderId: plan.senderId });
    const todayCount=new Set(fresh.filter(r=>r.senderId===plan.senderId && r.status==='attempted'&&dateAt(r.at)===date).map(r=>r.id)).size;
    const allowance=Math.min(limit,Math.max(0,configuredDailyLimit-Math.max(todayCount,store.quotaUsed(plan.senderId,'friend_request',date))));
    if (!allowance || !queue.length) return {...summary,mode:'finished'};
    const {api,ownId}=await connect();if(ownId!==plan.senderId)throw Error('Tài khoản không khớp senderId.');
    const check = (id, phase) => {
      applyOptOutSources({ root, store, senderId: ownId });
      const decision = guard({ senderId: ownId, recipientId: id, store, phase });
      if (decision?.then) throw Error('Friend guard must be synchronous');
      if (decision === false) { const error=Error('Contact opted out'); error.localState='opted_out'; throw error; }
      store.assertAllowed(ownId,id,0);
    };
    const skipOptOut = (error,id,phase) => {
      if(error.localState!=='opted_out')throw error;
      summary.skipped++;summary.optedOut++;record({status:'opted_out',id,phase,retryAllowed:false});
    };
    for (const id of queue) {
      if (summary.attempted>=allowance) break;
      if (already.has(id)||exclusions().has(id)) {summary.skipped++;continue;}
      try{check(id,'before_status');}catch(error){skipOptOut(error,id,'before_status');continue;}
      const before=await bounded(api.getFriendRequestStatus(id),timeoutMs);
      if(!valid(before))throw Error('Không xác minh được trạng thái lời mời trước gửi.');
      if(Number(before.is_friend)||Number(before.is_requested)||Number(before.is_requesting)){summary.skipped++;continue;}
      try{check(id,'before_claim');}catch(error){skipOptOut(error,id,'before_claim');continue;}
      const claim=store.claim({senderId:ownId,recipientId:id,logicalId:'friend-invitation',partId:'invitation',kind:'friend_request',contentHash:'empty-invitation',quotaLimit:configuredDailyLimit,date});
      if(claim.status!=='claimed'){if(['already_accepted','needs_review','content_conflict','opted_out'].includes(claim.status)){summary.skipped++;if(claim.status==='opted_out')summary.optedOut++;continue;}throw Error('Friend dispatch blocked: '+claim.status);}
      record({status:'attempted',id});summary.attempted++;already.add(id);
      try {
        check(id,'before_send');
        await bounded(api.sendFriendRequest('',id),timeoutMs);
        record({status:'api_accepted',id});
        const after=await bounded(api.getFriendRequestStatus(id),timeoutMs);
        if(!valid(after)||![after.is_friend,after.is_requested,after.is_requesting].some(v=>Number(v)===1))throw Error('Lời mời chưa có trạng thái xác minh; không tự gửi lại.');
        if(Number(after.is_friend))summary.nowFriends++;else summary.pending++;
        store.finish(claim.operationId,{status:'accepted',nowFriends:Boolean(Number(after.is_friend))});
        record({status:'verified',id,nowFriends:Boolean(Number(after.is_friend))});
      } catch(error) {
        if(error.localState==='opted_out'){
          store.finish(claim.operationId,{status:'refused',reason:'Contact opted out before invitation API',cancelledBeforeApi:true});
          record({status:'cancelled_opt_out',id,retryAllowed:false});summary.skipped++;summary.optedOut++;summary.cancelledOptOut++;continue;
        }
        const classification=classifyFriendError(error);store.finish(claim.operationId,{status:classification.recipientOnly?'refused':'uncertain',reason:error.message,code:error.code??null});record({status:classification.recipientOnly?'recipient_refused':'needs_review',id,code:error.code??null,reason:error.message,classification:classification.classification,retryAllowed:false});if(!classification.recipientOnly)throw error;summary.recipientRefused++;
      }
    }
    return {...summary,mode:'finished'};
  } catch(error) {
    const value={status:'needs_review',stage:'friend_request',at:new Date().toISOString(),code:error.code??null,reason:String(error.message).replace(/\+?\d{8,}/g,'[ẩn]'),messageStageUnchanged:true};
    writeFileSync(stateFile,JSON.stringify(value,null,2)+'\n');
    if(Number(error.code)===120)writeFileSync(join(root,'account-hold.json'),JSON.stringify({active:true,senderId:plan.senderId,reason:value.reason,code:120})+'\n');
    return {...summary,mode:'needs_review',...value};
  } finally {store?.close();release();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{const [file,...flags]=process.argv.slice(2);let limit=0;for(let i=0;i<flags.length;i++){if(flags[i]==='--limit')limit=Number(flags[++i]);else if(flags[i]!=='--send')throw Error('Tham số không hỗ trợ');}const r=await followUp(readJson(resolve(file)),{send:flags.includes('--send'),limit});console.log(JSON.stringify(r));process.exit(r.mode==='needs_review'?1:0);}
  catch(e){console.error(e.message);process.exit(1);}
}
