import { db } from '../config/db.js';

const insertStmt = db.prepare(`
  INSERT INTO lead_identifiers (lead_id, kind, value, source_event_id)
  VALUES (@leadId, @kind, @value, @sourceEventId)
`);

export function findIdentifier(kind, value) {
  return db.prepare(
    'SELECT * FROM lead_identifiers WHERE kind = ? AND value = ?'
  ).get(kind, value);
}

export function listByLead(leadId) {
  return db.prepare(
    'SELECT * FROM lead_identifiers WHERE lead_id = ? ORDER BY created_at ASC, id ASC'
  ).all(leadId);
}

/**
 * Tries to insert. Returns:
 *   { ok: true, identifier }                     — inserido
 *   { ok: false, conflict: existing }            — já existe e aponta para outro lead
 *   { ok: true, identifier, alreadyOwned: true } — já existe e aponta pra esse mesmo lead
 */
export function tryInsertIdentifier({ leadId, kind, value, sourceEventId = null }) {
  const existing = findIdentifier(kind, value);
  if (existing) {
    if (existing.lead_id === leadId) {
      return { ok: true, identifier: existing, alreadyOwned: true };
    }
    return { ok: false, conflict: existing };
  }
  const info = insertStmt.run({ leadId, kind, value, sourceEventId });
  const identifier = db.prepare('SELECT * FROM lead_identifiers WHERE id = ?').get(info.lastInsertRowid);
  return { ok: true, identifier };
}

export function transferToLead(fromLeadId, toLeadId) {
  return db.prepare(
    'UPDATE lead_identifiers SET lead_id = ? WHERE lead_id = ?'
  ).run(toLeadId, fromLeadId).changes;
}
