import type {
  UnansweredLogPort,
  UnansweredLogRecord,
} from "../../../application/ports/UnansweredLogPort";

/**
 * Fase 2: Guarda únicamente preguntas ya sanitizadas por PiiSanitizerPolicy.
 */
export class D1UnansweredLogAdapter implements UnansweredLogPort {
  constructor(private readonly db: D1Database) {}

  async record(entry: UnansweredLogRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO unanswered_questions (sanitized_question, language, reason, created_at)
         VALUES (?1, ?2, ?3, ?4)`,
      )
      .bind(
        entry.sanitizedQuestion,
        entry.language,
        entry.reason,
        entry.createdAt,
      )
      .run();
  }
}

/**
 * MVP (Fase 1): No-op hasta activar D1.
 */
export class NoopUnansweredLogAdapter implements UnansweredLogPort {
  async record(): Promise<void> {
    return;
  }
}
