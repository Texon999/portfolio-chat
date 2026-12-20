# Portfolio Chat — Base verificable (API + OpenAPI/Swagger + Tests + Spec de Frontend)

Portafolio interactivo pensado para **reclutadores** y **revisores técnicos**: cabecera clara con datos esenciales, chips de preguntas sugeridas que responden directo desde JSON y un chat respaldado por una base escrita a mano y verificable.

> **Meta:** Tener un corte vertical desplegado y verificado antes del **29 de enero de 2027** (inicio de etapa práctica; 6 semanas desde el 18 de diciembre de 2026).

## Qué contiene esta base (nada vacío)

Cada carpeta trae código base compilable, contratos claros y pruebas de flujo listas para usar como **fuente de la verdad** al trabajar solo o con un agente (Claude Code, etc.):

- **`knowledge/`**: `profile.json` (cabecera), `entries.json` (entradas verificables), `chips.json` (accesos directos sin LLM) y `unworked-topics.json`.
- **`apps/api/`**:
  - `src/domain/`: modelos puros, políticas (`MessageFilterPolicy`, `ValidityPolicy`, `PiiSanitizerPolicy`) y buscador local de respaldo (`LocalKnowledgeMatcher`).
  - `src/application/`: puertos (`LlmPort`, `KnowledgePort`, `RateLimitPort`, `UnansweredLogPort`) y caso de uso completo (`AnswerQuestionUseCase`).
  - `src/adapters/in/http/`: esquemas Zod, especificación **OpenAPI 3.1** (`openapi.ts`), **Swagger UI** en `GET /docs`, spec JSON en `GET /openapi.json` y rutas Hono (`routes.ts`).
  - `src/adapters/out/`: `json-knowledge` (validado con Zod), `gemini` (prompt blindado + JSON estructurado + timeout), `d1-rate-limit` (hash SHA-256 + adaptador noop MVP y esqueleto D1) y `d1-unanswered`.
  - `migrations/0001_init.sql`: esquema SQL inicial para Cloudflare D1 (Fase 2).
  - `tests/`: integridad del JSON, pruebas unitarias de políticas/caducidad/PII, **flujo completo del caso de uso** con dobles en memoria e **integración HTTP + contrato OpenAPI/Swagger**.
- **`apps/web/`**:
  - `FRONTEND_SPEC.md`: especificación visual, UX, estados, accesibilidad y contrato para implementar el frontend sin improvisar.
  - `src/`: tipos sincronizados con el backend (`types/api.ts`), cliente HTTP (`services/chatApi.ts`), hook de estado (`hooks/usePortfolioChat.ts`), componentes base y `App.tsx`.
  - `e2e/portfolio-chat.spec.ts`: pruebas E2E en Playwright con respuestas simuladas (0 consumo de cuota).
- **`docs/`**: `openapi.yaml` (referencia legible), `engineering-checklist.md` y ADRs (`0001` y `0002`).
- **`.dependency-cruiser.cjs` y `.github/workflows/ci.yml`**: verificación automática de la arquitectura hexagonal.

## Endpoints documentados en Swagger / OpenAPI

| Método | Ruta             | Propósito                                                        | ¿Llama a Gemini?              |
| ------ | ---------------- | ---------------------------------------------------------------- | ----------------------------- |
| `GET`  | `/api/health`    | Estado básico del servicio                                       | No                            |
| `GET`  | `/api/profile`   | Datos públicos de la cabecera y vigencia de disponibilidad       | No                            |
| `GET`  | `/api/chips`     | Lista de preguntas sugeridas                                     | No                            |
| `POST` | `/api/chat/chip` | Respuesta directa desde JSON por `entryId`                       | No                            |
| `POST` | `/api/chat`      | Pipeline completo (filtros → límite → LLM o modo degradado `5b`) | Solo si pasa filtros y límite |
| `GET`  | `/openapi.json`  | Especificación OpenAPI 3.1 en JSON                               | No                            |
| `GET`  | `/docs`          | Interfaz interactiva **Swagger UI**                              | No                            |

## Cómo arrancar en local (primeros pasos)

> No se fijan números de versión inventados en `package.json`: instala las versiones compatibles vigentes al iniciar tu entorno y confirma compatibilidad con Cloudflare Workers en su documentación oficial.

### 1. Instalar dependencias

```bash
# Backend
cd apps/api
npm install hono zod
npm install -D typescript vitest wrangler @cloudflare/workers-types dependency-cruiser

# Frontend
cd ../web
npm install react react-dom
npm install -D typescript vite @vitejs/plugin-react tailwindcss @types/react @types/react-dom @playwright/test
```

### 2. Verificar la base desde el día 1

```bash
cd apps/api
npm run typecheck
npm test
# Desde la raíz del repo:
npx dependency-cruiser --config .dependency-cruiser.cjs apps/api/src
```

### 3. Completar tus datos reales antes de publicar

1. Rellena `knowledge/profile.json` con tu nombre real, rol, modalidad y enlaces públicos (GitHub, LinkedIn, CV).
2. Amplía `knowledge/entries.json` a **15–20 entradas cortas y verificables** (dejando `en: ""` en las que aún no traduzcas).
3. Copia `.env.example` a `apps/api/.dev.vars` (sin subirlo a Git) y verifica en **Google AI Studio** el modelo disponible en capa gratuita antes de definir `GEMINI_MODEL`.
4. Revisa las cuotas vigentes de Workers, D1 y KV en `developers.cloudflare.com` antes de activar los adaptadores D1 en Fase 2.

## Orden recomendado de evolución

1. **Semana 1:** Completar `profile.json` y 15–20 entradas en `entries.json` + correr `npm test`.
2. **Semanas 2–3:** Levantar Worker local (`wrangler dev`), probar endpoints en `/docs` (Swagger UI), conectar `apps/web` y probar flujo completo.
3. **Semana 4:** Desplegar en Cloudflare Workers + Pages y activar GitHub Actions (`ci.yml`).
4. **Semanas 5–6:** Activar `D1RateLimitAdapter` y `D1UnansweredLogAdapter` con `migrations/0001_init.sql`, correr Playwright E2E y añadir Turnstile si se requiere antes del **29 de enero de 2027**.

## Nota sobre Swagger UI en producción

`GET /docs` carga Swagger UI desde CDN para mantener el Worker ligero y sin dependencias extra en el arranque. Si más adelante aplicas una política CSP estricta sin CDN externo, puedes migrar a `@hono/swagger-ui` (o autohospedar los estáticos de `swagger-ui-dist`) y/o generar `openapi.ts` desde `@hono/zod-openapi`.
