import { describe, expect, it, vi } from "vitest";
import { LlmProviderError } from "../../src/application/ports/LlmPort";
import {
  DEFAULT_WORKERS_AI_MODEL,
  WorkersAiLlmAdapter,
} from "../../src/adapters/out/workers-ai/WorkersAiLlmAdapter";

const query = {
  question: "¿Con qué tecnologías trabajas?",
  language: "es" as const,
  entries: [
    {
      id: "tecnologias",
      questions: ["¿Con qué tecnologías trabajas?"],
      aliases: ["stack", "qué tecnologías manejas"],
    },
    {
      id: "proyectos",
      questions: ["¿Qué proyectos tienes?"],
      aliases: ["proyectos", "portafolio"],
    },
  ],
};

const valid = {
  intent: "portfolio_question",
  entryIds: ["tecnologias"],
  confidence: "high",
  language: "es",
};

function completion(content: unknown, finishReason = "stop") {
  return {
    choices: [
      {
        finish_reason: finishReason,
        message: {
          role: "assistant",
          content:
            typeof content === "string" ? content : JSON.stringify(content),
        },
      },
    ],
  };
}

function makeAdapter(
  run: ReturnType<typeof vi.fn>,
  config?: { timeoutMs?: number },
) {
  return new WorkersAiLlmAdapter({
    ai: { run } as unknown as Ai,
    ...(config?.timeoutMs !== undefined ? { timeoutMs: config.timeoutMs } : {}),
  });
}

describe("WorkersAiLlmAdapter", () => {
  it("returns a validated route with a short strict prompt", async () => {
    const run = vi.fn(async () => completion(valid));
    const adapter = makeAdapter(run);

    await expect(adapter.answer(query)).resolves.toEqual(valid);
    expect(adapter.provider).toBe("workers-ai");
    expect(run).toHaveBeenCalledTimes(1);

    const [model, inputs] = run.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(model).toBe(DEFAULT_WORKERS_AI_MODEL);
    expect(inputs).toMatchObject({
      max_completion_tokens: 160,
      temperature: 0,
      reasoning_effort: null,
      chat_template_kwargs: { enable_thinking: false },
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "portfolio_route_decision",
          strict: true,
          schema: {
            additionalProperties: false,
            required: ["intent", "entryIds", "confidence", "language"],
          },
        },
      },
    });
    const messages = inputs.messages as Array<{
      role: string;
      content: string;
    }>;
    expect(messages[0]?.role).toBe("system");
    expect(messages[0]?.content).toContain("never answer");
    expect(messages[0]?.content).toContain(
      "never choose a merely similar entry",
    );
    const userPayload = JSON.parse(messages[1]?.content ?? "{}") as {
      question: string;
      language: string;
      shortlist: unknown[];
    };
    expect(userPayload.question).toBe(query.question);
    expect(userPayload.shortlist).toEqual(query.entries);
    expect(messages[1]?.content).not.toContain("Trabajo principalmente");
  });

  it("accepts the legacy response shape", async () => {
    const run = vi.fn(async () => ({ response: JSON.stringify(valid) }));
    await expect(makeAdapter(run).answer(query)).resolves.toEqual(valid);
    const inputs = (
      run.mock.calls[0] as unknown as [string, Record<string, unknown>]
    )[1];
    expect(inputs.response_format).toBeDefined();
  });

  it("supports an empty shortlist so the model can classify non-portfolio input", async () => {
    const run = vi.fn(async () =>
      completion({
        intent: "off_topic",
        entryIds: [],
        confidence: "low",
        language: "es",
      }),
    );
    const decision = await makeAdapter(run).answer({
      question: "¿Qué deporte practicas?",
      language: "es",
      entries: [],
    });
    expect(decision.intent).toBe("off_topic");
    const inputs = (
      run.mock.calls[0] as unknown as [
        string,
        {
          messages: Array<{ content: string }>;
          response_format: {
            json_schema: {
              schema: { properties: { entryIds: { maxItems: number } } };
            };
          };
        },
      ]
    )[1];
    expect(
      inputs.response_format.json_schema.schema.properties.entryIds.maxItems,
    ).toBe(0);
    expect(JSON.parse(inputs.messages[1]?.content ?? "{}")).toMatchObject({
      shortlist: [],
    });
  });

  it("rejects invalid JSON, malformed decisions and IDs outside the shortlist", async () => {
    const invalidCases = [
      { content: "not-json", message: "invalid JSON" },
      {
        content: { ...valid, extra: true },
        message: "invalid routing object",
      },
      {
        content: { ...valid, entryIds: ["tecnologias", "tecnologias"] },
        message: "invalid routing object",
      },
      {
        content: { ...valid, entryIds: ["unknown"] },
        message: "outside the supplied shortlist",
      },
      {
        content: { ...valid, intent: "off_topic", entryIds: ["tecnologias"] },
        message: "invalid routing object",
      },
    ];
    for (const testCase of invalidCases) {
      const run = vi.fn(async () => completion(testCase.content));
      await expect(makeAdapter(run).answer(query)).rejects.toThrow(
        testCase.message,
      );
    }
  });

  it("rejects refusals and non-stop completions", async () => {
    const refused = vi.fn(async () => ({
      choices: [
        {
          finish_reason: "stop",
          message: { role: "assistant", content: null, refusal: "no" },
        },
      ],
    }));
    await expect(makeAdapter(refused).answer(query)).rejects.toThrow("refused");

    const truncated = vi.fn(async () => completion(valid, "length"));
    await expect(makeAdapter(truncated).answer(query)).rejects.toThrow(
      "did not finish normally",
    );

    const empty = vi.fn(async () => completion(""));
    await expect(makeAdapter(empty).answer(query)).rejects.toThrow("empty");

    const errorResponse = vi.fn(async () => ({ error: "quota exceeded" }));
    await expect(makeAdapter(errorResponse).answer(query)).rejects.toThrow(
      "quota exceeded",
    );
  });

  it("wraps provider errors with the real reason and status", async () => {
    const cause = Object.assign(new Error("daily neuron limit reached"), {
      status: 429,
    });
    const run = vi.fn(async () => {
      throw cause;
    });
    const error = await makeAdapter(run)
      .answer(query)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LlmProviderError);
    expect(error).toMatchObject({
      provider: "workers-ai",
      status: 429,
      message: "Workers AI request failed: daily neuron limit reached.",
    });
  });

  it("aborts a timed out binding call", async () => {
    const run = vi.fn(
      (
        _model: string,
        _inputs: Record<string, unknown>,
        options?: { signal?: AbortSignal },
      ) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
    await expect(
      makeAdapter(run, { timeoutMs: 5 }).answer(query),
    ).rejects.toThrow("timed out after 5ms");
  });
});
