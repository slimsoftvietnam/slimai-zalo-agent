import { readFileSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { batchDiagnostics, scheduleReport } from './report-analysis.mjs';
export { batchDiagnostics, scheduleReport } from './report-analysis.mjs';

export function readRows(file) {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((line, index) => {
    if (!line.trim()) return null;
    let row;
    try { row = JSON.parse(line); } catch { throw Error(`Invalid JSONL in ${basename(file)} at line ${index + 1}`); }
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error(`Expected an object in ${basename(file)} at line ${index + 1}`);
    return row;
  }).filter(Boolean);
}
export const identifier = value => value == null ? '' : String(value);
export function timestamp(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string' || !value.trim()) return NaN;
  return /^\d{11,16}$/.test(value) ? Number(value) : Date.parse(value);
}
export function vietnamDate(value) {
  const time = timestamp(value);
  return Number.isFinite(time) ? new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(time)) : null;
}
const rowId = row => identifier(row.uid ?? row.id ?? row.recipientId);
const eventTime = row => timestamp(row.at ?? row.observedAt ?? row.receivedAt ?? row.sentAt);
const replyTime = row => timestamp(row.receivedAt ?? row.at ?? row.sentAt);
const cleanText = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '')
  .replaceAll('đ', 'd').replaceAll('Đ', 'D').trim().toLowerCase().replace(/\s+/g, ' ');
export function dateWindow(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw Error('date must be YYYY-MM-DD');
  const start = Date.parse(date + 'T00:00:00+07:00');
  if (!Number.isFinite(start) || vietnamDate(start) !== date) throw Error('Invalid calendar date');
  return { start, end: start + 86400000 };
}

// A conversation event is not proof that a human typed it.
export function classifyReply(row) {
  const type = String(row.type || row.msgType || '').toLowerCase(), text = cleanText(row.text);
  if (type === 'friend_accept' || /^ban vua ket ban voi [^?!:]{1,120}[.]?$/.test(text)
      || /^.+ da chap nhan loi moi ket ban(?: cua ban)?[.!]?$/.test(text)) return 'friendship_notification';
  if (['chat.recommended', 'system', 'system_notification'].includes(type)) return 'system_notification';
  if (text) return 'conversation';
  return type && !['text', 'webchat'].includes(type) ? 'unreadable_media' : 'empty_event';
}
export function validConversion(record, replies = []) {
  const evidence = record?.evidence;
  if (!['interested', 'registered'].includes(record?.stage) || !evidence || typeof evidence !== 'object'
      || evidence.verified !== true || typeof evidence.id !== 'string' || !evidence.id.trim()
      || typeof evidence.source !== 'string' || !Number.isFinite(timestamp(evidence.at))) return false;
  const allowed = record.stage === 'interested'
    ? ['customer_message', 'user_confirmation', 'crm', 'registration_form']
    : ['user_confirmation', 'crm', 'registration_form', 'order_system'];
  if (!allowed.includes(evidence.source)) return false;
  if (evidence.source === 'customer_message') return replies.some(row => identifier(row.threadId) === identifier(record.recipientId)
    && identifier(row.msgId) === evidence.id && classifyReply(row) === 'conversation'
    && Number.isFinite(replyTime(row)) && timestamp(evidence.at) === replyTime(row));
  return true;
}

// Compatible default: date selects an attempted-contact cohort, not event day.
export function funnel({ events = [], receipts = [], replies = [], conversions = [], friendEvents = [],
  date = null, mode = 'cohort', senderId = null, asOf = null, from = null, to = null } = {}) {
  if (!['cohort', 'daily'].includes(mode)) throw Error('mode must be cohort or daily');
  if (mode === 'daily' && !date) throw Error('daily mode requires date');
  const window = date ? dateWindow(date) : null;
  const ceiling = asOf == null ? Infinity : timestamp(asOf);
  const lower = from == null ? -Infinity : timestamp(from), upper = to == null ? Infinity : timestamp(to);
  if (Number.isNaN(ceiling) || Number.isNaN(lower) || Number.isNaN(upper) || lower >= upper) throw Error('Invalid report time range');
  const own = senderId == null ? null : identifier(senderId);
  const rows = events.filter(row => !own || !row.senderId || identifier(row.senderId) === own);
  const temporal = time => !Number.isFinite(time) ? !window && lower === -Infinity && upper === Infinity
    : time <= ceiling && time >= lower && time < upper;
  const inDay = time => Number.isFinite(time) && time >= window.start && time < window.end && time <= ceiling;
  const firstAttempt = new Map();
  for (const row of rows) {
    const id = rowId(row), time = eventTime(row);
    if (!id || row.status !== 'attempted' || (Number.isFinite(time) && time > ceiling)) continue;
    if (!firstAttempt.has(id) || (Number.isFinite(time) && (!Number.isFinite(firstAttempt.get(id)) || time < firstAttempt.get(id)))) firstAttempt.set(id, time);
  }
  const cohort = mode === 'cohort' ? new Set(rows.filter(row => row.status === 'attempted'
    && (window ? inDay(eventTime(row)) : temporal(eventTime(row)))).map(rowId).filter(Boolean)) : null;
  const permitted = (id, time) => firstAttempt.has(id) && (!window || Number.isFinite(firstAttempt.get(id))) && (!cohort || cohort.has(id))
    && (!Number.isFinite(time) || !Number.isFinite(firstAttempt.get(id)) || time >= firstAttempt.get(id) - 2000);
  const activity = time => mode === 'daily' ? inDay(time) && temporal(time) : temporal(time);
  const attempt = new Set(), full = new Set(), blocked = new Set(), uncertain = new Set(), terminal = new Set(), ids = new Map();
  const addId = (id, msgId, time) => {
    if (!id || !msgId || String(msgId) === '0') return;
    if (!ids.has(id)) ids.set(id, new Map()); ids.get(id).set(String(msgId), time);
  };
  for (const row of rows) {
    const id = rowId(row), time = eventTime(row);
    if (!id || !permitted(id, time) || (Number.isFinite(time) && time > ceiling)) continue;
    if (row.status === 'accepted') {
      addId(id, row.textMsgId || row.msgId, time);
      for (const msgId of row.imageMsgIds || []) addId(id, msgId, time);
    }
    if (row.status === 'text_response') addId(id, row.message?.msgId, time);
    if (row.status === 'text_accepted') addId(id, row.msgId, time);
    if (row.status === 'image_response') for (const item of row.attachment || []) addId(id, item.msgId, time);
    if (row.status === 'image_accepted') for (const msgId of row.msgIds || []) addId(id, msgId, time);
    if (!activity(time)) continue;
    if (row.status === 'attempted') attempt.add(id);
    if (row.status === 'accepted') { full.add(id); terminal.add(id); }
    if (row.status === 'recipient_blocked') { blocked.add(id); terminal.add(id); }
    if (['unverified', 'text_only', 'needs_review'].includes(row.status)) { uncertain.add(id); terminal.add(id); }
  }
  const explicitTextImage = new Set();
  for (const row of rows) {
    const id = rowId(row), time = eventTime(row);
    if (!id || !permitted(id,time) || !activity(time) || row.status !== 'accepted') continue;
    const textId = row.textMsgId || row.msgId;
    const imageIds = row.imageMsgIds || (row.imageMsgId ? [row.imageMsgId] : []);
    if (textId && String(textId) !== '0' && Array.isArray(imageIds) && imageIds.length && imageIds.every(x=>x && String(x)!=='0')) explicitTextImage.add(id);
  }
  const delivered = new Set(), seen = new Set();
  for (const row of receipts) {
    const id = identifier(row.threadId), time = eventTime(row);
    if ((own && row.senderId && identifier(row.senderId) !== own) || !permitted(id, time) || !activity(time) || !ids.has(id)) continue;
    const matches = [row.msgId, row.realMsgId].some(value => {
      const key = identifier(value); if (!key || !ids.get(id).has(key)) return false;
      const sent = ids.get(id).get(key); return !Number.isFinite(time) || !Number.isFinite(sent) || time >= sent - 2000;
    });
    if (matches && row.kind === 'delivered') delivered.add(id);
    if (matches && row.kind === 'seen') seen.add(id);
  }
  const replied = new Set(), friendship = new Set(), system = new Set(), unreadable = new Set();
  const replyMessages = new Set(), friendshipMessages = new Set();
  for (const row of replies) {
    const id = identifier(row.threadId), time = replyTime(row);
    if ((own && row.senderId && identifier(row.senderId) !== own) || !permitted(id, time) || !activity(time)) continue;
    const kind = classifyReply(row), key = row.key || `${id}:${row.msgId || JSON.stringify([time, row.type, row.text])}`;
    if (kind === 'conversation') { replied.add(id); replyMessages.add(key); }
    if (kind === 'friendship_notification') { friendship.add(id); friendshipMessages.add(key); }
    if (kind === 'system_notification') system.add(id);
    if (kind === 'unreadable_media' || kind === 'empty_event') unreadable.add(id);
  }
  const interested = new Set(), registered = new Set(); let rejectedConversions = 0;
  for (const row of conversions) {
    const id = identifier(row.recipientId), time = timestamp(row.evidence?.at);
    if (!validConversion(row, replies)) { rejectedConversions++; continue; }
    if (!permitted(id, time) || !activity(time)) continue;
    (row.stage === 'interested' ? interested : registered).add(id);
  }
  const invitations = new Set(), pendingAtSend = new Set(), friendsAtSend = new Set();
  for (const row of friendEvents) {
    const id = rowId(row), time = eventTime(row);
    if ((own && row.senderId && identifier(row.senderId) !== own) || !permitted(id, time) || !activity(time)) continue;
    if (row.status === 'attempted') invitations.add(id);
    if (row.status === 'verified') (row.nowFriends === true ? friendsAtSend : pendingAtSend).add(id);
  }
  return {
    date, mode, scope: mode === 'cohort' ? { cohortAttemptDate: date, activityThrough: asOf, from, to }
      : { eventDate: date, timeZone: 'Asia/Ho_Chi_Minh', activityThrough: asOf },
    attempted: attempt.size, apiAcceptedComplete: full.size,
    contactsWithExplicitTextAndImageIds: explicitTextImage.size,
    acceptedWithoutExplicitTextImageParts: [...full].filter(id=>!explicitTextImage.has(id)).length, blocked: blocked.size, uncertain: uncertain.size,
    contactsWithAttemptButNoTerminalInWindow: [...attempt].filter(id => !terminal.has(id)).length,
    contactsWithMatchedDeliveryEvidence: delivered.size, contactsWithMatchedSeenEvidence: seen.size,
    contactsWithReply: replied.size, conversationMessageEvents: replyMessages.size,
    contactsWithFriendshipNotification: friendship.size, friendshipNotificationEvents: friendshipMessages.size,
    contactsWithOtherSystemNotification: system.size, contactsWithUnreadableContent: unreadable.size,
    interestedWithEvidence: interested.size, registeredWithEvidence: registered.size, rejectedConversionRecords: rejectedConversions,
    friendInvitationsAttempted: invitations.size, friendInvitationsPendingAtSend: pendingAtSend.size,
    alreadyFriendsObservedAtSend: friendsAtSend.size,
    note: 'apiAcceptedComplete counts accepted status records, including legacy records lacking part evidence; use contactsWithExplicitTextAndImageIds for explicit paired text/image IDs. API acceptance is not delivery/read/conversion. Receipt counts require exact contact+message ID and can concern only one part. Reply events may be automated. PendingAtSend is historical, not current friendship status. Missing evidence is unknown.',
    conversionEvidencePolicy: 'Structured verified provenance is required; this report does not independently query the registration or CRM system.'
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (['--help', '-h'].includes(process.argv[2])) {
    console.log(`SlimAI evidence report
Usage: scripts/run.ps1 report <query.json>
Example query (UTF-8 JSON):
{
  "eventFiles": ["C:/Data/dispatch.jsonl"],
  "receiptFile": "C:/Data/zalo-replies/outbound-evidence.jsonl",
  "replyFile": "C:/Data/zalo-replies/messages.jsonl",
  "friendFile": "C:/Data/friend-requests.jsonl",
  "date": "2026-12-01",
  "mode": "daily"
}
daily selects Vietnam event date; cohort (compatible default) selects the
contacts attempted on date and includes later activity through optional asOf.
No API, login, send or scheduler mutation. PendingAtSend is not current friendship.
Conversions need structured verified evidence {id,source,at,verified:true};
customer_message interest must match a captured message ID, contact and timestamp.
Report counts do not independently verify CRM/form records or prove delivery.`);
  } else {
  try {
    let query;
    const queryText = readFileSync(resolve(process.argv[2]), 'utf8').replace(/^\uFEFF/, '');
    try { query = JSON.parse(queryText); } catch { throw Error('Invalid report query JSON'); }
    const events = (query.eventFiles || []).flatMap(readRows);
    const result = funnel({ ...query, events, receipts: query.receiptFile ? readRows(query.receiptFile) : [],
      replies: query.replyFile ? readRows(query.replyFile) : [], conversions: query.conversionFile ? readRows(query.conversionFile) : [],
      friendEvents: query.friendFile ? readRows(query.friendFile) : [] });
    if (query.schedule) result.schedule = scheduleReport({ ...query.schedule, events, date: query.schedule.date || query.date });
    if (query.diagnostics === true) result.diagnostics = batchDiagnostics(events);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
