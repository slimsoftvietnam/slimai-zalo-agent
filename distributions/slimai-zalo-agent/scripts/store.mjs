import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const vietnamDate = time => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(time ?? Date.now()));
const sha = value => createHash('sha256').update(value).digest('hex');
const strings = input => ['senderId', 'recipientId', 'logicalId', 'partId', 'contentHash', 'kind'].every(key => typeof input[key] === 'string' && input[key].length);
function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
}
export class StateStore {
  constructor(root) {
    mkdirSync(root, { recursive: true }); this.root = root;
    this.db = new DatabaseSync(join(root, 'state.sqlite'));
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
    this.db.exec(`CREATE TABLE IF NOT EXISTS operations (
      operation_id TEXT PRIMARY KEY, sender_id TEXT NOT NULL, recipient_id TEXT NOT NULL, thread_type INTEGER NOT NULL,
      logical_id TEXT NOT NULL, part_id TEXT NOT NULL, kind TEXT NOT NULL, content_hash TEXT NOT NULL,
      status TEXT NOT NULL, day TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      msg_id TEXT, reason TEXT, metadata TEXT,
      UNIQUE(sender_id,recipient_id,thread_type,logical_id,part_id,kind));
      CREATE TABLE IF NOT EXISTS quotas(sender_id TEXT NOT NULL,kind TEXT NOT NULL,day TEXT NOT NULL,recipient_id TEXT NOT NULL,
        PRIMARY KEY(sender_id,kind,day,recipient_id));
      CREATE TABLE IF NOT EXISTS events(event_id INTEGER PRIMARY KEY,operation_id TEXT NOT NULL,at TEXT NOT NULL,metadata TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS opt_outs(sender_id TEXT NOT NULL,recipient_id TEXT NOT NULL,reason TEXT,at TEXT NOT NULL,
        PRIMARY KEY(sender_id,recipient_id));
      CREATE TABLE IF NOT EXISTS holds(sender_id TEXT PRIMARY KEY,active INTEGER NOT NULL,reason TEXT,at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS legacy_keys(sender_id TEXT NOT NULL,legacy_key TEXT NOT NULL,operation_id TEXT NOT NULL,
        PRIMARY KEY(sender_id,legacy_key));`);
  }
  close() { this.db.close(); }
  normalize(input) {
    const value = { threadType: 0, partId: 'message', kind: 'message', date: vietnamDate(), quotaLimit: 20, ...input };
    if (!strings(value) || ![0, 1].includes(value.threadType) || !['message', 'friend_request'].includes(value.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) || !Number.isSafeInteger(value.quotaLimit) || value.quotaLimit < 1) throw Error('Invalid state-store operation');
    value.operationId = sha(JSON.stringify([value.senderId, value.recipientId, value.threadType, value.logicalId, value.partId, value.kind]));
    return value;
  }
  get(operationId) { return this.db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId) || null; }
  inspect(input) {
    const value = this.normalize(input), row = this.get(value.operationId);
    if (!row) return { status: 'new', operationId: value.operationId };
    if (row.content_hash !== value.contentHash) return { status: 'content_conflict', operationId: value.operationId, previousStatus: row.status };
    return { status: row.status === 'accepted' ? 'already_accepted' : 'needs_review', operationId: value.operationId, previousStatus: row.status, msgId: row.msg_id };
  }
  guard(senderId, recipientId, threadType = 0) {
    if(existsSync(join(this.root,'maintenance.lock')))return{status:'held',reason:'SlimAI maintenance in progress'};
    const hold = readJson(join(this.root, 'account-hold.json'), null);
    if (hold?.active && (!hold.senderId || hold.senderId === senderId)) return { status: 'held', reason: hold.reason || 'Account hold' };
    const savedHold = this.db.prepare('SELECT active,reason FROM holds WHERE sender_id=?').get(senderId);
    if (savedHold?.active) return { status: 'held', reason: savedHold.reason || 'Account hold' };
    const ids = readJson(join(this.root, 'opt-outs.json'), []);
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) throw Error('opt-outs.json must be an array of string IDs');
    if (threadType === 0 && (ids.includes(recipientId) || this.db.prepare('SELECT 1 FROM opt_outs WHERE sender_id=? AND recipient_id=?').get(senderId, recipientId))) return { status: 'opted_out', reason: 'Contact opted out' };
    return { status: 'allowed' };
  }
  assertAllowed(senderId, recipientId, threadType = 0) {
    const decision = this.guard(senderId, recipientId, threadType);
    if (decision.status !== 'allowed') { const e = Error(decision.reason); e.localState = decision.status; throw e; }
  }
  claim(input) {
    const value = this.normalize(input);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const old = this.inspect(value); if (old.status !== 'new') { this.db.exec('COMMIT'); return old; }
      const guard = this.guard(value.senderId, value.recipientId, value.threadType); if (guard.status !== 'allowed') { this.db.exec('COMMIT'); return guard; }
      const counted = this.db.prepare('SELECT 1 FROM quotas WHERE sender_id=? AND kind=? AND day=? AND recipient_id=?').get(value.senderId, value.kind, value.date, value.recipientId);
      const used = this.quotaUsed(value.senderId, value.kind, value.date);
      if (!counted && used >= value.quotaLimit) { this.db.exec('COMMIT'); return { status: 'daily_limit', used, limit: value.quotaLimit }; }
      const at = new Date().toISOString();
      this.db.prepare('INSERT INTO operations(operation_id,sender_id,recipient_id,thread_type,logical_id,part_id,kind,content_hash,status,day,created_at,updated_at,metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(value.operationId, value.senderId, value.recipientId, value.threadType, value.logicalId, value.partId, value.kind, value.contentHash, 'attempted', value.date, at, at, JSON.stringify(value.metadata || {}));
      this.db.prepare('INSERT OR IGNORE INTO quotas(sender_id,kind,day,recipient_id) VALUES(?,?,?,?)').run(value.senderId, value.kind, value.date, value.recipientId);
      this.db.exec('COMMIT'); return { status: 'claimed', operationId: value.operationId, used: used + (counted ? 0 : 1) };
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  finish(operationId, { status, msgId = null, reason = null, ...metadata }) {
    if (!['accepted', 'uncertain', 'refused'].includes(status)) throw Error('Invalid terminal operation status');
    const row = this.get(operationId); if (!row) throw Error('Unknown operation');
    if (row.status !== 'attempted') throw Error('Terminal operations cannot be rewritten automatically');
    if (status === 'accepted' && row.kind === 'message' && !msgId) throw Error('Message acceptance requires msgId');
    this.db.prepare('UPDATE operations SET status=?,msg_id=?,reason=?,metadata=?,updated_at=? WHERE operation_id=? AND status=?')
      .run(status, msgId == null ? null : String(msgId), reason, JSON.stringify(metadata), new Date().toISOString(), operationId, 'attempted');
    this.event(operationId, { status, msgId, reason, ...metadata });
  }
  event(operationId, metadata) { this.db.prepare('INSERT INTO events(operation_id,at,metadata) VALUES(?,?,?)').run(operationId, new Date().toISOString(), JSON.stringify(metadata)); }
  quotaUsed(senderId, kind, date = vietnamDate()) { return this.db.prepare('SELECT COUNT(*) AS n FROM quotas WHERE sender_id=? AND kind=? AND day=?').get(senderId, kind, date).n; }
  setOptOut(senderId, recipientId, reason = 'Imported opt-out') { this.db.prepare('INSERT OR REPLACE INTO opt_outs(sender_id,recipient_id,reason,at) VALUES(?,?,?,?)').run(senderId, recipientId, reason, new Date().toISOString()); }
  hasOptOut(senderId, recipientId) { return Boolean(this.db.prepare('SELECT 1 FROM opt_outs WHERE sender_id=? AND recipient_id=?').get(senderId, recipientId)); }
  setHold(senderId, active, reason) { this.db.prepare('INSERT OR REPLACE INTO holds(sender_id,active,reason,at) VALUES(?,?,?,?)').run(senderId, active ? 1 : 0, reason || null, new Date().toISOString()); }
  hasUnresolved({ senderId, recipientId, logicalId, kind = 'message' }) {
    const row = this.db.prepare("SELECT operation_id FROM operations WHERE sender_id=? AND recipient_id=? AND logical_id=? AND kind=? AND status IN ('attempted','uncertain') LIMIT 1").get(senderId, recipientId, logicalId, kind);
    return Boolean(row);
  }
  importLegacy(rows, { senderId, logicalId, kind = 'message', threadType = 0 } = {}) {
    if (!Array.isArray(rows) || !senderId || !logicalId) throw Error('Legacy import requires rows, senderId and logicalId');
    // Import every attempted recipient first. Terminal rows only strengthen evidence; never make it retryable.
    const groups = new Map();
    for (const row of rows) {
      const id = row.recipientId || row.id || row.uid;
      if (typeof id !== 'string' || (row.senderId && row.senderId !== senderId)) continue;
      if (!['attempted','accepted','text_accepted','image_accepted','needs_review','uncertain','failed','unverified','recipient_blocked','refused','api_accepted','verified','request_verified','recipient_refused'].includes(row.status)) continue;
      const logical = row.logicalId || logicalId, part = row.partId || (kind === 'friend_request' ? 'invitation' : 'message');
      const key = JSON.stringify([id, row.type ?? threadType, logical, part]);
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row);
    }
    let imported = 0;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const group of groups.values()) {
        const first = group[0], id = first.recipientId || first.id || first.uid;
        const contentHash = first.contentSha256 || first.contentHash || first.key || sha(JSON.stringify(['legacy', logicalId, id]));
        const value = this.normalize({ senderId, recipientId: id, threadType: first.type ?? threadType, logicalId: first.logicalId || logicalId, partId: first.partId || (kind === 'friend_request' ? 'invitation' : 'message'), contentHash, kind });
        const accepted = group.findLast(r => ['accepted','verified','request_verified'].includes(r.status));
        const messageId = accepted?.msgId || accepted?.textMsgId || group.findLast(r => r.status === 'text_accepted')?.msgId || null;
        const status = accepted && (kind === 'friend_request' || messageId) ? 'accepted' : 'uncertain';
        const created = first.at && Number.isFinite(Date.parse(first.at)) ? first.at : new Date().toISOString(), day = vietnamDate(created);
        const existing = this.get(value.operationId);
        if (!existing) {
          this.db.prepare('INSERT INTO operations(operation_id,sender_id,recipient_id,thread_type,logical_id,part_id,kind,content_hash,status,day,created_at,updated_at,msg_id,reason,metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(value.operationId, senderId, id, value.threadType, value.logicalId, value.partId, kind, contentHash, status, day, created, created, messageId == null ? null : String(messageId), 'Imported legacy journal; no automatic retry', JSON.stringify({ imported: true })); imported++;
        }
        for (const row of group) {
          if (row.key) this.db.prepare('INSERT OR IGNORE INTO legacy_keys(sender_id,legacy_key,operation_id) VALUES(?,?,?)').run(senderId, row.key, value.operationId);
          if (row.status === 'attempted' && row.at && Number.isFinite(Date.parse(row.at))) this.db.prepare('INSERT OR IGNORE INTO quotas(sender_id,kind,day,recipient_id) VALUES(?,?,?,?)').run(senderId, kind, vietnamDate(row.at), id);
        }
      }
      this.db.exec('COMMIT'); return { imported, preserved: groups.size - imported };
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  legacyAttempt(senderId, key) { return this.db.prepare('SELECT operation_id FROM legacy_keys WHERE sender_id=? AND legacy_key=?').get(senderId, key) || null; }
}
