# FRONTEND_SPEC.md — Fuente de la verdad del frontend

Este documento define **cómo debe construirse y comportarse `apps/web`** para que cualquier cambio manual o de un agente mantenga consistencia con el backend (`docs/openapi.json`) y una experiencia rápida para reclutadores.

## 1. Jerarquía visual (un reclutador dedica < 1 min)

1. **Cabecera fija superior (`PortfolioHeader`):**
   - Alimentada por `GET /api/profile` (sin hardcodear disponibilidad).
   - Muestra: **nombre**, **rol**, **ubicación/modalidad**, badge de **disponibilidad vigente** (o mensaje alternativo si `availability.expired === true`) y enlaces directos: **GitHub**, **LinkedIn**, **CV** y **Repo**.
2. **Fila de chips sugeridos (`SuggestedChips`):**
   - Alimentada por `GET /api/chips`.
   - Al hacer clic llama a `POST /api/chat/chip` (**0 llamadas al proveedor de routing**).
   - Evita la fricción del chat en blanco y garantiza las respuestas más frecuentes.
3. **Área de chat (`ChatPanel`):**
   - Lista de mensajes con `aria-live="polite"`.
   - **Badges claros por `status` de respuesta** (no ocultar el origen ni la incertidumbre):
     - `chip_direct`: _"Respuesta directa (JSON)"_
     - `answered`: _"Verificado en base"_ + chips discretos de fuentes (`sources[].id`, `level`, `referenceUrl`)
     - `degraded`: _"Modo respaldo"_ (mostrar `note` si existe)
     - `expired`: _"Dato por actualizar"_ (sugerir LinkedIn)
     - `no_answer`: _"Aún no documentado"_
     - `filtered`: sin badge de error alarmante; tono neutro y cortés
   - **Caja de texto + botón enviar:**
     - `maxLength={500}` (igual que `ChatRequestSchema`).
     - Deshabilitada mientras envía para evitar doble envío.
     - **Aviso breve y visible justo debajo del input:** indicar que no se envíen datos personales o confidenciales por tratarse de una capa gratuita de IA.
4. **Enlace discreto _"Cómo funciona este chat"_ (`HowItWorksModal`):**
   - Abre un modal accesible explicando el pipeline fijo, el modo respaldo y enlazando al repositorio y a **Swagger UI** (`/docs`).

## 2. Selector de idioma

- Toggle compacto `ES | EN` en la cabecera.
- Envía `language` explícito en `POST /api/chat` y `POST /api/chat/chip`.
- Si `response.note` indica que se mostró en español por falta de traducción revisada, renderizar esa nota de forma discreta bajo el texto.

## 3. Estados obligatorios de UI

- `idle`: cabecera + chips + mensaje de bienvenida corto (sin muro de texto).
- `loading`: indicador sutil en el hilo mientras responde la API (`aria-busy="true"`).
- `error_network`: mensaje claro con botón para reintentar o usar chips directos.
- `profile_loading_error`: nunca bloquear el chat si `/api/profile` tarda; mostrar estado neutro.

## 4. Accesibilidad y responsive

- Mobile-first (`360px` a escritorio); el chat y el input caben sin scroll horizontal.
- Contraste legible en modo claro/oscuro.
- Botones con `type="button"` salvo el `submit` del formulario.
- Modal cerrable con tecla `Escape` y botón con `aria-label`.

## 5. Contratos y prohibiciones

- **Fuente única de tipos:** `src/types/api.ts` (sincronizado con `apps/api/src/adapters/in/http/schemas.ts`).
- **Única puerta de red:** `src/services/chatApi.ts` usando `import.meta.env.VITE_API_BASE_URL`.
- **Prohibido:** poner API keys de proveedores LLM en el frontend o inventar respuestas cuando falle el backend.
