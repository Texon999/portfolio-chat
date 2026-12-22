import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import type { AnswerQuestionUseCase } from "../../../application/use-cases/AnswerQuestionUseCase";
import { buildOpenApiDocument, renderSwaggerHtml } from "./openapi";
import { ChatRequestSchema, ChipRequestSchema } from "./schemas";
import type {
  AdminAuthPort,
  AdminDataPort,
  AdminEntryDraft,
} from "../../../application/ports/AdminPorts";
import type {
  ProfileInfo,
  SuggestedChip,
} from "../../../domain/model/KnowledgeEntry";
import type { RateLimitPort } from "../../../application/ports/RateLimitPort";
import type { ChatEventPort } from "../../../application/ports/ChatEventPort";
import { z } from "zod";

const AdminEntrySchema = z.object({
  es: z.object({
    question: z.string().trim().min(1).max(300),
    answer: z.string().trim().min(1).max(5000),
  }),
  en: z
    .object({
      question: z.string().trim().min(1).max(300),
      answer: z.string().trim().min(1).max(5000),
    })
    .optional(),
  category: z.enum([
    "perfil",
    "disponibilidad",
    "stack",
    "buenas_practicas",
    "proyectos",
    "formacion",
    "proceso",
  ]),
  level: z.enum(["dominio", "aprendiendo", "no_lo_he_trabajado"]),
  tags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  referenceUrl: z.string().url().optional(),
  publish: z.boolean(),
});

export interface HttpAppOptions {
  useCase: AnswerQuestionUseCase;
  allowedOrigin?: string;
  clock?: () => Date;
  turnstileEnabled?: boolean;
  turnstileSecret?: string;
  fetchImpl?: typeof fetch;
  adminAuth?: AdminAuthPort;
  adminData?: AdminDataPort;
  adminRateLimit?: RateLimitPort;
  events?: ChatEventPort;
  defer?: (promise: Promise<unknown>) => void;
}

export function createHttpApp(
  options: HttpAppOptions,
): Hono<{ Variables: { requestId: string } }> {
  const app = new Hono<{ Variables: { requestId: string } }>();
  const clock = options.clock ?? (() => new Date());
  app.use("*", async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    c.header("X-Request-ID", c.get("requestId"));
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
    c.header(
      "Content-Security-Policy",
      c.req.path === "/docs"
        ? "default-src 'self'; script-src 'self' https://unpkg.com 'unsafe-inline'; style-src 'self' https://unpkg.com 'unsafe-inline'; frame-ancestors 'none'"
        : "default-src 'none'; frame-ancestors 'none'",
    );
    const declaredLength = Number(c.req.header("content-length") ?? 0);
    if (declaredLength > 8192) {
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "El cuerpo supera el tamaño permitido.",
          },
          requestId: c.get("requestId"),
        },
        413,
      );
    }
    await next();
  });

  app.use(
    "/api/*",
    cors({
      origin: (origin) =>
        (options.allowedOrigin ?? "http://localhost:5173")
          .split(",")
          .map((value) => value.trim())
          .includes(origin)
          ? origin
          : "",
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Turnstile-Token"],
    }),
  );

  app.onError((error, c) => {
    const limited = error.message === "RATE_LIMITED";
    if (!limited) {
      console.error(
        JSON.stringify({
          event: "request_failed",
          requestId: c.get("requestId"),
          name: error instanceof Error ? error.name : "UnknownError",
          message: error instanceof Error ? error.message : "Unknown error",
        }),
      );
    }
    if (limited) c.header("Retry-After", "60");
    return c.json(
      {
        error: {
          code: limited ? "RATE_LIMITED" : "INTERNAL",
          message: limited
            ? "Espera un momento antes de volver a preguntar."
            : "No se pudo procesar la solicitud.",
        },
        requestId: c.get("requestId"),
      },
      limited ? 429 : 500,
    );
  });

  app.get("/openapi.json", (c) => {
    const origin = new URL(c.req.url).origin;
    return c.json(buildOpenApiDocument(origin));
  });

  app.get("/docs", (c) => c.html(renderSwaggerHtml("/openapi.json")));

  app.get("/api/health", (c) =>
    c.json({
      ok: true,
      service: "portfolio-chat-api",
      timestamp: clock().toISOString(),
    }),
  );

  app.get("/api/profile", async (c) =>
    c.json(await options.useCase.getProfile()),
  );

  app.get("/api/ready", async (c) => {
    await options.useCase.getProfile();
    return c.json({ ok: true, requestId: c.get("requestId") });
  });

  app.post("/api/auth/login", async (c) => {
    const loginLimit = await options.adminRateLimit?.checkAndConsume(
      c.req.header("cf-connecting-ip") ?? "unknown",
      clock(),
    );
    if (loginLimit && !loginLimit.allowed) {
      c.header("Retry-After", "60");
      return c.json(
        {
          error: {
            code: "RATE_LIMITED",
            message: "Espera antes de volver a intentar.",
          },
          requestId: c.get("requestId"),
        },
        429,
      );
    }
    const parsed = z
      .object({
        email: z.string().email().max(254),
        password: z.string().min(1).max(256),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Credenciales inválidas.",
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    if (
      !options.adminAuth ||
      !(await options.adminAuth.verifyCredentials(
        parsed.data.email,
        parsed.data.password,
      ))
    ) {
      return c.json(
        {
          error: {
            code: options.adminAuth ? "UNAUTHORIZED" : "NOT_READY",
            message: "No se pudo autenticar.",
          },
          requestId: c.get("requestId"),
        },
        options.adminAuth ? 401 : 503,
      );
    }
    return c.json({
      ...(await options.adminAuth.issueToken()),
      requestId: c.get("requestId"),
    });
  });

  const requireAdmin = async (
    c: Context<{ Variables: { requestId: string } }>,
  ): Promise<boolean> => {
    const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (
      !options.adminAuth ||
      !token ||
      !(await options.adminAuth.verifyToken(token))
    ) {
      c.header("WWW-Authenticate", "Bearer");
      c.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Se requiere una sesión de administrador.",
          },
          requestId: c.get("requestId"),
        },
        401,
      );
      return false;
    }
    return true;
  };

  app.get("/api/admin/status", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    return c.json({
      pending: (await options.adminData.status()).results,
      requestId: c.get("requestId"),
    });
  });

  app.get("/api/admin/pending", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const status = c.req.query("status") ?? "open";
    if (
      !(["open", "answered", "dismissed"] as const).includes(
        status as "open" | "answered" | "dismissed",
      )
    )
      return c.json(
        {
          error: { code: "INVALID_REQUEST", message: "Estado inválido." },
          requestId: c.get("requestId"),
        },
        400,
      );
    const limit = Math.min(
      100,
      Math.max(1, Number(c.req.query("limit") ?? 50) || 50),
    );
    return c.json({
      pending: (
        await options.adminData.pending(
          status as "open" | "answered" | "dismissed",
          limit,
        )
      ).results,
      requestId: c.get("requestId"),
    });
  });

  app.post("/api/admin/pending/:id/dismiss", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const dismissed = await options.adminData.dismiss(
      c.req.param("id"),
      clock().toISOString(),
    );
    return dismissed
      ? c.json({ ok: true, requestId: c.get("requestId") })
      : c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Pendiente no encontrada o ya resuelta.",
            },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  app.post("/api/admin/pending/:id/answer", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const entrySchema = z.object({
      es: z.object({
        question: z.string().trim().min(1).max(300),
        answer: z.string().trim().min(1).max(5000),
      }),
      en: z
        .object({
          question: z.string().trim().min(1).max(300),
          answer: z.string().trim().min(1).max(5000),
        })
        .optional(),
      category: z.enum([
        "perfil",
        "disponibilidad",
        "stack",
        "buenas_practicas",
        "proyectos",
        "formacion",
        "proceso",
      ]),
      level: z.enum(["dominio", "aprendiendo", "no_lo_he_trabajado"]),
      tags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
      aliases: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
      validUntil: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      referenceUrl: z.string().url().optional(),
      publish: z.boolean(),
    });
    const parsed = entrySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "La entrada no cumple el esquema requerido.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    const entryId = await options.adminData.answerPending(
      c.req.param("id"),
      parsed.data as AdminEntryDraft,
      clock().toISOString(),
    );
    return entryId
      ? c.json({ entryId, status: "answered", requestId: c.get("requestId") })
      : c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Pendiente no encontrada o ya resuelta.",
            },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  app.get("/api/admin/entries", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    return c.json({
      entries: (await options.adminData.listEntries()).results,
      requestId: c.get("requestId"),
    });
  });

  app.put("/api/admin/profile", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const schema = z.object({
      fullName: z.string().trim().min(1).max(160),
      role: z.string().trim().min(1).max(200),
      location: z.string().trim().min(1).max(160),
      workMode: z.string().trim().min(1).max(100),
      availability: z.object({
        labelEs: z.string().min(1),
        labelEn: z.string().min(1),
        validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        fallbackEs: z.string().min(1),
        fallbackEn: z.string().min(1),
      }),
      links: z.object({
        github: z.string(),
        linkedin: z.string(),
        cv: z.string(),
        repository: z.string(),
      }),
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Perfil inválido.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    await options.adminData.updateProfile(
      { ...parsed.data, updatedAt: clock().toISOString() } as ProfileInfo,
      clock().toISOString(),
    );
    return c.json({ ok: true, requestId: c.get("requestId") });
  });

  app.put("/api/admin/chips", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const schema = z.object({
      chips: z
        .array(
          z.object({
            entryId: z.string().min(1).max(100),
            label: z.object({
              es: z.string().trim().min(1).max(120),
              en: z.string().trim().min(1).max(120),
            }),
          }),
        )
        .max(100),
    });
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Chips inválidos.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    await options.adminData.updateChips(
      parsed.data.chips as SuggestedChip[],
      clock().toISOString(),
    );
    return c.json({ ok: true, requestId: c.get("requestId") });
  });

  app.get("/api/admin/metrics", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    return c.json({
      ...(await options.adminData.metrics()),
      requestId: c.get("requestId"),
    });
  });

  app.get("/api/admin/export", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    return c.json({
      ...(await options.adminData.exportContent()),
      requestId: c.get("requestId"),
    });
  });

  app.post("/api/admin/entries", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const parsed = AdminEntrySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "La entrada no cumple el esquema requerido.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    const entryId = await options.adminData.createEntry(
      parsed.data as AdminEntryDraft,
      clock().toISOString(),
    );
    return c.json({ entryId, requestId: c.get("requestId") }, 201);
  });

  app.get("/api/admin/entries/:id", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const entry = await options.adminData.getEntry(c.req.param("id"));
    return entry
      ? c.json({ entry, requestId: c.get("requestId") })
      : c.json(
          {
            error: { code: "NOT_FOUND", message: "Entrada no encontrada." },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  app.delete("/api/admin/entries/:id", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const deleted = await options.adminData.softDelete(
      c.req.param("id"),
      clock().toISOString(),
    );
    return deleted
      ? c.json({ ok: true, requestId: c.get("requestId") })
      : c.json(
          {
            error: { code: "NOT_FOUND", message: "Entrada no encontrada." },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  app.put("/api/admin/entries/:id", async (c) => {
    if (!(await requireAdmin(c))) return c.res;
    if (!options.adminData)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Admin no configurado." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const parsed = AdminEntrySchema.safeParse(
      await c.req.json().catch(() => null),
    );
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "La entrada no cumple el esquema requerido.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    const updated = await options.adminData.updateEntry(
      c.req.param("id"),
      parsed.data as AdminEntryDraft,
      clock().toISOString(),
    );
    return updated
      ? c.json({ ok: true, requestId: c.get("requestId") })
      : c.json(
          {
            error: { code: "NOT_FOUND", message: "Entrada no encontrada." },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  app.get("/api/chips", async (c) =>
    c.json({ chips: await options.useCase.getChips() }),
  );

  app.post("/api/chat/chip", async (c) => {
    const started = clock().getTime();
    const body = await c.req.json().catch(() => null);
    const parsed = ChipRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Revisa los campos enviados.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    }

    const response = await options.useCase.answerByChip(
      parsed.data.entryId,
      parsed.data.language,
    );
    if (!response) {
      return c.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "No existe una entrada registrada con ese entryId.",
          },
          requestId: c.get("requestId"),
        },
        404,
      );
    }

    if (options.events) {
      const eventWrite = options.events.record(
        c.get("requestId"),
        response,
        clock().getTime() - started,
        clock().toISOString(),
      );
      if (options.defer)
        options.defer(
          eventWrite.catch((error: unknown) =>
            console.error(
              JSON.stringify({
                event: "chat_event_write_failed",
                requestId: c.get("requestId"),
                error: String(error),
              }),
            ),
          ),
        );
      else await eventWrite;
    }
    return c.json({ ...response, requestId: c.get("requestId") });
  });

  app.post("/api/chat", async (c) => {
    const started = clock().getTime();
    const body = await c.req.json().catch(() => null);
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Revisa el mensaje enviado.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    }

    const ipAddress = c.req.header("cf-connecting-ip") ?? "unknown";

    if (options.turnstileEnabled) {
      const token = c.req.header("X-Turnstile-Token");
      if (!token || !options.turnstileSecret) {
        return c.json(
          {
            error: { code: "FORBIDDEN", message: "Verificación requerida." },
            requestId: c.get("requestId"),
          },
          403,
        );
      }
      const verify = await (options.fetchImpl ?? fetch)(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secret: options.turnstileSecret,
            response: token,
            remoteip: ipAddress,
          }),
        },
      );
      const result = (await verify.json()) as { success?: boolean };
      if (!verify.ok || !result.success) {
        return c.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "No se pudo validar la verificación.",
            },
            requestId: c.get("requestId"),
          },
          403,
        );
      }
    }

    const response = await options.useCase.answerQuestion({
      message: parsed.data.message,
      language: parsed.data.language,
      ipAddress,
      requestId: c.get("requestId"),
    });

    if (options.events) {
      const eventWrite = options.events.record(
        c.get("requestId"),
        response,
        clock().getTime() - started,
        clock().toISOString(),
      );
      if (options.defer)
        options.defer(
          eventWrite.catch((error: unknown) =>
            console.error(
              JSON.stringify({
                event: "chat_event_write_failed",
                requestId: c.get("requestId"),
                error: String(error),
              }),
            ),
          ),
        );
      else await eventWrite;
    }
    return c.json({ ...response, requestId: c.get("requestId") });
  });

  app.post("/api/chat/feedback", async (c) => {
    const parsed = z
      .object({
        requestId: z.string().uuid(),
        helpful: z.boolean(),
        comment: z.string().max(280).optional(),
      })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success)
      return c.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Feedback inválido.",
            details: parsed.error.issues.map(
              (issue) => `${issue.path.join(".")}: ${issue.message}`,
            ),
          },
          requestId: c.get("requestId"),
        },
        400,
      );
    if (!options.events)
      return c.json(
        {
          error: { code: "NOT_READY", message: "Feedback no está disponible." },
          requestId: c.get("requestId"),
        },
        503,
      );
    const recorded = await options.events.feedback(
      parsed.data.requestId,
      parsed.data.helpful,
      parsed.data.comment,
      clock().toISOString(),
    );
    return recorded
      ? c.json({ ok: true, requestId: c.get("requestId") })
      : c.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "No existe esa conversación.",
            },
            requestId: c.get("requestId"),
          },
          404,
        );
  });

  return app;
}
