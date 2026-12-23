import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startQrServer} from '../assets/cli/src/utils/qr-http-server.js';
import {guidance} from './troubleshoot.mjs';
import {funnel} from './report.mjs';
test('QR display writes local image and emits metadata without raw base64 or data URL',()=>{
 const root=mkdtempSync(join(tmpdir(),'slimai-display-'));const fixture=Buffer.from('synthetic image fixture');
 try{const url=new URL('../assets/cli/src/utils/qr-display.js',import.meta.url).href;const source=`const {displayQR}=await import(${JSON.stringify(url)});displayQR({data:{image:${JSON.stringify(fixture.toString('base64'))}}});`;const r=spawnSync(process.execPath,['--input-type=module','-e',source],{encoding:'utf8',env:{...process.env,SLIMAI_ZALO_HOME:root,ZALO_JSON_MODE:'1'}});assert.equal(r.status,0,r.stderr);const event=JSON.parse(r.stdout.trim());assert.equal(event.event,'qr');assert.equal(r.stdout.includes(fixture.toString('base64')),false);assert.equal(r.stdout.includes('data:image'),false);assert.deepEqual(readFileSync(event.file),fixture);}finally{rmSync(root,{recursive:true,force:true});}
});
test('QR readiness verifies real page/image on selected port and busy port fails without advertising ready',async()=>{
 const root=mkdtempSync(join(tmpdir(),'slimai-qr-'));const file=join(root,'qr.png');writeFileSync(file,Buffer.from([137,80,78,71]));
 const server=startQrServer(file,0);let busy;
 try{const ready=await server.ready;assert.equal(ready.ready,true);assert.equal((await fetch(ready.url.replace('/qr','/qr.png?t=1'))).status,200);const port=Number(new URL(ready.url).port);busy=startQrServer(file,port);const failed=await busy.ready;assert.equal(failed.ready,false);assert.equal(failed.code,'EADDRINUSE');}finally{busy?.close();server.close();rmSync(root,{recursive:true,force:true});}
});
test('123,114 and unknown errors never invent restriction scope, retries or schedule recovery',()=>{
 for(const input of [{code:123,stage:'image'},{code:114},{code:251},{code:999},{kind:'missing_id'}]){const r=guidance(input);assert.equal(r.retryAllowed,false);assert.equal(r.accountRestrictionConfirmed,false);assert.equal(r.scheduleResumed,false);}
 assert.equal(guidance({code:123,stage:'image'}).reason,'unclassified_123');assert.equal(guidance({code:231}).reason,'friend_review');assert.equal(guidance({code:231,exactSourceRefusal:true}).reason,'source_refusal');
});
test('session, invisible QR, unreachable QR and renamed group provide concrete next action',()=>{
 for(const kind of ['not_logged_in','qr_invisible','qr_unreachable','group_renamed']){const r=guidance({kind});assert.notEqual(r.nextAction,'review_evidence');assert.equal(r.readOnly,true);}
});
test('legacy accepted records are not reported as explicit text plus image evidence',()=>{
 const at='2026-01-01T03:00:00Z';const events=[{at,status:'attempted',uid:'100'},{at,status:'accepted',uid:'100',msgId:'11'},{at,status:'attempted',uid:'200'},{at,status:'accepted',uid:'200',textMsgId:'22',imageMsgIds:['33']}];
 const r=funnel({events});assert.equal(r.apiAcceptedComplete,2);assert.equal(r.contactsWithExplicitTextAndImageIds,1);assert.equal(r.acceptedWithoutExplicitTextImageParts,1);
});
