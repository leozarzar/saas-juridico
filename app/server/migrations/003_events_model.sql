-- Reset do modelo de leads para arquitetura orientada a eventos.
-- Tabelas de configuração (channels, source_keys, outbound_connection) ficam intactas.

DROP TABLE IF EXISTS event_logs;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS activities;
DROP TABLE IF EXISTS merge_suggestions;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS lead_identifiers;
DROP TABLE IF EXISTS leads;

CREATE TABLE leads (
  id                          INTEGER PRIMARY KEY AUTOINCREMENT,
  name                        TEXT,
  status                      TEXT NOT NULL DEFAULT 'received',

  is_noise                    INTEGER NOT NULL DEFAULT 0,
  noise_reason                TEXT,

  legal_type                  TEXT,
  temperature                 TEXT,
  classification_confidence   REAL,
  classification_reasoning    TEXT,

  crm_sent_at                 TEXT,
  crm_external_id             TEXT,

  merged_into                 INTEGER REFERENCES leads(id),

  created_at                  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at                  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_leads_status      ON leads(status);
CREATE INDEX idx_leads_created_at  ON leads(created_at);
CREATE INDEX idx_leads_merged_into ON leads(merged_into);

CREATE TABLE lead_identifiers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id         INTEGER NOT NULL REFERENCES leads(id),
  kind            TEXT NOT NULL,        -- phone | email | instagram_psid | instagram_handle
  value           TEXT NOT NULL,        -- normalizado
  source_event_id INTEGER,              -- referência logica para events.id (sem FK pra evitar ciclo)
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (kind, value)
);

CREATE INDEX idx_lead_identifiers_lead ON lead_identifiers(lead_id);

CREATE TABLE events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id      INTEGER NOT NULL REFERENCES leads(id),
  source       TEXT NOT NULL,           -- whatsapp | instagram | email | form | api
  kind         TEXT NOT NULL DEFAULT 'message', -- message | extracted
  data         TEXT NOT NULL,           -- JSON: { content, raw, identifiers_in_payload, name_in_payload, ... }
  occurred_at  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_events_lead     ON events(lead_id);
CREATE INDEX idx_events_occurred ON events(occurred_at);

CREATE TABLE merge_suggestions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_a_id     INTEGER NOT NULL REFERENCES leads(id),
  lead_b_id     INTEGER NOT NULL REFERENCES leads(id),
  reason        TEXT NOT NULL,          -- same_name | identifier_collision
  reason_detail TEXT,                   -- JSON
  status        TEXT NOT NULL DEFAULT 'pending', -- pending | accepted | rejected
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at   TEXT
);

CREATE INDEX idx_merge_suggestions_status ON merge_suggestions(status);
CREATE INDEX idx_merge_suggestions_pair   ON merge_suggestions(lead_a_id, lead_b_id);

CREATE TABLE messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id     INTEGER NOT NULL REFERENCES leads(id),
  direction   TEXT NOT NULL,            -- inbound | outbound
  author      TEXT NOT NULL,
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_messages_lead ON messages(lead_id);

CREATE TABLE activities (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id       INTEGER NOT NULL REFERENCES leads(id),
  title         TEXT NOT NULL,
  description   TEXT,
  due_at        TEXT NOT NULL,
  priority      TEXT NOT NULL DEFAULT 'normal',
  status        TEXT NOT NULL DEFAULT 'pending',
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_activities_lead ON activities(lead_id);

CREATE TABLE event_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id     INTEGER REFERENCES leads(id),
  event_id    INTEGER REFERENCES events(id),
  step        TEXT NOT NULL,
  status      TEXT NOT NULL,
  detail      TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_event_logs_lead ON event_logs(lead_id);
