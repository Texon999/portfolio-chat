import type { RouteCachePort } from "../../../application/ports/RouteCachePort";
import type { LlmDecision } from "../../../domain/model/ChatModels";

export class D1RouteCacheAdapter implements RouteCachePort {
  constructor(private readonly db: D1Database) {}

  async get(question: string, version: number): Promise<LlmDecision | null> {
    const hash = await this.hash(question);
    const row = await this.db
      .prepare(
        "SELECT intent, entry_ids_json, confidence, language FROM route_cache WHERE question_hash = ? AND kb_version = ?",
      )
      .bind(hash, version)
      .first<{
        intent: LlmDecision["intent"];
        entry_ids_json: string;
        confidence: LlmDecision["confidence"];
        language: LlmDecision["language"];
      }>();
    return row
      ? {
          intent: row.intent,
          entryIds: JSON.parse(row.entry_ids_json) as string[],
          confidence: row.confidence,
          language: row.language,
        }
      : null;
  }

  async set(
    question: string,
    version: number,
    decision: LlmDecision,
  ): Promise<void> {
    const hash = await this.hash(question);
    await this.db
      .prepare(
        `INSERT OR REPLACE INTO route_cache (question_hash, kb_version, intent, entry_ids_json, confidence, language, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        hash,
        version,
        decision.intent,
        JSON.stringify(decision.entryIds),
        decision.confidence,
        decision.language,
        new Date().toISOString(),
      )
      .run();
  }

  private async hash(question: string): Promise<string> {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(question),
    );
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }
}
