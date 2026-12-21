import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import devBundle from "../seeds/development/knowledge.json";
import { GeminiLlmAdapter } from "../src/adapters/out/gemini/GeminiLlmAdapter";
import { EntriesArraySchema } from "../src/adapters/out/json-knowledge/knowledgeSchemas";

interface EvalCase {
  question: string;
  language: "es" | "en";
  expectedEntryId: string | null;
}
const inputPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../evals/routing.jsonl",
);
const cases = readFileSync(inputPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line) as EvalCase);
const entries = EntriesArraySchema.parse(devBundle.entries);
const adapter = new GeminiLlmAdapter({
  apiKey: process.env.GEMINI_API_KEY ?? "",
  model: process.env.GEMINI_MODEL ?? "",
});
let correct = 0;
for (const testCase of cases) {
  const decision = await adapter.answer({
    question: testCase.question,
    language: testCase.language,
    entries: entries.map((entry) => ({
      id: entry.id,
      questions: [
        entry.question.es,
        ...(entry.question.en ? [entry.question.en] : []),
      ],
      aliases: entry.aliases,
    })),
  });
  const pass = testCase.expectedEntryId
    ? decision.intent === "portfolio_question" &&
      decision.entryIds.includes(testCase.expectedEntryId)
    : decision.intent !== "portfolio_question" ||
      decision.entryIds.length === 0;
  if (pass) correct++;
  else
    process.stderr.write(
      `Mismatch: ${JSON.stringify({ question: testCase.question, expected: testCase.expectedEntryId, intent: decision.intent, actual: decision.entryIds })}\n`,
    );
}
const accuracy = correct / cases.length;
process.stdout.write(
  `Routing accuracy: ${(accuracy * 100).toFixed(1)}% (${correct}/${cases.length})\n`,
);
if (accuracy < 0.75) process.exitCode = 1;
