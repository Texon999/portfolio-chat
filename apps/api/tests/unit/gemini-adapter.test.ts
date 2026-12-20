import { describe, expect, it, vi } from "vitest";
import { GeminiLlmAdapter } from "../../src/adapters/out/gemini/GeminiLlmAdapter";

const query = {
  question: "Â¿QuÃ© stack usas?",
  language: "es" as const,
  entries: [
    {
      id: "stack-backend",
      questions: ["Â¿QuÃ© stack backend manejas?"],
      aliases: ["backend"],
    },
  ],
};
const payload = (decision: unknown) =>
  new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(decision) }] },
        },
      ],
    }),
    { status: 200 },
  );
const valid = {
  intent: "portfolio_question",
  entryIds: ["stack-backend"],
  confidence: "high",
  language: "es",
};

describe("GeminiLlmAdapter", () => {
  it("returns a validated route and sends no answer content", async () => {
    const fetchImpl = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        expect(String(init?.body)).not.toContain("Trabajo con Express");
        return payload(valid);
      },
    ) as unknown as typeof fetch;
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl,
      }).answer(query),
    ).resolves.toEqual(valid);
  });

  it("retries a 429 once", async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () =>
      ++calls === 1 ? new Response("busy", { status: 429 }) : payload(valid),
    ) as unknown as typeof fetch;
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl,
        retryDelayMs: 0,
      }).answer(query),
    ).resolves.toEqual(valid);
    expect(calls).toBe(2);
  });

  it("rejects invalid JSON and blocked prompts", async () => {
    const invalid = new Response(
      JSON.stringify({
        candidates: [
          { finishReason: "STOP", content: { parts: [{ text: "not-json" }] } },
        ],
      }),
    );
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl: async () => invalid,
      }).answer(query),
    ).rejects.toThrow();
    const blocked = new Response(
      JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }),
    );
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl: async () => blocked,
      }).answer(query),
    ).rejects.toThrow("blocked");
  });

  it("rejects IDs outside the supplied shortlist", async () => {
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl: async () => payload({ ...valid, entryIds: ["unknown"] }),
      }).answer(query),
    ).rejects.toThrow();
  });

  it("aborts a timed out request", async () => {
    const fetchImpl: typeof fetch = async (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new Error("aborted")),
        );
      });
    await expect(
      new GeminiLlmAdapter({
        apiKey: "test",
        model: "model",
        fetchImpl,
        timeoutMs: 5,
      }).answer(query),
    ).rejects.toThrow();
  });
});
