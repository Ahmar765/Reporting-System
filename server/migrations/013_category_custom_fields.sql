ALTER TABLE categories ADD COLUMN custom_fields TEXT NOT NULL DEFAULT '[]';
ALTER TABLE activities ADD COLUMN custom_values TEXT NOT NULL DEFAULT '{}';
