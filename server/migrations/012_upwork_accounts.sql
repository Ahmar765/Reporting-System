-- Retained for compatibility with databases and reports created before the
-- Upwork API connection feature was retired. No connection routes use this data.
ALTER TABLE activities ADD COLUMN upwork_account_id TEXT NOT NULL DEFAULT '';
CREATE TABLE upwork_accounts (
 id TEXT PRIMARY KEY, owner INTEGER NOT NULL, label TEXT NOT NULL,
 profile_id TEXT NOT NULL, profile_name TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL
);
