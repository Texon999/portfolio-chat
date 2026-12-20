import { Hono } from "hono";
import { cors } from "hono/cors";
import type { AnswerQuestionUseCase } from "../../../application/use-cases/AnswerQuestionUseCase";
import { buildOpenApiDocument, renderSwaggerHtml } from "./openapi";
import { ChatRequestSchema, ChipRequestSchema } from "./schemas";

export interface HttpAppOptions {
  useCase: AnswerQuestionUseCase;
  allowedOrigin?: string;
  clock?: () => Date;
}

export function createHttpApp(options: HttpAppOptions): Hono {
  const app = new Hono();
  const clock = options.clock ?? (() => new Date());

  app.use(
    "/api/*",
    cors({
      origin: options.allowedOrigin ?? "*",
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
    }),
  );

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

  app.get("/api/chips", async (c) =>
    c.json({ chips: await options.useCase.getChips() }),
  );

  app.post("/api/chat/chip", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = ChipRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: "Revisa los campos enviados.",
          details: parsed.error.issues.map(
            (issue) => `${issue.path.join(".")}: ${issue.message}`,
          ),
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
          error: "CHIP_NOT_FOUND",
          message: "No existe una entrada registrada con ese entryId.",
        },
        404,
      );
    }

    return c.json(response);
  });

  app.post("/api/chat", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = ChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: "Revisa el mensaje enviado.",
          details: parsed.error.issues.map(
            (issue) => `${issue.path.join(".")}: ${issue.message}`,
          ),
        },
        400,
      );
    }

    const ipAddress =
      c.req.header("cf-connecting-ip") ??
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
      "local";

    const response = await options.useCase.answerQuestion({
      message: parsed.data.message,
      language: parsed.data.language,
      ipAddress,
    });

    return c.json(response);
  });

  return app;
}
