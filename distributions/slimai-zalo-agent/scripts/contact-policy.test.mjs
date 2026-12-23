import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { StateStore } from './store.mjs';
import { followUp } from './friends.mjs';
import { createMonitorHandlers, normalizeReply } from './monitor.mjs';
import { durableRecord } from './journal.mjs';
import { applyOptOutSources, clearOptOut, ingestIncomingOptOut, incomingContent, refreshRecipientScope } from './contact-policy.mjs';

const fixture = () => mkdtempSync(join(tmpdir(), 'slimai-contact-policy-'));
function clean(root) {
  const base=realpathSync(tmpdir()),target=realpathSync(root);
  assert.ok(target.startsWith(base+sep));assert.ok(resolve(root).startsWith(join(resolve(tmpdir()),'slimai-contact-policy-')));
  rmSync(target,{recursive:true});
}
const plan=()=>({senderId:'100',message:'Synthetic invitation',recipients:[{id:'200',type:0,consent:true}]});
const reply=(text='Dừng gửi thông tin cho tôi')=>({threadId:'200',type:0,isSelf:false,data:{msgId:'synthetic-reply',content:text,msgType:'webchat'}});
test('an immediate reply from a newly authorized contact refreshes scope without a timer, outside scope stays rejected',()=>{
  let ids=new Set(['201']),loads=0,current={senderId:'100',contacted:new Set(['201'])};
  const load=()=>{loads++;return{senderId:'100',contacted:new Set(ids)};};
  ids.add('200');current=refreshRecipientScope(current,'200',load,'100');
  assert.equal(normalizeReply(reply('Question'),current.contacted).text,'Question');assert.equal(loads,1);
  current=refreshRecipientScope(current,'999',load,'100');
  assert.equal(normalizeReply({...reply(),threadId:'999'},current.contacted),null);
  assert.throws(()=>refreshRecipientScope(current,'888',()=>({senderId:'101',contacted:new Set(['888'])}),'100'),/sender changed/);
});
test('portable monitor wires immediate outbound, reply, delivered and seen events with verified sender and narrow scope',()=>{
  let allowed=new Set(['201']),current={senderId:'100',contacted:new Set(['201'])};const replies=[],evidence=[];
  const load=()=>({senderId:'100',contacted:new Set(allowed)});
  const scopeFor=id=>{current=refreshRecipientScope(current,id,load,'100');return current.contacted;};
  const handlers=createMonitorHandlers({scopeFor,senderId:'100',onReply:r=>replies.push(r),onEvidence:r=>evidence.push(r)});
  allowed.add('200');
  const event={type:0,threadId:'200',isSelf:true,data:{uidFrom:'100',msgId:'out-1',msgType:'webchat',content:'private synthetic body',ts:String(Date.now())}};
  handlers.message(event);handlers.message({...event,isSelf:false,data:{...event.data,msgId:'reply-1',uidFrom:'200',content:'Question'}});
  handlers.delivered([{type:0,threadId:'200',data:{msgId:'out-1',deliveredUids:['200']}}]);
  handlers.seen([{type:0,threadId:'200',data:{msgId:'out-1'}}]);
  assert.deepEqual(evidence.map(r=>r.kind),['outbound','delivered','seen']);assert.equal(evidence.every(r=>r.senderId==='100'),true);
  assert.equal(JSON.stringify(evidence).includes('private synthetic body'),false);assert.equal(replies.length,1);assert.equal(replies[0].text,'Question');
  handlers.message({...event,threadId:'999'});handlers.delivered([{type:0,threadId:'999',data:{msgId:'other',deliveredUids:['999']}}]);handlers.seen([{type:0,threadId:'999',data:{msgId:'other'}}]);
  assert.equal(evidence.length,3);assert.equal(replies.length,1);
});
test('clear incoming optout is durable immediately and ignores quoted stop text and another sender queue',()=>{
  const root=fixture();let store=new StateStore(root);try{
    const normal=normalizeReply({...reply('Cảm ơn'),data:{...reply().data,content:'Cảm ơn',quote:{msg:'Dừng gửi',globalMsgId:'quoted'}}},new Set(['200']));
    assert.equal(ingestIncomingOptOut(normal,{store,senderId:'100'}),false);
    assert.equal(ingestIncomingOptOut({...normal,senderId:'101',text:'Dừng gửi'},{store,senderId:'100'}),false);
    assert.equal(ingestIncomingOptOut({...normal,text:'Bạn vừa kết bạn với Stop'},{store,senderId:'100'}),false);
    assert.equal(ingestIncomingOptOut({...normal,text:'Stop',contentMeta:{kind:'non_text',messageType:'chat.ecard'}},{store,senderId:'100'}),false);
    const caption={...normal,threadId:'201',...incomingContent({msgType:'chat.photo',content:{caption:'Dừng gửi thông tin'}})};
    assert.equal(ingestIncomingOptOut(caption,{store,senderId:'100'}),true);assert.equal(store.hasOptOut('100','201'),true);
    assert.equal(ingestIncomingOptOut(normalizeReply(reply(),new Set(['200'])),{store,senderId:'100'}),true);
    assert.equal(store.guard('100','200').status,'opted_out');store.close();store=new StateStore(root);
    assert.equal(store.guard('100','200').status,'opted_out');assert.equal(store.guard('101','200').status,'allowed');
    assert.equal(clearOptOut('Không muốn nhận thông tin nữa'),true);
  }finally{store.close();clean(root);}
});
test('safe nontext metadata is bounded and does not capture raw params, phone, URL or arbitrary fields',()=>{
  const value=incomingContent({msgType:'chat.ecard',content:{fileName:'x'.repeat(2000),params:'private-token',phone:'private-phone',href:'https://secret.invalid/?token=private-token',arbitrary:'secret'}});
  assert.equal(value.text,'');assert.equal(value.contentMeta.unreadable,true);assert.equal(value.contentMeta.messageType,'chat.ecard');assert.equal(value.contentMeta.fileName.length,300);
  assert.equal(JSON.stringify(value).includes('private'),false);assert.equal('params' in value.contentMeta,false);
});
test('legacy files, fresh queued stops and supplied roster/external IDs populate one canonical registry',()=>{
  const root=fixture(),store=new StateStore(root);try{
    writeFileSync(join(root,'opt-outs.json'),'["200"]');mkdirSync(join(root,'zalo-replies'));
    durableRecord(join(root,'zalo-replies/messages.jsonl'),{senderId:'100',threadId:'201',text:'Ngừng nhận thông tin'});
    durableRecord(join(root,'zalo-replies/messages.jsonl'),{senderId:'101',threadId:'202',text:'Dừng gửi'});
    applyOptOutSources({root,store,senderId:'100',additionalIds:['203']});
    for(const id of ['200','201','203'])assert.equal(store.hasOptOut('100',id),true);
    assert.equal(store.hasOptOut('100','202'),false);
  }finally{store.close();clean(root);}
});
test('stop reply arriving during status lookup cancels an invitation before claim without a system hold',async()=>{
  const root=fixture();let sends=0;try{
    durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id:'200',type:0,status:'text_accepted'});
    const api={getFriendRequestStatus:async()=>{mkdirSync(join(root,'zalo-replies'),{recursive:true});durableRecord(join(root,'zalo-replies/messages.jsonl'),{senderId:'100',threadId:'200',text:'Dừng gửi'});return{is_friend:0,is_requested:0,is_requesting:0};},sendFriendRequest:async()=>{sends++;}};
    const result=await followUp(plan(),{root,send:true,limit:1,connect:async()=>({ownId:'100',api})});
    assert.equal(result.mode,'finished');assert.equal(result.attempted,0);assert.equal(result.optedOut,1);assert.equal(sends,0);assert.equal(existsSync(join(root,'friend-state.json')),false);
    const store=new StateStore(root);try{assert.equal(store.hasOptOut('100','200'),true);}finally{store.close();}
  }finally{clean(root);}
});
test('stop after claim but immediately before send is a local cancellation, preserved without retry',async()=>{
  const root=fixture();let sends=0;try{
    durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id:'200',type:0,status:'text_accepted'});
    const api={getFriendRequestStatus:async()=>({is_friend:0,is_requested:0,is_requesting:0}),sendFriendRequest:async()=>{sends++;}};
    const guard=({phase,store})=>{if(phase==='before_send')ingestIncomingOptOut({threadId:'200',text:'Dừng gửi'},{store,senderId:'100'});};
    const options={root,send:true,limit:1,connect:async()=>({ownId:'100',api}),guard};
    const result=await followUp(plan(),options);assert.equal(result.mode,'finished');assert.equal(result.cancelledOptOut,1);assert.equal(sends,0);assert.equal(existsSync(join(root,'friend-state.json')),false);
    await followUp(plan(),options);assert.equal(sends,0);
    const store=new StateStore(root);try{assert.equal(store.quotaUsed('100','friend_request'),1);}finally{store.close();}
  }finally{clean(root);}
});
