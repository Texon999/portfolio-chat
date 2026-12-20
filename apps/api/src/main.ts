import { createHttpApp } from "./adapters/in/http/routes";
import { D1RateLimitAdapter } from "./adapters/out/d1-rate-limit/D1RateLimitAdapter";
import { D1UnansweredLogAdapter } from "./adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { D1KnowledgeAdapter } from "./adapters/out/d1-knowledge/D1KnowledgeAdapter";
import { D1RouteCacheAdapter } from "./adapters/out/d1-route-cache/D1RouteCacheAdapter";
import { GeminiLlmAdapter } from "./adapters/out/gemini/GeminiLlmAdapter";
import { AnswerQuestionUseCase } from "./application/use-cases/AnswerQuestionUseCase";
import { z } from "zod";

const EnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1),
  IP_HASH_SALT: z.string().min(32),
  DB: z.custom<D1Database>((value) => value !== undefined),
  TURNSTILE_ENABLED: z.enum(["true", "false"]).default("false"),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  RATE_LIMIT_PER_MINUTE: z.string().regex(/^\d+$/).default("20"),
  GLOBAL_DAILY_LIMIT: z.string().regex(/^\d+$/).default("250"),
  ALLOWED_ORIGIN: z.string().min(1).default("http://localhost:5173"),
});

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  IP_HASH_SALT?: string;
  RATE_LIMIT_PER_MINUTE?: string;
  GLOBAL_DAILY_LIMIT?: string;
  ALLOWED_ORIGIN?: string;
  TURNSTILE_ENABLED?: string;
  TURNSTILE_SECRET_KEY?: string;
  DB?: D1Database;
}

function buildAppForEnv(env: WorkerEnv) {
  const config = EnvSchema.parse(env);
  const knowledgeAdapter = new D1KnowledgeAdapter(config.DB);
  const rateLimit = new D1RateLimitAdapter({
    db: config.DB,
    salt: config.IP_HASH_SALT,
    perMinuteLimit: Number(config.RATE_LIMIT_PER_MINUTE),
    globalDailyLimit: Number(config.GLOBAL_DAILY_LIMIT),
  });
  const unansweredLog = new D1UnansweredLogAdapter(config.DB);

  const llm = new GeminiLlmAdapter({
    apiKey: config.GEMINI_API_KEY,
    model: config.GEMINI_MODEL,
  });

  const useCase = new AnswerQuestionUseCase({
    knowledge: knowledgeAdapter,
    llm,
    rateLimit,
    unansweredLog,
    routeCache: new D1RouteCacheAdapter(config.DB),
  });

  return createHttpApp({
    useCase,
    allowedOrigin: config.ALLOWED_ORIGIN,
    turnstileEnabled: config.TURNSTILE_ENABLED === "true",
    turnstileSecret: config.TURNSTILE_SECRET_KEY,
  });
}

export default {
  fetch(request: Request, env: WorkerEnv): Response | Promise<Response> {
    return buildAppForEnv(env).fetch(request);
  },
};
