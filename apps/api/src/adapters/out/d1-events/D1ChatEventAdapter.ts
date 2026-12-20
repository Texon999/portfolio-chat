import type { ChatEventPort } from "../../../application/ports/ChatEventPort";
import type { ChatResponse } from "../../../domain/model/ChatModels";

export class D1ChatEventAdapter implements ChatEventPort {
  constructor(private readonly db: D1Database) {}

  async record(
    requestId: string,
    response: ChatResponse,
    latencyMs: number,
    createdAt: string,
  ): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO chat_events (request_id, status, used_llm, latency_ms, entry_ids_json, cache_hit, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
      )
      .bind(
        requestId,
        response.status,
        response.usedLlm ? 1 : 0,
        Math.max(0, Math.round(latencyMs)),
        JSON.stringify(response.usedEntryIds),
        createdAt,
      )
      .run();
  }

  async feedback(
    requestId: string,
    helpful: boolean,
    comment: string | undefined,
    createdAt: string,
  ): Promise<boolean> {
    const result = await this.db
      .prepare(
        "INSERT INTO feedback (id, request_id, helpful, comment, created_at) SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM chat_events WHERE request_id = ?)",
      )
      .bind(
        crypto.randomUUID(),
        requestId,
        helpful ? 1 : 0,
        comment?.trim() || null,
        createdAt,
        requestId,
      )
      .run();
    return (result.meta.changes ?? 0) > 0;
  }
}
