# Portfolio Chat

Chat de portafolio verificable: responde preguntas sobre **mi perfil, mi stack, mis proyectos y mi disponibilidad** usando únicamente contenido que yo escribí, revisé y publiqué en Cloudflare D1. La IA (opcional) solo ayuda a enrutar la pregunta hacia las fichas correctas; **nunca redacta la respuesta que ve el visitante**.

![Vista del chat del portafolio respondiendo sobre proyectos y motivación, con tarjetas de proyectos y preguntas sugeridas](docs/assets/chat-preview.jpg)

_Vista del chat: respuesta con tarjetas de proyectos, enlaces verificables y preguntas sugeridas._

## Preguntas sobre mi perfil

Al abrir el chat se pueden lanzar preguntas como estas, ya sea desde los chips sugeridos o escribiéndolas libremente (hasta 500 caracteres):

- **¿Quién soy?** / ¿Cómo te presentarías?
- **¿Cuál es mi stack?** / ¿Con qué tecnologías trabajo?
- **¿Qué proyectos he desarrollado?**
- **¿Cuál es mi disponibilidad?**
- **¿Cómo aplico buenas prácticas y arquitectura en mis proyectos?**

Cada respuesta indica de dónde salió (ficha directa, base de conocimiento, modo respaldo o dato vencido) y cita sus fuentes. Si algo no está documentado, el chat lo dice explícitamente y guarda la pregunta para revisión en lugar de inventar una respuesta. La API y el modelo de contenido admiten español e inglés (`es` / `en`); el inglés solo se muestra cuando existe una traducción revisada.

## Propósito y garantías

Este repositorio es a la vez la aplicación real de mi portafolio y una **plantilla pública (MIT)** para que otra persona pueda montar un chat equivalente en el suyo. El contenido vive en D1 y se importa desde JSON o Markdown; no hay respuestas escritas a mano dentro del backend ni del frontend.

- **Contenido propio y validado.** Las respuestas visibles son texto almacenado en D1 (`entry_i18n.answer`), validado con Zod y publicado explícitamente. El proveedor de IA solo recibe la pregunta normalizada, el idioma y hasta 12 candidatas con `id`, pregunta y alias; nunca recibe las respuestas ni el perfil. Los IDs que devuelve se validan contra la shortlist y se vuelven a comprobar como publicados y vigentes antes de responder.
- **Costo y latencia controlados.** Los chips responden directo desde D1 sin llamar a ningún modelo. Un matcher local puede resolver la pregunta antes de consultar al proveedor. Las decisiones de routing se cachean por hash de la pregunta y versión de la base (`kb_version`). El proveedor es intercambiable (`gemini`, `workers-ai` o `none`) y los fallos o topes diarios caen al matcher local.
- **Transparencia ante la incertidumbre.** La respuesta incluye un `status` explícito (`answered`, `chip_direct`, `degraded`, `no_answer`, `expired`, `filtered`), fuentes con nivel de conocimiento y fecha de actualización, y notas cuando aplica. Los datos con `validUntil` vencido no se sirven como actuales.
- **Operable en la capa gratuita de Cloudflare.** El backend corre en Workers, la base en D1 y el frontend en Pages. Staging usa Workers AI; producción puede usar Gemini o Workers AI según configuración.

## Cómo funciona

```text
Navegador (React + Vite + Tailwind, en Cloudflare Pages)
   │  fetch JSON · VITE_API_BASE_URL
   ▼
Cloudflare Worker (Hono + Zod)
   ├─► D1: contenido, perfil, chips, caché de routing, límites, feedback y pendientes
   ├─► matcher local: coincidencias exactas / respaldo sin costo
   └─► proveedor de routing opcional: Gemini API o Workers AI (binding AI)
          solo clasifica intención y elige IDs de una shortlist
```

### Flujo de una consulta

1. **Carga inicial.** El frontend pide `GET /api/profile` y `GET /api/chips`. La disponibilidad se evalúa con el reloj del Worker: si `validUntil` ya pasó, la API devuelve el texto de respaldo y `availability.expired: true`. Los chips solo se muestran si su entrada está publicada.
2. **Clic en un chip.** El frontend llama a `POST /api/chat/chip` con el `entryId`. El caso de uso lee la ficha publicada en D1 y responde `chip_direct` con su texto almacenado. Si la ficha está vencida responde `expired`. No hay llamada al proveedor de IA.
3. **Pregunta libre.** `POST /api/chat` valida el cuerpo con Zod (`1..500` caracteres) y ejecuta este pipeline fijo:
   - filtros baratos de dominio (spam, intentos de inyección, saludos y agradecimientos);
   - límite de tráfico por IP y topes diarios;
   - descarte de fichas vencidas y matcher léxico local;
   - si no hay coincidencia clara, consulta la caché de decisiones por `SHA-256(pregunta normalizada) + kb_version`;
   - si tampoco hay caché, arma una shortlist de hasta 12 fichas y consulta al proveedor configurado;
   - valida la decisión (JSON estricto con Zod) y compone la respuesta visible **solo** con los textos almacenados de las fichas publicadas y vigentes elegidas.
4. **Fallos y desconocidos.** Si el proveedor falla, agota cuota, tarda demasiado o devuelve JSON/IDs inválidos, se usa el matcher local como respaldo (`degraded`). Si no hay coincidencia, se responde `no_answer` y la pregunta saneada se guarda en `pending_questions` para revisarla después (sin duplicados: agrupa por hash y suma ocurrencias).
5. **Feedback y trazabilidad.** Cada respuesta lleva `requestId` y el header `X-Request-ID`. Los eventos se guardan en `chat_events` y el botón Útil / No útil llama a `POST /api/chat/feedback`.

### Proveedores de routing

| `ROUTER_PROVIDER`            | Uso previsto                               | Requisitos                                                 | Notas                                                                                                  |
| ---------------------------- | ------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `gemini` (valor por defecto) | Producción con Gemini                      | `GEMINI_API_KEY` y `GEMINI_MODEL`                          | El modelo se elige en Google AI Studio y se configura por entorno; no está fijado en el código.        |
| `workers-ai`                 | Staging o entornos sin salir de Cloudflare | Binding `AI`, `WORKERS_AI_MODEL` y `WORKERS_AI_TIMEOUT_MS` | Staging usa `@cf/zai-org/glm-4.7-flash` con timeout de 4000 ms; el valor por defecto local es 8000 ms. |
| `none`                       | Desarrollo local y pruebas sin costo       | Ninguno                                                    | No llama a ningún proveedor; responde el matcher local y la caché.                                     |

El prompt del proveedor prohíbe responder preguntas y trata el texto del usuario como dato no confiable. La decisión esperada es `{ intent, entryIds, confidence, language }`; cualquier ID fuera de la shortlist se rechaza. Cambiar de proveedor es solo configuración: el dominio y el caso de uso no conocen Gemini ni Workers AI.

### Caché de decisiones

`route_cache` guarda la decisión del router por `SHA-256` de la pregunta normalizada y `kb_version`. Todas las escrituras de contenido (importaciones JSON, Markdown y API de administración) incrementan `meta.kb_version` en la misma transacción, de modo que las decisiones viejas quedan invalidadas automáticamente. Las respuestas directas por chip y las coincidencias locales claras no necesitan caché porque no llaman al proveedor.

### Estados de respuesta

| `status`      | Cuándo aparece                                                                                       | Qué muestra el chat                                               |
| ------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `answered`    | Coincidencia local clara, caché o routing con confianza alta                                         | Respuesta almacenada en D1 y fuentes citadas                      |
| `chip_direct` | Clic en una pregunta sugerida                                                                        | Respuesta directa desde la ficha publicada, sin LLM               |
| `degraded`    | Fallo, timeout o cuota del proveedor, o tope diario por IP/global, con coincidencia local disponible | Aviso de modo respaldo y fuente                                   |
| `no_answer`   | Sin coincidencia, confianza media/baja o respaldo sin coincidencia                                   | “Aún no documentado” y registro de la pregunta para revisión      |
| `expired`     | `validUntil` ya pasó según el reloj inyectado                                                        | Aviso de dato vencido y enlaces para confirmar información actual |
| `filtered`    | Filtros de dominio, spam, inyección, saludos/gracias o tema fuera del portafolio                     | Mensaje fijo del sistema, sin fuentes                             |

## Cómo se conecta

- **Frontend ↔ API:** `apps/web` es una SPA estática que solo habla con la API a través de `apps/web/src/services/chatApi.ts`, usando `VITE_API_BASE_URL` (por defecto `http://localhost:8787`). No contiene claves ni lógica de negocio.
- **CORS:** la API permite los orígenes listados en `ALLOWED_ORIGIN` (separados por coma). En local es `http://localhost:5173`; en despliegue debe incluir el origen exacto de Pages o de tu portafolio.
- **Worker ↔ D1:** binding `DB`. D1 es la única fuente de verdad en ejecución; el seed JSON es solo dato de desarrollo y fixture de pruebas, nunca se carga en producción.
- **Worker ↔ Workers AI:** binding `AI` (`[env.staging.ai]` en `wrangler.toml`), solo cuando `ROUTER_PROVIDER=workers-ai`.
- **Worker ↔ Gemini:** llamada HTTPS saliente cuando `ROUTER_PROVIDER=gemini`.
- **Puertos locales:** API en `http://localhost:8787` (`wrangler dev`), frontend en `http://localhost:5173` (`vite`).

## Stack y estructura

- **API:** TypeScript, Cloudflare Workers, Hono, Zod, D1 (SQLite).
- **Web:** React 19, Vite, Tailwind CSS 4.
- **Pruebas:** Vitest con `@cloudflare/vitest-plugin` sobre el runtime local de Workers y D1; Playwright para E2E.
- **Contrato:** OpenAPI 3.1 servido en `/openapi.json`, Swagger UI en `/docs` y tipos generados con `openapi-typescript`.
- **Calidad y operación:** ESLint, Prettier, `dependency-cruiser` para fronteras hexagonales, GitHub Actions, Wrangler y Release Please.

```text
.
├── apps/
│   ├── api/
│   │   ├── src/main.ts                 # composición de dependencias por entorno
│   │   ├── src/domain/                 # modelos, políticas y matcher local (sin I/O)
│   │   ├── src/application/            # AnswerQuestionUseCase y puertos
│   │   ├── src/adapters/in/http/       # rutas Hono, validación Zod, OpenAPI/Swagger
│   │   ├── src/adapters/out/           # D1, Gemini, Workers AI, none, admin, eventos
│   │   ├── migrations/0001_init.sql    # esquema versionado de D1
│   │   ├── scripts/                    # kb.ts, kb-import-md.ts, eval, hash de admin...
│   │   ├── seeds/development/          # seed JSON de desarrollo (borrador)
│   │   ├── tests/                      # unitarias e integración con D1 local
│   │   ├── wrangler.toml               # entornos local, staging y production
│   │   └── .dev.vars.example
│   └── web/
│       ├── src/components/             # cabecera, chat, chips, modal, mascota...
│       ├── src/hooks/usePortfolioChat.ts
│       ├── src/services/chatApi.ts     # única puerta de red del frontend
│       ├── src/types/                  # tipos y generated-api.ts
│       ├── src/data/projects.ts        # tarjetas de proyectos (personalizables)
│       ├── public/projects/            # capturas de los proyectos
│       ├── e2e/                        # prueba Playwright
│       └── .env.example
├── contenido/                          # plantilla Markdown; portafolio.md está ignorado
├── docs/                               # ADRs, OpenAPI, operación y assets
├── .github/workflows/                  # CI, CD, CodeQL, release y routing eval
└── package.json                        # npm workspaces
```

La API sigue arquitectura hexagonal: `domain` no importa adaptadores ni frameworks; `application` solo depende del dominio y sus puertos; los adaptadores se conectan únicamente en `apps/api/src/main.ts`. `npm run check:boundaries` verifica esas reglas en CI. Los detalles de las decisiones están en [docs/adr/](docs/adr/).

## API

La especificación completa está en [`docs/openapi.json`](docs/openapi.json), servida en `GET /openapi.json`, con documentación interactiva en `GET /docs`.

| Método y ruta                     | Petición                                               | Respuesta                                               |
| --------------------------------- | ------------------------------------------------------ | ------------------------------------------------------- |
| `GET /api/health`                 | —                                                      | `{ ok, service, timestamp }`                            |
| `GET /api/ready`                  | —                                                      | Comprueba lectura de D1; `{ ok, requestId }`            |
| `GET /api/profile`                | —                                                      | `ProfileResponse` con disponibilidad evaluada y enlaces |
| `GET /api/chips`                  | —                                                      | `{ chips: SuggestedChip[] }` de entradas publicadas     |
| `POST /api/chat/chip`             | `{ entryId, language? }`                               | `ChatResponse` (`chip_direct` o `expired`)              |
| `POST /api/chat`                  | `{ message, language? }`; opcional `X-Turnstile-Token` | `ChatResponse`                                          |
| `POST /api/chat/feedback`         | `{ requestId, helpful, comment? }`                     | `{ ok, requestId }`                                     |
| `GET /openapi.json` · `GET /docs` | —                                                      | OpenAPI 3.1 y Swagger UI                                |

Forma de `ChatResponse`:

```json
{
  "requestId": "uuid",
  "status": "answered",
  "language": "es",
  "answer": "Texto almacenado en D1",
  "usedEntryIds": ["mi-entrada"],
  "sources": [
    {
      "id": "mi-entrada",
      "level": "dominio",
      "updatedAt": "2026-12-18",
      "referenceUrl": "https://ejemplo.com"
    }
  ],
  "usedLlm": false,
  "note": "Opcional",
  "lowConfidence": false
}
```

Los errores usan `{ "error": { "code", "message", "details?" }, "requestId" }` con códigos `INVALID_REQUEST` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403, Turnstile), `NOT_FOUND` (404), `RATE_LIMITED` (429 con `Retry-After`), `INTERNAL` (500) y `NOT_READY` (503). Todas las respuestas incluyen `X-Request-ID`. Los cuerpos mayores a 8192 bytes se rechazan con 413.

### API de administración (opcional)

No hay UI de administración incluida. Si se configuran `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` y `JWT_SECRET`, el Worker expone `POST /api/auth/login` (JWT HS256 de 15 minutos, PBKDF2-SHA256 con 100 000 iteraciones) y rutas protegidas con `Authorization: Bearer`:

- `GET /api/admin/status`, `GET /api/admin/metrics`, `GET /api/admin/export`
- `GET /api/admin/pending`, `POST /api/admin/pending/:id/answer`, `POST /api/admin/pending/:id/dismiss`
- `GET|POST /api/admin/entries`, `GET|PUT|DELETE /api/admin/entries/:id`
- `PUT /api/admin/profile`, `PUT /api/admin/chips`

Sin esas variables, las rutas de administración responden `503 NOT_READY`.

## Desarrollo local

Requisitos: Node 22, npm y, para desplegar, una cuenta de Cloudflare. No hace falta cuenta para probar con D1 local.

```sh
npm ci
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run db:migrate:local --workspace @portfolio-chat/api
npm run kb:import --workspace @portfolio-chat/api -- --input seeds/development/knowledge.json --publish
npm run dev --workspace @portfolio-chat/api
```

En otra terminal:

```sh
npm run dev --workspace @portfolio-chat/web
```

Abre `http://localhost:5173`. El frontend usa `VITE_API_BASE_URL=http://localhost:8787` por defecto; si cambias el puerto de la API, copia `apps/web/.env.example` a `apps/web/.env.local` y ajusta la variable.

Notas de desarrollo:

- El seed de desarrollo contiene texto de ejemplo incompleto: revísalo antes de publicarlo en cualquier base remota. Por defecto `kb:import` deja todo en `draft`; el `--publish` del comando anterior es solo para probar el flujo local.
- Para una primera prueba sin costo ni claves externas, pon `ROUTER_PROVIDER=none` en `apps/api/.dev.vars`. Con `gemini` necesitas `GEMINI_API_KEY` y `GEMINI_MODEL`; con `workers-ai` necesitas el binding `AI` y el modelo configurado (ver `wrangler.toml`).
- Si quieres ver los estados de la interfaz sin levantar el backend, pon `VITE_ENABLE_MOCK_API=true` en `apps/web/.env.local`. Aparecerá un simulador discreto en el pie y las respuestas serán simuladas.
- `npm run dev --workspace @portfolio-chat/api` sirve la API en `http://localhost:8787`; `/docs` y `/openapi.json` están disponibles ahí mismo.

### Escribir contenido propio

Hay dos formatos de importación:

1. **Markdown por fichas (recomendado para el día a día).** Copia la plantilla y edita tu archivo personal, que está ignorado por Git:

   ```sh
   cp contenido/portafolio.example.md contenido/portafolio.md
   npm run kb:import-md -- --dry-run
   npm run kb:import-md -- --input contenido/portafolio.md --local --database portfolio-chat-db
   ```

   Cada ficha empieza con `=== ENTRADA ===` y tiene `id`, `categoria`, `nivel`, `tags`, `actualizado`, `PREGUNTA` y `RESPUESTA`; opcionalmente `alias`, `vence`, `estado`, `PREGUNTA_EN` y `RESPUESTA_EN`. El import hace upsert por `id`, no toca el perfil ni los chips y guarda un respaldo fuera del repositorio antes de escribir. Para publicar fichas aprobadas: añade `--publish id-aprobado-1,id-aprobado-2`. El detalle para staging y producción está en [docs/kb-import-md.md](docs/kb-import-md.md).

2. **Bundle JSON completo.** Incluye `profile`, `entries`, `chips` y `unworkedTopics`; reemplaza el contenido de la base e incrementa `kb_version`. Útil para restaurar respaldos o para cargar todo el contenido inicial:

   ```sh
   npm run kb:export --workspace @portfolio-chat/api -- --output ./kb-export.json
   npm run kb:import --workspace @portfolio-chat/api -- --input ./kb-export.json --preserve-status
   ```

   Para una base remota añade `--remote` y `--database <nombre>`. `--preserve-status` restaura estados de un respaldo; sin él, todo entra como `draft`. Ver [docs/d1-backup.md](docs/d1-backup.md).

Categorías permitidas: `perfil`, `disponibilidad`, `stack`, `buenas_practicas`, `proyectos`, `formacion`, `proceso`. Niveles: `dominio`, `aprendiendo`, `no_lo_he_trabajado`. El español es obligatorio; el inglés es opcional y solo se muestra si existe traducción revisada (si falta, se muestra el español con una nota).

### Perfil y chips

El import de Markdown no modifica el perfil ni los chips. Para cambiarlos tienes dos opciones:

- **API de administración:** configura las variables de admin y llama a `PUT /api/admin/profile` o `PUT /api/admin/chips` con un token de `POST /api/auth/login`. El hash de contraseña se genera con:

  ```sh
  npm run admin:hash-password --workspace @portfolio-chat/api
  ```

  La contraseña debe tener al menos 16 caracteres y se pasa por stdin; el comando imprime el registro `ADMIN_PASSWORD_HASH`.

- **Bundle JSON:** edita `profile` y `chips` en un bundle como `apps/api/seeds/development/knowledge.json` y ejecuta `npm run kb:import`. Asegúrate de que cada `chips[].entryId` apunte a una ficha publicada; los chips de fichas en borrador no aparecen.

La disponibilidad del perfil usa `validUntil`: hasta esa fecha (inclusive, en UTC) se muestra `labelEs` / `labelEn`; al día siguiente la API devuelve el texto de respaldo y `availability.expired: true`.

## Cómo implementarlo en tu propio portafolio

El proyecto está desacoplado del contenido: el backend no tiene datos personales hardcodeados y el frontend solo necesita conocer la URL de la API. Puedes reutilizarlo de dos formas.

### Opción A — Desplegar la aplicación completa

1. **Haz tu copia e instala dependencias.**

   ```sh
   git clone https://github.com/Texon999/portfolio-chat.git mi-portfolio-chat
   cd mi-portfolio-chat
   npm ci
   ```

2. **Crea tus recursos en Cloudflare** (o usa D1 local mientras desarrollas):

   ```sh
   npx wrangler d1 create portfolio-chat-db
   npx wrangler pages project create portfolio-chat-web
   ```

   Copia el `database_id` que imprime Wrangler. En `apps/api/wrangler.toml` ajusta `name`, `database_name`, `database_id` y `ALLOWED_ORIGIN` (el origen exacto de tu frontend) para cada entorno. En este repo los IDs de staging y producción son placeholders porque el CD los inyecta desde variables de GitHub; si despliegas a mano, usa tus IDs reales en tu copia. La lista completa de entornos, secretos y ajustes está en [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md).

3. **Configura secretos y variables.** En local usa `apps/api/.dev.vars` (copia desde `.dev.vars.example`); en Cloudflare usa `wrangler secret put` o los Environments de GitHub. Como mínimo necesitas `IP_HASH_SALT` (32 caracteres o más) y el proveedor de routing que elijas (`GEMINI_API_KEY` + `GEMINI_MODEL` para `gemini`, o el binding `AI` para `workers-ai`; `none` no requiere proveedor). Revisa la sección [Variables de entorno y secretos](#variables-de-entorno-y-secretos).

4. **Aplica migraciones, escribe tu contenido y publícalo.** Sigue [Desarrollo local](#desarrollo-local) y [Escribir contenido propio](#escribir-contenido-propio). No publiques el seed de ejemplo sin revisarlo: contiene textos genéricos.

5. **Personaliza el frontend.** Como mínimo sustituye:

   - `apps/web/src/data/projects.ts` y las imágenes de `apps/web/public/projects/` (tarjetas de proyectos que aparecen bajo respuestas que citan ciertos `entryId`);
   - `FALLBACK_DISPLAY_NAME` y `DEFAULT_SUGGESTED_CHIPS` en `apps/web/src/types/api.ts` (nombre y chips de respaldo mientras carga la API);
   - los enlaces del perfil (GitHub, LinkedIn, CV, repositorio) en D1, no en el código;
   - si cambias de proveedor o de dominio, `ROUTER_PROVIDER` y `ALLOWED_ORIGIN` en `wrangler.toml`.

6. **Despliega.**

   - **Con GitHub Actions (recomendado):** configura los Environments `staging`, `production` y `routing-eval`, secretos y variables según [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md). Un push a `main` despliega staging tras pasar CI; un tag `v*.*.*` despliega producción. El CD aplica migraciones D1 antes de desplegar el Worker y Pages.
   - **Manual:** compila el frontend con la URL de tu Worker, aplica migraciones remotas, despliega el Worker y sube `apps/web/dist` a Pages:

     ```sh
     VITE_API_BASE_URL=https://tu-worker.workers.dev npm run build
     # En PowerShell: $env:VITE_API_BASE_URL="https://tu-worker.workers.dev"; npm run build
     npx wrangler d1 migrations apply portfolio-chat-db --remote --env production --config apps/api/wrangler.toml
     npx wrangler deploy --env production --config apps/api/wrangler.toml
     npx wrangler pages deploy apps/web/dist --project-name portfolio-chat-web
     ```

   Comprueba `GET /api/ready` y la página desplegada. Si usas un dominio propio, actualiza `ALLOWED_ORIGIN` con ese origen.

### Opción B — Usarlo desde tu portafolio actual

Si ya tienes un portafolio y no quieres reemplazarlo, puedes quedarte solo con el backend y consumir la API desde tu propia interfaz:

1. Despliega el Worker y D1 (`apps/api`) sin necesidad de desplegar `apps/web`.
2. Añade el origen de tu portafolio a `ALLOWED_ORIGIN` (por ejemplo `https://tunombre.dev,https://www.tunombre.dev`).
3. Carga tu perfil, chips y fichas en D1 (bundle JSON o Markdown + admin).
4. Consume los endpoints públicos desde tu frontend. Ejemplo mínimo:

   ```ts
   const API = "https://tu-worker.workers.dev";

   const response = await fetch(`${API}/api/chat`, {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ message: "¿Cuál es tu stack?", language: "es" }),
   });
   const data = await response.json();

   if (data.status === "answered" || data.status === "chip_direct") {
     // Muestra data.answer y data.sources; no inventes respuestas si status es no_answer o degraded.
   }
   ```

5. Si quieres el contrato tipado en tu proyecto, genera los tipos con `npm run openapi:generate` (deja `docs/openapi.json` y `apps/web/src/types/generated-api.ts` actualizados) o descarga `GET /openapi.json` de tu Worker.

También puedes desplegar la SPA incluida en un subdominio (por ejemplo `chat.tudominio.dev`) y enlazarla desde tu portafolio actual; solo necesitas apuntar `VITE_API_BASE_URL` a tu Worker y añadir ese origen a `ALLOWED_ORIGIN`. Si prefieres reutilizar los componentes React dentro de tu propia app, copia `apps/web/src/components`, `apps/web/src/hooks`, `apps/web/src/services`, `apps/web/src/types` y los estilos que uses, y mantén todas las llamadas de red dentro de `chatApi.ts`.

**Importante si activas Turnstile:** `TURNSTILE_ENABLED=true` exige `TURNSTILE_SECRET_KEY` y que tu cliente envíe el token en la cabecera `X-Turnstile-Token` en `POST /api/chat`. La SPA incluida no trae widget de Turnstile; si activas la protección, tendrás que añadirlo en tu frontend.

### Lista de verificación para tu portafolio

- [ ] Tu contenido está en D1 y fue revisado antes de publicar (`status = published`).
- [ ] El perfil y la disponibilidad tienen fechas y enlaces reales; los chips apuntan a entradas publicadas.
- [ ] El contenido personal del frontend (tarjetas de proyectos, imágenes, nombre de respaldo y chips por defecto) fue reemplazado.
- [ ] `ALLOWED_ORIGIN` coincide con el origen exacto de tu web y `VITE_API_BASE_URL` con la URL de tu Worker.
- [ ] Los secretos están en `.dev.vars` / Cloudflare / GitHub, nunca en Git.
- [ ] `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run check:boundaries` y `npm run build` pasan.
- [ ] Probaste los estados `chip_direct`, `answered`, `degraded`, `no_answer`, `expired` y `filtered`, además del feedback.

## Variables de entorno y secretos

Nunca guardes claves, tokens ni contraseñas en commits. `.dev.vars`, `.env` y `.env.*` (excepto `.env.example`) están ignorados por Git. En Cloudflare se configuran como secretos o variables del Worker; en GitHub, en los Environments de despliegue.

### API (`apps/api`)

| Variable                | Obligatoria                         | Descripción                                                                         |
| ----------------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| `ROUTER_PROVIDER`       | No (por defecto `gemini`)           | `gemini`, `workers-ai` o `none`.                                                    |
| `GEMINI_API_KEY`        | Con `gemini`                        | Secreto de Google AI Studio.                                                        |
| `GEMINI_MODEL`          | Con `gemini`                        | Modelo vigente elegido en Google AI Studio.                                         |
| `WORKERS_AI_MODEL`      | No                                  | Por defecto `@cf/zai-org/glm-4.7-flash`.                                            |
| `WORKERS_AI_TIMEOUT_MS` | No                                  | Por defecto `8000`; staging usa `4000`.                                             |
| `AI`                    | Con `workers-ai`                    | Binding de Workers AI en `wrangler.toml` (no es una variable de texto).             |
| `DB`                    | Sí                                  | Binding de D1 en `wrangler.toml`.                                                   |
| `IP_HASH_SALT`          | Sí                                  | Salt aleatorio de al menos 32 caracteres para hashear IP con SHA-256.               |
| `RATE_LIMIT_PER_MINUTE` | No                                  | Por defecto `20` por IP y minuto; al superarlo se responde `429` con `Retry-After`. |
| `IP_DAILY_LIMIT`        | No                                  | Por defecto `30` por IP y día; al superarlo se pasa a modo respaldo local.          |
| `GLOBAL_DAILY_LIMIT`    | No                                  | Por defecto `250` por día; al superarlo se pasa a modo respaldo local.              |
| `ALLOWED_ORIGIN`        | No (local: `http://localhost:5173`) | Orígenes permitidos para CORS, separados por coma.                                  |
| `TURNSTILE_ENABLED`     | No (`false`)                        | Activa la verificación Turnstile en `POST /api/chat`.                               |
| `TURNSTILE_SECRET_KEY`  | Con Turnstile activo                | Secreto de Cloudflare Turnstile.                                                    |
| `ADMIN_EMAIL`           | No                                  | Correo de la única cuenta admin; debe configurarse junto con las dos siguientes.    |
| `ADMIN_PASSWORD_HASH`   | No                                  | Hash PBKDF2-SHA256 generado con `admin:hash-password`.                              |
| `JWT_SECRET`            | No                                  | Secreto de al menos 32 caracteres para firmar JWT de admin.                         |

### Web (`apps/web`)

| Variable               | Descripción                                                                     |
| ---------------------- | ------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`    | URL base del Worker, sin barra final. Por defecto `http://localhost:8787`.      |
| `VITE_ENABLE_MOCK_API` | `true` activa respuestas simuladas y el simulador de estados (solo desarrollo). |

`VITE_*` se incrusta en el bundle en tiempo de build: no pongas secretos en variables del frontend.

## Scripts y calidad

Desde la raíz:

| Script                                    | Qué hace                                                             |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `npm run lint`                            | ESLint sobre todo el repositorio.                                    |
| `npm run format` / `npm run format:check` | Prettier (formatea / verifica).                                      |
| `npm run typecheck`                       | TypeScript en todos los workspaces.                                  |
| `npm test`                                | Pruebas de la API con cobertura (Vitest + runtime Workers/D1 local). |
| `npm run check:boundaries`                | `dependency-cruiser` sobre las capas hexagonales.                    |
| `npm run build`                           | Build de producción de `apps/web`.                                   |
| `npm run openapi:generate`                | Exporta OpenAPI y regenera `apps/web/src/types/generated-api.ts`.    |
| `npm run kb:import-md -- --dry-run`       | Valida `contenido/portafolio.md` sin escribir.                       |

Desde `apps/api`:

| Script                                      | Qué hace                                                      |
| ------------------------------------------- | ------------------------------------------------------------- |
| `npm run dev`                               | `wrangler dev` en `http://localhost:8787`.                    |
| `npm run deploy` / `npm run deploy:dry-run` | Despliegue del Worker / validación previa.                    |
| `npm run db:migrate:local`                  | Aplica migraciones a D1 local.                                |
| `npm run kb:import` / `kb:export`           | Importa o exporta el bundle JSON completo.                    |
| `npm run kb:import-md`                      | Importa fichas desde Markdown.                                |
| `npm run admin:hash-password`               | Genera `ADMIN_PASSWORD_HASH` leyendo la contraseña por stdin. |
| `npm run eval` / `npm run eval:local`       | Evaluaciones de routing y del matcher local.                  |
| `npm run openapi:export`                    | Regenera `docs/openapi.json`.                                 |

Desde `apps/web`:

| Script                              | Qué hace                                                                            |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`                       | Servidor Vite en `http://localhost:5173`.                                           |
| `npm run build` / `npm run preview` | Build estático / vista previa local.                                                |
| `npm run test:e2e`                  | Playwright contra `vite preview` en el puerto 4173; requiere `npm run build` antes. |

CI ejecuta lint, `format:check`, typecheck, verificación de que OpenAPI y tipos generados no tengan deriva, fronteras, migraciones locales, pruebas, build, E2E, `deploy:dry-run` y `npm audit --omit=dev --audit-level=high`. Además corre Dependency Review, Gitleaks y CodeQL en los eventos configurados en `.github/workflows/`.

## Despliegue y CI/CD

- **Staging:** cada push a `main` que pasa CI despliega `portfolio-chat-api-staging` y `portfolio-chat-web-staging` (Pages). En staging el Worker usa Workers AI (`@cf/zai-org/glm-4.7-flash`) y no consume Gemini.
- **Producción:** un tag `v*.*.*` que pasa CI despliega `portfolio-chat-api` y `portfolio-chat-web`. El proveedor por defecto en `wrangler.toml` es `gemini`.
- **Orden:** migraciones D1 → Worker → Pages → smoke tests `GET /api/ready` y `GET /` del sitio web.
- **Configuración:** los entornos de GitHub, secretos, variables, reglas de protección y recursos de Cloudflare necesarios están documentados en [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md). La evaluación semanal de routing (`routing-eval.yml`) solo se ejecuta si existen `GEMINI_API_KEY` y `GEMINI_MODEL` en su environment; si faltan, se omite con un aviso.
- **Rollback:** el Worker se revierte con `npx wrangler rollback --env production --config apps/api/wrangler.toml`; Pages desde su despliegue anterior en Cloudflare. El esquema D1 no se revierte automáticamente: usa migraciones correctivas hacia adelante y respaldos de contenido. Ver [docs/d1-backup.md](docs/d1-backup.md).

## Seguridad y privacidad

- **Qué se envía al proveedor de IA:** solo preguntas que no resuelve una coincidencia local clara; el proveedor recibe la pregunta normalizada, el idioma y hasta 12 candidatas con `id`, pregunta y alias. Nunca recibe las respuestas almacenadas ni el perfil. Con `ROUTER_PROVIDER=none` o una coincidencia local confiable no sale nada hacia un proveedor externo.
- **Registro de preguntas:** los errores de routing se registran con `requestId`, proveedor, nombre y estado del error; nunca con el texto de la pregunta ni secretos. Las preguntas sin respuesta se sanean (se eliminan correos, teléfonos y query strings de URLs) antes de guardarse en D1 para revisión.
- **Límites y cabeceras:** límites por minuto, por IP y globales; cuerpos máximos de 8 KB; cabeceras de seguridad (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY` y CSP por ruta). La API no está pensada para incrustarse en un iframe.
- **Turnstile:** desactivado por defecto; al activarlo, `POST /api/chat` valida `X-Turnstile-Token` contra Siteverify.
- **Privacidad:** el aviso visible bajo el input recuerda no enviar datos privados o confidenciales. No hay analítica ni cookies en el frontend. La retención y el tratamiento de datos están descritos en [PRIVACY.md](PRIVACY.md); el modelo de Workers AI usado en staging declara retención cero.
- **Incidentes:** no reportes vulnerabilidades en issues públicos; usa el reporte privado de vulnerabilidades de GitHub. Ver [SECURITY.md](SECURITY.md). Si una credencial se filtra, revócala en el proveedor y reemplácela.

## Documentación y contribución

- [docs/adr/](docs/adr/): decisiones de arquitectura (pipeline hexagonal, OpenAPI, D1 como fuente de verdad, Gemini/Workers AI, autenticación de admin).
- [docs/kb-import-md.md](docs/kb-import-md.md): importación desde Markdown, respaldos y publicación en staging/producción.
- [docs/d1-backup.md](docs/d1-backup.md): exportación/importación de contenido y respaldos D1.
- [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md): entornos de GitHub, secretos, recursos Cloudflare y rollback.
- [apps/web/FRONTEND_SPEC.md](apps/web/FRONTEND_SPEC.md) y [docs/FRONTEND_CONTRACT.md](docs/FRONTEND_CONTRACT.md): contrato y expectativas del frontend.
- [docs/openapi.json](docs/openapi.json) y `docs/requests.http`: contrato y ejemplos de peticiones.
- [docs/engineering-checklist.md](docs/engineering-checklist.md): lista de verificación de arquitectura, datos y seguridad.

Para contribuir, abre un issue antes de un cambio grande y envía un pull request contra `main` con Conventional Commits. Consulta [CONTRIBUTING.md](CONTRIBUTING.md). El proyecto se distribuye bajo licencia [MIT](LICENSE).
