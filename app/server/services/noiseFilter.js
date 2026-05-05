import { db } from '../config/db.js';
import { env } from '../config/env.js';

/**
 * Verifica se o evento de gatilho é ruído.
 * Regras:
 *   - mensagem com menos de 3 caracteres → empty
 *   - mensagem idêntica do mesmo lead em janela recente → duplicate
 */
export function checkNoise({ leadId, content, eventId, windowHours }) {
  const msg = (content || '').trim();
  if (!msg || msg.length < 3) {
    return { isNoise: true, reason: 'empty' };
  }

  const hours = windowHours ?? env.NOISE_DUPLICATE_WINDOW_HOURS;
  const dup = db.prepare(`
    SELECT id, occurred_at FROM events
    WHERE lead_id = ?
      AND id != ?
      AND json_extract(data, '$.content') = ?
      AND datetime(occurred_at) >= datetime('now', ?)
    ORDER BY occurred_at DESC
    LIMIT 1
  `).get(leadId, eventId ?? -1, msg, `-${hours} hours`);

  if (dup) {
    return { isNoise: true, reason: 'duplicate', duplicateOf: dup.id };
  }

  return { isNoise: false };
}

/**
 * Verifica se essa mensagem já foi recebida recentemente do mesmo remetente.
 * Usa os identificadores do payload para consultar eventos existentes.
 * @param {Array<{kind: string, value: string}>} identifiers
 * @param {string} content
 * @returns {{ isRepeat: boolean, originalEventId?: number }}
 */
export function checkRepetition(identifiers, content) {
  if (!identifiers.length || !content) return { isRepeat: false };

  const minutes = env.REPETITION_WINDOW_MINUTES;
  const stmt = db.prepare(`
    SELECT e.id
    FROM events e
    JOIN lead_identifiers i ON i.lead_id = e.lead_id
    WHERE i.kind = ? AND i.value = ?
      AND json_extract(e.data, '$.content') = ?
      AND datetime(e.occurred_at) >= datetime('now', ?)
    LIMIT 1
  `);

  for (const ident of identifiers) {
    const row = stmt.get(ident.kind, ident.value, content, `-${minutes} minutes`);
    if (row) return { isRepeat: true, originalEventId: row.id };
  }

  return { isRepeat: false };
}
