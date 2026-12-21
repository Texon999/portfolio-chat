# Security

Please do not report vulnerabilities in a public issue. Use GitHub's private vulnerability reporting for this repository. Include the affected version, reproduction steps, and impact. Do not include real user data or secrets in a report.

This project calls Gemini for routing. Google AI Studio's free tier can process prompts under its service terms; do not send confidential recruiter or candidate information. The router receives the submitted question, shortlist questions, aliases, and IDs. It never receives stored answers.

Rotate exposed secrets immediately in Cloudflare and GitHub Environments, then remove and revoke them. Deleting a secret from Git history does not revoke it.
