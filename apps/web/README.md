# @portfolio-chat/web — Frontend del portafolio interactivo

Frontend rediseñado de **Juan David Zambrano Becerra** con identidad visual **negro obsidiana + rojo carmesí equilibrado**, scroll interno oculto, indicador de carga con cuadritos pixelados + cronómetro, mascota Clawd pixel-art con animación fluida (y 30% de probabilidad de aparecer con gafas), todo en tercera persona y únicamente en español (`language: "es"`).

## Requisitos

- Node.js 22 (`>=22.12.0` recomendado para Vite 8)
- npm workspaces (o instalación directa dentro de `apps/web`)

## Instalación y ejecución (monorepo)

```bash
# Desde la raíz del monorepo
npm install
cp apps/web/.env.example apps/web/.env

# Desarrollo (http://localhost:5173)
npm run dev --workspace @portfolio-chat/web

# Verificación de tipos
npm run typecheck --workspace @portfolio-chat/web

# Compilación de producción
npm run build --workspace @portfolio-chat/web
```

### Ejecución aislada (sin monorepo)

```bash
cd apps/web
npm install
cp .env.example .env
npm run dev
```

## Estructura de carpetas

```text
apps/web/
  .env.example
  README.md
  index.html
  package.json
  postcss.config.js
  tailwind.config.ts
  tsconfig.json
  vite.config.ts
  src/
    main.tsx
    vite-env.d.ts
    index.css
    App.tsx
    components/
      CanvasBackground.tsx
      ChatPanel.tsx
      ErrorBoundary.tsx
      HowItWorksModal.tsx
      Icons.tsx
      LoadingIndicator.tsx
      PixelMascot.tsx
      PortfolioHeader.tsx
      SuggestedChips.tsx
      ZambranoLabel.tsx
    hooks/
      usePortfolioChat.ts
    services/
      chatApi.ts
    types/
      api.ts
      generated-api.ts
  e2e/
    portfolio-chat.spec.ts
```

## Contrato de API y notas importantes

Toda comunicación HTTP pasa exclusivamente por `src/services/chatApi.ts` usando `VITE_API_BASE_URL`:

- `GET /api/profile?language=es` (ruta configurable en `ENDPOINTS.profile` dentro de `chatApi.ts`)
- `POST /api/chat` → `{ message, language: "es" }` (máximo 500 caracteres)
- `POST /api/chat/chip` → `{ entryId, language: "es" }`
- `POST /api/chat/feedback` → `{ requestId, helpful }`
- `POST /api/chat/unanswered` → `{ question, requestId, language: "es", createdAt }` (nuevo endpoint para persistir preguntas con estado `no_answer`)

### Antes de sobrescribir archivos en tu repo

1. **No sobrescribas `src/types/generated-api.ts`** si ya lo generaste desde tu esquema OpenAPI. El archivo incluido aquí sirve únicamente para compilar el frontend aislado.
2. Ajusta `ENDPOINTS` en `src/services/chatApi.ts` si tu backend usa otra ruta para cargar el perfil y los chips sugeridos.
3. Si aún no creas el endpoint `POST /api/chat/unanswered` en tu backend, la UI maneja el fallo de forma silenciosa y muestra el aviso discreto debajo de la respuesta `no_answer`.
4. Si quieres probar todos los estados (`answered`, `chip_direct`, `degraded`, `no_answer`, `filtered`, `expired`, `network_error`) sin backend, activa `VITE_ENABLE_MOCK_API=true` en tu `.env` local.

## Pruebas E2E

```bash
npm run test:e2e --workspace @portfolio-chat/web
```

Asegúrate de tener `@playwright/test` instalado en la raíz del workspace (o como devDependency) y la app corriendo en `http://localhost:5173`.
