import { db } from '../config/db.js';
import { canonicalizeName } from '../utils/nameCanonicalizer.js';
import { addTag, getTagsByLead } from './tagRepo.js';

const insertStmt = db.prepare(`
  INSERT INTO leads (name, status)
  VALUES (@name, 'received')
`);

export function createLead({ name = null } = {}) {
  const info = insertStmt.run({ name: canonicalizeName(name) });
  const lead = getLeadById(info.lastInsertRowid);
  addTag(lead.id, 'IA');
  return withTags(lead);
}

function withTags(lead) {
  if (!lead) return lead;
  return { ...lead, tags: getTagsByLead(lead.id) };
}

export function getLeadById(id) {
  return withTags(db.prepare('SELECT * FROM leads WHERE id = ?').get(id));
}

export function updateLead(id, fields) {
  const normalizedFields = {
    ...fields,
    ...(Object.hasOwn(fields, 'name') ? { name: canonicalizeName(fields.name) } : {}),
  };
  const keys = Object.keys(normalizedFields);
  if (!keys.length) return getLeadById(id);
  const setSql = keys.map(k => `${k} = @${k}`).join(', ');
  db.prepare(
    `UPDATE leads SET ${setSql}, updated_at = datetime('now') WHERE id = @id`
  ).run({ ...normalizedFields, id });
  return getLeadById(id);
}

export function findByName(nameNormalized) {
  return db.prepare(`
    SELECT * FROM leads
    WHERE merged_into IS NULL
      AND name IS NOT NULL
    ORDER BY created_at ASC
  `).all().filter(lead => canonicalizeName(lead.name) === nameNormalized);
}

export function listLeads({ status, temperature, legalType, page = 1, limit = 50 }) {
  const where = ['merged_into IS NULL'];
  const params = {};
  if (status)      { where.push('status = @status');           params.status = status; }
  if (temperature) { where.push('temperature = @temperature'); params.temperature = temperature; }
  if (legalType)   { where.push('legal_type = @legalType');    params.legalType = legalType; }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const offset = (page - 1) * limit;

  const rows = db.prepare(`
    SELECT * FROM leads ${whereSql}
    ORDER BY updated_at DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset }).map(withTags);

  const total = db.prepare(`SELECT COUNT(*) AS c FROM leads ${whereSql}`).get(params).c;
  return { rows, total, page, limit };
}

export function getStats() {
  const today = db.prepare(`
    SELECT COUNT(*) AS c FROM leads
    WHERE merged_into IS NULL AND date(created_at) = date('now')
  `).get().c;
  const noise = db.prepare(`
    SELECT COUNT(*) AS c FROM leads
    WHERE merged_into IS NULL AND is_noise = 1 AND date(created_at) = date('now')
  `).get().c;
  const temps = db.prepare(`
    SELECT temperature, COUNT(*) AS c FROM leads
    WHERE merged_into IS NULL AND temperature IS NOT NULL
    GROUP BY temperature
  `).all();
  return { today, noise, temperatures: temps };
}

export function softMerge(absorbedLeadId, winnerLeadId) {
  db.prepare(
    `UPDATE leads SET merged_into = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(winnerLeadId, absorbedLeadId);
  return getLeadById(absorbedLeadId);
}
