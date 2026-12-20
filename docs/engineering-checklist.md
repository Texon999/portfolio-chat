# Checklist de ingeniería y Definition of Done

## 1. Arquitectura hexagonal

- [ ] `domain/` no importa librerías externas, `zod`, `hono`, `fetch`, `crypto` ni `Date.now()` directo.
- [ ] `application/` solo importa `domain/` y sus propios puertos.
- [ ] `adapters/` no se importan entre sí; se conectan en `apps/api/src/main.ts`.
- [ ] `dependency-cruiser --config .dependency-cruiser.cjs apps/api/src` pasa sin errores.

## 2. Contrato API (OpenAPI / Swagger)

- [ ] Todo endpoint nuevo está definido en `apps/api/src/adapters/in/http/schemas.ts`.
- [ ] `apps/api/src/adapters/in/http/openapi.ts` y `docs/openapi.yaml` coinciden con las rutas reales.
- [ ] `GET /openapi.json` y `GET /docs` (Swagger UI) responden `200 OK` en pruebas de integración.
- [ ] `apps/web/src/types/api.ts` refleja exactamente el contrato de respuesta del backend.

## 3. Datos y honestidad

- [ ] `knowledge/profile.json` completado con datos y enlaces reales antes de publicar.
- [ ] 15–20 entradas verificables en `knowledge/entries.json` (solo stacks respaldados: Express, Fastify, Spring Boot en backend; React, Vite, Tailwind CSS en frontend).
- [ ] `validUntil` presente en datos que caducan (ej. disponibilidad `2027-01-29`).
- [ ] Todo `entryId` en `knowledge/chips.json` existe en `knowledge/entries.json`.

## 4. Seguridad, privacidad y resiliencia

- [ ] Aviso breve y visible en la UI sobre no enviar datos privados (capa gratuita del modelo).
- [ ] IP hasheada con SHA-256 + `IP_HASH_SALT` antes de persistir contadores (Fase 2).
- [ ] Correos y teléfonos sanitizados con `PiiSanitizerPolicy` antes de guardar preguntas sin respuesta.
- [ ] Modo degradado (`5b`) probado cuando Gemini falla o se excede la cuota.
- [ ] Salida de Gemini validada con Zod y verificada contra IDs reales del JSON (`usedEntryIds`).

## 5. Pruebas y Frontend

- [ ] Pruebas unitarias (`knowledge-integrity`, `domain-policies`, `answer-question.use-case`) en verde.
- [ ] Pruebas de integración HTTP (`http-api.test.ts`) cubriendo 200, 400, 404 y `/openapi.json`.
- [ ] Frontend cumple `apps/web/FRONTEND_SPEC.md` (cabecera fija, chips directos, badges de estado, accesibilidad y modal "Cómo funciona").
- [ ] E2E en Playwright ejecutando con respuestas simuladas (0 llamadas reales a Gemini).
