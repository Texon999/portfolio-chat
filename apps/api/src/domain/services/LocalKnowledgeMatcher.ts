import type { KnowledgeEntry } from "../model/KnowledgeEntry";

const STOP_WORDS = new Set([
  "el",
  "la",
  "los",
  "las",
  "de",
  "del",
  "en",
  "y",
  "o",
  "un",
  "una",
  "que",
  "es",
  "son",
  "para",
  "por",
  "con",
  "mi",
  "tu",
  "me",
  "te",
  "se",
  "como",
  "cuando",
  "the",
  "a",
  "an",
  "of",
  "in",
  "on",
  "to",
  "for",
  "with",
  "is",
  "are",
  "and",
  "or",
  "your",
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export class LocalKnowledgeMatcher {
  findTopMatches(
    question: string,
    entries: KnowledgeEntry[],
    limit = 12,
  ): Array<{ entry: KnowledgeEntry; score: number }> {
    const normalizedQuestion = normalizeText(question);
    const queryTokens = tokenize(question);
    if (queryTokens.length === 0 || limit <= 0) return [];
    const matches: Array<{ entry: KnowledgeEntry; score: number }> = [];

    for (const entry of entries) {
      let score = 0;

      for (const alias of entry.aliases) {
        if (normalizedQuestion.includes(normalizeText(alias))) {
          score += 5;
        }
      }

      const tagSet = new Set(entry.tags.map(normalizeText));
      const questionTokens = new Set([
        ...tokenize(entry.question.es),
        ...tokenize(entry.question.en ?? ""),
      ]);
      const aliasTokens = new Set(entry.aliases.flatMap(tokenize));

      for (const token of queryTokens) {
        if (tagSet.has(token)) score += 3;
        if (aliasTokens.has(token)) score += 2;
        if (questionTokens.has(token)) score += 1;
      }

      if (score > 0) matches.push({ entry, score });
    }

    return matches
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.entry.id.localeCompare(right.entry.id),
      )
      .slice(0, limit);
  }

  /** Deterministic candidate used only by the local degraded path. */
  findBestMatch(
    question: string,
    entries: KnowledgeEntry[],
  ): KnowledgeEntry | null {
    const best = this.findTopMatches(question, entries, 1)[0];
    return best && best.score >= 2 ? best.entry : null;
  }
}
