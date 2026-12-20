import { Hono } from "hono";
import { cors } from "hono/cors";
import type { AnswerQuestionUseCase } from "../../../application/use-cases/AnswerQuestionUseCase";
import { buildOpenApiDocument, renderSwaggerHtml } from "./openapi";
import { ChatRequestSchema, ChipRequestSchema } from "./schemas";

export interface HttpAppOptions {
  useCase: AnswerQuestionUseCase;
  allowedOrigin?: string;
  clock?: () => Date;
  turnstileEnabled?: boolean;
  turnstileSecret?: string;
  fetchImpl?: typeof fetch;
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
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "X-Turnstile-Token"],
    }),
  );

  app.onError((error, c) => {
    const limited = error.message === "RATE_LIMITED";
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

  app.get("/api/chips", async (c) =>
    c.json({ chips: await options.useCase.getChips() }),
  );

  app.post("/api/chat/chip", async (c) => {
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

    return c.json({ ...response, requestId: c.get("requestId") });
  });

  app.post("/api/chat", async (c) => {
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
    });

    return c.json({ ...response, requestId: c.get("requestId") });
  });

  return app;
}
