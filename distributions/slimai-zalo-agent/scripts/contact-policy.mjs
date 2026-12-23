import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const readJson = (file, fallback) => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) : fallback;
export function clearOptOut(text) {
  if (typeof text !== 'string') return false;
  const value = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
  return /\b(dung gui|dung nhan|ngung gui|ngung nhan|xoa toi khoi danh sach|bo toi khoi danh sach|khong muon nhan|khong nhan (tin|thong tin)|khong gui (nua|them)|khong co nhu cau|khong quan tam|huy dang ky|unsubscribe|stop)\b/.test(value);
}
export function isClearIncomingOptOut(reply) {
  if (!reply || ['chat.recommended', 'friend_accept'].includes(reply.type) || /^Bạn vừa kết bạn với\b/i.test(reply.text || '')) return false;
  if (reply.contentMeta?.kind === 'non_text' && (reply.contentMeta.textSource !== 'caption' || reply.contentMeta.messageType === 'chat.ecard')) return false;
  return clearOptOut(reply.text);
}
export function refreshRecipientScope(current, threadId, load, expectedSenderId = current?.senderId) {
  if (threadId != null && current?.contacted?.has(String(threadId))) return current;
  const fresh = load();
  if (!fresh || !(fresh.contacted instanceof Set) || typeof fresh.senderId !== 'string' || fresh.senderId !== expectedSenderId) throw Error('Recipient scope sender changed; review required.');
  return fresh;
}
function persistOptOut(store, senderId, recipientId, reason) {
  if (typeof recipientId !== 'string' || !/^\d+$/.test(recipientId)) throw Error('Invalid opt-out recipient');
  // Preserve the first durable observation instead of rewriting it on every guard.
  if (!store.hasOptOut(senderId, recipientId)) store.setOptOut(senderId, recipientId, reason);
}
export function ingestIncomingOptOut(reply, { store, senderId }) {
  if (!reply || (reply.senderId && reply.senderId !== senderId) || !isClearIncomingOptOut(reply)) return false;
  persistOptOut(store, senderId, reply.threadId, 'Clear incoming request to stop contact');
  return true;
}
export function readOptOutIds({ root, senderId, additionalIds = [] }) {
  const legacy = readJson(join(root, 'opt-outs.json'), []);
  if (!Array.isArray(legacy) || !Array.isArray(additionalIds) || [...legacy, ...additionalIds].some(id => typeof id !== 'string' || !/^\d+$/.test(id))) throw Error('Opt-out sources must contain string recipient IDs');
  const ids = new Set([...legacy, ...additionalIds]);
  const queue = join(root, 'zalo-replies', 'messages.jsonl');
  if (existsSync(queue)) for (const line of readFileSync(queue, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const reply = JSON.parse(line);
    if ((!reply.senderId || reply.senderId === senderId) && isClearIncomingOptOut(reply)) {
      if (typeof reply.threadId !== 'string' || !/^\d+$/.test(reply.threadId)) throw Error('Invalid queued opt-out recipient');
      ids.add(reply.threadId);
    }
  }
  return [...ids];
}
export function applyOptOutSources({ root, store, senderId, additionalIds = [] }) {
  for (const id of readOptOutIds({ root, senderId, additionalIds })) persistOptOut(store, senderId, id, 'Existing opt-out source preserved');
}
export function incomingContent(data) {
  const content = data?.content;
  if (typeof content === 'string') return { text: content.slice(0, 10000) };
  const source = content && typeof content === 'object' && !Array.isArray(content) ? content : {};
  const fields = {};
  for (const key of ['title', 'caption', 'description', 'fileName', 'filename', 'mimeType']) if (typeof source[key] === 'string' && source[key]) fields[key] = source[key].slice(0, key === 'description' ? 1000 : 300);
  const text = fields.caption || fields.title || fields.description || '';
  const textSource = fields.caption ? 'caption' : fields.title ? 'title' : fields.description ? 'description' : null;
  return { text, contentMeta: { kind: 'non_text', messageType: String(data?.msgType || 'attachment').slice(0, 80), unreadable: !text, textSource, ...fields } };
}
