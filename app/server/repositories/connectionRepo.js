import { randomUUID } from 'node:crypto';
import { db } from '../config/db.js';

// ─── Source Keys ──────────────────────────────────────────────────────────────

export function listSourceKeys() {
  return db.prepare('SELECT * FROM source_keys ORDER BY created_at DESC').all();
}

export function createSourceKey(name, sourceTag) {
  const keyValue = randomUUID().replace(/-/g, '');
  db.prepare(
    'INSERT INTO source_keys (name, key_value, source_tag) VALUES (?, ?, ?)'
  ).run(name, keyValue, sourceTag);
  return db.prepare('SELECT * FROM source_keys WHERE key_value = ?').get(keyValue);
}

export function deleteSourceKey(id) {
  db.prepare('DELETE FROM source_keys WHERE id = ?').run(id);
}

export function validateSourceKey(keyValue) {
  return db.prepare(
    'SELECT * FROM source_keys WHERE key_value = ? AND enabled = 1'
  ).get(keyValue) || null;
}

// ─── Channels ─────────────────────────────────────────────────────────────────

export function listChannels() {
  return db.prepare('SELECT * FROM channels ORDER BY type').all().map(ch => ({
    ...ch,
    config: JSON.parse(ch.config || '{}'),
  }));
}

export function getChannel(type) {
  const ch = db.prepare('SELECT * FROM channels WHERE type = ?').get(type);
  if (!ch) return null;
  return { ...ch, config: JSON.parse(ch.config || '{}') };
}

export function upsertChannel(type, config, enabled) {
  db.prepare(`
    UPDATE channels
    SET config = ?, enabled = ?, updated_at = datetime('now')
    WHERE type = ?
  `).run(JSON.stringify(config), enabled ? 1 : 0, type);
  return getChannel(type);
}

// ─── Outbound Connection ───────────────────────────────────────────────────────

export function getOutbound() {
  return db.prepare('SELECT * FROM outbound_connection WHERE id = 1').get() || null;
}

export function upsertOutbound({ type, name, url, access_token, enabled }) {
  db.prepare(`
    UPDATE outbound_connection
    SET type = ?, name = ?, url = ?, access_token = ?, enabled = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(type || 'webhook', name || null, url || null, access_token || null, enabled ? 1 : 0);
  return getOutbound();
}
