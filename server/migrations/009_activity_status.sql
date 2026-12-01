-- Rebuild the constrained table inside the migration transaction. Back up the
-- child links first so rebuilding activities cannot cascade-delete evidence.
CREATE TABLE activity_links_status_backup AS SELECT * FROM activity_links;
DROP TABLE activity_links;
CREATE TABLE activities_status_next (
  id INTEGER PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  assignment_id INTEGER REFERENCES assignments(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  actual REAL NOT NULL CHECK(actual>=0),
  unit TEXT NOT NULL,
  outcome TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN('in_progress','completed','blocked','submitted','viewed','chat_open','closed','custom')),
  minutes REAL NOT NULL DEFAULT 0 CHECK(minutes>=0),
  evidence TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status_message TEXT NOT NULL DEFAULT '' CHECK(length(status_message)<=500),
  CHECK(status!='custom' OR length(trim(status_message))>0),
  CHECK(status='custom' OR status_message='')
);
INSERT INTO activities_status_next(id,report_id,category_id,assignment_id,title,description,actual,unit,outcome,status,minutes,evidence,notes)
SELECT id,report_id,category_id,assignment_id,title,description,actual,unit,outcome,status,minutes,evidence,notes FROM activities;
DROP TABLE activities;
ALTER TABLE activities_status_next RENAME TO activities;
CREATE UNIQUE INDEX one_kpi_per_report ON activities(report_id,assignment_id) WHERE assignment_id IS NOT NULL;
CREATE INDEX activities_report ON activities(report_id);
CREATE TABLE activity_links (id INTEGER PRIMARY KEY, activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE, url TEXT NOT NULL CHECK(length(url)<=2048), created_at TEXT NOT NULL);
INSERT INTO activity_links SELECT * FROM activity_links_status_backup;
CREATE INDEX activity_links_activity ON activity_links(activity_id);
DROP TABLE activity_links_status_backup;
