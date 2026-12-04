import { createHash } from 'node:crypto';
const id = value => value == null ? '' : String(value);
export const textHash = value => createHash('sha256').update(value, 'utf8').digest('hex');

// Metadata only: no message body, credentials, headers, keys or media URLs.
export function normalizeOutbound(message, recipients, ownId, source = 'history') {
  ownId = id(ownId);
  if (!ownId || message?.type !== 0 || message.isSelf !== true || !recipients.has(id(message.threadId))) return null;
  const data = message.data;
  if (!data || id(data.uidFrom) !== ownId || !id(data.msgId) || id(data.msgId) === '0') return null;
  const sentAt = Number(data.ts);
  if (!Number.isFinite(sentAt) || sentAt < 1 || !Number.isFinite(new Date(sentAt).getTime())) return null;
  const text = typeof data.content === 'string' ? data.content : null;
  return { key: `outbound:${id(message.threadId)}:${id(data.msgId)}`, kind: 'outbound', source,
    senderId: ownId, threadId: id(message.threadId), msgId: id(data.msgId), cliMsgId: id(data.cliMsgId),
    messageType: id(data.msgType), textHash: text === null ? null : textHash(text),
    textLength: text === null ? null : text.length, sentAt: new Date(sentAt).toISOString(), observedAt: new Date().toISOString() };
}

export function normalizeReceipt(event, kind, recipients, ownId = null) {
  if (!['delivered', 'seen'].includes(kind) || event?.type !== 0 || !recipients.has(id(event.threadId))) return null;
  const data = event.data;
  if (!data || (![data.msgId, data.realMsgId].some(value => id(value) && id(value) !== '0'))) return null;
  if (kind === 'delivered' && (!Array.isArray(data.deliveredUids) || !data.deliveredUids.map(id).includes(id(event.threadId)))) return null;
  return { key: `${kind}:${id(event.threadId)}:${id(data.msgId)}:${id(data.realMsgId)}`, kind,
    ...(ownId == null ? {} : { senderId: id(ownId) }), threadId: id(event.threadId),
    msgId: id(data.msgId), realMsgId: id(data.realMsgId), observedAt: new Date().toISOString() };
}
