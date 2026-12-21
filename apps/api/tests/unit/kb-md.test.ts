import { describe, expect, it } from "vitest";
import {
  LONG_ANSWER_WARNING_CHARS,
  buildMergeStatements,
  findUnknownPublishIds,
  isProductionDatabase,
  parsePortfolioMarkdown,
  summarizeEntries,
} from "../../scripts/kb-md";

function entrySource(
  id: string,
  overrides: {
    category?: string;
    level?: string;
    tags?: string;
    alias?: string;
    updatedAt?: string;
    validUntil?: string;
    status?: string;
    question?: string;
    answer?: string;
    questionEn?: string;
    answerEn?: string;
  } = {},
): string {
  const lines = [
    "=== ENTRADA ===",
    `id: ${id}`,
    `categoria: ${overrides.category ?? "perfil"}`,
    `nivel: ${overrides.level ?? "dominio"}`,
    `tags: ${overrides.tags ?? "perfil, presentacion"}`,
    ...(overrides.alias !== undefined ? [`alias: ${overrides.alias}`] : []),
    `actualizado: ${overrides.updatedAt ?? "2026-12-21"}`,
    ...(overrides.validUntil !== undefined
      ? [`vence: ${overrides.validUntil}`]
      : []),
    ...(overrides.status !== undefined ? [`estado: ${overrides.status}`] : []),
    "",
    "PREGUNTA:",
    overrides.question ?? "¿Quién eres?",
    "",
    "RESPUESTA:",
    overrides.answer ??
      "Soy una persona interesada en el desarrollo de software.",
    ...(overrides.questionEn !== undefined
      ? ["", "PREGUNTA_EN:", overrides.questionEn]
      : []),
    ...(overrides.answerEn !== undefined
      ? ["", "RESPUESTA_EN:", overrides.answerEn]
      : []),
  ];
  return lines.join("\n");
}

describe("parsePortfolioMarkdown", () => {
  it("parsea fichas válidas y conserva los párrafos de la respuesta", () => {
    const source = [
      "# comentario de plantilla",
      entrySource("que-es-una-api", {
        category: "stack",
        level: "aprendiendo",
        tags: "api, backend, rest",
        alias: "que es una api | api que es",
        validUntil: "2027-01-29",
        status: "published",
        question: "¿Qué es una API?",
        answer: "Primer párrafo.\n\nSegundo párrafo.",
        questionEn: "What is an API?",
        answerEn: "First paragraph.",
      }),
    ].join("\n");

    const result = parsePortfolioMarkdown(source);

    expect(result.errors).toEqual([]);
    expect(result.entries).toHaveLength(1);
    const entry = result.entries[0];
    expect(entry).toMatchObject({
      id: "que-es-una-api",
      category: "stack",
      level: "aprendiendo",
      tags: ["api", "backend", "rest"],
      aliases: ["que es una api", "api que es"],
      updatedAt: "2026-12-21",
      validUntil: "2027-01-29",
      status: "published",
      question: { es: "¿Qué es una API?", en: "What is an API?" },
      answer: {
        es: "Primer párrafo.\n\nSegundo párrafo.",
        en: "First paragraph.",
      },
    });
  });

  it("usa draft por defecto y advierte cuando no hay alias", () => {
    const result = parsePortfolioMarkdown(entrySource("sin-alias"));

    expect(result.errors).toEqual([]);
    expect(result.entries[0]?.status).toBe("draft");
    expect(result.warnings).toEqual([
      expect.objectContaining({
        entryId: "sin-alias",
        message: expect.stringContaining("sin alias"),
      }),
    ]);
  });

  it("reporta errores con ficha y línea", () => {
    const source = [
      "=== ENTRADA ===",
      "id: Bad_ID",
      "categoria: inventada",
      "nivel: experto",
      "tags:",
      "actualizado: 2026-02-30",
      "vence: 2026-13-01",
      "estado: publicado",
      "",
      "PREGUNTA:",
      "   ",
      "",
      "RESPUESTA:",
      "   ",
    ].join("\n");

    const result = parsePortfolioMarkdown(source);
    const lines = result.errors.map((error) => error.line);

    expect(result.entries).toEqual([]);
    expect(lines).toEqual([2, 3, 4, 5, 6, 7, 8, 10, 13]);
    expect(result.errors.every((error) => error.entryIndex === 1)).toBe(true);
    expect(result.errors[0]?.message).toContain("id inválido");
    expect(result.errors[1]?.message).toContain("Categoría inválida");
    expect(result.errors[2]?.message).toContain("Nivel inválido");
    expect(result.errors[3]?.message).toContain("al menos un tag");
    expect(result.errors[4]?.message).toContain("Fecha inválida");
    expect(result.errors[5]?.message).toContain("Fecha inválida");
    expect(result.errors[6]?.message).toContain("Estado inválido");
    expect(result.errors[7]?.message).toContain("PREGUNTA");
    expect(result.errors[8]?.message).toContain("RESPUESTA");
  });

  it("detecta ids duplicados", () => {
    const source = [
      entrySource("repetida"),
      entrySource("repetida", { question: "¿Otra pregunta?" }),
    ].join("\n\n");

    const result = parsePortfolioMarkdown(source);

    expect(result.entries).toHaveLength(1);
    expect(result.errors).toEqual([
      expect.objectContaining({
        entryIndex: 2,
        entryId: "repetida",
        message: expect.stringContaining("id duplicado"),
      }),
    ]);
  });

  it("exige que PREGUNTA_EN y RESPUESTA_EN vayan juntas", () => {
    const source = entrySource("solo-ingles", {
      questionEn: "Who are you?",
    });

    const result = parsePortfolioMarkdown(source);

    expect(result.entries).toEqual([]);
    expect(result.errors).toEqual([
      expect.objectContaining({
        entryIndex: 1,
        message: expect.stringContaining("PREGUNTA_EN y RESPUESTA_EN"),
      }),
    ]);
  });

  it("advierte de alias repetidos entre fichas distintas", () => {
    const source = [
      entrySource("primera", { alias: "api | backend" }),
      entrySource("segunda", { alias: "api | rest" }),
    ].join("\n\n");

    const result = parsePortfolioMarkdown(source);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          entryId: "segunda",
          message: expect.stringContaining(
            'Alias repetido entre fichas distintas: "api"',
          ),
        }),
      ]),
    );
  });

  it("advierte de respuestas muy largas", () => {
    const source = entrySource("respuesta-larga", {
      alias: "respuesta larga",
      answer: "x".repeat(LONG_ANSWER_WARNING_CHARS + 1),
    });

    const result = parsePortfolioMarkdown(source);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      expect.objectContaining({
        entryId: "respuesta-larga",
        message: expect.stringContaining("Respuesta muy larga"),
      }),
    ]);
  });

  it("resume fichas, ids, categorías y estados", () => {
    const result = parsePortfolioMarkdown(
      [
        entrySource("perfil-uno", { category: "perfil" }),
        entrySource("stack-uno", {
          category: "stack",
          status: "published",
        }),
      ].join("\n\n"),
    );

    expect(summarizeEntries(result.entries)).toEqual({
      total: 2,
      ids: ["perfil-uno", "stack-uno"],
      categories: { perfil: 1, stack: 1 },
      statuses: { draft: 1, published: 1 },
    });
  });
});

describe("buildMergeStatements", () => {
  it("hace upsert por id, no borra otras tablas y permite publicar por flag", () => {
    const result = parsePortfolioMarkdown(
      [
        entrySource("borrador", { alias: "borrador" }),
        entrySource("publicada", { alias: "publicada" }),
      ].join("\n\n"),
    );
    const sql = buildMergeStatements(result.entries, ["publicada"]).join("\n");

    expect(sql).toContain("ON CONFLICT(id) DO UPDATE");
    expect(sql).toContain("UPDATE meta SET kb_version = kb_version + 1");
    expect(sql).toContain("'published'");
    expect(sql).toContain("'draft'");
    expect(sql).not.toMatch(/DELETE FROM entries\b/);
    expect(sql).not.toContain("DELETE FROM profile");
    expect(sql).not.toContain("DELETE FROM chips");
    expect(sql).not.toContain("DELETE FROM unworked_topics");
  });

  it("detecta ids de publicación que no existen en el archivo", () => {
    const result = parsePortfolioMarkdown(entrySource("existente"));

    expect(
      findUnknownPublishIds(result.entries, ["existente", "otra"]),
    ).toEqual(["otra"]);
  });
});

describe("isProductionDatabase", () => {
  it("identifica los nombres de producción conocidos", () => {
    expect(isProductionDatabase("portfolio-chat-db")).toBe(true);
    expect(isProductionDatabase("portfolio-chat-db-production")).toBe(true);
    expect(isProductionDatabase("portfolio-chat-db-prod")).toBe(true);
    expect(isProductionDatabase("portfolio-chat-db-staging")).toBe(false);
  });
});
