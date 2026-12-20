import { createHttpApp } from "./adapters/in/http/routes";
import { D1RateLimitAdapter } from "./adapters/out/d1-rate-limit/D1RateLimitAdapter";
import { D1UnansweredLogAdapter } from "./adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { D1KnowledgeAdapter } from "./adapters/out/d1-knowledge/D1KnowledgeAdapter";
import { D1RouteCacheAdapter } from "./adapters/out/d1-route-cache/D1RouteCacheAdapter";
import { GeminiLlmAdapter } from "./adapters/out/gemini/GeminiLlmAdapter";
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

function buildAppForEnv(env: WorkerEnv) {
  if (!env.DB) throw new Error("D1 binding DB is required.");
  const knowledgeAdapter = new D1KnowledgeAdapter(env.DB);
  const rateLimit = env.IP_HASH_SALT
    ? new D1RateLimitAdapter({
        db: env.DB,
        salt: env.IP_HASH_SALT,
        perMinuteLimit: Number(env.RATE_LIMIT_PER_MINUTE ?? 20),
        globalDailyLimit: Number(env.GLOBAL_DAILY_LIMIT ?? 250),
      })
    : { checkAndConsume: async () => ({ allowed: true as const }) };
  const unansweredLog = new D1UnansweredLogAdapter(env.DB);

  const llm = new GeminiLlmAdapter({
    apiKey: env.GEMINI_API_KEY ?? "",
    model: env.GEMINI_MODEL ?? "",
  });

  const useCase = new AnswerQuestionUseCase({
    knowledge: knowledgeAdapter,
    llm,
    rateLimit,
    unansweredLog,
    routeCache: new D1RouteCacheAdapter(env.DB),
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
