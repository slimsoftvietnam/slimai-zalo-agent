import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { doctor, inspectSchedule } from './doctor.mjs';
import { supportSnapshot, diagnostics } from './diagnostics.mjs';
import { StateStore } from './store.mjs';
const now=Date.parse('2026-12-03T15:00:00+07:00');
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'slimai-doctor-'));
  const env={LOCALAPPDATA:join(root,'local')};
  const client=join(root,'client.mjs');writeFileSync(client,"throw Error('Doctor must never import this client');");
  writeFileSync(join(root,'client-binding.json'),JSON.stringify({clientModule:client,stateRoot:root,senderId:'100'}));
  return{root,env,clean:()=>{const actual=realpathSync(root),base=realpathSync(tmpdir());assert.ok(actual.startsWith(base+sep)&&resolve(root).startsWith(join(resolve(tmpdir()),'slimai-doctor-')));rmSync(actual,{recursive:true});}};
}
const write=(f,file,value)=>writeFileSync(join(f.root,file),JSON.stringify(value));
test('doctor is local read-only, never imports a bound client, and does not create a missing root',async()=>{
  const f=fixture();try{
    const missing=join(f.root,'not-created');const absent=await doctor({root:missing,env:f.env,now});
    assert.equal(existsSync(missing),false);assert.equal(absent.nextStep.code,'setup_runtime');
    const before=readdirSync(f.root).sort(),binding=readFileSync(join(f.root,'client-binding.json'));
    const r=await doctor({root:f.root,env:f.env,now});
    assert.equal(r.checks.runtime.mode,'external_client');assert.equal(r.checks.runtime.available,true);
    assert.equal(r.checks.identity.senderId,'100');assert.equal(r.checks.identity.remoteVerified,false);assert.equal(r.readyForDispatch,false);
    assert.equal(r.nextStep.code,'choose_goal');assert.deepEqual(readdirSync(f.root).sort(),before);assert.deepEqual(readFileSync(join(f.root,'client-binding.json')),binding);
  }finally{f.clean();}
});
test('legacy attempted contacts require migration before sending, and a read-only database inspection verifies coverage',async()=>{
  const f=fixture();try{
    write(f,'campaign-2026-11-18.json',{senderId:'100',roster:[{uid:'200'}]});
    writeFileSync(join(f.root,'campaign-existing.jsonl'),JSON.stringify({status:'attempted',uid:'200',at:'2026-12-03T02:00:00Z'})+'\n');
    assert.equal((await doctor({root:f.root,env:f.env,now})).nextStep.code,'review_state');
    const store=new StateStore(f.root);store.importLegacy([{status:'attempted',uid:'200',at:'2026-12-03T02:00:00Z'},{status:'unverified',uid:'200'}],{senderId:'100',logicalId:'campaign'});store.close();
    const dbBefore=readFileSync(join(f.root,'state.sqlite'));
    const r=await doctor({root:f.root,env:f.env,now});
    assert.equal(r.checks.storage.missingImportedRecipients,0);assert.equal(r.checks.storage.quotaToday,1);assert.equal(r.checks.storage.uncertainOperations,1);
    assert.deepEqual(readFileSync(join(f.root,'state.sqlite')),dbBefore);assert.notEqual(r.nextStep.code,'review_state');
  }finally{f.clean();}
});
test('socket-open, stale heartbeat, or dead process are not healthy protocol-ready listeners',async()=>{
  const f=fixture();try{
    mkdirSync(join(f.root,'zalo-replies'));
    for(const health of [
      {status:'socket_open',ready:false,pid:123,heartbeatAt:new Date(now).toISOString()},
      {status:'connected',ready:true,pid:123,heartbeatAt:new Date(now-91000).toISOString()},
      {status:'connected',ready:true,pid:124,heartbeatAt:new Date(now).toISOString()}
    ]){write(f,'zalo-replies/health.json',health);const r=await doctor({root:f.root,env:f.env,now,processProbe:pid=>pid===123});assert.equal(r.checks.listener.healthy,false);assert.equal(r.localChecksPassed,false);}
    write(f,'zalo-replies/health.json',{status:'connected',ready:true,pid:123,heartbeatAt:new Date(now-1000).toISOString()});
    const r=await doctor({root:f.root,env:f.env,now,processProbe:()=>true});assert.equal(r.checks.listener.healthy,true);assert.equal(r.localChecksPassed,true);assert.equal(r.readyForDispatch,false);
  }finally{f.clean();}
});
test('account hold, maintenance, malformed state and interrupted attempts route to concrete recovery steps',async()=>{
  const f=fixture();try{
    write(f,'account-hold.json',{active:true,reason:'must not appear in support snapshot'});
    assert.equal((await doctor({root:f.root,env:f.env,now})).nextStep.code,'review_account_hold');
    writeFileSync(join(f.root,'maintenance.lock'),'');assert.equal((await doctor({root:f.root,env:f.env,now})).nextStep.code,'wait_for_operation');
    rmSync(join(f.root,'maintenance.lock'));write(f,'account-hold.json',{active:false});
    writeFileSync(join(f.root,'opt-outs.json'),'{invalid');assert.equal((await doctor({root:f.root,env:f.env,now})).nextStep.code,'review_state');
    write(f,'opt-outs.json',[]);writeFileSync(join(f.root,'campaign-two-shifts-results.jsonl'),JSON.stringify({status:'attempted',uid:'200',at:'2026-12-03T02:00:00Z'})+'\n');
    const r=await doctor({root:f.root,env:f.env,now});assert.equal(r.checks.storage.orphanedAttempts,1);assert.equal(r.nextStep.code,'review_state');
  }finally{f.clean();}
});
test('schedule distinguishes configured clock from real scheduler, missed slots and daily quota',()=>{
  const config={status:'active',startDate:'2026-12-01',startWindowMinutes:30,dailyLimit:40,shiftLimit:10,hours:[9,11,14,16],timezone:'Asia/Saigon',speedAuthorization:{authorizedAt:'2026-12-01T10:00:00+07:00'}};
  const entries=[9,11].flatMap(h=>[{status:'batch_started',slot:`2026-12-03T${String(h).padStart(2,'0')}:00:00+07:00`},{status:'finished',slot:`2026-12-03T${String(h).padStart(2,'0')}:00:00+07:00`}]);
  const r=inspectSchedule(config,entries,now,20);assert.equal(r.schedulerVerified,false);assert.deepEqual(r.missedSlots,['2026-12-03T14:00:00+07:00']);assert.equal(r.nextEligibleSlot,'2026-12-03T16:00:00+07:00');assert.equal(r.policy,'private_user_authorized');
  assert.equal(inspectSchedule(config,entries,now,40).nextEligibleSlot,'2026-12-04T09:00:00+07:00');
  assert.equal(inspectSchedule({...config,hours:[9,9]},entries,now,0).valid,false);
});
test('support diagnostics use an allowlist and discard adversarial text, IDs, paths and raw errors',()=>{
  const secret='COOKIE_SECRET +84912345678 alice@example.com C:\\Users\\Private\\auth 700000000000000001 https://evil.example/qr?token=SECRET';
  const r=supportSnapshot({root:secret,issues:[secret],nextStep:{code:secret,message:secret},credentials:secret,checks:{node:{version:secret},identity:{senderId:secret},listener:{status:secret,pid:700000000000000001,reason:secret},runtime:{mode:secret,path:secret},schedule:{status:secret,missedSlots:[secret],hours:[secret]},storage:{operationCount:secret},optOuts:{ids:[secret]}}});
  const json=JSON.stringify(r);for(const forbidden of ['COOKIE_SECRET','+84912345678','alice@example.com','Private','700000000000000001','evil.example','SECRET'])assert.equal(json.includes(forbidden),false);
  assert.equal(r.nextStepCode,'unknown');assert.equal(r.identity.remoteVerified,false);assert.equal(r.schedule.missedSlotCount,1);
});
test('diagnostic export is explicit, refuses overwrite and never creates an auth export',async()=>{
  const f=fixture();try{
    const output=join(f.root,'support.json');const result=await diagnostics({root:f.root,out:output});
    assert.equal(result.format,'redacted_support_snapshot');assert.equal(JSON.parse(readFileSync(output)).identity.senderId,undefined);
    assert.equal(Date.parse(result.expiresAt)-Date.parse(result.generatedAt),7*86400000);
    await assert.rejects(diagnostics({root:f.root,out:output}));await assert.rejects(diagnostics({root:f.root,out:join(f.root,'support.zip')}));
  }finally{f.clean();}
});
test('a file supplied as state root is diagnosed without overwriting or installing',async()=>{
  const f=fixture();try{const file=join(f.root,'not-a-directory');writeFileSync(file,'keep this');const r=await doctor({root:file,env:f.env,now});assert.equal(r.nextStep.code,'review_state');assert.ok(r.issues.includes('state_root_unreadable'));assert.equal(readFileSync(file,'utf8'),'keep this');}finally{f.clean();}
});
test('Status shortcut stays offline and Start refuses a remotely mismatched account', {skip:process.platform!=='win32'},()=>{
  const f=fixture();try{
    const src=join(f.root,'fake-cli','src');mkdirSync(join(src,'core'),{recursive:true});
    const client=join(src,'core','zalo-client.js'),called=join(f.root,'cli-called');writeFileSync(client,'throw Error("Do not import");');
    writeFileSync(join(src,'index.js'),`require('node:fs').writeFileSync(${JSON.stringify(called)},'called');console.log(JSON.stringify({loggedIn:true,ownId:'101',activeAccount:{ownId:'101',name:'Other test account'}}));`);
    write(f,'client-binding.json',{clientModule:client,stateRoot:f.root,senderId:'100'});
    const script=fileURLToPath(new URL('./onboarding.ps1',import.meta.url));
    const invoke=action=>spawnSync('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',script,'-Action',action,'-DataRoot',f.root],{encoding:'utf8',env:{...process.env,SLIMAI_ZALO_CLIENT:'',SLIMAI_ZALO_DATA:''}});
    const status=invoke('Status');assert.equal(status.status,0,status.stderr);assert.equal(existsSync(called),false);
    const start=invoke('Start');assert.equal(start.status,0,start.stderr);assert.equal(existsSync(called),true);assert.match(start.stdout,/không khớp/);assert.doesNotMatch(start.stdout,/Phiên đã xác minh:/);
  }finally{f.clean();}
});
