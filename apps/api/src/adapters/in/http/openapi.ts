/**
 * Fuente de verdad OpenAPI 3.1 servida en GET /openapi.json y renderizada en GET /docs (Swagger UI).
 * Mantener sincronizada con schemas.ts y docs/openapi.json (verificado en CI mediante openapi:generate).
 */
export function buildOpenApiDocument(serverUrl = "http://localhost:8787") {
  return {
    openapi: "3.1.0",
    info: {
      title: "Portfolio Chat API",
      version: "1.0.0",
      description:
        "API de portafolio interactivo verificable: filtros de dominio, chips directos sin LLM, validación de usedEntryIds, caducidad validUntil y modo degradado.",
    },
    servers: [{ url: serverUrl, description: "Entorno actual" }],
    tags: [
      { name: "Sistema", description: "Estado del servicio y documentación" },
      { name: "Portafolio", description: "Cabecera y chips sugeridos" },
      { name: "Chat", description: "Chips directos y pipeline fijo" },
    ],
    paths: {
      "/api/health": {
        get: {
          tags: ["Sistema"],
          summary: "Estado del servicio",
          responses: {
            "200": {
              description: "API operativa",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HealthResponse" },
                },
              },
            },
          },
        },
      },
      "/api/ready": {
        get: {
          tags: ["Sistema"],
          summary: "Comprueba disponibilidad de D1",
          responses: {
            "200": { description: "D1 disponible" },
            "503": { description: "D1 no disponible" },
          },
        },
      },
      "/api/profile": {
        get: {
          tags: ["Portafolio"],
          summary: "Datos públicos de la cabecera y vigencia de disponibilidad",
          responses: {
            "200": {
              description: "Perfil público",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ProfileResponse" },
                },
              },
            },
          },
        },
      },
      "/api/chips": {
        get: {
          tags: ["Portafolio"],
          summary: "Lista de chips sugeridos (sin llamar a Gemini)",
          responses: {
            "200": {
              description: "Lista de chips",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChipsResponse" },
                },
              },
            },
          },
        },
      },
      "/api/chat/chip": {
        post: {
          tags: ["Chat"],
          summary: "Responde un chip directo desde JSON (0 llamadas al LLM)",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ChipRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Respuesta directa del JSON",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChatResponse" },
                },
              },
            },
            "400": {
              description: "Payload inválido",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
            "404": {
              description: "entryId no encontrado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/chat": {
        post: {
          tags: ["Chat"],
          summary: "Ejecuta el pipeline fijo para una pregunta libre",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ChatRequest" },
              },
            },
          },
          responses: {
            "200": {
              description:
                "Respuesta procesada (incluye answered, filtered, no_answer, expired y degraded)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChatResponse" },
                },
              },
            },
            "400": {
              description: "Payload inválido",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/api/chat/feedback": {
        post: {
          tags: ["Chat"],
          summary: "Guarda feedback sobre una respuesta",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["requestId", "helpful"],
                  properties: {
                    requestId: { type: "string", format: "uuid" },
                    helpful: { type: "boolean" },
                    comment: { type: "string", maxLength: 280 },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Feedback guardado" },
            "400": { description: "Solicitud inválida" },
            "404": { description: "Conversación desconocida" },
          },
        },
      },
      "/api/auth/login": {
        post: {
          tags: ["Admin"],
          summary: "Inicia una sesión administrativa",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["email", "password"],
                  properties: {
                    email: { type: "string", format: "email" },
                    password: { type: "string", maxLength: 256 },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "JWT y vencimiento" },
            "400": { description: "Solicitud inválida" },
            "401": { description: "Credenciales inválidas" },
            "429": { description: "Límite excedido" },
          },
        },
      },
      "/api/admin/status": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Estado y conteos de pendientes",
          responses: {
            "200": { description: "Conteos por estado" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/pending": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Lista preguntas pendientes",
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["open", "answered", "dismissed"],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100 },
            },
          ],
          responses: {
            "200": { description: "Pendientes paginadas" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/pending/{id}/answer": {
        post: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Crea una entrada y responde una pendiente",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Entrada creada y pendiente resuelta" },
            "400": { description: "Entrada inválida" },
            "401": { description: "No autenticado" },
            "404": { description: "Pendiente no encontrada" },
          },
        },
      },
      "/api/admin/pending/{id}/dismiss": {
        post: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Descarta una pendiente",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Pendiente descartada" },
            "401": { description: "No autenticado" },
            "404": { description: "Pendiente no encontrada" },
          },
        },
      },
      "/api/admin/entries": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Lista entradas publicadas y borradores",
          responses: {
            "200": { description: "Entradas" },
            "401": { description: "No autenticado" },
          },
        },
        post: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Crea una entrada",
          responses: {
            "201": { description: "Entrada creada" },
            "400": { description: "Entrada inválida" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/entries/{id}": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Consulta una entrada",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Entrada" },
            "401": { description: "No autenticado" },
            "404": { description: "No encontrada" },
          },
        },
        delete: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Borrado lógico de entrada",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Eliminada" },
            "401": { description: "No autenticado" },
            "404": { description: "No encontrada" },
          },
        },
        put: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Actualiza una entrada y la versión de KB",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": { description: "Actualizada" },
            "400": { description: "Entrada inválida" },
            "401": { description: "No autenticado" },
            "404": { description: "No encontrada" },
          },
        },
      },
      "/api/admin/profile": {
        put: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Actualiza el perfil público",
          responses: {
            "200": { description: "Perfil actualizado" },
            "400": { description: "Datos inválidos" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/chips": {
        put: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Reemplaza los chips publicados",
          responses: {
            "200": { description: "Chips actualizados" },
            "400": { description: "Datos inválidos" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/metrics": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Métricas de conversaciones y pendientes",
          responses: {
            "200": { description: "Métricas" },
            "401": { description: "No autenticado" },
          },
        },
      },
      "/api/admin/export": {
        get: {
          tags: ["Admin"],
          security: [{ bearerAuth: [] }],
          summary: "Exporta el contenido del portafolio",
          responses: {
            "200": { description: "Contenido JSON" },
            "401": { description: "No autenticado" },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
      schemas: {
        Language: { type: "string", enum: ["es", "en"] },
        KnowledgeLevel: {
          type: "string",
          enum: ["dominio", "aprendiendo", "no_lo_he_trabajado"],
        },
        ChatStatus: {
          type: "string",
          enum: [
            "answered",
            "chip_direct",
            "filtered",
            "no_answer",
            "degraded",
            "expired",
          ],
        },
        HealthResponse: {
          type: "object",
          required: ["ok", "service", "timestamp"],
          properties: {
            ok: { type: "boolean", example: true },
            service: { type: "string", example: "portfolio-chat-api" },
            timestamp: { type: "string", format: "date-time" },
          },
        },
        ProfileResponse: {
          type: "object",
          required: [
            "fullName",
            "role",
            "location",
            "workMode",
            "availability",
            "links",
            "updatedAt",
          ],
          properties: {
            fullName: { type: "string" },
            role: { type: "string" },
            location: { type: "string" },
            workMode: { type: "string" },
            availability: {
              type: "object",
              required: ["labelEs", "labelEn", "expired", "validUntil"],
              properties: {
                labelEs: { type: "string" },
                labelEn: { type: "string" },
                expired: { type: "boolean" },
                validUntil: {
                  type: "string",
                  format: "date",
                  example: "2027-01-29",
                },
              },
            },
            links: {
              type: "object",
              properties: {
                github: { type: "string" },
                linkedin: { type: "string" },
                cv: { type: "string" },
                repository: { type: "string" },
              },
            },
            updatedAt: { type: "string" },
          },
        },
        ChipsResponse: {
          type: "object",
          required: ["chips"],
          properties: {
            chips: {
              type: "array",
              items: {
                type: "object",
                required: ["entryId", "label"],
                properties: {
                  entryId: { type: "string", example: "stack-backend" },
                  label: {
                    type: "object",
                    required: ["es", "en"],
                    properties: {
                      es: { type: "string" },
                      en: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
        ChipRequest: {
          type: "object",
          required: ["entryId"],
          properties: {
            entryId: {
              type: "string",
              minLength: 1,
              maxLength: 100,
              example: "stack-backend",
            },
            language: { $ref: "#/components/schemas/Language" },
          },
        },
        ChatRequest: {
          type: "object",
          required: ["message"],
          properties: {
            message: {
              type: "string",
              minLength: 1,
              maxLength: 500,
              example: "¿Con qué tecnologías trabajas en el backend?",
            },
            language: { $ref: "#/components/schemas/Language" },
          },
        },
        ChatSource: {
          type: "object",
          required: ["id", "level", "updatedAt"],
          properties: {
            id: { type: "string" },
            level: { $ref: "#/components/schemas/KnowledgeLevel" },
            updatedAt: { type: "string" },
            referenceUrl: { type: "string", format: "uri" },
          },
        },
        ChatResponse: {
          type: "object",
          required: [
            "requestId",
            "status",
            "language",
            "answer",
            "usedEntryIds",
            "sources",
            "usedLlm",
          ],
          properties: {
            requestId: { type: "string", format: "uuid" },
            status: { $ref: "#/components/schemas/ChatStatus" },
            language: { $ref: "#/components/schemas/Language" },
            answer: { type: "string" },
            usedEntryIds: { type: "array", items: { type: "string" } },
            sources: {
              type: "array",
              items: { $ref: "#/components/schemas/ChatSource" },
            },
            usedLlm: { type: "boolean" },
            lowConfidence: { type: "boolean" },
            note: { type: "string" },
          },
        },
        ErrorResponse: {
          type: "object",
          required: ["error", "requestId"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: {
                  type: "string",
                  enum: [
                    "INVALID_REQUEST",
                    "UNAUTHORIZED",
                    "FORBIDDEN",
                    "NOT_FOUND",
                    "RATE_LIMITED",
                    "INTERNAL",
                    "NOT_READY",
                  ],
                },
                message: { type: "string" },
                details: { type: "array", items: { type: "string" } },
              },
            },
            requestId: { type: "string", format: "uuid" },
          },
        },
      },
    },
  };
}

/**
 * Carga Swagger UI 5 desde CDN para no inflar el bundle del Worker.
 * Si aplicas CSP estricta sin CDN externo, migra a @hono/swagger-ui o autohospeda swagger-ui-dist.
 */
export function renderSwaggerHtml(specUrl = "/openapi.json"): string {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Portfolio Chat API — Swagger UI</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = () => {
        window.SwaggerUIBundle({
          url: "${specUrl}",
          dom_id: "#swagger-ui",
          deepLinking: true
        });
      };
    </script>
  </body>
</html>`;
}
