import { describe, expect, it, vi } from "vitest";
import devBundle from "../../seeds/development/knowledge.json";
import { createHttpApp } from "../../src/adapters/in/http/routes";
import { ChatResponseSchema } from "../../src/adapters/in/http/schemas";
import { AllowAllRateLimitAdapter } from "../../src/adapters/out/d1-rate-limit/D1RateLimitAdapter";
import { NoopUnansweredLogAdapter } from "../../src/adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { JsonKnowledgeAdapter } from "../../src/adapters/out/json-knowledge/JsonKnowledgeAdapter";
import { AnswerQuestionUseCase } from "../../src/application/use-cases/AnswerQuestionUseCase";

function buildTestApp() {
  const knowledge = new JsonKnowledgeAdapter({
    profile: devBundle.profile,
    entries: devBundle.entries,
    chips: devBundle.chips,
    unworkedTopics: devBundle.unworkedTopics,
  });

  const useCase = new AnswerQuestionUseCase({
    knowledge,
    llm: {
      async answer() {
        return {
          intent: "portfolio_question",
          entryIds: ["stack-backend"],
          confidence: "high",
          language: "es",
        };
      },
    },
    rateLimit: new AllowAllRateLimitAdapter(),
    unansweredLog: new NoopUnansweredLogAdapter(),
    clock: () => new Date("2026-12-18T12:00:00Z"),
  });

  return createHttpApp({ useCase, allowedOrigin: "http://localhost:5173" });
}

describe("HTTP API + OpenAPI/Swagger", () => {
  const app = buildTestApp();

  it("expone /api/health, /api/profile y /api/chips", async () => {
    expect((await app.request("/api/health")).status).toBe(200);
    expect((await app.request("/api/ready")).status).toBe(200);
    expect((await app.request("/api/profile")).status).toBe(200);
    const chipsRes = await app.request("/api/chips");
    expect(chipsRes.status).toBe(200);
    const chipsJson = (await chipsRes.json()) as { chips: unknown[] };
    expect(chipsJson.chips.length).toBeGreaterThanOrEqual(3);
  });

  it("expone /openapi.json documentando los endpoints clave y /docs con Swagger UI", async () => {
    const specRes = await app.request("/openapi.json");
    expect(specRes.status).toBe(200);
    const spec = (await specRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    };
    expect(spec.openapi).toBe("3.1.0");
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        "/api/health",
        "/api/profile",
        "/api/chips",
        "/api/chat/chip",
        "/api/chat",
      ]),
    );

    expect(Object.keys(spec.components.schemas)).toEqual(
      expect.arrayContaining([
        "ChatRequest",
        "ChatResponse",
        "ChipRequest",
        "ProfileResponse",
        "ChipsResponse",
      ]),
    );

    const docsRes = await app.request("/docs");
    expect(docsRes.status).toBe(200);
    expect(await docsRes.text()).toContain("SwaggerUIBundle");
  });

  it("responde 400 cuando el body es inválido y 404 para chip inexistente", async () => {
    const badChat = await app.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "" }),
    });
    expect(badChat.status).toBe(400);

    const missingChip = await app.request("/api/chat/chip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: "no-existe" }),
    });
    expect(missingChip.status).toBe(404);
  });

  it("registra errores internos con requestId, nombre y mensaje", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      const brokenApp = createHttpApp({
        useCase: new AnswerQuestionUseCase({
          knowledge: {
            async getProfile() {
              throw new Error("profile missing");
            },
            async getAllEntries() {
              return [];
            },
            async getEntryById() {
              return null;
            },
            async getChips() {
              return [];
            },
            async getUnworkedTopics() {
              return { updatedAt: "1970-01-01", topics: [] };
            },
            async getKbVersion() {
              return 1;
            },
          },
          llm: {
            async answer() {
              throw new Error("not used");
            },
          },
          rateLimit: new AllowAllRateLimitAdapter(),
          unansweredLog: new NoopUnansweredLogAdapter(),
        }),
      });

      const response = await brokenApp.request("/api/ready");
      expect(response.status).toBe(500);
      const body = (await response.json()) as {
        error: { code: string };
        requestId: string;
      };
      expect(body.error.code).toBe("INTERNAL");
      expect(consoleError).toHaveBeenCalledTimes(1);
      const logged = JSON.parse(
        String(consoleError.mock.calls[0]?.[0]),
      ) as Record<string, string>;
      expect(logged).toEqual({
        event: "request_failed",
        requestId: body.requestId,
        name: "Error",
        message: "profile missing",
      });
    } finally {
      consoleError.mockRestore();
    }
  });

  it("responde 200 y cumple ChatResponseSchema en POST /api/chat y /api/chat/chip", async () => {
    const chipRes = await app.request("/api/chat/chip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: "stack-backend", language: "es" }),
    });
    expect(chipRes.status).toBe(200);
    expect(ChatResponseSchema.parse(await chipRes.json()).usedLlm).toBe(false);

    const chatRes = await app.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "¿Qué stack backend usas?" }),
    });
    expect(chatRes.status).toBe(200);
    const chat = ChatResponseSchema.parse(await chatRes.json());
    expect(chat.status).toBe("answered");
    expect(chat.requestId).toMatch(/[0-9a-f-]{36}/);
    expect(chatRes.headers.get("x-request-id")).toBe(chat.requestId);
  });
});
