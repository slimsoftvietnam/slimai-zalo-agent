import { writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { doctor } from './doctor.mjs';
const number=value=>Number.isSafeInteger(value)&&value>=0&&value<=1e9?value:null;
const oneOf=(value,allowed,fallback='unknown')=>allowed.includes(value)?value:fallback;
const bool=value=>value===true;
export function supportSnapshot(report) {
  const c=report?.checks||{},s=c.schedule||{},l=c.listener||{},n=c.node||{},st=c.storage||{};
  const codes=['setup_runtime','wait_for_operation','review_state','review_account_hold','review_schedule','review_listener','check_listener','review_friend_stage','verify_account_and_schedule','verify_session_and_goal','choose_goal'];
  const generatedAt=new Date();
  return {schemaVersion:1,product:'SlimAI Zalo Agent',skillVersion:/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(report?.skillVersion||'')?report.skillVersion:'unknown',format:'redacted_support_snapshot',generatedAt:generatedAt.toISOString(),expiresAt:new Date(generatedAt.getTime()+7*86400000).toISOString(),retentionDays:7,
    mode:'local_read_only',localChecksPassed:bool(report?.localChecksPassed),remoteVerificationPerformed:false,
    node:{version:/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(n.version||'')?n.version:'unknown',supported:bool(n.supported),sqliteAvailable:bool(n.sqliteAvailable)},
    runtime:{mode:oneOf(c.runtime?.mode,['external_client','managed_runtime','not_installed']),available:bool(c.runtime?.available),bindingConfigured:bool(c.runtime?.bindingConfigured),declaredCredentialProtection:oneOf(c.runtime?.declaredCredentialProtection,['dpapi_current_user','plaintext_legacy']),credentialProtectionVerified:false},
    identity:{configured:bool(c.identity?.configured),remoteVerified:false},
    storage:{databaseExists:bool(st.databaseExists),databaseReadable:bool(st.databaseReadable),journalFiles:number(st.journalFiles),legacyAttemptedRecipients:number(st.legacyAttemptedRecipients),missingImportedRecipients:number(st.missingImportedRecipients),operationCount:number(st.operationCount),uncertainOperations:number(st.uncertainOperations),quotaToday:number(st.quotaToday),orphanedAttempts:number(st.orphanedAttempts)},
    optOuts:{jsonValid:bool(c.optOuts?.jsonValid),jsonCount:number(c.optOuts?.jsonCount),sqliteCount:number(c.optOuts?.sqliteCount),externalConfigured:number(c.optOuts?.externalConfigured),externalVerified:false},
    holds:{account:bool(c.holds?.account),friendStage:bool(c.holds?.friendStage)},locks:{maintenance:bool(c.locks?.maintenance),dispatch:bool(c.locks?.dispatch)},
    listener:{configured:bool(l.configured),required:bool(l.required),status:oneOf(l.status,['not_started','starting','connecting','socket_open','connected','reconnecting','needs_attention','stopped']),protocolReady:bool(l.protocolReady),processAlive:bool(l.processAlive),fresh:bool(l.fresh),healthy:bool(l.healthy)},
    schedule:{configured:bool(s.configured),valid:bool(s.valid),status:oneOf(s.status,['active','paused','completed','inactive']),schedulerVerified:false,
      dailyLimit:number(s.dailyLimit),shiftLimit:number(s.shiftLimit),usedToday:number(s.usedToday),remainingToday:number(s.remainingToday),startedToday:number(s.startedToday),finishedToday:number(s.finishedToday),missedSlotCount:Array.isArray(s.missedSlots)?s.missedSlots.length:0,
      policy:oneOf(s.policy,['private_user_authorized','public_default','custom'])},
    nextStepCode:oneOf(report?.nextStep?.code,codes),issueCount:Array.isArray(report?.issues)?report.issues.length:0,
    supportUrl:'https://slim.vn/link/zalo',redaction:'Allowlist only: no account/contact IDs, message content, phone, email, credential, QR, absolute path, raw error or log files.'};
}
export async function diagnostics({root,planFile,out}={}) {
  const snapshot=supportSnapshot(await doctor({root,planFile}));
  if(out){if(extname(out).toLowerCase()!=='.json')throw Error('Diagnostics output must be a new JSON file');writeFileSync(resolve(out),JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'});}
  return snapshot;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  if(process.argv.includes('--help')){console.log('Usage: diagnostics.mjs [--root <state-root>] [--plan <plan.json>] [--out <new-support.json>] [--json]\nLocal read-only allowlist export. No auth, contact IDs, messages or raw logs; output file must not exist.');process.exit(0);}
  try{const opts={};for(let i=2;i<process.argv.length;i++){if(['--root','--plan','--out'].includes(process.argv[i])){const flag=process.argv[i],argument=process.argv[++i];if(!argument||argument.startsWith('--'))throw Error('Missing diagnostic argument');opts[flag==='--root'?'root':flag==='--plan'?'planFile':'out']=argument;}else if(process.argv[i]!=='--json')throw Error('Unsupported argument');}console.log(JSON.stringify(await diagnostics(opts),null,2));}
  catch{console.error(JSON.stringify({error:'diagnostics_failed',supportUrl:'https://slim.vn/link/zalo'}));process.exitCode=1;}
}
