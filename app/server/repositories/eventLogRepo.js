import { db } from '../config/db.js';

const insert = db.prepare(`
  INSERT INTO event_logs (lead_id, event_id, step, status, detail)
  VALUES (@leadId, @eventId, @step, @status, @detail)
`);

export function logEvent({ leadId, eventId = null, step, status, detail = null }) {
  const detailStr = detail && typeof detail === 'object' ? JSON.stringify(detail) : detail;
  insert.run({ leadId, eventId, step, status, detail: detailStr });
}

export function listByLead(leadId) {
  return db.prepare(
    'SELECT * FROM event_logs WHERE lead_id = ? ORDER BY created_at ASC, id ASC'
  ).all(leadId);
}
