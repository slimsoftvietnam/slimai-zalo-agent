import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const VIETNAM = 'Asia/Ho_Chi_Minh';
const supportUrl = 'https://slim.vn/link/zalo';
const dateAt = time => new Intl.DateTimeFormat('en-CA', { timeZone: VIETNAM, year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(time));
const hasPid = pid => Number.isSafeInteger(pid) && pid > 0;
const defaultProbe = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
function load(file, errors, label, fallback = null) {
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
  catch (error) { if(error.code !== 'ENOENT') errors.push(label + '_invalid'); return fallback; }
}
function rows(file, errors) {
  if(!existsSync(file))return [];
  try{return readFileSync(file,'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse);}
  catch{errors.push('journal_invalid');return [];}
}
export function resolveDoctorRoot(inputRoot, env = process.env) {
  const defaultRoot = join(env.LOCALAPPDATA || env.USERPROFILE || homedir(), 'SlimAI', 'ZaloAgent');
  const configuredRoot = inputRoot || env.SLIMAI_ZALO_DATA;
  if(configuredRoot)return {root:resolve(configuredRoot), defaultRoot};
  const errors=[];
  const binding=load(join(defaultRoot,'client-binding.json'),errors,'binding');
  return {root:resolve(binding?.stateRoot || defaultRoot), defaultRoot};
}
export function inspectSchedule(config, entries, now, used = 0) {
  if(!config)return {configured:false, schedulerVerified:false, nextEligibleSlot:null, missedSlots:[]};
  const hours=config.hours;
  const valid=Array.isArray(hours)&&hours.length>0&&hours.every(h=>Number.isInteger(h)&&h>=0&&h<=23)&&new Set(hours).size===hours.length
    &&Number.isSafeInteger(config.dailyLimit)&&config.dailyLimit>0&&Number.isSafeInteger(config.shiftLimit)&&config.shiftLimit>0&&config.shiftLimit<=config.dailyLimit
    &&Number.isFinite(Number(config.startWindowMinutes))&&Number(config.startWindowMinutes)>0
    &&(!config.timezone||['Asia/Saigon',VIETNAM].includes(config.timezone));
  if(!valid)return {configured:true,valid:false,status:config.status==='active'?'active':'inactive',schedulerVerified:false,nextEligibleSlot:null,missedSlots:[]};
  const date=dateAt(now), sorted=[...hours].sort((a,b)=>a-b), started=new Set(entries.filter(r=>r.status==='batch_started'&&typeof r.slot==='string').map(r=>r.slot));
  const finished=new Set(entries.filter(r=>['finished','completed'].includes(r.status)&&typeof r.slot==='string').map(r=>r.slot));
  const grantTime=Date.parse(config.speedAuthorization?.authorizedAt || config.authorizedAt || config.startDate || '');
  const slotFor=(d,h)=>`${d}T${String(h).padStart(2,'0')}:00:00+07:00`;
  const today=sorted.map(h=>slotFor(date,h));
  const missedSlots=today.filter(slot=>Date.parse(slot)+Number(config.startWindowMinutes)*60000<=now&&!started.has(slot)&&(!Number.isFinite(grantTime)||Date.parse(slot)>=grantTime));
  let nextEligibleSlot=null;
  if(config.status==='active'){
    for(let dayOffset=0;dayOffset<8&&!nextEligibleSlot;dayOffset++){
      const candidateDate=dateAt(Date.parse(`${date}T12:00:00+07:00`)+dayOffset*86400000);
      if(config.startDate&&candidateDate<config.startDate)continue;
      if(dayOffset===0&&used>=config.dailyLimit)continue;
      for(const hour of sorted){const slot=slotFor(candidateDate,hour);if(!started.has(slot)&&now<Date.parse(slot)+Number(config.startWindowMinutes)*60000){nextEligibleSlot=slot;break;}}
    }
  }
  return {configured:true,valid:true,status:config.status==='active'?'active':config.status==='completed'?'completed':'paused',schedulerVerified:false,
    timezone:VIETNAM,hours:sorted,dailyLimit:config.dailyLimit,shiftLimit:config.shiftLimit,usedToday:used,remainingToday:Math.max(0,config.dailyLimit-used),
    policy:config.dailyLimit===40&&config.speedAuthorization?'private_user_authorized':config.dailyLimit===20?'public_default':'custom',
    startedToday:today.filter(s=>started.has(s)).length,finishedToday:today.filter(s=>finished.has(s)).length,missedSlots,nextEligibleSlot};
}
export async function doctor({root:inputRoot,now=Date.now(),env=process.env,processProbe=defaultProbe,nodeVersion=process.versions.node,planFile=null}={}) {
  if(!Number.isFinite(now))throw Error('Invalid diagnostic time');
  const {root,defaultRoot}=resolveDoctorRoot(inputRoot,env),errors=[];
  const rootBinding=load(join(root,'client-binding.json'),errors,'binding');
  const defaultBinding=root===resolve(defaultRoot)?rootBinding:load(join(defaultRoot,'client-binding.json'),errors,'binding');
  const binding=rootBinding || (defaultBinding?.stateRoot && resolve(defaultBinding.stateRoot)===root?defaultBinding:null);
  const installation=load(join(root,'installation.json'),errors,'installation');
  const config=load(join(root,'campaign-two-shifts.json'),errors,'schedule');
  const plan=planFile?load(resolve(planFile),errors,'plan'):load(join(root,'campaign-2026-11-18.json'),errors,'plan');
  let skillVersion='unknown';
  try{skillVersion=/^\s+version:\s*"([0-9]+\.[0-9]+\.[0-9]+)"/m.exec(readFileSync(new URL('../SKILL.md',import.meta.url),'utf8'))?.[1]||skillVersion;}catch{}
  if(skillVersion==='unknown'&&/^\d+\.\d+\.\d+$/.test(config?.engineVersion||installation?.version||''))skillVersion=config?.engineVersion||installation.version;
  const senderId=typeof plan?.senderId==='string'?plan.senderId:typeof binding?.senderId==='string'?binding.senderId:null;
  const client=env.SLIMAI_ZALO_CLIENT || binding?.clientModule;
  const declaredProtection=binding?.credentialProtection || installation?.credentialProtection;
  const runtime={mode:client?'external_client':installation?'managed_runtime':'not_installed',available:Boolean(client?isAbsolute(client)&&existsSync(client):installation?.runtime&&existsSync(join(installation.runtime,'src/index.js'))),
    selectedNodeExists:installation?.node?existsSync(installation.node):Boolean(client),bindingConfigured:Boolean(binding||env.SLIMAI_ZALO_CLIENT),selectedNodeVersionVerified:false,
    declaredCredentialProtection:['dpapi_current_user','plaintext_legacy'].includes(declaredProtection)?declaredProtection:'unknown',credentialProtectionVerified:false};
  let sqliteAvailable=false,sqlite=null;
  try{sqlite=await import('node:sqlite');sqliteAvailable=true;}catch{}
  const node={version:nodeVersion,major:Number(String(nodeVersion).split('.')[0]),supported:Number(String(nodeVersion).split('.')[0])>=24,sqliteAvailable};
  const identity={configured:Boolean(senderId),senderId,source:plan?.senderId?'plan':binding?.senderId?'client_binding':'none',remoteVerified:false};
  const entries=[];let names=[];
  if(existsSync(root)){try{names=readdirSync(root);}catch{errors.push('state_root_unreadable');}}
  for(const name of names){if(name==='dispatch.jsonl'||/^(campaign|complete|diagnostic|test).*\.jsonl$/.test(name))entries.push(...rows(join(root,name),errors));}
  const attempted=new Set(),attemptedToday=new Set(),roster=Array.isArray(plan?.roster)?new Set(plan.roster.map(r=>r.uid)):null;
  for(const r of entries){const id=r.uid||r.id;if(r.status!=='attempted'||typeof id!=='string'||(r.senderId&&senderId&&r.senderId!==senderId)||(roster&&!roster.has(id)))continue;attempted.add(id);if(r.at&&Number.isFinite(Date.parse(r.at))&&dateAt(r.at)===dateAt(now))attemptedToday.add(id);}
  const scheduled=rows(join(root,'campaign-two-shifts-results.jsonl'),errors),terminal=new Set(scheduled.filter(r=>['accepted','recipient_blocked','unverified','text_only'].includes(r.status)).map(r=>r.uid));
  const orphanedAttempts=scheduled.filter(r=>r.status==='attempted'&&!terminal.has(r.uid)).length;
  const databaseFile=join(root,'state.sqlite');
  const storage={databaseExists:existsSync(databaseFile),databaseReadable:false,journalFiles:names.filter(n=>n==='dispatch.jsonl'||/^(campaign|complete|diagnostic|test).*\.jsonl$/.test(n)).length,
    legacyAttemptedRecipients:attempted.size,missingImportedRecipients:0,operationCount:null,uncertainOperations:null,quotaToday:null,orphanedAttempts};
  let sqlOptOuts=0,sqlHold=false;
  if(storage.databaseExists&&sqliteAvailable){let db;try{
    db=new sqlite.DatabaseSync(databaseFile,{readOnly:true});
    const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name));
    if(!['operations','quotas','opt_outs','holds'].every(t=>tables.has(t)))throw Error('schema');
    const where=senderId?' WHERE sender_id=?':'',params=senderId?[senderId]:[];
    storage.operationCount=Number(db.prepare('SELECT COUNT(*) n FROM operations'+where).get(...params).n);
    storage.uncertainOperations=Number(db.prepare('SELECT COUNT(*) n FROM operations WHERE status IN (\'attempted\',\'uncertain\')'+(senderId?' AND sender_id=?':'')).get(...params).n);
    const imported=new Set(db.prepare("SELECT DISTINCT recipient_id FROM operations WHERE kind='message'"+(senderId?' AND sender_id=?':'')).all(...params).map(r=>r.recipient_id));
    storage.missingImportedRecipients=[...attempted].filter(id=>!imported.has(id)).length;
    storage.quotaToday=Number(db.prepare("SELECT COUNT(*) n FROM quotas WHERE kind='message' AND day=?"+(senderId?' AND sender_id=?':'')).get(dateAt(now),...params).n);
    sqlOptOuts=Number(db.prepare('SELECT COUNT(*) n FROM opt_outs'+where).get(...params).n);
    sqlHold=Boolean(db.prepare('SELECT 1 FROM holds WHERE active=1'+(senderId?' AND sender_id=?':'')+' LIMIT 1').get(...params));
    storage.databaseReadable=true;
  }catch{errors.push('state_database_unreadable');}finally{db?.close();}}
  else storage.missingImportedRecipients=attempted.size;
  const optOutIds=load(join(root,'opt-outs.json'),errors,'opt_outs',[]);
  const validOptOuts=Array.isArray(optOutIds)&&optOutIds.every(v=>typeof v==='string');
  if(!validOptOuts)errors.push('opt_outs_invalid');
  const optOuts={jsonValid:validOptOuts,jsonCount:validOptOuts?optOutIds.length:0,sqliteCount:sqlOptOuts,externalConfigured:Array.isArray(config?.externalOptOutPaths)?config.externalOptOutPaths.length:0,externalVerified:false};
  const accountHold=load(join(root,'account-hold.json'),errors,'account_hold');
  const friendState=load(join(root,'friend-state.json'),errors,'friend_state');
  const holds={account:Boolean(sqlHold||accountHold?.active),friendStage:friendState?.status==='needs_review'};
  const locks={maintenance:existsSync(join(root,'maintenance.lock')),dispatch:existsSync(join(root,'dispatch.lock'))||existsSync(join(root,'campaign-2026-11-18.lock'))};
  const health=load(join(root,'zalo-replies/health.json'),errors,'listener_health');
  const pidAlive=hasPid(health?.pid)?Boolean(processProbe(health.pid)):false;
  const beat=Date.parse(health?.heartbeatAt || health?.updatedAt || ''),age=Number.isFinite(beat)?now-beat:null;
  const listener={configured:Boolean(health),required:Boolean(config||health),status:health?.status||'not_started',protocolReady:health?.ready===true,
    processAlive:pidAlive,heartbeatAgeSeconds:age===null?null:Math.floor(age/1000),fresh:age!==null&&age>=-5000&&age<90000};
  listener.healthy=listener.status==='connected'&&listener.protocolReady&&listener.processAlive&&listener.fresh;
  const schedule=inspectSchedule(config,scheduled,now,Math.max(attemptedToday.size,storage.quotaToday||0));
  let nextStep={code:'choose_goal',message:'Trong Codex, gõ $slimai-zalo-agent và nêu người/nhóm nhận, nội dung, ảnh và phạm vi đã được phép.'};
  if(errors.includes('state_root_unreadable'))nextStep={code:'review_state',message:'Không đọc được thư mục trạng thái đã chọn. Kiểm tra đường dẫn và quyền truy cập; không cài đè hoặc tạo kho mới để gửi lại.'};
  else if(!node.supported||!sqliteAvailable||!runtime.available)nextStep={code:'setup_runtime',message:'Chạy SlimAI - Bat dau để tự chuẩn bị runtime còn thiếu.'};
  else if(locks.maintenance||locks.dispatch)nextStep={code:'wait_for_operation',message:'Có bảo trì hoặc đợt gửi đang chạy. Chờ kết thúc; không tự gỡ khóa.'};
  else if(errors.length||orphanedAttempts||storage.missingImportedRecipients)nextStep={code:'review_state',message:'Cần đối chiếu trạng thái/nhật ký trước khi gửi. Không tạo kho trống hoặc gửi lại lượt chưa rõ.'};
  else if(holds.account)nextStep={code:'review_account_hold',message:'Tài khoản đang có hold. Xem lỗi thực và chỉ phục hồi khi đã được phép.'};
  else if(schedule.configured&&!schedule.valid)nextStep={code:'review_schedule',message:'Cấu hình lịch không hợp lệ. Đối chiếu giờ Việt Nam và phạm vi đã được phép.'};
  else if(listener.required&&!listener.healthy)nextStep={code:listener.status==='needs_attention'?'review_listener':'check_listener',message:'Bộ nhận chưa sẵn sàng. Kiểm tra đúng tiến trình/phiên; không mở listener thứ hai.'};
  else if(holds.friendStage)nextStep={code:'review_friend_stage',message:'Bước kết bạn cần rà soát riêng; không tự mở lại hoặc thử lại lời mời.'};
  else if(schedule.configured&&schedule.status==='active')nextStep={code:'verify_account_and_schedule',message:'Xác minh tài khoản bằng CLI status và lịch thực tế trong ứng dụng. Doctor chỉ đọc cấu hình cục bộ; chưa xác minh từ xa.'};
  else if(!identity.configured)nextStep={code:'verify_session_and_goal',message:'Dùng SlimAI - Bat dau để kiểm tra phiên đã có, rồi chọn mục tiêu/người nhận; chỉ quét QR khi phiên thật sự không hợp lệ.'};
  const issues=[...new Set(errors)];
  const localChecksPassed=node.supported&&sqliteAvailable&&runtime.available&&!locks.maintenance&&!locks.dispatch&&!issues.length&&!orphanedAttempts&&!storage.missingImportedRecipients&&!holds.account&&(!listener.required||listener.healthy)&&(!schedule.configured||schedule.valid);
  return {schemaVersion:1,product:'SlimAI Zalo Agent',skillVersion,mode:'local_read_only',generatedAt:new Date(now).toISOString(),root,remoteVerificationPerformed:false,
    localChecksPassed,readyForDispatch:false,checks:{node,runtime,identity,storage,optOuts,holds,locks,listener,schedule},issues,nextStep,supportUrl,
    note:'Local checks do not authorize sending or prove session validity, scheduler activation, recipient delivery or an account-safe message limit.'};
}
export function doctorArguments(args) {
  const value={};for(let i=0;i<args.length;i++){if(['--root','--plan'].includes(args[i])){const flag=args[i],argument=args[++i];if(!argument||argument.startsWith('--'))throw Error('Missing diagnostic argument');value[flag==='--root'?'root':'planFile']=argument;}else if(args[i]!=='--json')throw Error('Use doctor --root <state directory> --plan <optional plan.json> --json');}
  return value;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(await doctor(doctorArguments(process.argv.slice(2))),null,2));}catch{console.error(JSON.stringify({product:'SlimAI Zalo Agent',error:'doctor_failed',supportUrl}));process.exitCode=1;}
}
