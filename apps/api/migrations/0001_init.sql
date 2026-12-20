-- Fase 2: Cloudflare D1 para límites y preguntas sin respuesta (sin IP ni PII en texto plano)

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS unanswered_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sanitized_question TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('es', 'en')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unanswered_created_at
  ON unanswered_questions (created_at);
