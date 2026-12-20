CREATE TABLE entries (
  id TEXT PRIMARY KEY CHECK (length(id) > 0 AND id = lower(id) AND id NOT LIKE '-%' AND id NOT LIKE '%-' AND id NOT LIKE '%--%' AND id NOT GLOB '*[^a-z0-9-]*'),
  category TEXT NOT NULL CHECK (category IN ('perfil', 'disponibilidad', 'stack', 'buenas_practicas', 'proyectos', 'formacion', 'proceso')),
  level TEXT NOT NULL CHECK (level IN ('dominio', 'aprendiendo', 'no_lo_he_trabajado')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  valid_until TEXT CHECK (valid_until IS NULL OR valid_until GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  reference_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX entries_status_category_idx ON entries(status, category);
CREATE INDEX entries_valid_until_idx ON entries(valid_until) WHERE valid_until IS NOT NULL;

CREATE TABLE entry_i18n (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  lang TEXT NOT NULL CHECK (lang IN ('es', 'en')),
  question TEXT NOT NULL CHECK (length(trim(question)) > 0),
  answer TEXT NOT NULL CHECK (length(trim(answer)) > 0),
  PRIMARY KEY (entry_id, lang)
);

CREATE TABLE entry_aliases (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  alias TEXT NOT NULL CHECK (length(trim(alias)) > 0),
  PRIMARY KEY (entry_id, alias)
);
CREATE TABLE entry_tags (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag TEXT NOT NULL CHECK (length(trim(tag)) > 0),
  PRIMARY KEY (entry_id, tag)
);
CREATE INDEX entry_tags_tag_idx ON entry_tags(tag);

CREATE TABLE profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  location TEXT NOT NULL,
  work_mode TEXT NOT NULL,
  availability_label_es TEXT NOT NULL,
  availability_label_en TEXT NOT NULL,
  availability_valid_until TEXT NOT NULL,
  availability_fallback_es TEXT NOT NULL,
  availability_fallback_en TEXT NOT NULL,
  github_url TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  cv_url TEXT NOT NULL DEFAULT '',
  repository_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE chips (
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  label_es TEXT NOT NULL CHECK (length(trim(label_es)) > 0),
  label_en TEXT NOT NULL CHECK (length(trim(label_en)) > 0),
  PRIMARY KEY (entry_id),
  UNIQUE (position)
);

CREATE TABLE pending_questions (
  id TEXT PRIMARY KEY,
  text_sanitized TEXT NOT NULL,
  text_hash TEXT NOT NULL UNIQUE,
  language TEXT NOT NULL CHECK (language IN ('es', 'en')),
  reason TEXT NOT NULL CHECK (reason IN ('no_match', 'low_confidence', 'llm_unavailable', 'global_limit')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'dismissed')),
  occurrences INTEGER NOT NULL DEFAULT 1 CHECK (occurrences > 0),
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  resolved_entry_id TEXT REFERENCES entries(id) ON DELETE SET NULL
);
CREATE INDEX pending_questions_status_recent_idx ON pending_questions(status, last_seen DESC);
CREATE INDEX pending_questions_occurrences_idx ON pending_questions(status, occurrences DESC);

CREATE TABLE unworked_topics (
  topic TEXT PRIMARY KEY CHECK (length(trim(topic)) > 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE route_cache (
  question_hash TEXT NOT NULL,
  kb_version INTEGER NOT NULL,
  intent TEXT NOT NULL CHECK (intent IN ('portfolio_question', 'off_topic', 'smalltalk', 'abuse')),
  entry_ids_json TEXT NOT NULL CHECK (json_valid(entry_ids_json)),
  confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
  language TEXT NOT NULL CHECK (language IN ('es', 'en')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (question_hash, kb_version)
);
CREATE INDEX route_cache_created_idx ON route_cache(created_at);

CREATE TABLE rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  updated_at TEXT NOT NULL
);
CREATE INDEX rate_limit_updated_idx ON rate_limit_buckets(updated_at);

CREATE TABLE chat_events (
  request_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  used_llm INTEGER NOT NULL CHECK (used_llm IN (0, 1)),
  latency_ms INTEGER NOT NULL CHECK (latency_ms >= 0),
  entry_ids_json TEXT NOT NULL CHECK (json_valid(entry_ids_json)),
  cache_hit INTEGER NOT NULL CHECK (cache_hit IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX chat_events_created_idx ON chat_events(created_at);
CREATE INDEX chat_events_status_idx ON chat_events(status, created_at);

CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES chat_events(request_id) ON DELETE CASCADE,
  helpful INTEGER NOT NULL CHECK (helpful IN (0, 1)),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 280),
  created_at TEXT NOT NULL
);
CREATE INDEX feedback_request_idx ON feedback(request_id);

CREATE TABLE admin_audit (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX admin_audit_created_idx ON admin_audit(created_at);

CREATE TABLE meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  kb_version INTEGER NOT NULL DEFAULT 1 CHECK (kb_version > 0),
  updated_at TEXT NOT NULL
);
INSERT INTO meta (id, kb_version, updated_at) VALUES (1, 1, datetime('now'));
