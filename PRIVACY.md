# Privacy

Questions that are not resolved by a clear deterministic local match are sent to the configured routing provider: Gemini API when `ROUTER_PROVIDER=gemini`, or Cloudflare Workers AI when `ROUTER_PROVIDER=workers-ai` (staging uses `@cf/zai-org/glm-4.7-flash`). The router receives the normalized question, detected language, and metadata for up to 12 published candidates (IDs, questions and aliases), never stored answers. When `ROUTER_PROVIDER=none` or the local matcher resolves a question confidently, questions stay on the local matching path.

Questions are not included in application logs. Provider failures are logged with the request ID, provider, error name, status and reason message only, without question text or secrets. Unanswered questions are sanitized to remove email addresses, phone numbers, and URL query strings before D1 storage. D1 retains resolved pending questions for 90 days; chat event retention is 30 days once the retention job is enabled.

Cloudflare Workers, Workers AI when enabled, and D1 process requests and operational metadata. The selected Workers AI model is Cloudflare-hosted and documented as zero data retention. Gemini use is subject to Google's current API terms and data handling. Do not submit sensitive personal information.
