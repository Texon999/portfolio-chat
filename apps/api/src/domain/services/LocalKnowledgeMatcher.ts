import type { KnowledgeEntry } from "../model/KnowledgeEntry";

export const LOCAL_MATCH_MIN_SCORE = 5;
export const LOCAL_MATCH_MIN_MARGIN = 2;

const FULL_ALIAS_WEIGHT = 6;
const GENERIC_TERM_FACTOR = 0.5;

const STOP_WORDS = new Set([
  "a",
  "al",
  "algo",
  "alguna",
  "algunas",
  "alguno",
  "algunos",
  "alli",
  "ambas",
  "ambos",
  "antes",
  "aqui",
  "asi",
  "aunque",
  "bastante",
  "bien",
  "buenas",
  "buenos",
  "cada",
  "como",
  "con",
  "conoces",
  "conoce",
  "conocer",
  "cual",
  "cuales",
  "cuando",
  "cuanta",
  "cuantas",
  "cuanto",
  "cuantos",
  "cuentame",
  "de",
  "del",
  "demasiado",
  "desde",
  "despues",
  "dime",
  "donde",
  "durante",
  "e",
  "el",
  "ella",
  "ellas",
  "ello",
  "ellos",
  "en",
  "entonces",
  "entre",
  "era",
  "eran",
  "eras",
  "eres",
  "es",
  "esa",
  "esas",
  "ese",
  "eso",
  "esos",
  "esta",
  "estan",
  "estas",
  "este",
  "esto",
  "estos",
  "estoy",
  "fue",
  "fueron",
  "gracias",
  "ha",
  "hace",
  "hacemos",
  "hacen",
  "hacer",
  "haces",
  "hago",
  "han",
  "has",
  "hasta",
  "hay",
  "he",
  "hemos",
  "hola",
  "la",
  "las",
  "le",
  "les",
  "luego",
  "lo",
  "los",
  "mal",
  "mas",
  "me",
  "mi",
  "mis",
  "mucha",
  "muchas",
  "mucho",
  "muchos",
  "muy",
  "ni",
  "no",
  "nos",
  "nunca",
  "o",
  "otra",
  "otras",
  "otro",
  "otros",
  "para",
  "pero",
  "poca",
  "pocas",
  "poco",
  "pocos",
  "podeis",
  "podemos",
  "poder",
  "podria",
  "podrias",
  "por",
  "porque",
  "puede",
  "pueden",
  "puedes",
  "puedo",
  "que",
  "quien",
  "quienes",
  "quizas",
  "realmente",
  "sabe",
  "sabemos",
  "saben",
  "saber",
  "sabes",
  "se",
  "segun",
  "ser",
  "si",
  "sin",
  "sino",
  "sobre",
  "solo",
  "solamente",
  "somos",
  "son",
  "soy",
  "su",
  "sus",
  "tal",
  "tampoco",
  "tan",
  "tanto",
  "te",
  "tener",
  "tengo",
  "tenemos",
  "ti",
  "tiene",
  "tienes",
  "tienen",
  "toda",
  "todas",
  "todo",
  "todos",
  "tu",
  "tus",
  "un",
  "una",
  "unas",
  "uno",
  "unos",
  "usas",
  "usa",
  "usar",
  "utilizas",
  "utiliza",
  "utilizar",
  "varias",
  "varios",
  "querer",
  "quiere",
  "queremos",
  "quieren",
  "quieres",
  "quiero",
  "y",
  "ya",
  "yo",
  "about",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "been",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "he",
  "her",
  "his",
  "how",
  "i",
  "in",
  "is",
  "it",
  "its",
  "know",
  "many",
  "me",
  "much",
  "my",
  "now",
  "of",
  "on",
  "or",
  "our",
  "please",
  "she",
  "should",
  "some",
  "tell",
  "that",
  "the",
  "their",
  "them",
  "these",
  "they",
  "this",
  "those",
  "to",
  "us",
  "we",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

const GENERIC_TERMS = new Set([
  "proyecto",
  "trabajo",
  "cosa",
  "tema",
  "ejemplo",
]);

const PLURAL_EXCEPTIONS = new Set([
  "pais",
  "ingles",
  "frances",
  "analisis",
  "crisis",
  "tesis",
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "css",
  "js",
  "ts",
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function normalizePhrase(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizePlural(token: string): string {
  if (PLURAL_EXCEPTIONS.has(token)) return token;
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) {
    if (token.endsWith("es") && token.length > 4) {
      return token.slice(0, -2);
    }
    return token.slice(0, -1);
  }
  return token;
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
    .map(normalizePlural);
}

const SOCIAL_PHRASES = new Set(
  [
    "hola",
    "holaa",
    "holi",
    "buenas",
    "buenos dias",
    "buenas tardes",
    "buenas noches",
    "que tal",
    "hey",
    "saludos",
    "como estas",
    "como vas",
    "todo bien",
    "como te va",
    "que mas",
    "que hubo",
    "gracias",
    "muchas gracias",
    "mil gracias",
    "genial gracias",
    "ok gracias",
    "te agradezco",
    "adios",
    "chao",
    "hasta luego",
    "nos vemos",
    "hasta pronto",
    "me voy",
    "que chevere",
    "que bien",
    "muy interesante",
    "me gusta tu chat",
    "buen trabajo",
    "esta genial",
    "que bonito",
    "hi",
    "hello",
    "thanks",
    "thank you",
  ].map(normalizePhrase),
);

const OPINION_PATTERNS: RegExp[] = [
  /^(?:que\s+)?(?:te\s+gusta|te\s+gustan|te\s+encanta|te\s+encantan|opinas|piensas|prefieres|crees|que\s+opinas)\b/,
];

function isOpinionQuestion(question: string): boolean {
  const normalized = normalizePhrase(question);
  return OPINION_PATTERNS.some((pattern) => pattern.test(normalized));
}

function splitQuestionClauses(question: string): string[] {
  return normalizeText(question)
    .split(/\s+(?:y|e|and)\s+|[,;.!?¿¡]+/i)
    .map((clause) => clause.trim())
    .filter(Boolean);
}

function isSocialClause(clause: string): boolean {
  return SOCIAL_PHRASES.has(normalizePhrase(clause));
}

function containsFullAlias(question: string, alias: string): boolean {
  const normalizedAlias = normalizePhrase(alias);
  if (!normalizedAlias) return false;
  const normalizedQuestion = normalizePhrase(question);
  return (
    normalizedQuestion === normalizedAlias ||
    normalizedQuestion.startsWith(`${normalizedAlias} `) ||
    normalizedQuestion.endsWith(` ${normalizedAlias}`) ||
    normalizedQuestion.includes(` ${normalizedAlias} `)
  );
}

function isGenericTerm(token: string): boolean {
  return GENERIC_TERMS.has(token);
}

function isGenericPhrase(alias: string): boolean {
  const tokens = tokenize(alias);
  return tokens.length > 0 && tokens.every(isGenericTerm);
}

interface ScoredEntry {
  entry: KnowledgeEntry;
  rawScore: number;
  specificScore: number;
  genericScore: number;
  exactAlias: boolean;
  score: number;
}

export interface LocalMatch {
  entry: KnowledgeEntry;
  score: number;
}

export interface ClearLocalMatch extends LocalMatch {
  margin: number;
}

export class LocalKnowledgeMatcher {
  findTopMatches(
    question: string,
    entries: KnowledgeEntry[],
    limit = 12,
  ): LocalMatch[] {
    if (limit <= 0) return [];
    return this.scoreEntries(question, entries)
      .slice(0, limit)
      .map(({ entry, score }) => ({ entry, score }));
  }

  findClearMatch(
    question: string,
    entries: KnowledgeEntry[],
  ): ClearLocalMatch | null {
    const scored = this.scoreEntries(question, entries);
    const best = scored[0];
    if (!best || best.score < LOCAL_MATCH_MIN_SCORE) return null;

    const second = scored[1];
    const margin = best.score - (second?.score ?? 0);
    if (margin < LOCAL_MATCH_MIN_MARGIN) return null;

    const exactAliasEntries = scored.filter((item) => item.exactAlias);
    if (exactAliasEntries.length > 1) return null;

    return { entry: best.entry, score: best.score, margin };
  }

  findDistinctTopicMatches(
    question: string,
    entries: KnowledgeEntry[],
  ): KnowledgeEntry[] {
    const clauses = splitQuestionClauses(question);
    if (clauses.length < 2) return [];

    const matched = new Map<string, KnowledgeEntry>();
    for (const clause of clauses) {
      if (isSocialClause(clause)) continue;
      const match = this.findClearMatch(clause, entries);
      if (match) matched.set(match.entry.id, match.entry);
    }
    return matched.size >= 2 ? [...matched.values()] : [];
  }

  /** Deterministic candidate used only by the local fallback path. */
  findBestMatch(
    question: string,
    entries: KnowledgeEntry[],
  ): KnowledgeEntry | null {
    return this.findClearMatch(question, entries)?.entry ?? null;
  }

  private scoreEntries(
    question: string,
    entries: KnowledgeEntry[],
  ): ScoredEntry[] {
    const queryTokens = Array.from(new Set(tokenize(question)));
    const normalizedQuestion = normalizePhrase(question);
    const opinionQuestion = isOpinionQuestion(question);
    const scored: ScoredEntry[] = [];

    for (const entry of entries) {
      if (
        opinionQuestion &&
        !entry.aliases.some(
          (alias) => normalizePhrase(alias) === normalizedQuestion,
        )
      ) {
        continue;
      }
      const tagSet = new Set(entry.tags.flatMap(tokenize));
      const questionTokens = new Set([
        ...tokenize(entry.question.es),
        ...tokenize(entry.question.en ?? ""),
      ]);
      const aliasTokens = new Set(entry.aliases.flatMap(tokenize));
      let rawScore = 0;
      let specificScore = 0;
      let genericScore = 0;
      let exactAlias = false;

      const addScore = (points: number, generic: boolean) => {
        rawScore += points;
        if (generic) {
          genericScore += points;
        } else {
          specificScore += points;
        }
      };

      for (const alias of entry.aliases) {
        if (!containsFullAlias(question, alias)) continue;
        const normalizedAlias = normalizePhrase(alias);
        if (
          normalizedAlias !== normalizedQuestion &&
          SOCIAL_PHRASES.has(normalizedAlias)
        ) {
          continue;
        }
        exactAlias = true;
        addScore(FULL_ALIAS_WEIGHT, isGenericPhrase(alias));
      }

      for (const token of queryTokens) {
        const generic = isGenericTerm(token);
        if (tagSet.has(token)) addScore(3, generic);
        if (aliasTokens.has(token)) addScore(2, generic);
        if (questionTokens.has(token)) addScore(1, generic);
      }

      if (rawScore > 0) {
        scored.push({
          entry,
          rawScore,
          specificScore,
          genericScore,
          exactAlias,
          score: rawScore,
        });
      }
    }

    const hasClearSpecificAlternative = (entryId: string) =>
      scored.some(
        (candidate) =>
          candidate.entry.id !== entryId &&
          candidate.specificScore > 0 &&
          candidate.rawScore >= LOCAL_MATCH_MIN_SCORE,
      );

    return scored
      .map((candidate) => {
        const penalize =
          candidate.specificScore === 0 &&
          candidate.genericScore > 0 &&
          hasClearSpecificAlternative(candidate.entry.id);
        return {
          ...candidate,
          score: penalize
            ? candidate.genericScore * GENERIC_TERM_FACTOR
            : candidate.rawScore,
        };
      })
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.entry.id.localeCompare(right.entry.id),
      );
  }
}
