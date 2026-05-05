CREATE TABLE IF NOT EXISTS source_keys (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  key_value  TEXT NOT NULL UNIQUE,
  source_tag TEXT NOT NULL,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS channels (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL UNIQUE,
  enabled    INTEGER NOT NULL DEFAULT 0,
  config     TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO channels (type) VALUES ('whatsapp');
INSERT OR IGNORE INTO channels (type) VALUES ('instagram');
INSERT OR IGNORE INTO channels (type) VALUES ('email');

CREATE TABLE IF NOT EXISTS outbound_connection (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  type         TEXT NOT NULL DEFAULT 'webhook',
  name         TEXT,
  url          TEXT,
  access_token TEXT,
  enabled      INTEGER NOT NULL DEFAULT 1,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO outbound_connection (id) VALUES (1);
