# ADR 0003 — D1 como fuente de verdad

- **Estado:** Aceptada
- **Fecha:** 2026-12-20

## Decisiones

1. Worker reads and published content come from D1. JSON is retained only as an explicitly marked development seed and test fixture.
2. The schema uses versioned SQL migrations, foreign keys, checks and indexes. `meta.kb_version` tracks content changes.
3. Content imports and exports use a Zod-validated JSON bundle. Import defaults to drafts; `--publish` is an explicit action. `--preserve-status` is for restoring backups.
4. Local D1 integration tests use Cloudflare's current `@cloudflare/vitest-plugin`, the successor to the deprecated `@cloudflare/vitest-pool-workers` package.
5. No virtual tables are used. Native D1 SQL export remains an additional operational backup; application JSON backups cover knowledge content only.

## References

- [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [D1 Worker API and atomic batches](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
- [Cloudflare Workers Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/)
