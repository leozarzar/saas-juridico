import { db } from '../config/db.js';

export function addTag(leadId, tag) {
  db.prepare('INSERT OR IGNORE INTO lead_tags (lead_id, tag) VALUES (?, ?)').run(leadId, tag);
}

export function removeTag(leadId, tag) {
  db.prepare('DELETE FROM lead_tags WHERE lead_id = ? AND tag = ?').run(leadId, tag);
}

export function getTagsByLead(leadId) {
  return db.prepare('SELECT tag FROM lead_tags WHERE lead_id = ? ORDER BY created_at ASC').all(leadId).map(r => r.tag);
}

export function hasTag(leadId, tag) {
  return !!db.prepare('SELECT 1 FROM lead_tags WHERE lead_id = ? AND tag = ?').get(leadId, tag);
}
