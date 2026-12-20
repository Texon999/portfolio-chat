# Frontend contract

The generated API types live in `apps/web/src/types/generated-api.ts`. Regenerate them after changing the served OpenAPI document with `npm run openapi:generate`. The frontend should use only `src/services/chatApi.ts` for network access.

## Public endpoints

| Method and path           | Request                                                  | Success response                                    |
| ------------------------- | -------------------------------------------------------- | --------------------------------------------------- |
| `GET /api/health`         | none                                                     | `{ ok, service, timestamp }`                        |
| `GET /api/ready`          | none                                                     | `{ ok, requestId }`                                 |
| `GET /api/profile`        | none                                                     | `ProfileResponse`, including `availability.expired` |
| `GET /api/chips`          | none                                                     | `{ chips: SuggestedChip[] }`                        |
| `POST /api/chat/chip`     | `{ entryId, language? }`                                 | `ChatResponse`                                      |
| `POST /api/chat`          | `{ message, language? }`; optionally `X-Turnstile-Token` | `ChatResponse`                                      |
| `POST /api/chat/feedback` | `{ requestId, helpful, comment? }`                       | `{ ok, requestId }`                                 |
| `GET /openapi.json`       | none                                                     | OpenAPI 3.1 document                                |
| `GET /docs`               | none                                                     | Swagger UI HTML                                     |

Chat response shape: `{ requestId, status, language, answer, usedEntryIds, sources, usedLlm, lowConfidence?, note? }`. Sources include `{ id, level, updatedAt, referenceUrl? }`. Error shape: `{ error: { code, message, details? }, requestId }`.

| Status        | UI behavior                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------- |
| `answered`    | Show the stored answer and source chips. Show the review badge when `lowConfidence` is true. |
| `chip_direct` | Show the stored answer and sources; do not expect Gemini.                                    |
| `no_answer`   | Explain that the question was saved for review.                                              |
| `degraded`    | Show a fallback mode badge.                                                                  |
| `expired`     | Show the answer's update warning prominently.                                                |
| `filtered`    | Show the fixed system reply without a source.                                                |

For `429 RATE_LIMITED`, read `Retry-After` and disable free-text submission until that many seconds have passed. Validation errors are `400 INVALID_REQUEST`; `401`/`403` require sign-in or Turnstile; `404 NOT_FOUND` means the referenced entry/request does not exist; `500 INTERNAL` is retryable after a short delay. Every response includes an `X-Request-ID` header; chat responses also include `requestId` in JSON.

## Deployment settings

- CD injects `VITE_API_BASE_URL` from the environment variable `API_BASE_URL` during the web build. Set it to the Worker origin, without a trailing slash, in each GitHub Environment.
- Configure `ALLOWED_ORIGIN` in `wrangler.toml` with a comma-separated allowlist containing the Pages origin for each environment.
- Turnstile is disabled unless `TURNSTILE_ENABLED=true`; when enabled, render the widget using the public site key and send its token in `X-Turnstile-Token`. The server validates it with Siteverify.
- The privacy notice should remain visible near the input. Do not invite visitors to submit sensitive information.

## Suggested prompt for the final frontend

> Build a small accessible Spanish/English portfolio chat in `apps/web` against the generated OpenAPI types and `src/services/chatApi.ts`. Keep API calls in that client, display status and sources from the response, explain that `no_answer` questions are queued, show fallback and expired badges, observe `Retry-After`, and keep the privacy notice visible. Do not add an admin UI or invent portfolio content.
