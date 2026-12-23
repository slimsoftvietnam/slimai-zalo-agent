import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bulletin } from './bulletin.mjs';
import { followUp } from './friends.mjs';
import { dispatch } from './campaign.mjs';
import { durableRecord } from './journal.mjs';
import { history } from './history.mjs';
import { loginClient } from './runtime.mjs';
const input=()=>({senderId:'100',groupId:'999',groupName:'Nhóm mẫu',logicalId:'daily-test',revision:'v1',parts:[{id:'box1',text:'Nội dung 1'},{id:'box2',text:'Nội dung 2'}]});
const plan=()=>({senderId:'100',message:'Tin mẫu',recipients:[{id:'200',type:0,consent:true},{id:'201',type:0,consent:true}]});
const temp=()=>mkdtempSync(join(tmpdir(),'slimai-v11-'));
function groupApi(send){return{getAllGroups:async()=>({gridVerMap:{999:1}}),getGroupInfo:async()=>({gridInfoMap:{999:{name:'Nhóm mẫu'}}}),sendMessage:send};}
test('bulletin preview never connects; accepted parts cannot send twice',async()=>{const root=temp();let calls=0;try{
  const p=input();const connect=async()=>({ownId:'100',api:groupApi(async()=>({message:{msgId:String(++calls)}}))});
  assert.equal((await bulletin(p,{root})).pending,2);assert.equal(calls,0);
  assert.equal((await bulletin(p,{root,connect,send:true,limit:2})).accepted,2);
  assert.equal((await bulletin(p,{root,connect,send:true,limit:2})).alreadyAccepted,2);assert.equal(calls,2);
}finally{rmSync(root,{recursive:true});}});
test('partial bulletin and timeout prevent remaining parts and changed-revision retry',async()=>{for(const timeout of [false,true]){const root=temp();let calls=0;try{
  const p=input(),connect=async()=>({ownId:'100',api:groupApi(async()=>{calls++;if(calls===2)return timeout?new Promise(()=>{}):{};return{message:{msgId:'first'}};})});
  const r=await bulletin(p,{root,connect,send:true,limit:2,timeoutMs:10});assert.equal(r.mode,'needs_review');assert.equal(r.accepted,1);assert.equal(calls,2);
  p.revision='v2';p.parts[1].text='Changed';assert.equal((await bulletin(p,{root,connect,send:true,limit:2})).mode,'needs_review');assert.equal(calls,2);
}finally{rmSync(root,{recursive:true});}}});
test('wrong sender, membership and long local text never send',async()=>{const root=temp();try{
  const api=groupApi(()=>{throw Error('Unexpected send');});
  await assert.rejects(bulletin(input(),{root,send:true,limit:2,connect:async()=>({ownId:'101',api})}),/không khớp/);
  api.getAllGroups=async()=>({gridVerMap:{}});await assert.rejects(bulletin(input(),{root,send:true,limit:2,connect:async()=>({ownId:'100',api})}),/thành viên/);
  const p=input();p.parts[0].text='x'.repeat(1801);await assert.rejects(bulletin(p,{root}),/ngưỡng/);
}finally{rmSync(root,{recursive:true});}});
test('campaign logicalId blocks changed text after uncertain result',async()=>{const root=temp();try{
  const p=plan();p.logicalId='requested-invite';const connect=async()=>({ownId:'100',api:{sendMessage:async()=>({})}});
  assert.equal((await dispatch(p,{root,send:true,limit:1,connect})).mode,'stopped');p.message='Changed text';
  const r=await dispatch(p,{root,send:true,limit:1,connect});assert.equal(r.mode,'stopped');assert.equal(r.attempts,0);
}finally{rmSync(root,{recursive:true});}});
test('friends only follow verified text; existing and historical invites are skipped',async()=>{const root=temp();let calls=0;try{
  const p=plan();p.recipients.push({id:'202',type:0,consent:true});const at=new Date().toISOString();
  for(const id of ['200','201'])durableRecord(join(root,'dispatch.jsonl'),{at,senderId:'100',id,type:0,status:'text_accepted'});
  durableRecord(join(root,'dispatch.jsonl'),{at,senderId:'100',id:'202',type:0,status:'attempted'});
  let invited=false;const api={getFriendRequestStatus:async id=>({is_friend:id==='200'?1:0,is_requested:invited?1:0,is_requesting:0}),sendFriendRequest:async()=>{calls++;invited=true;}};
  const connect=async()=>({ownId:'100',api});const r=await followUp(p,{root,send:true,limit:3,connect});assert.equal(r.scope,2);assert.equal(r.pending,1);assert.equal(r.skipped,1);assert.equal(calls,1);
  await followUp(p,{root,send:true,limit:3,connect});assert.equal(calls,1);
}finally{rmSync(root,{recursive:true});}});
test('unknown friend failure creates only a friend hold; code120 also holds account',async()=>{for(const code of [231,251,120]){const root=temp();let calls=0;try{
  const p=plan();durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id:'200',type:0,status:'text_accepted'});
  const api={getFriendRequestStatus:async()=>({is_friend:0,is_requested:0,is_requesting:0}),sendFriendRequest:async()=>{calls++;const e=Error('Synthetic refusal');e.code=code;throw e;}};
  const connect=async()=>({ownId:'100',api});assert.equal((await followUp(p,{root,send:true,limit:2,connect})).mode,'needs_review');assert.equal(calls,1);
  assert.equal(existsSync(join(root,'friend-state.json')),true);assert.equal(existsSync(join(root,'account-hold.json')),code===120);
  await followUp(p,{root,send:true,limit:2,connect});assert.equal(calls,1);
}finally{rmSync(root,{recursive:true});}}});
test('friend opt-outs, invalid status and wrong sender cannot create invites',async()=>{const root=temp();try{
  const p=plan();durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id:'200',type:0,status:'text_accepted'});
  writeFileSync(join(root,'opt-outs.json'),'["200"]');assert.equal((await followUp(p,{root})).queued,0);
  writeFileSync(join(root,'opt-outs.json'),'[]');const api={getFriendRequestStatus:async()=>({}),sendFriendRequest:async()=>{throw Error('Unexpected');}};
  assert.equal((await followUp(p,{root,send:true,limit:1,connect:async()=>({ownId:'101',api})})).mode,'needs_review');
  assert.equal(JSON.parse(readFileSync(join(root,'friend-state.json'))).messageStageUnchanged,true);
}finally{rmSync(root,{recursive:true});}});
test('history adapter uses only GET, strips message bodies, records filtered limits',async()=>{
  let requests=0;const api={getAllGroups:async()=>({gridVerMap:{999:1}}),zpwServiceMap:{group_cloud_message:['https://offline.invalid']},
    custom(name,cb){this[name]=props=>cb({ctx:{imei:'synthetic'},props,utils:{makeURL:(url)=>url,encodeAES:()=> 'synthetic',request:async(url,options)=>{assert.equal(options.method,'GET');requests++;return{};},resolve:async()=>({hasMore:false,isFiltered:1,groupMsgs:[{uidFrom:'0',msgId:'1',ts:1,msgType:'webchat',content:'exact'},{uidFrom:'other',msgId:'2',content:'private body'}]})}});}};
  const r=await history({senderId:'100',groupId:'999',text:'exact'},{connect:async()=>({ownId:'100',api})});assert.equal(requests,1);assert.equal(r.ownMessages[0].exactMatch,true);assert.equal(r.absenceProven,false);assert.equal(JSON.stringify(r).includes('private body'),false);assert.equal('content' in r.ownMessages[0],false);
});

test('friend daily cap covers previous runs and active account hold blocks both sending paths',async()=>{const root=temp();try{
  const p=plan();p.friendRequests={dailyLimit:1};
  durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id:'200',type:0,status:'text_accepted'});
  durableRecord(join(root,'friend-requests.jsonl'),{senderId:'100',id:'300',status:'attempted'});
  const connect=()=>{throw Error('Should not connect');};
  assert.equal((await followUp(p,{root,send:true,limit:2,connect})).allowance,0);
  writeFileSync(join(root,'account-hold.json'),'{"active":true,"reason":"Synthetic hold"}');
  await assert.rejects(dispatch(p,{root,send:true,limit:1,connect}),/hold/i);
  await assert.rejects(bulletin(input(),{root,send:true,limit:2,connect}),/hold/i);
}finally{rmSync(root,{recursive:true});}});

test('existing trusted client reuses a logged-in session without a QR login or auth copy',async()=>{const root=temp(),previous=process.env.SLIMAI_ZALO_CLIENT;try{
  const file=join(root,'client.mjs');writeFileSync(file,"export const isLoggedIn=()=>true;export const autoLogin=()=>{throw Error('Unexpected login');};export const getOwnId=()=> '100';export const getApi=()=>({fixture:true});");
  process.env.SLIMAI_ZALO_CLIENT=file;const client=await loginClient();assert.equal(client.ownId,'100');assert.equal(client.api.fixture,true);
  process.env.SLIMAI_ZALO_CLIENT='relative/client.mjs';await assert.rejects(loginClient(),/tuyệt đối/);
}finally{if(previous===undefined)delete process.env.SLIMAI_ZALO_CLIENT;else process.env.SLIMAI_ZALO_CLIENT=previous;rmSync(root,{recursive:true});}});

test('a source-refused invitation is never retried or converted to another source; other permitted invitations can finish',async()=>{const root=temp();let calls=0;const pending=new Set();try{
  for(const id of ['200','201'])durableRecord(join(root,'dispatch.jsonl'),{senderId:'100',id,type:0,status:'text_accepted'});
  const api={getFriendRequestStatus:async id=>({is_friend:0,is_requested:pending.has(id)?1:0,is_requesting:0}),sendFriendRequest:async(msg,id)=>{assert.equal(msg,'');calls++;if(id==='200'){const e=Error('Block friend request from phone number');e.code=231;throw e;}pending.add(id);}};
  const connect=async()=>({ownId:'100',api});const r=await followUp(plan(),{root,send:true,limit:2,connect});
  assert.equal(r.mode,'finished');assert.equal(r.recipientRefused,1);assert.equal(r.pending,1);assert.equal(calls,2);assert.equal(existsSync(join(root,'account-hold.json')),false);
  await followUp(plan(),{root,send:true,limit:2,connect});assert.equal(calls,2);
}finally{rmSync(root,{recursive:true});}});
