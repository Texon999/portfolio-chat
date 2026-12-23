# GitHub repository setup

## Import rulesets

Import `.github/rulesets/main-protection.json` in **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. It requires a PR, a current branch, linear history, resolved review threads, the `Checks`, `Dependency review`, `Secret scan` and `Analyze TypeScript` jobs, and blocks deletion/force pushes. It sets zero required approvals because this repository has one maintainer. GitHub documents importing JSON rulesets [here](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository).

Import `.github/rulesets/tag-protection.json` to block deletion, updates and force updates of `v*` tags. The GitHub Actions integration is allowed to create release tags; do not add other bypass actors.

## Security settings to enable manually

- Enable secret scanning and push protection.
- Enable the dependency graph; `Dependency review` cannot query the diff API without it.
- Enable Dependabot alerts and security updates.
- Turn on private vulnerability reporting.
- If code scanning uses default setup, disable it before enabling `.github/workflows/codeql.yml`; two CodeQL configurations for the same language conflict.
- In **Settings → Actions → General**, enable **Allow GitHub Actions to create and approve pull requests** so Release Please can open release PRs.
- The `Secret scan` job uses Gitleaks. Personal accounts do not need `GITLEAKS_LICENSE`; organizations must add it as a secret.

## Environments

Create `staging`, `production` and `routing-eval` GitHub Environments.

- `staging`:
  - Secrets: `CLOUDFLARE_API_TOKEN` (minimum Workers, D1 and Pages permissions) and `CLOUDFLARE_ACCOUNT_ID`.
  - Variables: `API_BASE_URL`, `WEB_BASE_URL`, `CLOUDFLARE_PAGES_PROJECT` (`portfolio-chat-web-staging`) and `STAGING_D1_DATABASE_ID`. CD injects the D1 ID into `wrangler.toml` at deploy time; keep placeholders in Git.
- `production`:
  - Required reviewers.
  - Secrets: `CLOUDFLARE_API_TOKEN` (minimum Workers, D1 and Pages permissions) and `CLOUDFLARE_ACCOUNT_ID`.
  - Variables: `API_BASE_URL`, `WEB_BASE_URL`, `CLOUDFLARE_PAGES_PROJECT` (`portfolio-chat-web`) and `PRODUCTION_D1_DATABASE_ID`.
- `routing-eval`: secret `GEMINI_API_KEY`; variable `GEMINI_MODEL`. The weekly job calls Gemini with the development seed and consumes real quota. If either value is missing, the workflow skips the evaluation with a warning instead of failing the environment deployment.

## Cloudflare resources

- Create the D1 databases `portfolio-chat-db` (production) and `portfolio-chat-db-staging`; store the printed IDs in `PRODUCTION_D1_DATABASE_ID` and `STAGING_D1_DATABASE_ID` respectively. Do not commit the real IDs.
- Create the Pages projects `portfolio-chat-web` and `portfolio-chat-web-staging`; set `CLOUDFLARE_PAGES_PROJECT` in each environment to the matching project name.
- The Workers `portfolio-chat-api` and `portfolio-chat-api-staging` are created by CD.
- `wrangler.toml` configures `staging` with `ROUTER_PROVIDER = "workers-ai"`, `WORKERS_AI_MODEL = "@cf/zai-org/glm-4.7-flash"`, `WORKERS_AI_TIMEOUT_MS = "4000"` and the `[env.staging.ai]` binding `AI`; no additional runtime API key is needed for Workers AI. The default provider remains `gemini` so production keeps its current configuration until explicitly changed.
- Update `ALLOWED_ORIGIN` in `wrangler.toml` to the Pages origin for each environment; use a comma-separated list if needed.
- Configure Worker secrets per environment:
  - `GEMINI_API_KEY` (only when `ROUTER_PROVIDER=gemini`)
  - `GEMINI_MODEL` (only when `ROUTER_PROVIDER=gemini`)
  - `IP_HASH_SALT`
  - `ADMIN_EMAIL`
  - `ADMIN_PASSWORD_HASH`
  - `JWT_SECRET`
  - optionally `TURNSTILE_SECRET_KEY`

  `ROUTER_PROVIDER`, `WORKERS_AI_MODEL`, `WORKERS_AI_TIMEOUT_MS`, `RATE_LIMIT_PER_MINUTE`, `IP_DAILY_LIMIT` and `GLOBAL_DAILY_LIMIT` are non-secret Worker variables. Staging and development default to `IP_DAILY_LIMIT = "30"`.

  Example: `npx wrangler secret put GEMINI_API_KEY --env production --config apps/api/wrangler.toml`. Repeat for each environment that still uses Gemini.

- Optionally set `TURNSTILE_ENABLED = "true"` in the corresponding `[env.*.vars]` block after adding `TURNSTILE_SECRET_KEY`.

Repository files cannot create GitHub Environments, add account secrets, set required reviewers, enable secret scanning/push protection, or create Cloudflare account resources. Apply these settings in the GitHub and Cloudflare dashboards.

## Deployment rollback

CD deploys D1 migrations before the Worker and Pages assets. Keep migrations backward compatible. For a Worker rollback use `npx wrangler rollback --env production --config apps/api/wrangler.toml` (or `--env staging`); restore Pages from its previous deployment in Cloudflare. D1 schema rollback is not automatic: use a forward repair migration and restore content from `npm run kb:export` backups when needed.
