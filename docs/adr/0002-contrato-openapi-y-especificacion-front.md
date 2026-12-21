# ADR 0002 — Contrato OpenAPI 3.1 + Swagger UI sin acoplamiento frágil

- **Estado:** Aceptada
- **Fecha:** 2026-12-18

## Contexto

Se requiere documentación Swagger interactiva en el backend (`/docs`) y un contrato explícito para el frontend y agentes de código, sin depender de sobrecargas de tipos de librerías de terceros que cambian entre versiones menores de Hono y Zod.

## Decisión

1. Definir la validación de entrada/salida con **Zod** en `apps/api/src/adapters/in/http/schemas.ts`.
2. Exponer la especificación **OpenAPI 3.1** en `apps/api/src/adapters/in/http/openapi.ts` (`GET /openapi.json`) y su copia estática generada en `docs/openapi.json`.
3. Servir **Swagger UI** en `GET /docs` apuntando a `/openapi.json` (con opción documentada de migrar a `@hono/swagger-ui` o estáticos propios si se aplica CSP estricta sin CDN).
4. Mantener sincronía verificada en `tests/integration/http-api.test.ts` (comprueba que `/openapi.json` documente los endpoints clave).
