import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { D1KnowledgeAdapter } from "../../src/adapters/out/d1-knowledge/D1KnowledgeAdapter";
import { D1UnansweredLogAdapter } from "../../src/adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { D1AdminAdapter } from "../../src/adapters/out/admin/D1AdminAdapter";
import { AllowAllRateLimitAdapter } from "../../src/adapters/out/d1-rate-limit/D1RateLimitAdapter";
import { NoopUnansweredLogAdapter } from "../../src/adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { AnswerQuestionUseCase } from "../../src/application/use-cases/AnswerQuestionUseCase";
import { D1ChatEventAdapter } from "../../src/adapters/out/d1-events/D1ChatEventAdapter";

const db = (env as typeof env & { DB: D1Database }).DB;

describe("D1 content schema", () => {
  it("answers a pending question by creating published D1 content and invalidating route cache", async () => {
    const question = "¿Qué contiene la prueba?";
    const unansweredUseCase = new AnswerQuestionUseCase({
      knowledge: new D1KnowledgeAdapter(db),
      llm: {
        async answer() {
          return {
            intent: "portfolio_question",
            entryIds: [],
            confidence: "low",
            language: "es",
          };
        },
      },
      rateLimit: new AllowAllRateLimitAdapter(),
      unansweredLog: new D1UnansweredLogAdapter(db),
    });
    expect(
      (
        await unansweredUseCase.answerQuestion({
          message: question,
          language: "es",
        })
      ).status,
    ).toBe("no_answer");
    const id = (
      await db
        .prepare("SELECT id FROM pending_questions WHERE text_sanitized = ?")
        .bind(question)
        .first<{ id: string }>()
    )?.id;
    expect(id).toBeTruthy();
    const before =
      (
        await db
          .prepare("SELECT kb_version FROM meta WHERE id = 1")
          .first<{ kb_version: number }>()
      )?.kb_version ?? 0;
    const entryId = await new D1AdminAdapter(db).answerPending(
      id!,
      {
        es: {
          question: "¿Qué contiene la prueba?",
          answer: "Una respuesta que escribí y guardé en D1.",
        },
        category: "stack",
        level: "dominio",
        tags: ["integración"],
        aliases: ["flujo admin"],
        publish: true,
      },
      "2026-12-20T00:00:00.000Z",
    );
    expect(entryId).toBeTruthy();
    const pending = await db
      .prepare(
        "SELECT status, resolved_entry_id FROM pending_questions WHERE id = ?",
      )
      .bind(id)
      .first<{ status: string; resolved_entry_id: string }>();
    expect(pending).toMatchObject({
      status: "answered",
      resolved_entry_id: entryId,
    });
    const stored = await new D1KnowledgeAdapter(db).getEntryById(entryId!);
    expect(stored?.answer.es).toBe("Una respuesta que escribí y guardé en D1.");
    const useCase = new AnswerQuestionUseCase({
      knowledge: new D1KnowledgeAdapter(db),
      llm: {
        async answer() {
          return {
            intent: "portfolio_question",
            entryIds: [entryId!],
            confidence: "high",
            language: "es",
          };
        },
      },
      rateLimit: new AllowAllRateLimitAdapter(),
      unansweredLog: new NoopUnansweredLogAdapter(),
    });
    const chatResponse = await useCase.answerQuestion({
      message: question,
      language: "es",
    });
    expect(chatResponse.answer).toBe(
      "Una respuesta que escribí y guardé en D1.",
    );
    expect(chatResponse.usedEntryIds).toEqual([entryId]);
    const after =
      (
        await db
          .prepare("SELECT kb_version FROM meta WHERE id = 1")
          .first<{ kb_version: number }>()
      )?.kb_version ?? 0;
    expect(after).toBe(before + 1);
    await db
      .prepare("DELETE FROM pending_questions WHERE id = ?")
      .bind(id)
      .run();
    await db.prepare("DELETE FROM entries WHERE id = ?").bind(entryId).run();
    await db
      .prepare("UPDATE meta SET kb_version = ? WHERE id = 1")
      .bind(before)
      .run();
  });
  it("creates the versioned content, queue, cache and telemetry tables", async () => {
    const result = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all<{ name: string }>();
    const tables = new Set(result.results.map((row) => row.name));

    for (const name of [
      "entries",
      "entry_i18n",
      "entry_aliases",
      "entry_tags",
      "profile",
      "chips",
      "pending_questions",
      "unworked_topics",
      "route_cache",
      "rate_limit_buckets",
      "chat_events",
      "feedback",
      "admin_audit",
      "meta",
    ]) {
      expect(tables.has(name), `${name} exists`).toBe(true);
    }

    const meta = await db
      .prepare("SELECT kb_version FROM meta WHERE id = 1")
      .first<{ kb_version: number }>();
    expect(meta?.kb_version).toBe(1);
  });

  it("enforces language, state, uniqueness and foreign key constraints", async () => {
    await expect(
      db
        .prepare(
          "INSERT INTO entries (id, category, level, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(
          "known-entry",
          "stack",
          "dominio",
          "published",
          "2026-12-20",
          "2026-12-20",
        )
        .run(),
    ).resolves.toMatchObject({ success: true });
    await db
      .prepare(
        "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'es', ?, ?)",
      )
      .bind("known-entry", "¿Qué es?", "Es una entrada de prueba.")
      .run();

    await expect(
      db
        .prepare(
          "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, ?, ?, ?)",
        )
        .bind("missing-entry", "es", "pregunta", "respuesta")
        .run(),
    ).rejects.toThrow();

    await expect(
      db
        .prepare(
          "INSERT INTO pending_questions (id, text_sanitized, text_hash, language, reason, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          "p1",
          "pregunta",
          "hash",
          "fr",
          "no_match",
          "2026-12-20",
          "2026-12-20",
        )
        .run(),
    ).rejects.toThrow();
  });

  it("stores PII-free chat telemetry and links feedback to a request", async () => {
    const requestId = crypto.randomUUID();
    const events = new D1ChatEventAdapter(db);
    await events.record(
      requestId,
      {
        status: "no_answer",
        language: "es",
        answer: "Aún no documentado",
        usedEntryIds: [],
        sources: [],
        usedLlm: false,
      },
      12,
      "2026-12-20T00:00:00.000Z",
    );
    await expect(
      events.feedback(
        requestId,
        true,
        "La respuesta fue clara",
        "2026-12-20T00:01:00.000Z",
      ),
    ).resolves.toBe(true);
    await expect(
      events.feedback(
        crypto.randomUUID(),
        false,
        undefined,
        "2026-12-20T00:02:00.000Z",
      ),
    ).resolves.toBe(false);
    await db
      .prepare("DELETE FROM chat_events WHERE request_id = ?")
      .bind(requestId)
      .run();
  });

  it("reads only published entries and maps translations, chips and profile", async () => {
    await db
      .prepare(
        "INSERT INTO entries (id, category, level, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)",
      )
      .bind(
        "published-entry",
        "stack",
        "dominio",
        "published",
        "2026-12-20",
        "2026-12-20",
        "draft-entry",
        "stack",
        "aprendiendo",
        "draft",
        "2026-12-20",
        "2026-12-20",
      )
      .run();
    await db
      .prepare(
        "INSERT INTO entry_i18n (entry_id, lang, question, answer) VALUES (?, 'es', ?, ?), (?, 'en', ?, ?)",
      )
      .bind(
        "published-entry",
        "¿Qué stack?",
        "Uso TypeScript.",
        "published-entry",
        "Which stack?",
        "I use TypeScript.",
      )
      .run();
    await db
      .prepare("INSERT INTO entry_tags (entry_id, tag) VALUES (?, ?)")
      .bind("published-entry", "typescript")
      .run();
    await db
      .prepare("INSERT INTO entry_aliases (entry_id, alias) VALUES (?, ?)")
      .bind("published-entry", "stack typescript")
      .run();
    await db
      .prepare(
        "INSERT INTO chips (entry_id, position, label_es, label_en) VALUES (?, ?, ?, ?)",
      )
      .bind("published-entry", 0, "Stack", "Stack")
      .run();
    await db
      .prepare(
        "INSERT INTO profile (id, full_name, role, location, work_mode, availability_label_es, availability_label_en, availability_valid_until, availability_fallback_es, availability_fallback_en, updated_at) VALUES (1, 'Test', 'Developer', '', '', 'Disponible', 'Available', '2027-01-01', 'Consulta', 'Ask', '2026-12-20')",
      )
      .run();
    await db
      .prepare(
        "INSERT INTO unworked_topics (topic, updated_at) VALUES ('graph databases', '2026-12-20')",
      )
      .run();

    const adapter = new D1KnowledgeAdapter(db);
    const entries = await adapter.getAllEntries();
    expect(entries.map((entry) => entry.id)).toEqual([
      "known-entry",
      "published-entry",
    ]);
    expect(
      entries.find((entry) => entry.id === "published-entry"),
    ).toMatchObject({
      id: "published-entry",
      question: { es: "¿Qué stack?", en: "Which stack?" },
      answer: { es: "Uso TypeScript.", en: "I use TypeScript." },
      tags: ["typescript"],
      aliases: ["stack typescript"],
    });
    expect(await adapter.getEntryById("draft-entry")).toBeNull();
    expect(await adapter.getChips()).toEqual([
      { entryId: "published-entry", label: { es: "Stack", en: "Stack" } },
    ]);
    expect((await adapter.getProfile()).availability.validUntil).toBe(
      "2027-01-01",
    );
    expect((await adapter.getUnworkedTopics()).topics).toEqual([
      "graph databases",
    ]);
  });

  it("deduplicates pending questions by normalized SHA-256 hash", async () => {
    const adapter = new D1UnansweredLogAdapter(db);
    const base = {
      sanitizedQuestion: "¿Qué es una API?",
      language: "es" as const,
      reason: "llm_unanswerable" as const,
      createdAt: "2026-12-20T10:00:00.000Z",
    };
    await adapter.record(base);
    await adapter.record({
      ...base,
      sanitizedQuestion: " ¿QUÉ ES UNA API? ",
      createdAt: "2026-12-20T10:01:00.000Z",
    });

    const pending = await db
      .prepare("SELECT occurrences, last_seen FROM pending_questions")
      .first<{ occurrences: number; last_seen: string }>();
    expect(pending).toEqual({
      occurrences: 2,
      last_seen: "2026-12-20T10:01:00.000Z",
    });
  });
});
