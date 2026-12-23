import { describe, expect, it } from "vitest";
import type { KnowledgeEntry } from "../../src/domain/model/KnowledgeEntry";
import { LocalKnowledgeMatcher } from "../../src/domain/services/LocalKnowledgeMatcher";

function makeEntry(
  id: string,
  overrides: Partial<KnowledgeEntry> = {},
): KnowledgeEntry {
  return {
    id,
    category: "stack",
    tags: [],
    aliases: [],
    level: "dominio",
    updatedAt: "2026-12-21",
    question: { es: "Pregunta de prueba" },
    answer: { es: "Respuesta de prueba" },
    ...overrides,
  };
}

const matcher = new LocalKnowledgeMatcher();

describe("LocalKnowledgeMatcher", () => {
  it("normaliza plurales simples para encontrar coincidencias", () => {
    const entries = [
      makeEntry("frameworks", {
        tags: ["frameworks"],
        aliases: ["frameworks"],
        question: { es: "Frameworks" },
      }),
    ];

    const matches = matcher.findTopMatches("¿Qué framework usas?", entries);

    expect(matches).toHaveLength(1);
    expect(matches[0]?.entry.id).toBe("frameworks");
    expect(matches[0]?.score).toBe(6);
    expect(matcher.findClearMatch("¿Qué framework usas?", entries)).toEqual({
      entry: entries[0],
      score: 6,
      margin: 6,
    });
  });

  it("ignora stopwords en español sin producir coincidencias tangenciales", () => {
    const entries = [
      makeEntry("saludo", {
        tags: ["hola", "como", "estas"],
        question: { es: "Hola cómo estás" },
      }),
    ];

    expect(matcher.findTopMatches("Hola, ¿cómo estás?", entries)).toEqual([]);
    expect(matcher.findClearMatch("Hola, ¿cómo estás?", entries)).toBeNull();
  });

  it("reconoce un alias completo aunque la pregunta tenga stopwords alrededor", () => {
    const entries = [
      makeEntry("sobre-mi", {
        aliases: ["sobre ti"],
        question: { es: "Presentación" },
      }),
    ];

    expect(
      matcher.findClearMatch("Hola, cuéntame un poco sobre ti", entries),
    ).toMatchObject({
      entry: { id: "sobre-mi" },
      score: 6,
    });
  });

  it("penaliza un término genérico cuando hay un tema específico claro", () => {
    const entries = [
      makeEntry("proyectos", {
        tags: ["proyectos"],
        aliases: ["proyectos", "qué proyectos tienes"],
        question: { es: "¿Qué proyectos tienes?" },
      }),
      makeEntry("tecnologias", {
        tags: ["typescript"],
        aliases: ["tecnologías", "qué tecnologías usas"],
        question: { es: "¿Con qué tecnologías trabajas?" },
      }),
    ];
    const question = "¿Qué tecnologías usas en tus proyectos?";

    const matches = matcher.findTopMatches(question, entries);

    expect(matches.map((match) => match.entry.id)).toEqual([
      "tecnologias",
      "proyectos",
    ]);
    expect(matches[0]?.score).toBeGreaterThan(matches[1]?.score ?? 0);
    expect(matcher.findClearMatch(question, entries)).toBeNull();
  });

  it("mantiene una coincidencia clara con un término genérico si no hay otro tema", () => {
    const entries = [
      makeEntry("proyectos", {
        tags: ["proyectos"],
        aliases: ["proyectos", "qué proyectos tienes"],
        question: { es: "¿Qué proyectos tienes?" },
      }),
      makeEntry("tecnologias", {
        tags: ["typescript"],
        aliases: ["tecnologías"],
        question: { es: "¿Con qué tecnologías trabajas?" },
      }),
    ];

    expect(
      matcher.findClearMatch("¿Qué proyectos has construido?", entries),
    ).toMatchObject({ entry: { id: "proyectos" } });
  });

  it("no considera clara una coincidencia por debajo del umbral mínimo", () => {
    const entries = [
      makeEntry("react", {
        tags: ["react"],
        question: { es: "React" },
      }),
    ];

    expect(matcher.findTopMatches("react", entries)[0]?.score).toBe(4);
    expect(matcher.findClearMatch("react", entries)).toBeNull();
    expect(matcher.findBestMatch("react", entries)).toBeNull();
  });

  it("no considera clara una coincidencia con margen insuficiente", () => {
    const entries = [
      makeEntry("alpha", {
        tags: ["react", "node"],
        question: { es: "React node" },
      }),
      makeEntry("beta", {
        tags: ["react", "node"],
        question: { es: "React" },
      }),
    ];

    expect(matcher.findTopMatches("react node", entries)[0]?.entry.id).toBe(
      "alpha",
    );
    expect(matcher.findClearMatch("react node", entries)).toBeNull();
  });

  it("rechaza una coincidencia clara si dos fichas tienen alias completo", () => {
    const entries = [
      makeEntry("primera", {
        aliases: ["react", "frontend"],
      }),
      makeEntry("segunda", {
        aliases: ["react"],
        tags: ["react"],
      }),
    ];

    expect(matcher.findTopMatches("react frontend", entries)[0]?.entry.id).toBe(
      "primera",
    );
    expect(matcher.findClearMatch("react frontend", entries)).toBeNull();
  });

  it("no devuelve fichas tangenciales para preguntas sin coincidencia", () => {
    const entries = [
      makeEntry("a-que-te-dedicas", {
        tags: ["especialidad"],
        aliases: ["a qué te dedicas", "cuál es tu especialidad"],
        question: { es: "¿A qué te dedicas y cuál es tu especialidad?" },
      }),
    ];

    expect(
      matcher.findTopMatches("¿Cuál es tu salario esperado?", entries),
    ).toEqual([]);
    expect(
      matcher.findBestMatch("¿Cuál es tu salario esperado?", entries),
    ).toBeNull();
  });

  it("detecta dos temas distintos cuando la pregunta pide dos cosas", () => {
    const entries = [
      makeEntry("disponibilidad-inicio", {
        tags: ["disponibilidad", "inicio"],
        aliases: ["cuándo puedes empezar"],
        question: { es: "¿Cuándo puedes empezar?" },
      }),
      makeEntry("tecnologias", {
        tags: ["tecnologias"],
        aliases: ["tecnologías", "qué sabes"],
        question: { es: "¿Qué sabes de programación?" },
      }),
    ];
    const question = "¿Cuándo puedes empezar y qué sabes?";

    expect(
      matcher
        .findDistinctTopicMatches(question, entries)
        .map((entry) => entry.id),
    ).toEqual(["disponibilidad-inicio", "tecnologias"]);
    expect(matcher.findClearMatch(question, entries)).toBeNull();
  });

  it("no pide aclaración para un saludo seguido de una sola pregunta", () => {
    const entries = [
      makeEntry("saludo", {
        tags: ["saludo"],
        aliases: ["hola"],
        question: { es: "Hola" },
      }),
      makeEntry("proyectos", {
        tags: ["proyectos"],
        aliases: ["proyectos", "qué proyectos tienes"],
        question: { es: "¿Qué proyectos tienes?" },
      }),
    ];
    const question = "hola, qué proyectos tienes";

    expect(matcher.findDistinctTopicMatches(question, entries)).toEqual([]);
    expect(matcher.findClearMatch(question, entries)).toMatchObject({
      entry: { id: "proyectos" },
    });
  });

  it("no pide aclaración cuando dos paráfrasis hablan del mismo tema", () => {
    const entries = [
      makeEntry("proyectos", {
        tags: ["proyectos"],
        aliases: ["proyectos", "qué proyectos tienes", "qué has hecho"],
        question: { es: "¿Qué proyectos tienes?" },
      }),
    ];
    const question = "¿Qué proyectos tienes y qué has hecho?";

    expect(matcher.findDistinctTopicMatches(question, entries)).toEqual([]);
    expect(matcher.findClearMatch(question, entries)).toMatchObject({
      entry: { id: "proyectos" },
    });
  });

  it("no pide aclaración para una elección entre frontend y backend", () => {
    const entries = [
      makeEntry("a-que-te-dedicas", {
        tags: ["frontend", "backend"],
        aliases: ["eres frontend o backend"],
        question: { es: "¿Eres frontend o backend?" },
      }),
      makeEntry("frontend", {
        tags: ["frontend"],
        aliases: ["qué usas en frontend"],
        question: { es: "¿Qué usas en frontend?" },
      }),
      makeEntry("backend", {
        tags: ["backend"],
        aliases: ["qué usas en backend"],
        question: { es: "¿Qué usas en backend?" },
      }),
    ];
    const question = "eres frontend o backend";

    expect(matcher.findDistinctTopicMatches(question, entries)).toEqual([]);
    expect(matcher.findClearMatch(question, entries)).toMatchObject({
      entry: { id: "a-que-te-dedicas" },
    });
  });

  it("no fuerza coincidencias locales para preguntas de opinión", () => {
    const entries = [
      makeEntry("proyecto-cine-leonelda", {
        tags: ["cine"],
        aliases: ["cine"],
        question: { es: "¿Te gusta el cine?" },
      }),
    ];
    const question = "¿Te gusta el cine?";

    expect(matcher.findTopMatches(question, entries)).toEqual([]);
    expect(matcher.findClearMatch(question, entries)).toBeNull();
  });

  it("reconoce las nuevas formas de preguntar por la motivación", () => {
    const entries = [
      makeEntry("motivacion", {
        tags: ["motivacion"],
        aliases: [
          "por qué te gusta programar",
          "qué te motiva",
          "qué te gusta de programar",
          "qué te gusta de poder programar",
          "qué disfrutas de programar",
        ],
        question: { es: "¿Qué te motiva a programar?" },
      }),
      makeEntry("aprendiendo-ahora", {
        tags: ["aprendiendo", "arquitectura"],
        aliases: ["qué estás aprendiendo"],
        question: { es: "¿Qué estás aprendiendo ahora?" },
      }),
    ];

    for (const question of [
      "Que te gusta de poder programar",
      "¿Qué te gusta de poder programar?",
      "QUE TE GUSTA DE PODER PROGRAMAR",
      "qué te gusta de programar",
      "Oye, ¿qué te gusta de programar?",
      "¿Qué disfrutas de programar?",
    ]) {
      expect(matcher.findClearMatch(question, entries)).toMatchObject({
        entry: { id: "motivacion" },
      });
    }
  });

  it("no devuelve la ficha más parecida cuando ninguna responde directamente", () => {
    const entries = [
      makeEntry("motivacion", {
        tags: ["motivacion"],
        aliases: [
          "qué te motiva",
          "qué te gusta de programar",
          "qué te gusta de poder programar",
          "qué disfrutas de programar",
        ],
        question: { es: "¿Qué te motiva a programar?" },
      }),
      makeEntry("aprendiendo-ahora", {
        tags: ["aprendiendo", "arquitectura"],
        aliases: ["qué estás aprendiendo"],
        question: { es: "¿Qué estás aprendiendo ahora?" },
      }),
    ];

    for (const question of [
      "¿Tienes mascotas?",
      "¿Cuál es tu color favorito?",
      "¿Qué te gusta de cocinar?",
      "¿Qué disfrutas de cocinar?",
      "¿Sabes tocar guitarra?",
    ]) {
      expect(matcher.findClearMatch(question, entries)).toBeNull();
      expect(matcher.findBestMatch(question, entries)).toBeNull();
    }
  });
});
