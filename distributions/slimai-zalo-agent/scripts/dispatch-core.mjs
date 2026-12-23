import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { bounded } from './journal.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
export function snapshotImage(path,root){
  if(!path)return null;
  const bytes=readFileSync(path),hash=sha(bytes),dir=join(root,'attachments');mkdirSync(dir,{recursive:true});
  const file=join(dir,hash+extname(path).toLowerCase());
  try{writeFileSync(file,bytes,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
  if(sha(readFileSync(file))!==hash)throw Error('Attachment snapshot integrity mismatch');
  return {file,hash};
}
export async function sendOperation(api,op,{store,record=()=>{},guard=()=>{},timeoutMs=45000}={}){
  const contentHash=sha(JSON.stringify([op.text,op.image?.hash||'']));
  const claim=store.claim({senderId:op.senderId,recipientId:op.recipientId,threadType:op.type??0,logicalId:op.logicalId,partId:op.partId||'message',kind:'message',contentHash,quotaLimit:op.quotaLimit??20,...(op.date?{date:op.date}:{})});
  if(claim.status!=='claimed'){const e=Error('Dispatch blocked: '+claim.status);e.localState=claim.status;throw e;}
  let textResult;
  const check=()=>{store.assertAllowed(op.senderId,op.recipientId,op.type??0);guard();};
  try{
    check();record({status:'attempted',operationId:claim.operationId});
    const text=await bounded(api.sendMessage(op.text,op.recipientId,op.type??0),timeoutMs);
    if(!text?.message?.msgId){const e=Error('Text delivery is unverified: missing msgId');e.deliveryUnverified=true;throw e;}
    textResult=text.message;store.event(claim.operationId,{status:'text_accepted',msgId:String(textResult.msgId)});record({status:'text_accepted',msgId:String(textResult.msgId)});
    let attachment=[];
    if(op.image){
      check();if(sha(readFileSync(op.image.file))!==op.image.hash)throw Error('Attachment snapshot changed; stop before upload');
      const image=await bounded(api.sendMessage({msg:'',attachments:[op.image.file]},op.recipientId,op.type??0),timeoutMs);
      if(!image?.attachment?.length||image.attachment.some(r=>!r?.msgId)){const e=Error('Image delivery is unverified: missing msgId');e.deliveryUnverified=true;throw e;}
      attachment=image.attachment;store.event(claim.operationId,{status:'image_accepted',msgIds:attachment.map(r=>String(r.msgId))});record({status:'image_accepted',msgIds:attachment.map(r=>String(r.msgId))});
    }
    store.finish(claim.operationId,{status:'accepted',msgId:String(textResult.msgId),imageMsgIds:attachment.map(r=>String(r.msgId))});record({status:'accepted',msgId:String(textResult.msgId)});
    return {message:textResult,attachment,operationId:claim.operationId};
  }catch(error){
    if(Number(error.code)===120)store.setHold(op.senderId,true,'API code120 requires account review');
    store.finish(claim.operationId,{status:[122,127].includes(Number(error.code))?'refused':'uncertain',reason:String(error.message),code:error.code??null,textMsgId:textResult?.msgId??null});
    record({status:'needs_review',code:error.code??null,reason:String(error.message).replace(/\+?\d{8,}/g,'[ẩn]')});
    if(textResult)error.textResult=textResult;throw error;
  }
}
