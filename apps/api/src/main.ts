import { createHttpApp } from "./adapters/in/http/routes";
import { D1RateLimitAdapter } from "./adapters/out/d1-rate-limit/D1RateLimitAdapter";
import { D1UnansweredLogAdapter } from "./adapters/out/d1-unanswered/D1UnansweredLogAdapter";
import { D1KnowledgeAdapter } from "./adapters/out/d1-knowledge/D1KnowledgeAdapter";
import { D1RouteCacheAdapter } from "./adapters/out/d1-route-cache/D1RouteCacheAdapter";
import { GeminiLlmAdapter } from "./adapters/out/gemini/GeminiLlmAdapter";
import { AnswerQuestionUseCase } from "./application/use-cases/AnswerQuestionUseCase";
import { z } from "zod";
import { AdminAuthService } from "./adapters/out/admin/AdminAuthService";
import { D1AdminAdapter } from "./adapters/out/admin/D1AdminAdapter";
import { D1ChatEventAdapter } from "./adapters/out/d1-events/D1ChatEventAdapter";

const EnvSchema = z
  .object({
    GEMINI_API_KEY: z.string().min(1),
    GEMINI_MODEL: z.string().min(1),
    IP_HASH_SALT: z.string().min(32),
    DB: z.custom<D1Database>((value) => value !== undefined),
    TURNSTILE_ENABLED: z.enum(["true", "false"]).default("false"),
    TURNSTILE_SECRET_KEY: z.string().optional(),
    RATE_LIMIT_PER_MINUTE: z.string().regex(/^\d+$/).default("20"),
    GLOBAL_DAILY_LIMIT: z.string().regex(/^\d+$/).default("250"),
    ALLOWED_ORIGIN: z.string().min(1).default("http://localhost:5173"),
    ADMIN_EMAIL: z.string().email().optional(),
    ADMIN_PASSWORD_HASH: z.string().optional(),
    JWT_SECRET: z.string().min(32).optional(),
  })
  .superRefine((env, context) => {
    const adminValues = [
      env.ADMIN_EMAIL,
      env.ADMIN_PASSWORD_HASH,
      env.JWT_SECRET,
    ];
    if (adminValues.some(Boolean) && !adminValues.every(Boolean)) {
      context.addIssue({
        code: "custom",
        message:
          "ADMIN_EMAIL, ADMIN_PASSWORD_HASH and JWT_SECRET must be configured together.",
      });
    }
    if (env.TURNSTILE_ENABLED === "true" && !env.TURNSTILE_SECRET_KEY) {
      context.addIssue({
        code: "custom",
        message: "TURNSTILE_SECRET_KEY is required when Turnstile is enabled.",
      });
    }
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
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  JWT_SECRET?: string;
}

function buildAppForEnv(env: WorkerEnv, ctx?: ExecutionContext) {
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

  const adminAuth =
    config.ADMIN_EMAIL && config.ADMIN_PASSWORD_HASH && config.JWT_SECRET
      ? new AdminAuthService({
          email: config.ADMIN_EMAIL,
          passwordHash: config.ADMIN_PASSWORD_HASH,
          jwtSecret: config.JWT_SECRET,
          issuer: "portfolio-chat",
          audience: "portfolio-chat-admin",
        })
      : undefined;

  return createHttpApp({
    useCase,
    allowedOrigin: config.ALLOWED_ORIGIN,
    turnstileEnabled: config.TURNSTILE_ENABLED === "true",
    turnstileSecret: config.TURNSTILE_SECRET_KEY,
    adminAuth,
    adminData: new D1AdminAdapter(config.DB),
    adminRateLimit: new D1RateLimitAdapter({
      db: config.DB,
      salt: config.IP_HASH_SALT,
      perMinuteLimit: 5,
      globalDailyLimit: 250,
    }),
    events: new D1ChatEventAdapter(config.DB),
    defer: ctx ? (promise) => ctx.waitUntil(promise) : undefined,
  });
}

export default {
  fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ): Response | Promise<Response> {
    return buildAppForEnv(env, ctx).fetch(request);
  },
};
