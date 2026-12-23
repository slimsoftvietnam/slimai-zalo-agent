import test from'node:test';import assert from'node:assert/strict';import{funnel,classifyReply,scheduleReport,batchDiagnostics}from'./report.mjs';
test('receipt records are deduped and matched by recipient plus message ID; greetings are not registrations',()=>{const r=funnel({events:[{status:'attempted',uid:'200'},{status:'accepted',uid:'200',textMsgId:'t',imageMsgIds:['i']}],receipts:[{kind:'delivered',threadId:'200',msgId:'t'},{kind:'delivered',threadId:'200',msgId:'t'},{kind:'seen',threadId:'other',msgId:'t'}],replies:[{threadId:'200',text:'OK',type:'text'}],conversions:[{recipientId:'200',stage:'registered'}]});assert.equal(r.contactsWithMatchedDeliveryEvidence,1);assert.equal(r.contactsWithMatchedSeenEvidence,0);assert.equal(r.contactsWithReply,1);assert.equal(r.registeredWithEvidence,0);});

const at = value => `2026-12-${value}`;
test('cohort activity includes later responses while daily activity follows Vietnam event date',()=>{
  const events=[{status:'attempted',uid:'200',at:at('01T23:59:58+07:00')},{status:'accepted',uid:'200',textMsgId:'t',at:at('02T00:00:01+07:00')}];
  const replies=[{threadId:'200',msgId:'r',text:'Cho mình thông tin',type:'webchat',receivedAt:at('02T00:00:03+07:00')}];
  const receipts=[{kind:'delivered',threadId:'200',msgId:'t',observedAt:at('02T00:00:02+07:00')}];
  const cohort=funnel({events,replies,receipts,date:'2026-12-01'});
  assert.equal(cohort.mode,'cohort');assert.equal(cohort.contactsWithReply,1);assert.equal(cohort.apiAcceptedComplete,1);
  const first=funnel({events,replies,receipts,date:'2026-12-01',mode:'daily'});
  assert.equal(first.attempted,1);assert.equal(first.apiAcceptedComplete,0);assert.equal(first.contactsWithReply,0);
  const second=funnel({events,replies,receipts,date:'2026-12-02',mode:'daily'});
  assert.equal(second.attempted,0);assert.equal(second.apiAcceptedComplete,1);assert.equal(second.contactsWithReply,1);assert.equal(second.contactsWithMatchedDeliveryEvidence,1);
});
test('asOf excludes future replies and pre-contact messages cannot become campaign responses',()=>{
  const events=[{status:'attempted',uid:'200',at:at('01T09:00:00+07:00')}];
  const replies=[{threadId:'200',text:'old',receivedAt:at('01T08:00:00+07:00')},{threadId:'200',text:'later',receivedAt:at('02T09:00:00+07:00')}];
  assert.equal(funnel({events,replies,date:'2026-12-01',asOf:at('01T10:00:00+07:00')}).contactsWithReply,0);
});
test('system friendship, unreadable media and conversational events stay separate',()=>{
  const events=[{status:'attempted',uid:'200'},{status:'attempted',uid:'201'},{status:'attempted',uid:'202'}];
  const replies=[{threadId:'200',type:'webchat',text:'Bạn vừa kết bạn với Khách A',msgId:'a'},
    {threadId:'201',type:'chat.ecard',text:'',msgId:'b'},{threadId:'202',type:'webchat',text:'Sao bạn có Zalo mình?',msgId:'c'}];
  const result=funnel({events,replies});assert.equal(result.contactsWithReply,1);assert.equal(result.contactsWithFriendshipNotification,1);assert.equal(result.contactsWithUnreadableContent,1);
  assert.equal(result.interestedWithEvidence,0);assert.equal(result.registeredWithEvidence,0);
  assert.equal(classifyReply({type:'webchat',text:'Bạn vừa kết bạn với ai?'}),'conversation');
});
test('conversions require verified provenance; friendship or arbitrary truthy evidence is insufficient',()=>{
  const events=[{status:'attempted',uid:'200',at:at('01T09:00:00+07:00')}];
  const replies=[{threadId:'200',msgId:'question',type:'webchat',text:'Mình muốn học thử',at:at('01T09:01:00+07:00')}];
  const evidence={verified:true,id:'question',source:'customer_message',at:at('01T09:01:00+07:00')};
  const conversions=[{recipientId:'200',stage:'registered',evidence:'yes'}, {recipientId:'200',stage:'registered',evidence},
    {recipientId:'200',stage:'interested',evidence:{...evidence,id:'not-present'}}, {recipientId:'200',stage:'interested',evidence},
    {recipientId:'200',stage:'registered',evidence:{verified:true,id:'form-1',source:'registration_form',at:at('01T10:00:00+07:00')}}];
  const result=funnel({events,replies,conversions,date:'2026-12-01'});
  assert.equal(result.interestedWithEvidence,1);assert.equal(result.registeredWithEvidence,1);assert.equal(result.rejectedConversionRecords,3);
});
test('receipt IDs cannot cross recipient/sender and cannot predate the known send',()=>{
  const events=[{status:'attempted',uid:'200',senderId:'100',at:at('01T09:00:00+07:00')},{status:'accepted',uid:'200',senderId:'100',textMsgId:'t',at:at('01T09:00:01+07:00')}];
  const receipts=[{kind:'seen',threadId:'200',senderId:'other',msgId:'t',observedAt:at('01T09:01:00+07:00')},
    {kind:'seen',threadId:'201',senderId:'100',msgId:'t',observedAt:at('01T09:01:00+07:00')},
    {kind:'seen',threadId:'200',senderId:'100',msgId:'t',observedAt:at('01T08:00:00+07:00')}];
  assert.equal(funnel({events,receipts,senderId:'100',date:'2026-12-01'}).contactsWithMatchedSeenEvidence,0);
});
test('a referenced customer message cannot be shifted into another event day by changing evidence timestamp',()=>{
  const events=[{status:'attempted',uid:'200',at:at('01T09:00:00+07:00')}];
  const replies=[{threadId:'200',msgId:'interest',type:'webchat',text:'Cho mình học thử',receivedAt:at('01T09:01:00+07:00')}];
  const conversions=[{recipientId:'200',stage:'interested',evidence:{verified:true,id:'interest',source:'customer_message',at:at('02T09:01:00+07:00')}}];
  const result=funnel({events,replies,conversions,date:'2026-12-02',mode:'daily'});
  assert.equal(result.interestedWithEvidence,0);assert.equal(result.rejectedConversionRecords,1);
});
test('pending at invitation time is not current friendship and stays separate from notifications',()=>{
  const events=[{status:'attempted',uid:'200'}],friendEvents=[{status:'attempted',id:'200'},{status:'verified',id:'200',nowFriends:false}];
  const replies=[{threadId:'200',type:'webchat',text:'Bạn vừa kết bạn với A'}];
  const result=funnel({events,friendEvents,replies});assert.equal(result.friendInvitationsPendingAtSend,1);assert.equal(result.alreadyFriendsObservedAtSend,0);
  assert.equal(result.contactsWithFriendshipNotification,1);assert.equal(result.contactsWithReply,0);
});
test('schedule history respects grant changes and identifies an actually missed window',()=>{
  const config={startDate:'2026-11-22',hours:[9,11,14,16],dailyLimit:40,startWindowMinutes:30,status:'active'};
  const scheduleHistory=[{effectiveAt:'2026-11-22T00:00:00+07:00',hours:[9,14],dailyLimit:20},
    {effectiveAt:at('01T10:08:00+07:00'),hours:[9,11,14,16],dailyLimit:40}];
  const events=[9,11,16].flatMap(hour=>{const slot=`2026-12-01T${String(hour).padStart(2,'0')}:00:00+07:00`;return[{status:'batch_started',slot,at:slot},{status:'finished',slot,at:slot,attempted:10,accepted:5,blocked:0,incomplete:5}];});
  const result=scheduleReport({events,config,date:'2026-12-01',now:at('01T17:00:00+07:00'),scheduleHistory});
  assert.deepEqual(result.missingSlots,[14]);assert.equal(result.slots[0].unexpectedRun,false);
  const earlier=scheduleReport({events:[],config,date:'2026-11-30',now:'2026-11-30T17:00:00+07:00',scheduleHistory});
  assert.deepEqual(earlier.missingSlots,[9,14]);assert.equal(earlier.slots.find(r=>r.hour===11).status,'not_planned');
});
test('exhausted daily budget and not-yet-authorized slots are not mislabeled as missed',()=>{
  const config={startDate:'2026-11-22',hours:[9,11,14,16],dailyLimit:40,startWindowMinutes:30,status:'active',speedAuthorization:{authorizedAt:at('01T10:08:00+07:00')}};
  const noHistory=scheduleReport({events:[],config,date:'2026-12-01',now:at('01T10:30:00+07:00')});
  assert.equal(noHistory.slots[0].status,'not_classified_before_authorization');
  const events=Array.from({length:40},(_,i)=>({status:'attempted',uid:String(i+200),at:at('01T13:00:00+07:00')}));
  const capped=scheduleReport({events,config,date:'2026-12-01',now:at('01T17:00:00+07:00')});
  assert.equal(capped.slots.find(r=>r.hour===14).status,'skipped_daily_budget_exhausted');assert.equal(capped.slots.find(r=>r.hour===16).status,'skipped_daily_budget_exhausted');
});
test('positional diagnostics describe repeated missing IDs without inventing a cause',()=>{
  const events=[];
  for(let batch=0;batch<2;batch++)for(let i=0;i<10;i++){
    const uid=String(200+batch*10+i),time=Date.parse(at('01T09:00:00+07:00'))+batch*3600000+i*100;
    events.push({status:'attempted',uid,slot:'slot-'+batch,at:new Date(time).toISOString()});
    events.push({status:i<5?'accepted':'unverified',uid,at:new Date(time+10).toISOString(),...(i>=5?{reason:'Text delivery is unverified: missing msgId'}:{})});
  }
  const result=batchDiagnostics(events),pattern=result.patternsByBatchSize[0];
  assert.equal(pattern.batchCount,2);assert.equal(pattern.allBatchMissingTextSuffixStartsAt,6);assert.equal(pattern.positions[5].missingTextId,2);
  assert.match(result.note,/does not establish cause/);assert.ok(!JSON.stringify(result).includes('"uid"'));
});
