import { db } from '../config/db.js';

const insert = db.prepare(`
  INSERT INTO activities (lead_id, title, description, due_at, priority)
  VALUES (@leadId, @title, @description, @dueAt, @priority)
`);

export function createActivity({ leadId, title, description, dueAt, priority = 'normal' }) {
  const info = insert.run({ leadId, title, description: description ?? null, dueAt, priority });
  return getById(info.lastInsertRowid);
}

export function getById(id) {
  return db.prepare('SELECT * FROM activities WHERE id = ?').get(id);
}

export function listAll({ status } = {}) {
  if (status) {
    return db.prepare('SELECT * FROM activities WHERE status = ? ORDER BY due_at ASC').all(status);
  }
  return db.prepare('SELECT * FROM activities ORDER BY due_at ASC').all();
}

export function listByLead(leadId) {
  return db.prepare('SELECT * FROM activities WHERE lead_id = ? ORDER BY due_at ASC').all(leadId);
}

export function transferToLead(fromLeadId, toLeadId) {
  return db.prepare(
    'UPDATE activities SET lead_id = ? WHERE lead_id = ?'
  ).run(toLeadId, fromLeadId).changes;
}

export function updateActivity(id, fields) {
  const allowed = ['title', 'description', 'due_at', 'priority', 'status'];
  const keys = Object.keys(fields).filter(k => allowed.includes(k));
  if (!keys.length) return getById(id);
  const setSql = keys.map(k => `${k} = @${k}`).join(', ');
  db.prepare(`UPDATE activities SET ${setSql} WHERE id = @id`).run({ ...fields, id });
  return getById(id);
}
