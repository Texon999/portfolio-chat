# Engineering checklist

## Architecture

- [ ] Domain imports no adapters, I/O or framework packages.
- [ ] Application imports domain and its own ports only.
- [ ] Adapters connect only through `apps/api/src/main.ts`.
- [ ] `npm run check:boundaries` passes.

## Data and honesty

- [ ] D1 is the runtime source of truth; development seed is never loaded in production.
- [ ] Spanish text is required; only reviewed English translations are stored.
- [ ] Public answers use published, non-deleted entries and check `validUntil`.
- [ ] All chip IDs reference published entries.
- [ ] D1 writes that change content increment `meta.kb_version` atomically.

## API and security

- [ ] OpenAPI matches Hono routes and Zod schemas.
- [ ] Secrets stay in local `.dev.vars` or provider-managed secret storage.
- [ ] IP addresses are hashed before persistence and pending questions are sanitized.
- [ ] The configured LLM router (Gemini or Workers AI) never writes user-visible answers.

## Tests

- [ ] Domain policies and answer pipeline tests pass.
- [ ] D1 integration tests run against the Cloudflare Workers local D1 runtime.
- [ ] HTTP contract and frontend tests cover status and errors.
