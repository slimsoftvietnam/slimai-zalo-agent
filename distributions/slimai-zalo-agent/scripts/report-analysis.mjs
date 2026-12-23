import { dateWindow, identifier, timestamp } from './report.mjs';
const rowId = row => identifier(row.uid ?? row.id ?? row.recipientId);
const eventTime = row => timestamp(row.at ?? row.observedAt ?? row.receivedAt ?? row.sentAt);

// This module reads caller-provided data only. It cannot launch or reschedule jobs.
export function scheduleReport({ events = [], config, date, now = Date.now(), scheduleHistory = config?.scheduleHistory || [] } = {}) {
  const window = dateWindow(date), current = timestamp(now);
  if (!config || !Array.isArray(config.hours) || !Number.isFinite(current)) throw Error('Invalid schedule input');
  const history = scheduleHistory.map(phase => ({ ...phase, effectiveAt: timestamp(phase.effectiveAt) }))
    .filter(phase => Number.isFinite(phase.effectiveAt)).sort((a, b) => a.effectiveAt - b.effectiveAt);
  const fallbackEffective = timestamp(config.speedAuthorization?.authorizedAt || config.authorizedAt || `${config.startDate || date}T00:00:00+07:00`);
  const phases = history.length ? history : [{ effectiveAt: fallbackEffective, hours: config.hours, dailyLimit: config.dailyLimit }];
  const allHours = [...new Set(phases.flatMap(phase => phase.hours || []).concat(config.hours))].sort((a, b) => a - b);
  if (allHours.some(hour => !Number.isInteger(hour) || hour < 0 || hour > 23)) throw Error('Invalid scheduled hour');
  const duration = (config.startWindowMinutes ?? 30) * 60000;
  if (!Number.isFinite(duration) || duration <= 0) throw Error('Invalid schedule window');
  const rows = events.filter(row => Number.isFinite(eventTime(row)) && eventTime(row) >= window.start && eventTime(row) < window.end)
    .sort((a, b) => eventTime(a) - eventTime(b));
  const attempts = rows.filter(row => row.status === 'attempted');
  const slots = allHours.map(hour => {
    const slot = `${date}T${String(hour).padStart(2, '0')}:00:00+07:00`, start = Date.parse(slot), deadline = start + duration;
    const phase = phases.filter(value => value.effectiveAt < deadline).at(-1);
    const planned = date >= (config.startDate || date) && phase?.hours?.includes(hour);
    const ownRows = rows.filter(row => row.slot === slot), began = ownRows.find(row => row.status === 'batch_started');
    const terminal = ownRows.filter(row => ['finished', 'paused', 'completed'].includes(row.status)).at(-1);
    const usedBeforeEnd = new Set(attempts.filter(row => eventTime(row) < Math.min(deadline, current + 1)).map(rowId)).size;
    const limit = phase?.dailyLimit ?? config.dailyLimit;
    let status;
    if (terminal) status = terminal.status;
    else if (began) status = 'running_or_interrupted';
    else if (ownRows.some(row => row.status === 'attempted')) status = 'attempt_evidence_without_batch_start';
    else if (!planned) status = history.length ? 'not_planned' : 'not_classified_before_authorization';
    else if (config.status === 'completed' && timestamp(config.completedAt) < deadline) status = 'not_needed_after_completion';
    else if (config.status === 'paused' && timestamp(config.pausedAt) < deadline) status = 'paused';
    else if (usedBeforeEnd >= limit && current >= start) status = 'skipped_daily_budget_exhausted';
    else if (current < Math.max(start, phase.effectiveAt)) status = 'upcoming';
    else if (current < deadline) status = 'due';
    else status = 'missed';
    return { slot, hour, status, authorizationClassification: planned ? 'planned' : history.length ? 'not_planned' : 'unknown',
      unexpectedRun: Boolean(began && !planned && history.length), configuredDailyLimit: limit,
      attempted: terminal?.attempted ?? ownRows.filter(row => row.status === 'attempted').length,
      apiAcceptedComplete: terminal?.accepted ?? null, blocked: terminal?.blocked ?? null, uncertain: terminal?.incomplete ?? null,
      startedAt: began?.at ?? null, finishedAt: terminal?.at ?? null };
  });
  return { date, timeZone: 'Asia/Ho_Chi_Minh', observedAt: new Date(current).toISOString(), slots,
    missingSlots: slots.filter(row => row.status === 'missed').map(row => row.hour),
    note: 'No catch-up, send, scheduler or clock mutation is performed. Complete schedule history is needed to classify old windows accurately.' };
}

// Positional patterns describe observed responses, never a platform rate limit.
export function batchDiagnostics(events = []) {
  const sorted = events.map((row, index) => ({ ...row, _index: index }))
    .sort((a, b) => (eventTime(a) - eventTime(b)) || a._index - b._index);
  const attempts = sorted.filter(row => row.status === 'attempted' && row.slot && rowId(row));
  const groups = new Map();
  for (const attempt of attempts) {
    if (!groups.has(attempt.slot)) groups.set(attempt.slot, []);
    const same = groups.get(attempt.slot);
    if (!same.some(row => rowId(row) === rowId(attempt) && row.at === attempt.at)) same.push(attempt);
  }
  const batches = [];
  for (const [slot, entries] of groups) {
    const outcomes = entries.map((attempt, index) => {
      const start = eventTime(attempt), id = rowId(attempt);
      const next = attempts.find(row => rowId(row) === id && eventTime(row) > start);
      const terminal = sorted.find(row => rowId(row) === id && eventTime(row) >= start
        && (!next || eventTime(row) < eventTime(next)) && ['accepted', 'recipient_blocked', 'unverified', 'text_only', 'needs_review'].includes(row.status));
      const missingTextId = ['unverified', 'needs_review'].includes(terminal?.status)
        && /^Text delivery is unverified:/.test(String(terminal?.reason || ''));
      return { position: index + 1, status: terminal?.status || 'no_terminal_evidence', missingTextId, terminalAt: terminal?.at || null };
    });
    const ends = outcomes.map(row => timestamp(row.terminalAt)).filter(Number.isFinite);
    batches.push({ slot, attempted: entries.length, outcomes,
      firstAttemptToTerminalMs: ends.length ? Math.max(...ends) - eventTime(entries[0]) : null });
  }
  const patternsByBatchSize = [...new Set(batches.map(row => row.attempted))].map(size => {
    const same = batches.filter(row => row.attempted === size);
    const positions = Array.from({ length: size }, (_, index) => ({ position: index + 1, observations: same.length,
      missingTextId: same.filter(row => row.outcomes[index].missingTextId).length,
      apiAccepted: same.filter(row => row.outcomes[index].status === 'accepted').length,
      recipientBlocked: same.filter(row => row.outcomes[index].status === 'recipient_blocked').length }));
    const suffix = positions.find(row => positions.slice(row.position - 1).every(position => position.missingTextId === same.length));
    return { batchSize: size, batchCount: same.length, positions, allBatchMissingTextSuffixStartsAt: suffix?.position ?? null };
  });
  return { batches, patternsByBatchSize,
    note: 'Observed positional association only. It does not establish cause, an account restriction or an official sending threshold.' };
}
