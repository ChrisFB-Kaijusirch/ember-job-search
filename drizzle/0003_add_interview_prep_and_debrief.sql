ALTER TABLE interviews ADD COLUMN debrief TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE interview_preps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL UNIQUE,
  role_requirements TEXT NOT NULL DEFAULT '',
  anchor_words TEXT NOT NULL DEFAULT '',
  questions_json TEXT NOT NULL DEFAULT '[]',
  practice_notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
