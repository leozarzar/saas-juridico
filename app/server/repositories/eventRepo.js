import { db } from '../config/db.js';

const insertStmt = db.prepare(`
  INSERT INTO events (lead_id, source, kind, data, occurred_at)
  VALUES (@leadId, @source, @kind, @data, @occurredAt)
`);

export function createEvent({ leadId, source, kind = 'message', data, occurredAt }) {
  const dataStr = typeof data === 'string' ? data : JSON.stringify(data ?? {});
  const info = insertStmt.run({
    leadId,
    source,
    kind,
    data: dataStr,
    occurredAt: occurredAt || new Date().toISOString(),
  });
  return getEventById(info.lastInsertRowid);
}

export function getEventById(id) {
  const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  return parseRow(row);
}

export function listByLead(leadId) {
  const rows = db.prepare(
    'SELECT * FROM events WHERE lead_id = ? ORDER BY occurred_at ASC, id ASC'
  ).all(leadId);
  return rows.map(parseRow);
}

export function countByLead(leadId) {
  return db.prepare('SELECT COUNT(*) AS c FROM events WHERE lead_id = ?').get(leadId).c;
}

export function transferToLead(fromLeadId, toLeadId) {
  return db.prepare(
    'UPDATE events SET lead_id = ? WHERE lead_id = ?'
  ).run(toLeadId, fromLeadId).changes;
}

export function updateEventData(eventId, data) {
  const dataStr = typeof data === 'string' ? data : JSON.stringify(data ?? {});
  db.prepare('UPDATE events SET data = ? WHERE id = ?').run(dataStr, eventId);
  return getEventById(eventId);
}

export function getLastMessageEvent(leadId) {
  const row = db.prepare(
    "SELECT * FROM events WHERE lead_id = ? AND kind = 'message' ORDER BY occurred_at DESC, id DESC LIMIT 1"
  ).get(leadId);
  return parseRow(row);
}

function parseRow(row) {
  if (!row) return row;
  try {
    return { ...row, data: JSON.parse(row.data) };
  } catch {
    return { ...row, data: {} };
  }
}
