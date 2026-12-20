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
    const normalized = entry.sanitizedQuestion
      .normalize("NFKC")
      .trim()
      .toLocaleLowerCase(entry.language);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(normalized),
    );
    const textHash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const reason =
      entry.reason === "no_local_fallback"
        ? "llm_unavailable"
        : entry.reason === "low_confidence"
          ? "low_confidence"
          : "no_match";
    await this.db
      .prepare(
        `INSERT INTO pending_questions (id, text_sanitized, text_hash, language, reason, first_seen, last_seen)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
         ON CONFLICT(text_hash) DO UPDATE SET
           occurrences = pending_questions.occurrences + 1,
           last_seen = excluded.last_seen`,
      )
      .bind(
        crypto.randomUUID(),
        entry.sanitizedQuestion,
        textHash,
        entry.language,
        reason,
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
