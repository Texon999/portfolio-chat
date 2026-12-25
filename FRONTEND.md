# FRONTEND.md — Inspección y handoff de `apps/web`

> Documento de inspección del frontend actual de **portfolio-chat**. No se modificó código de la aplicación, no se hizo merge y no se desplegó nada. La fuente de verdad del contrato es `docs/openapi.json` / `apps/api/src/adapters/in/http/openapi.ts` y el código revisado está en `apps/web`.
>
> Fecha de inspección: 2026-12-21.

## 1. Stack, versiones, estructura y scripts

### 1.1 Stack y versiones

| Área               | Dependencia / herramienta                   | Declarado en `package.json`        | Resuelto en `package-lock.json` |
| ------------------ | ------------------------------------------- | ---------------------------------- | ------------------------------- |
| Runtime            | Node.js (`.nvmrc`, README)                  | `22`                               | —                               |
| Gestor de paquetes | npm workspaces (raíz)                       | lockfile v3                        | —                               |
| UI                 | `react`                                     | `^18.3.1`                          | `18.3.1`                        |
| UI                 | `react-dom`                                 | `^18.3.1`                          | `18.3.1`                        |
| UI                 | `@types/react` / `@types/react-dom`         | `^18.3.12` / `^18.3.1`             | `18.3.33` / `18.3.7`            |
| Build              | `vite`                                      | `^8.4.4`                           | `8.4.4`                         |
| Build              | `@vitejs/plugin-react`                      | `^6.3.1`                           | `6.3.1`                         |
| Lenguaje           | `typescript`                                | `^5.7.2`                           | `5.9.3`                         |
| Estilos            | `tailwindcss`                               | `^3.4.16`                          | `3.4.19`                        |
| Estilos            | `postcss` / `autoprefixer`                  | `^8.4.49` / `^10.4.20`             | `8.5.35` / `10.7.1`             |
| E2E                | `@playwright/test`                          | `^1.49.1`                          | `1.66.1`                        |
| Contrato           | OpenAPI 3.1 + `openapi-typescript` (raíz)   | `^7.13.0`                          | `7.13.0`                        |
| Calidad (raíz)     | `eslint` / `typescript-eslint` / `prettier` | `^10.17.0` / `^8.76.0` / `^3.10.3` | `10.17.0` / `8.76.0` / `3.10.3` |

Notas de stack:

- El frontend es una SPA React con Vite; no hay SSR, router, librería de estado global, librería i18n ni framework CSS más allá de Tailwind.
- `apps/web` es un workspace npm dentro de la raíz. `vite` y `@vitejs/plugin-react` quedan anidados en `apps/web/node_modules` en el lockfile.
- `apps/web/.env.example` solo contiene una variable pública: `VITE_API_BASE_URL=http://localhost:8787`. Vite incrusta las variables `VITE_*` en tiempo de build.
- `apps/web/FRONTEND_SPEC.md` es la especificación funcional histórica; `docs/FRONTEND_CONTRACT.md` resume el contrato público y la configuración de despliegue.

### 1.2 Estructura de carpetas

```text
apps/web/
├── .env.example              # Única variable pública: VITE_API_BASE_URL
├── FRONTEND_SPEC.md          # Especificación funcional del frontend
├── index.html                # HTML raíz; lang="es" estático, #root
├── package.json              # Dependencias y scripts de apps/web
├── playwright.config.ts      # E2E contra vite preview en 127.0.0.1:4173
├── postcss.config.js         # tailwindcss + autoprefixer
├── tailwind.config.ts        # content: index.html + src/**/*.{ts,tsx}
├── tsconfig.json             # ES2022, react-jsx, strict, noEmit
├── vite.config.ts            # Solo plugin react()
├── e2e/
│   └── portfolio-chat.spec.ts    # Un test E2E con API simulada por page.route
└── src/
    ├── main.tsx              # createRoot + StrictMode + index.css
    ├── index.css             # Solo @tailwind base/components/utilities
    ├── App.tsx               # Composición de pantalla y estado del modal
    ├── vite-env.d.ts         # Tipos de Vite
    ├── components/
    │   ├── PortfolioHeader.tsx     # Cabecera, enlaces, idioma, modal
    │   ├── SuggestedChips.tsx      # Chips de preguntas sugeridas
    │   ├── ChatPanel.tsx           # Hilo, estados, fuentes, feedback, formulario
    │   └── HowItWorksModal.tsx     # Modal "Cómo funciona"
    ├── hooks/
    │   └── usePortfolioChat.ts     # Estado y acciones del chat
    ├── services/
    │   └── chatApi.ts              # Única puerta de red; ApiError; base URL
    └── types/
        ├── api.ts                  # Alias de tipos + ChatMessage
        └── generated-api.ts        # Generado por openapi-typescript (no editar a mano)
```

No existen assets propios, fuentes, iconos, hojas CSS por componente ni tests unitarios del frontend. `dist/`, `node_modules/`, `test-results/` y artefactos de Playwright son generados y no forman parte del handoff.

### 1.3 Scripts

Desde la raíz del repositorio:

| Script                    | Comando                                   | Qué hace                                                                                       |
| ------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `lint`                    | `npm run lint`                            | ESLint sobre todo el repo (ignora `dist`, `node_modules`, `coverage`).                         |
| `format` / `format:check` | `npm run format` / `npm run format:check` | Prettier sobre todo el repo; ignora `generated-api.ts` y `docs/openapi.json`.                  |
| `typecheck`               | `npm run typecheck`                       | `tsc --noEmit` en cada workspace; en web incluye `src` y `e2e`.                                |
| `test`                    | `npm test`                                | Solo ejecuta los tests de la API (`@portfolio-chat/api`); no hay tests unitarios del frontend. |
| `check:boundaries`        | `npm run check:boundaries`                | dependency-cruiser sobre las capas de la API; no aplica a `apps/web`.                          |
| `build`                   | `npm run build`                           | `vite build` del workspace web; salida en `apps/web/dist`.                                     |
| `openapi:generate`        | `npm run openapi:generate`                | Exporta OpenAPI desde la API y regenera `apps/web/src/types/generated-api.ts`.                 |

Dentro de `apps/web` (o con `--workspace @portfolio-chat/web`):

| Script      | Comando                                             | Qué hace                                                                   |
| ----------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| `dev`       | `npm run dev --workspace @portfolio-chat/web`       | Vite dev server (por defecto `http://localhost:5173`).                     |
| `build`     | `npm run build --workspace @portfolio-chat/web`     | Build de producción en `apps/web/dist`.                                    |
| `preview`   | `npm run preview --workspace @portfolio-chat/web`   | Sirve `dist`; Playwright lo usa en `127.0.0.1:4173`.                       |
| `typecheck` | `npm run typecheck --workspace @portfolio-chat/web` | TypeScript en modo `noEmit`.                                               |
| `test:e2e`  | `npm run test:e2e --workspace @portfolio-chat/web`  | Playwright; requiere un build previo porque `webServer` ejecuta `preview`. |

Para desarrollo local completo hacen falta dos procesos: la API (`npm run dev` en `apps/api`, por defecto en `:8787`) y el frontend (`npm run dev --workspace @portfolio-chat/web`). Si no se indica `VITE_API_BASE_URL`, `chatApi.ts` cae en `http://localhost:8787`.

## 2. Componentes, responsabilidades y estado

### 2.1 Mapa de componentes

```text
main.tsx
└── App.tsx                         [estado local: howItWorksOpen]
    ├── PortfolioHeader             [props: profile, language, callbacks]
    ├── SuggestedChips              [props: chips, language, disabled, onSelect]
    ├── ChatPanel                   [props: mensajes, flags, callbacks; estado local: draft]
    └── HowItWorksModal             [props: open, language, repositoryUrl, onClose]
```

### 2.2 Componentes

| Archivo                              | Responsabilidad                                                                                                                                                                                                                                              | Estado / efectos                                                                                                                                     | Observaciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`                       | Monta `<App />` en `#root` con `StrictMode` e importa `index.css`.                                                                                                                                                                                           | Ninguno.                                                                                                                                             | En desarrollo `StrictMode` ejecuta dos veces los efectos; la carga inicial de perfil/chips puede dispararse dos veces (el flag `active` solo evita aplicar la primera respuesta).                                                                                                                                                                                                                                                                                            |
| `src/App.tsx`                        | Composición de la página: cabecera, chips, panel de chat y modal. Inicializa el hook con `"es"`.                                                                                                                                                             | `howItWorksOpen` (`boolean`) local.                                                                                                                  | Sin router; todo vive en `/`. Pasa `onClose` inline al modal.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/components/PortfolioHeader.tsx` | Cabecera con nombre, rol, modalidad de trabajo, badge de disponibilidad, enlaces externos GitHub/LinkedIn/CV, botón "Cómo funciona" y toggle `ES │ EN`.                                                                                                      | Sin estado; todo por props.                                                                                                                          | No es `sticky`/`fixed` aunque la especificación habla de "cabecera fija". No muestra `profile.location`, `updatedAt` ni el enlace `repository` (este último solo va al modal). Si `profile` es `null`, muestra textos hardcodeados `"Portafolio Interactivo"` y `"Desarrollador Full Stack"`. El toggle no tiene `aria-pressed`; el `aria-label="Idioma"` queda siempre en español.                                                                                          |
| `src/components/SuggestedChips.tsx`  | Renderiza botones de preguntas frecuentes con `chip.label[language]`; si no hay chips devuelve `null`.                                                                                                                                                       | Sin estado.                                                                                                                                          | `disabled` llega desde `isSending`, no desde el cooldown. El contenedor es un `div` con `aria-label` pero sin rol (`group`/`list`) que lo asocie.                                                                                                                                                                                                                                                                                                                            |
| `src/components/ChatPanel.tsx`       | Hilo de mensajes, etiqueta de estado, nota, aviso de baja confianza, fuentes enlazables o texto, aviso de pregunta registrada, botones Útil/No útil, indicador de envío, error global, formulario con `maxLength={500}`, botón Enviar y aviso de privacidad. | `draft` local (`useState`).                                                                                                                          | El formulario limpia el borrador al enviar y no lo restaura si falla. `handleSubmit` ignora el envío si está vacío o `isSending`; no consulta `cooldownSeconds` directamente (el input y el botón sí están deshabilitados). El input no tiene `<label>` ni `aria-label`: depende del placeholder. Muestra Útil/No útil para cualquier mensaje assistant con `requestId`, incluidos `filtered`, `no_answer`, `expired` y `chip_direct`. No hay auto-scroll al último mensaje. |
| `src/components/HowItWorksModal.tsx` | Modal accesible básico con explicación del pipeline, enlace a Swagger UI (`${baseUrl}/docs`) y enlace opcional al repositorio.                                                                                                                               | Efecto `keydown` que cierra con `Escape` cuando está abierto.                                                                                        | Sin focus trap, sin foco inicial, sin restauración de foco, sin cierre por clic en backdrop y sin bloqueo de scroll de fondo. El botón de cierre tiene `aria-label="Cerrar"` incluso en inglés. El texto dice que hay "una sola llamada" al LLM; con el salto local actual puede haber 0 llamadas.                                                                                                                                                                           |
| `src/hooks/usePortfolioChat.ts`      | Estado y lógica del chat: carga inicial, idioma, envío por chip/texto, feedback, errores, cooldown y mensajes.                                                                                                                                               | `language`, `profile`, `chips`, `messages`, `isSending`, `error`, `cooldownSeconds`. `useEffect` de carga inicial y `useEffect` de cuenta regresiva. | No persiste nada (ni idioma ni conversación). No expone flags de carga/error separados para perfil y chips. `reportError` captura el `language` del render en que se inició la petición.                                                                                                                                                                                                                                                                                     |
| `src/services/chatApi.ts`            | Única capa de red: construye `API_BASE_URL`, hace `fetch`, lanza `ApiError` en respuestas no OK y expone métodos de salud, perfil, chips, chat, chip, feedback, OpenAPI y docs.                                                                              | Sin estado.                                                                                                                                          | `getHealth`, `getReadiness`, `getOpenApi` y `getDocumentation` no se usan en la UI. `requestJson` no lee el cuerpo de error; siempre envía `Content-Type: application/json`, también en GET. No hay timeout/AbortController.                                                                                                                                                                                                                                                 |
| `src/types/api.ts`                   | Reexporta alias de `generated-api.ts` (`Language`, `KnowledgeLevel`, `ChatStatus`, `ProfileResponse`, `ChatSource`, `ChatResponse`, `SuggestedChip`) y define `ChatMessage` con `id`, `role`, `text` y campos opcionales de respuesta.                       | —                                                                                                                                                    | `generated-api.ts` se genera con `npm run openapi:generate` y está ignorado por Prettier; no debe editarse a mano. `FRONTEND_SPEC.md` dice que `api.ts` está sincronizado con los schemas de la API; en la práctica el puente es el OpenAPI generado.                                                                                                                                                                                                                        |
| `e2e/portfolio-chat.spec.ts`         | Test Playwright que simula `/api/profile`, `/api/chips`, `/api/chat/chip` (`chip_direct`) y `/api/chat` (`degraded`) con `page.route`; comprueba cabecera, aviso de privacidad, chip y modo respaldo.                                                        | —                                                                                                                                                    | No cubre `answered`, `no_answer`, `filtered`, `expired`, `lowConfidence`, 429, errores de red, feedback, modal, cambio de idioma ni accesibilidad.                                                                                                                                                                                                                                                                                                                           |

### 2.3 Manejo del estado

Todo el estado de la aplicación vive en `App` (solo el modal) y en `usePortfolioChat` (el resto). No hay Context, Redux/Zustand, caché de consultas ni persistencia.

| Estado                   | Tipo / valor inicial               | Quién lo produce / modifica                                                                                                           | Efecto en la UI                                                                                                                                                                    |
| ------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language`               | `"es"`                             | `setLanguage` desde el toggle de cabecera.                                                                                            | Cambia textos de UI, etiquetas de disponibilidad, etiquetas de chips y el `language` enviado en las siguientes peticiones. No traduce ni vuelve a pedir los mensajes ya mostrados. |
| `profile`                | `ProfileResponse \| null` (`null`) | `chatApi.getProfile()` en el efecto de montaje. Si falla, se queda en `null` y el error se ignora.                                    | Cabecera con datos o con fallbacks hardcodeados; `repositoryUrl` para el modal.                                                                                                    |
| `chips`                  | `SuggestedChip[]` (`[]`)           | `chatApi.getChips()` en el mismo efecto. Si falla, se queda vacío y el error se ignora.                                               | `SuggestedChips` devuelve `null` hasta que hay chips.                                                                                                                              |
| `messages`               | `ChatMessage[]` (`[]`)             | `askChip` y `sendMessage` agregan un mensaje `user` optimista antes de esperar la respuesta; si llega respuesta, agregan `assistant`. | Hilo de conversación y estado vacío con mensaje de bienvenida. Si hay error, el mensaje del usuario queda en el hilo sin respuesta del asistente.                                  |
| `isSending`              | `boolean` (`false`)                | Se activa al iniciar `askChip`/`sendMessage`; se desactiva en `finally`.                                                              | Deshabilita chips, input y botón; `aria-busy="true"`; muestra "Consultando base de conocimiento...".                                                                               |
| `error`                  | `string \| null` (`null`)          | `reportError` en fallos de chat/chip; `sendFeedback` en fallo de feedback. Se limpia al iniciar un nuevo envío.                       | Mensaje `role="alert"` debajo del hilo. No se limpia automáticamente al terminar el cooldown ni al cambiar de idioma.                                                              |
| `cooldownSeconds`        | `number` (`0`)                     | `reportError` si `ApiError.status === 429`: usa `Retry-After` o 60 s. Un efecto descuenta 1 s por segundo.                            | Deshabilita input y botón Enviar (no chips). No hay contador visible; solo el texto del error.                                                                                     |
| `howItWorksOpen`         | `boolean` (`false`)                | Botón "Cómo funciona" / `onClose` del modal.                                                                                          | Monta/desmonta el modal.                                                                                                                                                           |
| `draft` (en `ChatPanel`) | `string` (`""`)                    | Input controlado; se limpia en `handleSubmit`.                                                                                        | Valor del campo de texto. `maxLength={500}`.                                                                                                                                       |

Flujo de una pregunta libre: `ChatPanel.handleSubmit` → `usePortfolioChat.sendMessage` (trim, guardas, mensaje user optimista, `isSending=true`) → `chatApi.sendMessage(message, language)` → `POST /api/chat` → respuesta `ChatResponse` → mensaje assistant con `status`, `sources`, `note`, `requestId`, `lowConfidence` → `finally` con `isSending=false`. En error no se agrega mensaje assistant; se llama a `reportError` y se conserva el mensaje del usuario.

Flujo de chip: `SuggestedChips.onSelect` → `askChip` (mensaje user con `chip.label[language]`, `isSending=true`) → `chatApi.askChip(entryId, language)` → `POST /api/chat/chip` → mensaje assistant → `finally`.

Feedback: botón Útil/No útil → `sendFeedback(requestId, helpful)` → `POST /api/chat/feedback`. No hay estado local de "enviado", no se deshabilitan los botones y no se muestra confirmación de éxito; si falla, aparece el error global.

## 3. Contrato con la API

### 3.1 Configuración y convenciones

- **Base URL:** `import.meta.env.VITE_API_BASE_URL`, con fallback `http://localhost:8787`. Se elimina una `/` final. En despliegue se inyecta al construir (`VITE_API_BASE_URL` en Pages/CD).
- **Cabeceras de petición:** `Content-Type: application/json` en todas las llamadas de `requestJson` (incluidos GET). No se envía `Authorization` en endpoints públicos. No se envía `X-Turnstile-Token` aunque el contrato lo admite opcionalmente.
- **Cabeceras de respuesta:** `X-Request-ID` en todas las respuestas; los endpoints de chat también devuelven `requestId` en el JSON. `Content-Type: application/json` (excepto `/docs`, que es HTML).
- **CORS:** la API usa una allowlist (`ALLOWED_ORIGIN`); en local `http://localhost:5173`, en staging/producción las URLs de Pages configuradas. El frontend hace llamadas cross-origin a `API_BASE_URL`.
- **Autenticación:** no hay login en el frontend público. Los endpoints `/api/auth/*` y `/api/admin/*` existen en la API/OpenAPI pero quedan fuera del alcance de `apps/web`.
- **Errores:** el backend devuelve `ErrorResponse`:

```ts
interface ErrorResponse {
  error: {
    code:
      | "INVALID_REQUEST" // 400
      | "UNAUTHORIZED" // 401 (admin)
      | "FORBIDDEN" // 403 (Turnstile)
      | "NOT_FOUND" // 404
      | "RATE_LIMITED" // 429
      | "INTERNAL" // 500
      | "NOT_READY"; // 503 (admin/feedback no disponible)
    message: string;
    details?: string[];
  };
  requestId: string; // UUID
}
```

- El frontend **no parsea** ese cuerpo de error: `requestJson` solo conserva el status HTTP y `Retry-After`; `ApiError.message` es `API error (<status>) on <path>`, no el mensaje del backend.

### 3.2 Endpoints usados por el frontend

| Endpoint             | Método | Petición                                                                                                                                          | Respuesta OK                                                                                                   | Errores posibles                                                                                                                                                                                                                                                                           | Uso actual en `apps/web`                                            |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `/api/profile`       | GET    | Sin cuerpo.                                                                                                                                       | `200 ProfileResponse`.                                                                                         | `500 INTERNAL` posible por error de D1; el docs OpenAPI solo documenta 200.                                                                                                                                                                                                                | `chatApi.getProfile()` al montar.                                   |
| `/api/chips`         | GET    | Sin cuerpo.                                                                                                                                       | `200 { chips: SuggestedChip[] }`.                                                                              | `500 INTERNAL` posible; docs solo documenta 200.                                                                                                                                                                                                                                           | `chatApi.getChips()` al montar.                                     |
| `/api/chat/chip`     | POST   | `ChipRequest`: `{ entryId: string; language?: "es" \| "en" }`. `entryId` 1–100 chars.                                                             | `200 ChatResponse`; en la práctica `chip_direct` o `expired`.                                                  | `400 INVALID_REQUEST`; `404 NOT_FOUND` (entryId inexistente); `500 INTERNAL`.                                                                                                                                                                                                              | `chatApi.askChip(entryId, language)`.                               |
| `/api/chat`          | POST   | `ChatRequest`: `{ message: string; language?: "es" \| "en" }`. `message` trim 1–500 chars. Opcional `X-Turnstile-Token` si Turnstile está activo. | `200 ChatResponse` (`answered`, `filtered`, `no_answer`, `degraded`, `expired`; `chip_direct` no aplica aquí). | `400 INVALID_REQUEST`; `403 FORBIDDEN` si Turnstile está activo y falta/falla token; `413 INVALID_REQUEST` si `Content-Length > 8192`; `429 RATE_LIMITED` con `Retry-After` si se supera el límite por ráfaga; `500 INTERNAL`. El límite diario global/IP devuelve `200 degraded`, no 429. | `chatApi.sendMessage(message, language)`.                           |
| `/api/chat/feedback` | POST   | `{ requestId: UUID; helpful: boolean; comment?: string (máx. 280) }`.                                                                             | `200 { ok: true, requestId: UUID }`.                                                                           | `400 INVALID_REQUEST`; `404 NOT_FOUND` (conversación desconocida); `503 NOT_READY` (feedback no disponible).                                                                                                                                                                               | `chatApi.sendFeedback(requestId, helpful)`; sin `comment` en la UI. |

Métodos de `chatApi` disponibles pero no usados por la UI: `getHealth()` (`GET /api/health`), `getReadiness()` (`GET /api/ready`), `getOpenApi()` (`GET /openapi.json`), `getDocumentation()` (`GET /docs`, devuelve HTML). El modal enlaza a `/docs` directamente con `chatApi.getBaseUrl()`.

### 3.3 Tipos compartidos

```ts
type Language = "es" | "en";
type KnowledgeLevel = "dominio" | "aprendiendo" | "no_lo_he_trabajado";
type ChatStatus =
  | "answered"
  | "chip_direct"
  | "filtered"
  | "no_answer"
  | "degraded"
  | "expired";

interface ProfileResponse {
  fullName: string;
  role: string;
  location: string;
  workMode: string;
  availability: {
    labelEs: string;
    labelEn: string;
    expired: boolean;
    validUntil: string; // YYYY-MM-DD
  };
  links: {
    github?: string;
    linkedin?: string;
    cv?: string;
    repository?: string;
  };
  updatedAt: string;
}

interface SuggestedChip {
  entryId: string;
  label: { es: string; en: string };
}

interface ChatSource {
  id: string;
  level: KnowledgeLevel;
  updatedAt: string;
  referenceUrl?: string;
}

interface ChatResponse {
  requestId: string; // UUID
  status: ChatStatus;
  language: Language;
  answer: string; // texto almacenado; nunca redactado por el LLM
  usedEntryIds: string[];
  sources: ChatSource[];
  usedLlm: boolean;
  lowConfidence?: boolean;
  note?: string;
}
```

`ChatMessage` (local, `src/types/api.ts`) añade `id`, `role: "user" | "assistant"`, `text` y copia opcional de `status`, `sources`, `note`, `requestId` y `lowConfidence`.

### 3.4 Significado de los campos de respuesta

- `answer`: texto visible de una entrada publicada (o mensaje fijo del sistema). El backend no devuelve texto generado por el LLM; el frontend no debe inventar respuestas si falla la API.
- `sources`: fichas citadas con `id`, `level`, `updatedAt` y `referenceUrl?`. La UI pinta cada fuente como chip; si hay `referenceUrl`, es un enlace externo.
- `usedLlm`: indica si el routing usó el proveedor; la UI no lo muestra, pero forma parte del contrato (útil para depuración/analítica).
- `note`: nota opcional (por ejemplo, traducción no revisada, modo respaldo o aviso de fallback). Se muestra en ámbar debajo de la respuesta.
- `lowConfidence`: cuando es `true` (confianza media del routing), la UI añade "Confianza media; se envió a revisión" / "Lower confidence; queued for review".
- `requestId`: identificador de la conversación/respuesta; se usa para el feedback. Se muestra indirectamente? No; solo se usa en los botones Útil/No útil.
- `usedEntryIds`: IDs citados; la UI no los pinta directamente, pero `sources` suele corresponderse.

### 3.5 Matriz de estados de UI

| Estado                                   | Disparador / condición                                                                                 | Qué muestra el frontend                                                                                                                                                                         | Acciones disponibles                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Carga inicial de perfil/chips**        | Montaje de `App`; `profile=null`, `chips=[]` hasta resolver.                                           | Cabecera con fallbacks hardcodeados; chips ocultos; hilo vacío con mensaje de bienvenida. No hay skeleton ni indicador de carga inicial.                                                        | El chat se puede usar aunque perfil/chips sigan cargando.             |
| **Perfil o chips fallan**                | `Promise.allSettled` deja la promesa rechazada; no se registra error.                                  | Perfil: fallback hardcodeado; chips: sección vacía. El chat sigue disponible.                                                                                                                   | Sin botón de reintento.                                               |
| **`idle`**                               | `messages.length === 0` y `!isSending`.                                                                | Mensaje de bienvenida breve + chips (si cargaron) + input + aviso de privacidad.                                                                                                                | Escribir/enviar o pulsar chip.                                        |
| **Enviando / `loading`**                 | `isSending === true` (chip o texto).                                                                   | Mensaje user optimista; texto "Consultando base de conocimiento..."; `aria-busy="true"` en el contenedor del hilo.                                                                              | Chips, input y Enviar deshabilitados.                                 |
| **`answered`**                           | Respuesta `status: "answered"` (routing LLM o salto local).                                            | Texto de respuesta; etiqueta **"Respaldado en base"** / "Grounded in knowledge base"; fuentes; `note` si existe; aviso de baja confianza si aplica; Útil/No útil.                               | Feedback; seguir preguntando.                                         |
| **`chip_direct`**                        | Respuesta `status: "chip_direct"` de `/api/chat/chip`.                                                 | Texto; etiqueta **"Respuesta directa (JSON)"**; fuentes; `note` si existe; Útil/No útil.                                                                                                        | Feedback; seguir preguntando.                                         |
| **`degraded`**                           | El proveedor falla/agota cuota o se alcanza el límite diario; el backend responde desde la base local. | Texto; etiqueta **"Modo respaldo"**; `note` de respaldo; fuentes si las hay; Útil/No útil.                                                                                                      | Feedback; seguir preguntando.                                         |
| **`expired`**                            | Ficha vencida según `validUntil` (en chip o fallback).                                                 | Texto de vencimiento; etiqueta **"Dato por actualizar"**; fuentes; Útil/No útil.                                                                                                                | Feedback; seguir preguntando.                                         |
| **`no_answer`**                          | `status: "no_answer"` (pregunta no documentada/baja confianza/no hay fallback local).                  | Texto "no documentado"; etiqueta **"Aún no documentado"**; línea adicional "Tu pregunta quedó registrada para revisión."; sin fuentes; Útil/No útil.                                            | Feedback; seguir preguntando.                                         |
| **`filtered`**                           | Respuesta `status: "filtered"` (filtros de dominio, smalltalk, off-topic o abuso).                     | Texto fijo del backend; etiqueta **"Mensaje del sistema"** / "System notice"; sin fuentes; Útil/No útil (aunque no aporte).                                                                     | Seguir preguntando.                                                   |
| **`lowConfidence`**                      | `lowConfidence: true` en una respuesta `answered` (confianza media).                                   | Aviso ámbar "Confianza media; se envió a revisión" además de la etiqueta de estado.                                                                                                             | Igual que la respuesta.                                               |
| **`note`**                               | Campo `note` presente (traducción no revisada, fallback, etc.).                                        | Nota ámbar bajo el texto.                                                                                                                                                                       | —                                                                     |
| **Error de red / 5xx / 400 / 403 / 404** | `fetch` rechaza o `requestJson` lanza `ApiError` con status distinto de 429.                           | Error global `role="alert"`: "Error de conexión. Intenta de nuevo." / "Connection error. Please try again." El mensaje user queda en el hilo; no se añade assistant.                            | Reenviar manualmente o pulsar chip; no hay botón Reintentar dedicado. |
| **429 / rate limit**                     | `ApiError.status === 429`.                                                                             | Error "Espera Ns antes de enviar otra pregunta." / "Please wait Ns before sending another question." `cooldownSeconds` inicia cuenta regresiva de 1 s. Input y Enviar deshabilitados; chips no. | Esperar; el error no se limpia automáticamente al llegar a 0.         |
| **Feedback OK / fallo**                  | Click en Útil/No útil.                                                                                 | No hay cambio visual al guardar. Si falla: "No se pudo guardar el feedback." / "Feedback could not be saved."                                                                                   | Se puede volver a pulsar; sin bloqueo de duplicados.                  |
| **Modal**                                | Click en "Cómo funciona".                                                                              | Dialog con explicación, enlace Swagger UI y repositorio (si `profile.links.repository`).                                                                                                        | Cerrar con botón o `Escape`; no cierra con backdrop.                  |

### 3.6 Riesgos y huecos detectados en el contrato

1. **`Retry-After` y CORS:** `usePortfolioChat` intenta leer `response.headers.get("Retry-After")` en un 429. La API configura Hono `cors` con `allowMethods` y `allowHeaders`, pero no declara `exposeHeaders`; en un navegador cross-origin `Retry-After` no es un header safelisted y puede devolver `null`, haciendo que el frontend use siempre 60 s. Requiere cambio en backend (fuera del alcance del frontend) si se quiere respetar el valor exacto.
2. **Turnstile:** el contrato admite `X-Turnstile-Token`, pero el frontend no tiene widget ni envía el header. Si `TURNSTILE_ENABLED=true`, `POST /api/chat` devolverá 403 y el frontend lo mostrará como error de conexión genérico.
3. **Errores del backend silenciados:** no se lee `ErrorResponse.message/details` ni se distingue 400/403/404/500/503. Un entryId inexistente en chip se muestra como error de conexión.
4. **Sin timeout ni cancelación:** `fetch` no tiene `AbortController`; si la API tarda indefinidamente, `isSending` queda activo y la UI bloqueada. Al desmontar no se abortan peticiones.
5. **Carga inicial silenciosa:** los fallos de `/api/profile` y `/api/chips` no se notifican ni ofrecen reintento; la cabecera usa textos hardcodeados que podrían parecer datos reales.
6. **`note`/`lowConfidence`:** la UI muestra ambos, pero `note` puede venir en inglés aunque el idioma sea español (depende del backend); no se traduce en el cliente.
7. **`requestId` de feedback:** se muestra Útil/No útil en cualquier mensaje assistant con `requestId`, pero el backend puede responder 404 si el evento no se registró o 503 si no hay almacenamiento de eventos; no hay estados dedicados.

## 4. Funciones que deben conservarse

Estas funciones son comportamiento observable o restricciones de producto; un rediseño puede cambiar la presentación, pero no debe romperlas.

| Función                                            | Comportamiento actual / contrato                                                                                                                                                                                                                                                                                                                        | Archivos clave                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **Idioma ES/EN**                                   | Toggle `ES │ EN` en cabecera; el idioma seleccionado se envía explícitamente como `language` en `/api/chat` y `/api/chat/chip`; etiquetas de UI, chips, disponibilidad y textos de estado cambian; los mensajes ya mostrados no se reescriben; si la respuesta trae `note` de traducción no revisada, se muestra debajo del texto.                      | `PortfolioHeader.tsx`, `usePortfolioChat.ts`, `chatApi.ts`, `ChatPanel.tsx` |
| **"Respaldado en base" y trazabilidad de estados** | Cada respuesta assistant muestra una etiqueta de estado explícita: `answered` → "Respaldado en base"; `chip_direct` → "Respuesta directa (JSON)"; `degraded` → "Modo respaldo"; `expired` → "Dato por actualizar"; `no_answer` → "Aún no documentado"; `filtered` → "Mensaje del sistema". No se debe ocultar el origen, la incertidumbre ni el estado. | `ChatPanel.tsx` (`STATUS_LABELS`)                                           |
| **Fuentes citadas**                                | Renderizar `sources[].id`, `level` y `updatedAt` (la UI actual muestra `id (level)`); si hay `referenceUrl`, enlace externo. Las respuestas `no_answer`/`filtered` no tienen fuentes.                                                                                                                                                                   | `ChatPanel.tsx`, `types/api.ts`                                             |
| **Útil / No útil**                                 | Botones por respuesta assistant con `requestId`; envían `{ requestId, helpful: true/false }` a `/api/chat/feedback`; en fallo se informa al usuario. Mantener la posibilidad de enviar feedback (y, si se amplía, `comment` máx. 280).                                                                                                                  | `ChatPanel.tsx`, `usePortfolioChat.ts`, `chatApi.ts`                        |
| **Aviso de privacidad**                            | Texto visible bajo el input: no enviar datos privados/confidenciales; las consultas se procesan en una capa gratuita de IA. No hay formularios de datos personales, cookies ni analítica en el frontend.                                                                                                                                                | `ChatPanel.tsx`                                                             |
| **Baja confianza / revisión**                      | Si `lowConfidence === true`, mostrar aviso de confianza media y revisión; no presentarlo como respuesta totalmente verificada.                                                                                                                                                                                                                          | `ChatPanel.tsx`                                                             |
| **Modo respaldo / degradado**                      | Mostrar `degraded` con su nota y fuentes; el frontend nunca debe inventar respuestas ni llamar a proveedores LLM directamente.                                                                                                                                                                                                                          | `ChatPanel.tsx`, `chatApi.ts`                                               |
| **No documentado (`no_answer`)**                   | Mostrar que no está documentado y que la pregunta quedó registrada para revisión; no rellenar con una ficha tangencial.                                                                                                                                                                                                                                 | `ChatPanel.tsx`                                                             |
| **Datos de perfil desde API**                      | Nombre, rol, modalidad, disponibilidad y enlaces vienen de `GET /api/profile`; no hardcodear disponibilidad. El frontend no debe presentar datos inventados si falla el perfil (los fallbacks actuales son un problema a corregir, no un contrato a preservar).                                                                                         | `PortfolioHeader.tsx`, `usePortfolioChat.ts`                                |
| **Chips sugeridos**                                | Al pulsar un chip se envía `entryId` (no texto libre) a `/api/chat/chip`, sin pasar por el proveedor LLM; la etiqueta visible es `label[language]`; se deshabilitan mientras hay una petición en curso.                                                                                                                                                 | `SuggestedChips.tsx`, `usePortfolioChat.ts`, `chatApi.ts`                   |
| **Accesibilidad base**                             | `aria-live="polite"` y `aria-busy` en el hilo; `role="alert"` para errores; modal con `role="dialog"`, `aria-modal="true"`, `aria-label`, cierre con `Escape` y botón con `aria-label`; botones con `type="button"` salvo el submit; foco visible y contraste; responsive sin scroll horizontal desde 360 px; `maxLength={500}`.                        | `ChatPanel.tsx`, `HowItWorksModal.tsx`, `PortfolioHeader.tsx`               |
| **Enlace a documentación y repositorio**           | El modal enlaza a `${VITE_API_BASE_URL}/docs` (Swagger UI) y, si existe `profile.links.repository`, al repositorio; los enlaces externos abren en pestaña nueva con `rel="noreferrer"`.                                                                                                                                                                 | `HowItWorksModal.tsx`, `PortfolioHeader.tsx`                                |
| **Restricciones de seguridad del frontend**        | Sin API keys, secretos ni lógica de backend en el bundle; toda la red pasa por `chatApi.ts`; usar `VITE_API_BASE_URL`; no editar `generated-api.ts` a mano; no añadir admin UI sin autorización.                                                                                                                                                        | `chatApi.ts`, `types/generated-api.ts`                                      |

Mejoras de accesibilidad recomendadas que no eliminan las funciones anteriores: asociar `<label>` al input, actualizar `document.documentElement.lang` al cambiar idioma, `aria-pressed` en el toggle, `role="group"` en chips, focus trap/restauración y `aria-label` traducido en el modal, contraste de textos `text-xs`/deshabilitados y anuncio más claro de cambios de estado.

## 5. Estilos actuales, problemas y límites de arquitectura

### 5.1 Estilos actuales

- **Enfoque:** Tailwind CSS 3 utility-first; `src/index.css` solo contiene `@tailwind base/components/utilities`. No hay CSS modules, SCSS, tokens CSS, fuentes personalizadas, iconos ni animaciones.
- **Layout:** `min-h-screen bg-slate-100`; cabecera blanca con borde inferior; `<main>` centrado `max-w-3xl px-4 py-6` con `space-y-4`; hilo con `min-h-64`, borde `slate-200`, fondo `slate-50`; burbujas de usuario `bg-slate-900 text-white` alineadas a la derecha y asistente blancas con borde; chips redondeados (`rounded-full`); modal con overlay `bg-black/40` y `shadow-lg`.
- **Paleta:** slate/white/black como base, ámbar (`amber-700`) para notas y baja confianza, rojo (`red-700`) para errores. Sin modo oscuro (`darkMode` no está configurado) y sin tema visual propio; la estética es funcional y genérica.
- **Tipografía:** fuentes del sistema; jerarquía por tamaño/peso (`text-xl`, `text-sm`, `text-xs`, `font-semibold`, `font-medium`). No hay escala tipográfica formal ni line-height custom.
- **Responsive:** mobile-first básico; la cabecera cambia a fila con `sm:flex-row sm:items-start sm:justify-between`; los chips hacen wrap; el formulario es `flex` con input `flex-1` y botón; el modal usa `max-w-md` y padding. No hay breakpoints específicos para tablet/escritorio ni pruebas visuales.
- **Movimiento:** sin transiciones/animaciones; estado de carga solo textual; sin skeletons.
- **Estados visuales:** etiquetas de estado en texto pequeño gris (`text-xs text-slate-500`), no badges diferenciados; fuentes como chips grises; foco del input `focus:outline-none focus:border-slate-900`; botones deshabilitados con `disabled:opacity-50`.

### 5.2 Problemas observados (sin modificar código)

| Prioridad | Problema                                         | Evidencia / impacto                                                                                                                                                                                                                                     |
| --------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta      | **Errores de API opacos**                        | `requestJson` ignora el cuerpo `ErrorResponse`; 400/403/404/500/503 se muestran como "Error de conexión". Un fallo de validación o un entryId inexistente parecen problemas de red.                                                                     |
| Alta      | **Sin timeout/cancelación**                      | `fetch` no usa `AbortController`; si la API no responde, `isSending` queda bloqueado y el usuario no puede enviar nada.                                                                                                                                 |
| Alta      | **Fallbacks hardcodeados en cabecera**           | Si `/api/profile` falla o tarda, aparecen "Portafolio Interactivo" y "Desarrollador Full Stack" como si fueran datos reales; contradice el principio de no inventar contenido y el estado `profile_loading_error` de `FRONTEND_SPEC.md`.                |
| Alta      | **Accesibilidad incompleta**                     | Input sin label; `html lang="es"` nunca cambia a `en`; toggle sin `aria-pressed`; modal sin focus trap/foco inicial/restauración, con `aria-label="Cerrar"` en inglés; contenedor de chips con `aria-label` sin rol; botones de feedback sin estado.    |
| Alta      | **`Retry-After` puede perderse por CORS**        | El código lee el header, pero la configuración CORS de la API no lo expone; el cooldown cae a 60 s. El frontend no puede arreglarlo solo.                                                                                                               |
| Alta      | **Turnstile no soportado en UI**                 | Si se activa `TURNSTILE_ENABLED`, no hay widget ni envío de `X-Turnstile-Token`; toda pregunta libre devuelve 403 y se muestra como error de conexión.                                                                                                  |
| Media     | **Chips activos durante cooldown 429**           | `SuggestedChips` solo recibe `isSending`; tras un 429 se pueden seguir pulsando chips. El error y el texto del cooldown no se limpian automáticamente al terminar la cuenta.                                                                            |
| Media     | **Carga inicial sin estados ni reintento**       | No hay flags de carga ni error para perfil/chips; si fallan, se ocultan silenciosamente. No hay botón de reintento para errores de red pese a `FRONTEND_SPEC.md`.                                                                                       |
| Media     | **Cabecera no cumple del todo la spec**          | No es fija/sticky; no muestra `location`; el enlace `Repositorio` no está en cabecera (solo en modal); `availability.expired` no tiene aviso visual propio (depende del label de fallback que manda la API).                                            |
| Media     | **Feedback poco fiable**                         | No hay estado enviado/deshabilitado ni confirmación; se puede pulsar varias veces; aparece en respuestas `filtered`/`no_answer`; no hay campo de comentario aunque el backend lo admite.                                                                |
| Media     | **Estilos genéricos y sin sistema visual**       | Paleta slate plana, sin identidad propia, sin dark mode, sin jerarquía visual para estados/fuentes; las etiquetas de estado compiten en tamaño pequeño con el texto. Es una oportunidad clara de rediseño, no un contrato.                              |
| Media     | **Cobertura E2E mínima**                         | Un único test mockea perfil, chips, `chip_direct` y `degraded`; no cubre `answered`, `no_answer`, `filtered`, `expired`, `lowConfidence`, 429, errores, feedback, modal, idioma ni accesibilidad. `npm test` no ejecuta tests web.                      |
| Baja      | **`Content-Type` en GET**                        | `requestJson` envía `Content-Type: application/json` también en GET, provocando preflight CORS innecesario; no rompe el contrato, pero añade latencia.                                                                                                  |
| Baja      | **Mensajes sin auto-scroll**                     | El hilo crece con la página; al enviar mensajes largos el último mensaje puede quedar fuera de vista.                                                                                                                                                   |
| Baja      | **Sin persistencia de idioma/hilo**              | Recargar pierde la conversación y vuelve a `"es"`. Puede ser decisión de producto, pero debe explicitarse en un rediseño.                                                                                                                               |
| Baja      | **Texto del modal desactualizado**               | Dice que siempre hay "una sola llamada" al LLM; con el matcher local actual puede haber 0 llamadas en coincidencias claras.                                                                                                                             |
| Baja      | **Tipos/contrato desalineados en documentación** | `FRONTEND_SPEC.md` afirma que `src/types/api.ts` está sincronizado con `schemas.ts`; realmente se genera desde OpenAPI (`generated-api.ts`). `docs/openapi.json` no documenta 429/403/503 de los endpoints públicos aunque el código puede devolverlos. |

### 5.3 Límites de arquitectura que un rediseño no puede romper

1. **Contrato HTTP y estados:** mantener el consumo de `ChatResponse` y sus seis `status`, `sources`, `note`, `lowConfidence`, `requestId`, `usedLlm`; no reinterpretar `no_answer` como respuesta normal ni ocultar fuentes/estado. Mantener las peticiones `{ entryId, language }` para chips y `{ message, language }` (máx. 500) para texto, con `requestId`/`helpful` para feedback.
2. **Puerta única de red:** todo acceso a red debe seguir en `src/services/chatApi.ts` o en una capa equivalente que use `VITE_API_BASE_URL`; no llamar directamente a Workers AI/Gemini ni poner claves o secretos en el frontend.
3. **Idioma:** seguir enviando `language` explícito (`es`/`en`); conservar el toggle, los labels bilingües y la nota de traducción no revisada; no asumir que todas las fichas tienen `answer.en`.
4. **Backend como fuente de verdad:** no generar respuestas, IDs, fuentes ni disponibilidad en el cliente; no hardcodear disponibilidad ni contenido del portafolio; el contenido personal (`contenido/portafolio.md`) no pertenece al frontend ni al bundle.
5. **Tipos:** `src/types/generated-api.ts` se regenera con `npm run openapi:generate` desde el OpenAPI de la API; `src/types/api.ts` solo debe contener alias y tipos de UI. Cualquier cambio de contrato requiere coordinar con backend y regenerar tipos; no editar el generado a mano.
6. **Privacidad:** mantener el aviso visible de no enviar datos privados/confidenciales y la procesación en capa gratuita de IA; no añadir tracking, cookies, almacenamiento de conversaciones ni PII sin decisión explícita.
7. **Accesibilidad y responsive:** conservar `aria-live`, `aria-busy`, errores con `role="alert"`, modal cerrable con Escape, botones `type="button"`, foco visible, contraste y funcionamiento desde 360 px sin scroll horizontal; un rediseño debe mejorar (no eliminar) estos comportamientos.
8. **Tecnología y build:** la app es una SPA React + Vite + Tailwind que se sirve como estáticos desde `apps/web/dist`; no hay SSR ni router. Si se mantiene el stack, no romper `npm run build`, `npm run typecheck` ni las variables `VITE_*`. Cambiar de framework/estado/estilos o añadir dependencias requiere autorización y no debe alterar el contrato con la API.
9. **Un solo flujo público:** el frontend no incluye login, panel admin ni endpoints `/api/admin/*`; no añadir UI de administración sin pedido explícito.
10. **Sin modificar backend desde el frontend:** huecos como `Retry-After` CORS, Turnstile o nuevos campos de contrato deben coordinarse con el responsable de backend; no simularlos con datos inventados en el cliente.
11. **CORS y despliegue:** la API solo acepta orígenes de la allowlist; el frontend debe ejecutarse desde el origen configurado (`localhost:5173` en local, Pages en despliegue). No asumir same-origin.
12. **Compatibilidad de navegador:** el código usa `crypto.randomUUID()` y APIs modernas; el contexto debe ser seguro (`https` o `localhost`).

## Apéndice A — Contenido de `frontend-handoff.zip`

El zip se genera con esta estructura (sin `node_modules`, `dist`, `.git`, `.env`, secretos ni `contenido/portafolio.md`):

```text
FRONTEND.md
.nvmrc
apps/web/
  .env.example
  FRONTEND_SPEC.md
  index.html
  package.json
  playwright.config.ts
  postcss.config.js
  tailwind.config.ts
  tsconfig.json
  vite.config.ts
  e2e/portfolio-chat.spec.ts
  src/ (todos los archivos TS/TSX/CSS, incluidos types/api.ts y types/generated-api.ts)
docs/
  FRONTEND_CONTRACT.md
  openapi.json
examples/
  README.md
  mock-api.mjs
  api/ (respuestas JSON de ejemplo)
```

Incluye el código del frontend, los tipos compartidos (`apps/web/src/types/*`), la configuración necesaria para instalar/ejecutar/compilar el frontend, la copia estática del contrato OpenAPI y un mock local sin dependencias para probar todos los estados sin backend.

## Apéndice B — Probar el handoff sin backend

1. Descomprimir `frontend-handoff.zip` y situarse en la raíz extraída (requiere Node 22 y npm).
2. Terminal 1, en la raíz: `node examples/mock-api.mjs` (escucha en `http://localhost:8787`; se puede cambiar con `MOCK_API_PORT`).
3. Terminal 2: `cd apps/web`, `npm install`, copiar `.env.example` a `.env.local` (en PowerShell: `Copy-Item .env.example .env.local`) y ejecutar `npm run dev`.
4. Abrir `http://localhost:5173` y probar chips, preguntas libres y los disparadores del mock descritos en `examples/README.md`.

El mock sirve `GET /api/profile`, `GET /api/chips`, `GET /api/health`, `GET /api/ready`, `POST /api/chat`, `POST /api/chat/chip`, `POST /api/chat/feedback`, `GET /openapi.json` y `GET /docs`; incluye cabeceras CORS y `Access-Control-Expose-Headers: Retry-After` para poder probar el cooldown 429 en local. No es el backend real y no debe desplegarse.

Frases disparadoras del mock (también documentadas en `examples/README.md`):

- `asistente de voz`, `cine` o `filtro` → `filtered`.
- `typefi`, `sin respuesta` o `no answer` → `no_answer`.
- `respaldo`, `degraded` o `timeout` → `degraded`.
- `vencido` o `expired` → `expired`.
- `confianza` o `low confidence` → `answered` con `lowConfidence: true`.
- `429`, `limite` o `limit` → HTTP 429 con `Retry-After: 5`.
- `500` o `error` → HTTP 500.
- Cualquier otra pregunta libre → `answered` (en español o inglés según `language`).
