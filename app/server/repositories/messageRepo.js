import { db } from '../config/db.js';

const insert = db.prepare(`
  INSERT INTO messages (lead_id, direction, author, content, created_at)
  VALUES (@leadId, @direction, @author, @content, COALESCE(@createdAt, datetime('now')))
`);

export function createMessage({ leadId, direction, author, content, createdAt = null }) {
  const info = insert.run({ leadId, direction, author, content, createdAt });
  return db.prepare('SELECT * FROM messages WHERE id = ?').get(info.lastInsertRowid);
}

export function listByLead(leadId) {
  return db.prepare("SELECT * FROM messages WHERE lead_id = ? AND author != 'nota' ORDER BY created_at ASC, id ASC").all(leadId);
}

export function transferToLead(fromLeadId, toLeadId) {
  return db.prepare(
    'UPDATE messages SET lead_id = ? WHERE lead_id = ?'
  ).run(toLeadId, fromLeadId).changes;
}
