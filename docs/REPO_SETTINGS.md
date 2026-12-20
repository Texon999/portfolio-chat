# GitHub repository setup

## Import rulesets

Import `.github/rulesets/main-protection.json` in **Settings → Rules → Rulesets → New ruleset → Import a ruleset**. It requires a PR, a current branch, linear history, resolved review threads, the `Checks`, `Dependency review`, `Secret scan` and `Analyze TypeScript` jobs, and blocks deletion/force pushes. It sets zero required approvals because this repository has one maintainer. GitHub documents importing JSON rulesets [here](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/managing-rulesets-for-a-repository).

Import `.github/rulesets/tag-protection.json` to block deletion, updates and force updates of `v*` tags. The GitHub Actions integration is allowed to create release tags; do not add other bypass actors.

## Security settings to enable manually

- Enable secret scanning and push protection.
- Enable Dependabot alerts and security updates.
- Turn on private vulnerability reporting.
- If code scanning uses default setup, disable it before enabling `.github/workflows/codeql.yml`; two CodeQL configurations for the same language conflict.
- In **Settings → Actions → General**, enable **Allow GitHub Actions to create and approve pull requests** so Release Please can open release PRs.
- The `Secret scan` job uses Gitleaks. Personal accounts do not need `GITLEAKS_LICENSE`; organizations must add it as a secret.

## Environments

Create `staging`, `production` and `routing-eval` GitHub Environments.

- `production`: add required reviewers.
- `staging` and `production` secrets: `CLOUDFLARE_API_TOKEN` with the minimum Workers, D1 and Pages permissions, plus `CLOUDFLARE_ACCOUNT_ID`.
- `staging` and `production` variables: `API_BASE_URL`, `WEB_BASE_URL` and `CLOUDFLARE_PAGES_PROJECT`.
- `routing-eval` secret: `GEMINI_API_KEY`; variable: `GEMINI_MODEL`. The weekly job calls Gemini with the development seed and consumes real quota.

## Cloudflare resources

- Create the D1 databases `portfolio-chat-db` (production) and `portfolio-chat-db-staging`; replace both `database_id` placeholders in `apps/api/wrangler.toml`.
- Create the Pages projects `portfolio-chat-web` and `portfolio-chat-web-staging`; set `CLOUDFLARE_PAGES_PROJECT` in each environment to the matching project name.
- The Workers `portfolio-chat-api` and `portfolio-chat-api-staging` are created by CD.
- Update `ALLOWED_ORIGIN` in `wrangler.toml` to the Pages origin for each environment; use a comma-separated list if needed.
- Configure Worker secrets per environment:
  - `GEMINI_API_KEY`
  - `GEMINI_MODEL`
  - `IP_HASH_SALT`
  - `ADMIN_EMAIL`
  - `ADMIN_PASSWORD_HASH`
  - `JWT_SECRET`
  - optionally `TURNSTILE_SECRET_KEY`

  Example: `npx wrangler secret put GEMINI_API_KEY --env staging --config apps/api/wrangler.toml`. Repeat with `--env production`.

- Optionally set `TURNSTILE_ENABLED = "true"` in the corresponding `[env.*.vars]` block after adding `TURNSTILE_SECRET_KEY`.

Repository files cannot create GitHub Environments, add account secrets, set required reviewers, enable secret scanning/push protection, or create Cloudflare account resources. Apply these settings in the GitHub and Cloudflare dashboards.

## Deployment rollback

CD deploys D1 migrations before the Worker and Pages assets. Keep migrations backward compatible. For a Worker rollback use `npx wrangler rollback --env production --config apps/api/wrangler.toml` (or `--env staging`); restore Pages from its previous deployment in Cloudflare. D1 schema rollback is not automatic: use a forward repair migration and restore content from `npm run kb:export` backups when needed.
