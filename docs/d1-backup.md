# D1 data backup

Use `npm run kb:export -- --output ./backup.json --remote` for a validated application-level JSON backup and `npm run kb:import -- --input ./backup.json --remote --preserve-status` to restore its draft/published/archive states. Imports default all entries to `draft`; pass `--publish` only after reviewing the content and confirming the target database.

Wrangler's native `wrangler d1 export` produces a SQL dump, not this application's JSON bundle. Current D1 documentation lists these limitations:

- Export is unavailable when the database contains virtual tables, including FTS5 virtual tables.
- A running native export blocks other database requests.
- Large SQLite `int64` values can lose precision when read through JavaScript numbers.

This project does not use virtual tables. Keep a native SQL export as an additional full-database backup when operational access is configured; the JSON export is intended for portable knowledge content and omits operational tables.

Sources: [Cloudflare D1 import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) and [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).
