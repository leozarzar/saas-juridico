import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, '..', 'migrations');

function listExistingTables() {
  return db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all().map(row => row.name);
}

function ensureMigrationTable() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
}

function markApplied(files) {
  const insert = db.prepare('INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)');
  const tx = db.transaction(() => {
    for (const file of files) insert.run(file);
  });
  tx();
}

export function runMigrations({ logger = console } = {}) {
  const files = readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();
  const existingTables = listExistingTables();

  ensureMigrationTable();

  if (existingTables.length > 0 && !existingTables.includes('schema_migrations')) {
    markApplied(files);
    logger.info?.('[migrate] existing schema detected; marked current migrations as applied');
    return { applied: [], baseline: true };
  }

  const applied = new Set(
    db.prepare('SELECT filename FROM schema_migrations').all().map(row => row.filename),
  );
  const pending = files.filter(file => !applied.has(file));

  if (pending.length === 0) {
    logger.info?.('[migrate] database schema is up to date');
    return { applied: [], baseline: false };
  }

  const insert = db.prepare('INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)');
  const tx = db.transaction(() => {
    for (const file of pending) {
      const sql = readFileSync(join(migrationsDir, file), 'utf-8');
      db.exec(sql);
      insert.run(file);
      logger.info?.(`[migrate] applied ${file}`);
    }
  });
  tx();

  logger.info?.('[migrate] done');
  return { applied: pending, baseline: false };
}
