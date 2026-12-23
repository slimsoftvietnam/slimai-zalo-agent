import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, openSync, writeFileSync, fsyncSync, closeSync, renameSync, unlinkSync, chmodSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
const format=process.platform==='darwin'?'slimai-macos-keychain-aes256gcm-v1':'slimai-dpapi-v1';
// Only static code is on the command line; secret bytes use private stdin/stdout pipes.
const ps=`$ErrorActionPreference='Stop';try { Add-Type -AssemblyName System.Security; $r=[Console]::In.ReadToEnd()|ConvertFrom-Json; $b=[Convert]::FromBase64String($r.data); $e=[Convert]::FromBase64String($r.entropy); if($r.operation -eq 'protect'){$v=[Security.Cryptography.ProtectedData]::Protect($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)}elseif($r.operation -eq 'unprotect'){$v=[Security.Cryptography.ProtectedData]::Unprotect($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)}else{throw 'operation'}; [Console]::Out.Write([Convert]::ToBase64String($v)); exit 0 }catch { [Console]::Error.Write('DPAPI_OPERATION_FAILED'); exit 1 }`;
function windowsOperation(operation,bytes,purpose){
  if(process.platform!=='win32')throw Error('Kho phiên này cần Windows DPAPI; không tự lưu phiên dạng rõ trên nền tảng khác.');
  const exe=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const payload=JSON.stringify({operation,data:Buffer.from(bytes).toString('base64'),entropy:Buffer.from(purpose).toString('base64')});
  const r=spawnSync(exe,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')],{input:payload,encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:4*1024*1024});
  const output=String(r.stdout||'').trim();
  if(r.error||r.status!==0||!output||!/^[A-Za-z0-9+/]+={0,2}$/.test(output))throw Error('Không mở được kho phiên Windows của người dùng hiện tại. Kiểm tra doctor; không tự đăng nhập lại hoặc ghi đè phiên.');
  return Buffer.from(output,'base64');
}
function macKey(create){
  const helper=process.env.SLIMAI_ZALO_KEYCHAIN_HELPER;
  if(!helper)throw Error('Thiếu helper Keychain. Chạy setup-macos.sh.');
  const r=spawnSync(helper,create?['create']:[],{timeout:60000,maxBuffer:4096});
  if(r.status!==0||r.stdout?.length!==32)throw Error('Không truy cập được macOS Keychain.');
  return r.stdout;
}
function macProtect(bytes,purpose){
  const key=macKey(true),iv=randomBytes(12);
  try{const c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(purpose));
    const encrypted=Buffer.concat([c.update(bytes),c.final()]);
    return Buffer.concat([iv,c.getAuthTag(),encrypted]);
  }finally{key.fill(0);}
}
function macUnprotect(bytes,purpose){
  const key=macKey(false);
  try{if(bytes.length<28)throw Error('Tệp phiên không hợp lệ.');
    const c=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));c.setAAD(Buffer.from(purpose));
    c.setAuthTag(bytes.subarray(12,28));return Buffer.concat([c.update(bytes.subarray(28)),c.final()]);
  }finally{key.fill(0);}
}
export const protectWindows=(bytes,purpose)=>process.platform==='darwin'?macProtect(bytes,purpose):windowsOperation('protect',bytes,purpose);
export const unprotectWindows=(bytes,purpose)=>process.platform==='darwin'?macUnprotect(bytes,purpose):windowsOperation('unprotect',bytes,purpose);
export function createCredentialStore(directory,{protect=protectWindows,unprotect=unprotectWindows,setPermissions=chmodSync}={}){
  const root=resolve(directory);
  const fileFor=ownId=>{if(!/^\d+$/.test(String(ownId)))throw Error('Định danh tài khoản không hợp lệ.');return join(root,`cred_${ownId}.json`);};
  const purposeFor=ownId=>`SlimAI.ZaloAgent.Credentials.v1:${ownId}`;
  const readDocument=file=>{if(lstatSync(file).isSymbolicLink())throw Error('Không sử dụng liên kết cho tệp phiên.');try{return JSON.parse(readFileSync(file,'utf8'));}catch{throw Error('Tệp phiên không đọc được; giữ nguyên để đối chiếu.');}};
  function decode(d,ownId){
    if(d?.format!==format||d.scope!=='CurrentUser'||typeof d.ciphertext!=='string')throw Error('Định dạng kho phiên không hợp lệ.');
    const plain=unprotect(Buffer.from(d.ciphertext,'base64'),purposeFor(ownId));
    try{return JSON.parse(plain.toString('utf8'));}catch{throw Error('Nội dung kho phiên không hợp lệ.');}finally{plain.fill(0);}
  }
  function withLock(ownId,operation){
    const target=fileFor(ownId);mkdirSync(root,{recursive:true});
    if(lstatSync(root).isSymbolicLink())throw Error('Không dùng liên kết cho kho phiên.');
    const lockPath=target+'.lock',reclaimPath=lockPath+'.reclaim';let fd,reclaimFd=null;
    const releaseReclaim=()=>{if(reclaimFd===null)return;try{closeSync(reclaimFd);}finally{reclaimFd=null;unlinkSync(reclaimPath);}};
    try{fd=openSync(lockPath,'wx',0o600);}catch(error){
      if(error.code!=='EEXIST')throw error;
      // Serialize all stale-lock reclaimers; never reclaim this second guard automatically.
      try{reclaimFd=openSync(reclaimPath,'wx',0o600);}catch{const busy=Error('Kho phiên đang xử lý khóa; chờ thao tác hiện có hoặc kiểm tra khóa cũ.');busy.code='VAULT_BUSY';throw busy;}
      try{
        writeFileSync(reclaimFd,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));fsyncSync(reclaimFd);
        if(existsSync(lockPath)){
          if(lstatSync(lockPath).isSymbolicLink())throw Error('Khóa kho phiên cần được kiểm tra.');
          let previous,raw;try{raw=readFileSync(lockPath,'utf8');previous=JSON.parse(raw);}catch{throw Error('Khóa kho phiên chưa xác định chủ sở hữu; cần kiểm tra thủ công.');}
          if(!Number.isSafeInteger(previous.pid)||previous.pid<1||typeof previous.token!=='string')throw Error('Khóa kho phiên chưa hợp lệ; cần kiểm tra thủ công.');
          let dead=false;try{process.kill(previous.pid,0);}catch(e){if(e.code==='ESRCH')dead=true;}
          if(!dead){const busy=Error('Kho phiên đang được sử dụng; chờ thao tác hiện có kết thúc.');busy.code='VAULT_BUSY';throw busy;}
          if(readFileSync(lockPath,'utf8')!==raw)throw Error('Khóa kho phiên vừa thay đổi; không tự gỡ.');
          unlinkSync(lockPath);
        }
        // A normal acquirer can win here: EEXIST is a busy result, never delete its lock.
        fd=openSync(lockPath,'wx',0o600);
      }catch(e){try{releaseReclaim();}catch{}throw e;}
    }
    const token=randomUUID(),context={committed:false};let primary;
    try{writeFileSync(fd,JSON.stringify({pid:process.pid,token,startedAt:new Date().toISOString()}));fsyncSync(fd);releaseReclaim();return operation(context);}
    catch(error){primary=error;throw error;}
    finally{
      let cleanupFailure=false;try{closeSync(fd);}catch{cleanupFailure=true;}
      try{releaseReclaim();}catch{cleanupFailure=true;}
      try{if(existsSync(lockPath)){const current=JSON.parse(readFileSync(lockPath,'utf8'));if(current.token===token)unlinkSync(lockPath);else cleanupFailure=true;}}catch{cleanupFailure=true;}
      if(cleanupFailure&&!primary){if(context.committed)process.emitWarning('Phiên đã lưu nhưng khóa cần được kiểm tra.',{code:'SLIMAI_VAULT_CLEANUP'});else throw Error('Khóa kho phiên cần được kiểm tra.');}
    }
  }
  function writeLocked(ownId,creds,context){
    const target=fileFor(ownId);if(!creds||typeof creds!=='object'||Array.isArray(creds))throw Error('Dữ liệu phiên không hợp lệ.');
    if(existsSync(target)&&lstatSync(target).isSymbolicLink())throw Error('Không ghi phiên qua liên kết.');
    const temporary=target+'.'+randomUUID()+'.tmp';let primary;
    try{
      const plain=Buffer.from(JSON.stringify(creds),'utf8');let ciphertext;try{ciphertext=protect(plain,purposeFor(ownId));}finally{plain.fill(0);}
      const d={format,scope:'CurrentUser',ciphertext:ciphertext.toString('base64')};
      if(JSON.stringify(decode(d,ownId))!==JSON.stringify(creds))throw Error('Kiểm tra kho phiên không khớp; giữ phiên cũ.');
      const fd=openSync(temporary,'wx',0o600);try{writeFileSync(fd,JSON.stringify(d)+'\n');fsyncSync(fd);}finally{closeSync(fd);}
      if(JSON.stringify(decode(readDocument(temporary),ownId))!==JSON.stringify(creds))throw Error('Kiểm tra tệp phiên không khớp; giữ phiên cũ.');
      setPermissions(temporary,0o600);renameSync(temporary,target);context.committed=true;return target;
    }catch(error){primary=error;throw error;}
    finally{try{if(existsSync(temporary))unlinkSync(temporary);}catch{if(!primary)throw Error('Tệp tạm kho phiên cần được kiểm tra.');}}
  }
  const save=(ownId,creds)=>withLock(ownId,context=>writeLocked(ownId,creds,context));
  function load(ownId,{migrate=true}={}){
    const file=fileFor(ownId);if(!existsSync(file))return null;const d=readDocument(file);if(d?.format)return decode(d,ownId);
    if(!d||typeof d!=='object'||Array.isArray(d)||!d.imei||!d.cookie||!d.userAgent)throw Error('Tệp phiên cũ không hợp lệ; không tự ghi đè.');
    if(!migrate)return d;
    return withLock(ownId,context=>{
      // Re-read under the lock: a concurrent login may have installed a newer session.
      if(!existsSync(file))return null;const current=readDocument(file);
      if(current?.format)return decode(current,ownId);
      if(!current?.imei||!current.cookie||!current.userAgent)throw Error('Tệp phiên cũ không hợp lệ; không tự ghi đè.');
      writeLocked(ownId,current,context);return current;
    });
  }
  function inspect(ownId){const file=fileFor(ownId);if(!existsSync(file))return{exists:false,protection:'missing'};const d=readDocument(file);return{exists:true,protection:d?.format===format?'windows-dpapi-current-user':'legacy-plaintext'};}
  function remove(ownId){return withLock(ownId,context=>{const file=fileFor(ownId);if(!existsSync(file))return false;if(lstatSync(file).isSymbolicLink())throw Error('Không xóa tệp phiên qua liên kết.');unlinkSync(file);context.committed=true;return true;});}
  return{save,load,inspect,remove};
}
