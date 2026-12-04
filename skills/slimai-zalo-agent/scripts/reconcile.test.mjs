import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileAttempts, textHash } from './reconcile.mjs';
import { normalizeOutbound, normalizeReceipt } from './outbound-evidence.mjs';

const start = Date.parse('2026-12-01T09:00:00+07:00');
const at = offset => new Date(start + offset).toISOString();
const text = 'Approved invitation';
const attempted = (id='200',offset=0,extra={}) => ({status:'attempted',uid:id,at:at(offset),...extra});
const failed = (id='200',offset=100,extra={}) => ({status:'unverified',uid:id,at:at(offset),reason:'Text delivery is unverified: missing msgId',...extra});
const outbound = (extra={}) => ({kind:'outbound',senderId:'100',threadId:'200',msgId:'m',cliMsgId:'cli',textHash:textHash(text),sentAt:at(50),observedAt:at(60),...extra});
const receipt = (extra={}) => ({kind:'seen',senderId:'100',threadId:'200',msgId:'cli',realMsgId:'m',observedAt:at(200),...extra});
const options = extra => ({senderId:'100',expectedText:text,events:[attempted(),failed()],evidence:[outbound(),receipt()],...extra});

test('exact sender/contact/hash/time match can add text evidence without changing transport or allowing retry',()=>{
  const input=options(),before=JSON.stringify(input),result=reconcileAttempts(input);
  assert.equal(result.summary.seenReceipt,1);assert.equal(result.results[0].transportStatus,'unverified');
  assert.equal(result.results[0].evidenceStatus,'seen_receipt');assert.equal(result.results[0].retryAllowed,false);
  assert.equal(result.results[0].imageStatusUnchanged,true);assert.equal(JSON.stringify(input),before);
});
test('wrong sender, recipient, content hash or time window never creates positive evidence',()=>{
  for(const patch of[{senderId:'other'},{threadId:'201'},{textHash:textHash('other')},{sentAt:at(120001)},{sentAt:at(-2001)}]){
    const result=reconcileAttempts(options({evidence:[outbound(patch),receipt()]}));
    assert.equal(result.results[0].evidenceStatus,'unverified');
  }
  const result=reconcileAttempts(options({evidence:[outbound(),receipt({threadId:'201'})]}));
  assert.equal(result.results[0].evidenceStatus,'server_history_confirmed');
});
test('legacy sender identity is never silently assumed and explicit binding cannot override a mismatching recorded sender',()=>{
  const legacy=outbound();delete legacy.senderId;
  const legacyReceipt=receipt();delete legacyReceipt.senderId;
  assert.equal(reconcileAttempts(options({evidence:[legacy,legacyReceipt]})).summary.stillUnverified,1);
  const bound=reconcileAttempts(options({evidence:[legacy,legacyReceipt],evidenceSenderId:'100'}));
  assert.equal(bound.summary.seenReceipt,1);assert.equal(bound.results[0].senderBinding,'explicit_legacy_sender_context');
  assert.equal(reconcileAttempts(options({evidence:[outbound({senderId:'wrong'})],evidenceSenderId:'100'})).summary.stillUnverified,1);
  assert.throws(()=>reconcileAttempts(options({evidenceSenderId:'wrong'})),/differs/);
});
test('multiple matching messages remain ambiguous while duplicate metadata for the same ID is deduped',()=>{
  const ambiguous=reconcileAttempts(options({evidence:[outbound(),outbound({msgId:'second'})]}));
  assert.equal(ambiguous.results[0].reason,'ambiguous_outgoing_messages');assert.equal(ambiguous.summary.ambiguous,1);
  const duplicate=reconcileAttempts(options({evidence:[outbound(),outbound({cliMsgId:'other-cli'}),receipt()]}));
  assert.equal(duplicate.summary.candidates,1);assert.equal(duplicate.summary.seenReceipt,1);
});
test('one outgoing record shared by two uncertain attempts cannot be attributed to either',()=>{
  const events=[attempted(),failed(),attempted('200',10000),failed('200',10100)];
  const result=reconcileAttempts(options({events,evidence:[outbound({sentAt:at(15000)}),receipt({observedAt:at(20000)})]}));
  assert.equal(result.summary.candidates,2);assert.equal(result.summary.ambiguous,2);assert.equal(result.summary.seenReceipt,0);
});
test('known API text ID binds its own receipt and cannot be stolen by another ambiguous attempt',()=>{
  const events=[attempted(),{status:'text_response',uid:'200',at:at(10),message:{msgId:'m'}},
    {status:'text_only',uid:'200',at:at(100)},attempted('200',10000),failed('200',10100)];
  const result=reconcileAttempts(options({events,evidence:[outbound({sentAt:at(15000)}),receipt({observedAt:at(20000)})]}));
  assert.equal(result.results[0].transportStatus,'text_only');assert.equal(result.results[0].evidenceStatus,'seen_receipt');
  assert.equal(result.results[0].imageStatusUnchanged,true);assert.equal(result.results[1].evidenceStatus,'unverified');
});
test('unresolved attempts and duplicate outer/core markers stay non-retryable without ledger edits',()=>{
  const events=[attempted('200',0,{key:'k'}),attempted('200',5,{key:'k',operationId:'op'})];
  const result=reconcileAttempts(options({events,evidence:[]}));
  assert.equal(result.summary.candidates,1);assert.equal(result.results[0].transportStatus,'attempted_unresolved');
  assert.equal(result.results[0].operationId,'op');assert.equal(result.results[0].retryAllowed,false);
});
test('asOf and contact scope keep future or unrelated evidence out of reconciliation',()=>{
  assert.equal(reconcileAttempts(options({recipientIds:['201']})).summary.candidates,0);
  const early=reconcileAttempts(options({asOf:at(100)}));
  assert.equal(early.results[0].evidenceStatus,'server_history_confirmed');
  const tooEarly=reconcileAttempts(options({asOf:at(-1)}));assert.equal(tooEarly.summary.candidates,0);
  assert.throws(()=>reconcileAttempts(options({windowAfterMs:300001})),/bounded/);
});
test('outbound capture verifies self sender and only emits bounded metadata',()=>{
  const recipients=new Set(['200']),raw={type:0,isSelf:true,threadId:'200',data:{uidFrom:'100',msgId:'m',cliMsgId:'cli',ts:start,content:'private body',msgType:'webchat',cookie:'never-copy'}};
  const result=normalizeOutbound(raw,recipients,'100','live');
  assert.equal(result.senderId,'100');assert.equal(result.textHash,textHash('private body'));
  assert.ok(!JSON.stringify(result).includes('private body'));assert.ok(!JSON.stringify(result).includes('never-copy'));
  assert.equal(normalizeOutbound(raw,recipients,'other'),null);
  assert.equal(normalizeOutbound({...raw,isSelf:false},recipients,'100'),null);
  assert.equal(normalizeOutbound({...raw,threadId:'outside'},recipients,'100'),null);
});
test('delivery capture requires the exact recipient and binds verified listener sender context',()=>{
  const recipients=new Set(['200']);const event={type:0,threadId:'200',data:{msgId:'m',deliveredUids:['200']}};
  assert.equal(normalizeReceipt(event,'delivered',recipients,'100').senderId,'100');
  assert.equal(normalizeReceipt({...event,data:{msgId:'m',deliveredUids:['other']}},'delivered',recipients,'100'),null);
  assert.equal(normalizeReceipt({...event,type:1},'seen',recipients,'100'),null);
});
