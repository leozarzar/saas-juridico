import { db } from '../config/db.js';

const insertStmt = db.prepare(`
  INSERT INTO merge_suggestions (lead_a_id, lead_b_id, reason, reason_detail, status)
  VALUES (@leadAId, @leadBId, @reason, @reasonDetail, 'pending')
`);

export function createSuggestion({ leadAId, leadBId, reason, reasonDetail }) {
  const detailStr = reasonDetail && typeof reasonDetail === 'object'
    ? JSON.stringify(reasonDetail)
    : reasonDetail ?? null;

  const existing = db.prepare(`
    SELECT * FROM merge_suggestions
    WHERE status = 'pending'
      AND reason = ?
      AND ((lead_a_id = ? AND lead_b_id = ?) OR (lead_a_id = ? AND lead_b_id = ?))
    LIMIT 1
  `).get(reason, leadAId, leadBId, leadBId, leadAId);
  if (existing) return parseRow(existing);

  const info = insertStmt.run({ leadAId, leadBId, reason, reasonDetail: detailStr });
  return getById(info.lastInsertRowid);
}

export function getById(id) {
  return parseRow(db.prepare('SELECT * FROM merge_suggestions WHERE id = ?').get(id));
}

export function listByStatus(status = 'pending') {
  return db.prepare(
    'SELECT * FROM merge_suggestions WHERE status = ? ORDER BY created_at DESC'
  ).all(status).map(parseRow);
}

export function listByLead(leadId) {
  return db.prepare(`
    SELECT * FROM merge_suggestions
    WHERE (lead_a_id = ? OR lead_b_id = ?) AND status = 'pending'
    ORDER BY created_at DESC
  `).all(leadId, leadId).map(parseRow);
}

export function markResolved(id, status) {
  db.prepare(
    `UPDATE merge_suggestions SET status = ?, resolved_at = datetime('now') WHERE id = ?`
  ).run(status, id);
  return getById(id);
}

function parseRow(row) {
  if (!row) return row;
  let detail = null;
  if (row.reason_detail) {
    try { detail = JSON.parse(row.reason_detail); } catch { detail = row.reason_detail; }
  }
  return { ...row, reason_detail: detail };
}
