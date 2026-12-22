# Portfolio Chat

Plantilla pública para un chat de portafolio verificable. El dueño escribe el contenido, D1 lo guarda y la API devuelve texto de entradas publicadas. Las claves y secretos se configuran fuera de Git; este repositorio nunca necesita una copia privada con claves.

## Stack y estructura

- API: TypeScript, Cloudflare Workers, Hono, Zod y D1.
- Web: React, Vite y Tailwind.
- Pruebas: Vitest y el plugin oficial de Cloudflare para el runtime Workers y D1 local.
- `apps/api/src/domain` y `application`: reglas y casos de uso.
- `apps/api/src/adapters`: HTTP, Gemini, Workers AI y persistencia D1.
- `apps/api/migrations`: esquema versionado.
- `apps/api/seeds/development`: contenido de desarrollo marcado; empieza como borrador.

## Inicio local

Requisitos: Node 22 y npm.

```sh
npm ci
cd apps/api
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply portfolio-chat-db --local --config wrangler.toml --force
npm run kb:import -- --input seeds/development/knowledge.json
npm run dev
```

El seed de desarrollo se importa como `draft`. Para probar las respuestas públicas, puedes publicarlo en la base local con `npm run kb:import -- --input seeds/development/knowledge.json --publish`. Revisa cada respuesta antes de publicar datos en cualquier base remota.

En otra terminal, inicia el cliente web:

```sh
npm run dev --workspace @portfolio-chat/web
```

Configura `ROUTER_PROVIDER` (`gemini` por defecto, `workers-ai` o `none`) e `IP_HASH_SALT` en `apps/api/.dev.vars` para desarrollo. Con `gemini` configura también `GEMINI_API_KEY` y `GEMINI_MODEL`; con `workers-ai` el Worker usa el binding `AI`, `WORKERS_AI_MODEL` y `WORKERS_AI_TIMEOUT_MS` (8000 ms por defecto; staging usa 4000 ms). En despliegues, usa secretos de Cloudflare. Staging usa Workers AI con `@cf/zai-org/glm-4.7-flash`; consulta la [decisión de arquitectura](docs/adr/0006-workers-ai-router.md). `GEMINI_MODEL` se elige en Google AI Studio y no está fijado en el código.

## Scripts

Desde la raíz:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run check:boundaries
npm run build
```

Desde `apps/api`:

```sh
npm run kb:import -- --input seeds/development/knowledge.json
npm run kb:export -- --output ./kb-export.json
npm run kb:import -- --input ./kb-export.json --preserve-status
```

Para una base remota, añade `--remote` y `--database <nombre>`. El import deja las entradas en borrador; `--publish` publica el contenido validado en la base elegida. Ver [respaldos D1](docs/d1-backup.md).

Desde la raíz, para escribir contenido en un archivo de texto simple y hacer un upsert sin borrar el resto:

```sh
npm run kb:import-md -- --dry-run
npm run kb:import-md -- --input contenido/portafolio.md --local --database portfolio-chat-db
```

La plantilla está en `contenido/portafolio.example.md`. El archivo personal `contenido/portafolio.md` y los respaldos quedan fuera de Git. Ver [importar contenido desde Markdown](docs/kb-import-md.md).

## API

La especificación actual se sirve en `GET /openapi.json` y la documentación interactiva en `GET /docs`. Rutas públicas implementadas: `GET /api/health`, `GET /api/profile`, `GET /api/chips`, `POST /api/chat/chip` y `POST /api/chat`.

## Despliegue

CD publica staging en cada push a `main` y producción en tags `v*.*.*`, siempre después de que CI termine correctamente. La configuración de entornos, recursos de Cloudflare, secretos y rulesets está en [docs/REPO_SETTINGS.md](docs/REPO_SETTINGS.md).

## Secretos y contribuciones

No guardes API keys, contraseñas, tokens o valores de producción en commits. `.dev.vars` y archivos `.env` están ignorados por Git. Si alguna credencial se filtra, revócala en su proveedor y reemplázala.

Consulta [SECURITY.md](SECURITY.md) y [CONTRIBUTING.md](CONTRIBUTING.md) para reportar problemas y contribuir.
