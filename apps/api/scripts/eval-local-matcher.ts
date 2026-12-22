import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KnowledgeEntry } from "../src/domain/model/KnowledgeEntry";
import {
  LOCAL_MATCH_MIN_MARGIN,
  LOCAL_MATCH_MIN_SCORE,
  LocalKnowledgeMatcher,
} from "../src/domain/services/LocalKnowledgeMatcher";
import { parsePortfolioMarkdown } from "./kb-md";

interface EvalCase {
  question: string;
  language: "es" | "en";
  expectedIds: string[];
}

interface MatcherMiss {
  question: string;
  expectedIds: string[];
  topId: string | null;
  topScore: number | null;
}

interface SkipFalsePositive {
  question: string;
  expectedIds: string[];
  actualId: string;
  score: number;
  margin: number;
}

interface SkipFalseNegative {
  question: string;
  expectedIds: string[];
  topId: string | null;
  topScore: number | null;
}

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const args = process.argv.slice(2);
const casesFile =
  args.find((arg) => !arg.startsWith("--")) ?? "evals/local-routing-v2.jsonl";
const casesPath = path.resolve(root, casesFile);
const markdownPath = path.join(root, "contenido/portafolio.md");

const cases = readFileSync(casesPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line) as EvalCase);

const parsed = parsePortfolioMarkdown(readFileSync(markdownPath, "utf8"));
if (parsed.errors.length > 0) {
  throw new Error(
    `No se pudo parsear el portafolio: ${JSON.stringify(parsed.errors)}`,
  );
}

const entries: KnowledgeEntry[] = parsed.entries.map((entry) => ({
  id: entry.id,
  category: entry.category,
  tags: entry.tags,
  aliases: entry.aliases,
  level: entry.level,
  updatedAt: entry.updatedAt,
  ...(entry.validUntil ? { validUntil: entry.validUntil } : {}),
  question: entry.question,
  answer: entry.answer,
}));

const knownIds = new Set(entries.map((entry) => entry.id));
for (const testCase of cases) {
  for (const id of testCase.expectedIds) {
    if (!knownIds.has(id)) {
      throw new Error(`ID esperado desconocido: ${id}`);
    }
  }
}

const matcher = new LocalKnowledgeMatcher();
const matcherMisses: MatcherMiss[] = [];
const skipFalsePositives: SkipFalsePositive[] = [];
const skipFalseNegatives: SkipFalseNegative[] = [];
let matcherTop1Correct = 0;
let skippedCorrect = 0;
let trueNegatives = 0;

for (const testCase of cases) {
  const top = matcher.findTopMatches(testCase.question, entries, 1)[0];
  const clear = matcher.findClearMatch(testCase.question, entries);
  const expected = testCase.expectedIds;
  const matcherCorrect =
    expected.length === 0
      ? top === undefined
      : top !== undefined && expected.includes(top.entry.id);

  if (matcherCorrect) matcherTop1Correct++;
  else {
    matcherMisses.push({
      question: testCase.question,
      expectedIds: expected,
      topId: top?.entry.id ?? null,
      topScore: top?.score ?? null,
    });
  }

  if (clear) {
    if (expected.includes(clear.entry.id)) {
      skippedCorrect++;
    } else {
      skipFalsePositives.push({
        question: testCase.question,
        expectedIds: expected,
        actualId: clear.entry.id,
        score: clear.score,
        margin: clear.margin,
      });
    }
  } else if (expected.length > 0) {
    skipFalseNegatives.push({
      question: testCase.question,
      expectedIds: expected,
      topId: top?.entry.id ?? null,
      topScore: top?.score ?? null,
    });
  } else {
    trueNegatives++;
  }
}

const documented = cases.filter((testCase) => testCase.expectedIds.length > 0);
const summary = {
  total: cases.length,
  documentedCases: documented.length,
  noEntryCases: cases.length - documented.length,
  thresholds: {
    minScore: LOCAL_MATCH_MIN_SCORE,
    minMargin: LOCAL_MATCH_MIN_MARGIN,
  },
  matcherTop1: {
    correct: matcherTop1Correct,
    accuracy: Number((matcherTop1Correct / cases.length).toFixed(3)),
  },
  skipRule: {
    skippedCorrect,
    falsePositives: skipFalsePositives.length,
    falseNegatives: skipFalseNegatives.length,
    trueNegatives,
  },
  details: {
    matcherMisses,
    skipFalsePositives,
    skipFalseNegatives,
  },
};

process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
