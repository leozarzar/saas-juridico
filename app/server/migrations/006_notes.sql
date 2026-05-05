-- Tabela dedicada para notas internas da IA (nunca enviadas ao lead)
CREATE TABLE IF NOT EXISTS notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id    INTEGER NOT NULL REFERENCES leads(id),
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_notes_lead ON notes(lead_id);

-- Migra notas que estavam na tabela messages
INSERT INTO notes (lead_id, content, created_at)
SELECT lead_id, content, created_at
FROM messages
WHERE author = 'nota';

-- Remove notas da tabela messages
DELETE FROM messages WHERE author = 'nota';
