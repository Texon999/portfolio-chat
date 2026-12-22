# Security

Please do not report vulnerabilities in a public issue. Use GitHub's private vulnerability reporting for this repository. Include the affected version, reproduction steps, and impact. Do not include real user data or secrets in a report.

This project sends routing prompts to the configured provider for questions not resolved by a clear deterministic local match: Gemini when `ROUTER_PROVIDER=gemini`, or Cloudflare Workers AI when `ROUTER_PROVIDER=workers-ai`. Gemini's free tier can process prompts under its service terms; the selected Workers AI model is Cloudflare-hosted and documented as zero data retention. With `ROUTER_PROVIDER=none` or a confident local match, routing stays local. The provider receives the submitted question, up to 12 shortlist questions, aliases, and IDs; it never receives stored answers or the profile. Do not send confidential recruiter or candidate information.

Rotate exposed secrets immediately in Cloudflare and GitHub Environments, then remove and revoke them. Deleting a secret from Git history does not revoke it.
