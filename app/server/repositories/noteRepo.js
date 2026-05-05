import { db } from '../config/db.js';

const insert = db.prepare(`
  INSERT INTO notes (lead_id, content, created_at)
  VALUES (@leadId, @content, COALESCE(@createdAt, datetime('now')))
`);

export function createNote({ leadId, content, createdAt = null }) {
  const info = insert.run({ leadId, content, createdAt });
  return db.prepare('SELECT * FROM notes WHERE id = ?').get(info.lastInsertRowid);
}

export function listByLead(leadId) {
  return db.prepare('SELECT * FROM notes WHERE lead_id = ? ORDER BY created_at ASC, id ASC').all(leadId);
}

export function transferToLead(fromLeadId, toLeadId) {
  return db.prepare('UPDATE notes SET lead_id = ? WHERE lead_id = ?').run(toLeadId, fromLeadId).changes;
}
