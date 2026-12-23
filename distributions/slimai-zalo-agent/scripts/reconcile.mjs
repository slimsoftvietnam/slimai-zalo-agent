import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { identifier, readRows, timestamp } from './report.mjs';

export const textHash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const recipient = row => identifier(row.uid ?? row.id ?? row.recipientId);
const rowTime = row => timestamp(row.at ?? row.observedAt);
const terminalStatuses = new Set(['accepted', 'recipient_blocked', 'unverified', 'text_only', 'needs_review']);
const senderMatches = (row, senderId, legacySenderId) => row.senderId
  ? identifier(row.senderId) === senderId : legacySenderId === senderId;

function messageAttempts(events, senderId, allowed) {
  const rows = events.map((row, index) => ({ ...row, _index: index }))
    .filter(row => (!row.senderId || identifier(row.senderId) === senderId) && row.kind !== 'friend_request'
      && row.stage !== 'friend_request').sort((a, b) => rowTime(a) - rowTime(b) || a._index - b._index);
  const attempts = [];
  for (const row of rows) {
    const id = recipient(row), at = rowTime(row);
    if (row.status !== 'attempted' || !id || !Number.isFinite(at) || (allowed && !allowed.has(id))) continue;
    if (row.type != null && row.type !== 0) continue;
    const previous = attempts.at(-1);
    if (previous && previous.recipientId === id && previous.logicalId === (row.logicalId || null) && (previous.at === row.at ||
        (row.key && row.key === previous.key && row.operationId && !previous.operationId && at - previous.time <= 1000))) {
      previous.operationId ||= row.operationId;
      continue;
    }
    attempts.push({ recipientId: id, at: row.at, time: at, key: row.key, operationId: row.operationId,
      logicalId: row.logicalId || null, partId: row.partId || 'message', cliMsgId: row.cliMsgId ? identifier(row.cliMsgId) : null });
  }
  for (const attempt of attempts) {
    const next = attempts.find(row => row.recipientId === attempt.recipientId && row.time > attempt.time);
    const own = rows.filter(row => recipient(row) === attempt.recipientId && rowTime(row) >= attempt.time
      && (!next || rowTime(row) < next.time)
      && (!row.operationId || !attempt.operationId || row.operationId === attempt.operationId)
      && (!row.logicalId || !attempt.logicalId || row.logicalId === attempt.logicalId));
    attempt.terminal = own.filter(row => terminalStatuses.has(row.status)).at(-1) || null;
    const acceptedText = own.find(row => row.status === 'text_accepted' && row.msgId)
      || own.find(row => row.status === 'text_response' && row.message?.msgId);
    attempt.textMsgId = identifier(acceptedText?.msgId || acceptedText?.message?.msgId || attempt.terminal?.textMsgId);
  }
  return attempts;
}

/**
 * Pure, read-only text reconciliation. It neither changes API transport status nor
 * clears a hold. Legacy evidence without sender identity requires an explicit
 * trusted evidenceSenderId; otherwise it remains unusable for a positive match.
 */
export function reconcileAttempts({ events = [], evidence = [], senderId, expectedText, recipientIds = null,
  windowBeforeMs = 2000, windowAfterMs = 120000, evidenceSenderId = null, asOf = null } = {}) {
  senderId = identifier(senderId);
  if (!senderId || typeof expectedText !== 'string' || !expectedText.trim()) throw Error('Reconciliation requires senderId and expectedText');
  if (!Number.isSafeInteger(windowBeforeMs) || windowBeforeMs < 0 || windowBeforeMs > 10000
      || !Number.isSafeInteger(windowAfterMs) || windowAfterMs < 1 || windowAfterMs > 300000) throw Error('Invalid bounded reconciliation window');
  const ceiling = asOf == null ? Infinity : timestamp(asOf);
  if (Number.isNaN(ceiling)) throw Error('Invalid asOf');
  const legacySenderId = evidenceSenderId == null ? null : identifier(evidenceSenderId);
  if (legacySenderId && legacySenderId !== senderId) throw Error('Legacy evidence sender binding differs from expected sender');
  const allowed = recipientIds == null ? null : new Set(recipientIds.map(identifier));
  const attempts = messageAttempts(events, senderId, allowed).filter(row => row.time <= ceiling);
  const hash = textHash(expectedText);
  const outbound = evidence.filter(row => row.kind === 'outbound' && senderMatches(row, senderId, legacySenderId)
    && (!allowed || allowed.has(identifier(row.threadId))) && row.textHash === hash
    && identifier(row.msgId) && identifier(row.msgId) !== '0' && row.type !== 1 && row.threadType !== 1
    && Number.isFinite(timestamp(row.sentAt)) && timestamp(row.sentAt) <= ceiling);
  const receipts = evidence.filter(row => ['delivered', 'seen'].includes(row.kind)
    && senderMatches(row, senderId, legacySenderId) && row.type !== 1 && row.threadType !== 1
    && Number.isFinite(rowTime(row)) && rowTime(row) <= ceiling);
  const uncertain = attempts.filter(row => !row.terminal || ['unverified', 'text_only', 'needs_review'].includes(row.terminal.status));
  const assignedApiIds = new Map(attempts.filter(row => row.textMsgId).map(row => [`${row.recipientId}:${row.textMsgId}`, row]));
  for (const attempt of uncertain) {
    const candidates = outbound.filter(row => identifier(row.threadId) === attempt.recipientId
      && timestamp(row.sentAt) >= attempt.time - windowBeforeMs && timestamp(row.sentAt) <= attempt.time + windowAfterMs
      && (!attempt.cliMsgId || identifier(row.cliMsgId) === attempt.cliMsgId)
      && (!attempt.textMsgId || identifier(row.msgId) === attempt.textMsgId)
      && (!assignedApiIds.has(`${attempt.recipientId}:${row.msgId}`) || assignedApiIds.get(`${attempt.recipientId}:${row.msgId}`) === attempt));
    const byId = new Map();
    for (const row of candidates) {
      const key = identifier(row.msgId);
      if (!byId.has(key)) byId.set(key, { ...row, aliases: new Set([key]) });
      if (row.cliMsgId) byId.get(key).aliases.add(identifier(row.cliMsgId));
    }
    attempt.candidates = [...byId.values()];
  }
  const results = uncertain.map(attempt => {
    const result = { senderId, recipientId: attempt.recipientId, attemptedAt: attempt.at,
      logicalId: attempt.logicalId, partId: attempt.partId, operationId: attempt.operationId || null,
      transportStatus: attempt.terminal?.status || 'attempted_unresolved', evidenceStatus: 'unverified',
      retryAllowed: false, imageStatusUnchanged: true, reason: 'no_matching_evidence' };
    if (attempt.candidates.length > 1) return { ...result, reason: 'ambiguous_outgoing_messages' };
    const message = attempt.candidates[0];
    if (message && !attempt.textMsgId && uncertain.some(other => other !== attempt && !other.textMsgId
      && other.candidates.some(row => identifier(row.msgId) === identifier(message.msgId) && other.recipientId === attempt.recipientId))) {
      return { ...result, reason: 'ambiguous_attempt_window' };
    }
    const aliases = new Set(message?.aliases || []);
    if (attempt.textMsgId) aliases.add(attempt.textMsgId);
    const matchingReceipts = receipts.filter(row => identifier(row.threadId) === attempt.recipientId
      && rowTime(row) >= attempt.time - windowBeforeMs
      && [row.msgId, row.realMsgId].some(value => aliases.has(identifier(value))));
    const evidenceKinds = [...new Set(matchingReceipts.map(row => row.kind))];
    const status = evidenceKinds.includes('seen') ? 'seen_receipt' : evidenceKinds.includes('delivered') ? 'delivered_receipt'
      : message ? 'server_history_confirmed' : 'unverified';
    return { ...result, evidenceStatus: status,
      reason: status === 'unverified' ? (attempt.textMsgId ? 'known_text_id_without_receipt' : 'no_matching_evidence') : null,
      matchedMsgId: identifier(message?.msgId || attempt.textMsgId) || null, sentAt: message?.sentAt || null,
      evidenceKinds, senderBinding: message?.senderId ? 'recorded_sender' : message ? 'explicit_legacy_sender_context' : null };
  });
  return { readOnly: true, summary: { candidates: results.length,
    serverHistoryConfirmed: results.filter(row => row.evidenceStatus === 'server_history_confirmed').length,
    deliveredReceipt: results.filter(row => row.evidenceStatus === 'delivered_receipt').length,
    seenReceipt: results.filter(row => row.evidenceStatus === 'seen_receipt').length,
    stillUnverified: results.filter(row => row.evidenceStatus === 'unverified').length,
    ambiguous: results.filter(row => row.reason?.startsWith('ambiguous')).length,
    unboundSenderEvidenceRows: evidence.filter(row => !row.senderId && !legacySenderId).length }, results,
    limits: ['Text evidence only; image status and original API transport status remain unchanged.',
      'Absence from bounded or incomplete evidence does not prove non-delivery.',
      'No API calls, sends, retries, account changes, journal edits or hold changes are performed.'] };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (['--help', '-h'].includes(process.argv[2])) {
    console.log(`SlimAI read-only text reconciliation
Usage: scripts/run.ps1 reconcile <query.json>
Example query (UTF-8 JSON):
{
  "senderId": "100",
  "expectedText": "Nội dung đã được duyệt",
  "eventFiles": ["C:/Data/dispatch.jsonl"],
  "evidenceFiles": ["C:/Data/zalo-replies/outbound-evidence.jsonl"],
  "recipientIds": ["200"],
  "includeDetails": false
}
Only existing files are read; no client login, API call or history request is started.
Matching requires sender + recipient + exact text hash + bounded send time.
Old evidence without senderId stays unknown unless an explicitly verified
evidenceSenderId equal to senderId is supplied. includeDetails=true returns IDs.
Transport status, images, journal and holds remain unchanged. No automatic resend.`);
  } else {
  try {
    let query;
    const queryText = readFileSync(resolve(process.argv[2]), 'utf8').replace(/^\uFEFF/, '');
    try { query = JSON.parse(queryText); } catch { throw Error('Invalid reconciliation query JSON'); }
    const result = reconcileAttempts({ ...query, events: (query.eventFiles || []).flatMap(readRows),
      evidence: (query.evidenceFiles || []).flatMap(readRows) });
    console.log(JSON.stringify(query.includeDetails === true ? result : { ...result, results: undefined }, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
