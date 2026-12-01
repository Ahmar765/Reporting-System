ALTER TABLE activities ADD COLUMN job_key TEXT NOT NULL DEFAULT '';
CREATE TABLE job_followups (
  id TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL,
  values_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
