import chipsRaw from "../../../knowledge/chips.json";
import entriesRaw from "../../../knowledge/entries.json";
import profileRaw from "../../../knowledge/profile.json";
import unworkedTopicsRaw from "../../../knowledge/unworked-topics.json";
import { createHttpApp } from "./adapters/in/http/routes";
import {
  AllowAllRateLimitAdapter,
  D1RateLimitAdapter,
} from "./adapters/out/d1-rate-limit/D1RateLimitAdapter";
import {
  D1UnansweredLogAdapter,
  NoopUnansweredLogAdapter,
} from "./adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { GeminiLlmAdapter } from "./adapters/out/gemini/GeminiLlmAdapter";
import { JsonKnowledgeAdapter } from "./adapters/out/json-knowledge/JsonKnowledgeAdapter";
import { AnswerQuestionUseCase } from "./application/use-cases/AnswerQuestionUseCase";

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  IP_HASH_SALT?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  GLOBAL_DAILY_LIMIT?: string;
  ALLOWED_ORIGIN?: string;
  DB?: D1Database;
}

const knowledgeAdapter = new JsonKnowledgeAdapter({
  profile: profileRaw,
  entries: entriesRaw,
  chips: chipsRaw,
  unworkedTopics: unworkedTopicsRaw,
});

function buildAppForEnv(env: WorkerEnv) {
  const rateLimit =
    env.DB && env.IP_HASH_SALT
      ? new D1RateLimitAdapter({
          db: env.DB,
          salt: env.IP_HASH_SALT,
          perMinuteLimit: Number(env.RATE_LIMIT_PER_MINUTE ?? 20),
          globalDailyLimit: Number(env.GLOBAL_DAILY_LIMIT ?? 250),
        })
      : new AllowAllRateLimitAdapter();

  const unansweredLog = env.DB
    ? new D1UnansweredLogAdapter(env.DB)
    : new NoopUnansweredLogAdapter();

  const llm = new GeminiLlmAdapter({
    apiKey: env.GEMINI_API_KEY ?? "",
    model: env.GEMINI_MODEL ?? "",
  });

  const useCase = new AnswerQuestionUseCase({
    knowledge: knowledgeAdapter,
    llm,
    rateLimit,
    unansweredLog,
  });

  return createHttpApp({
    useCase,
    allowedOrigin: env.ALLOWED_ORIGIN,
  });
}

export default {
  fetch(request: Request, env: WorkerEnv): Response | Promise<Response> {
    return buildAppForEnv(env).fetch(request);
  },
};
