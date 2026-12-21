# Privacy

Chat questions are sent to the configured Gemini API for routing and are not included in application logs. Unanswered questions are sanitized to remove email addresses, phone numbers, and URL query strings before D1 storage. D1 retains resolved pending questions for 90 days; chat event retention is 30 days once the retention job is enabled.

Cloudflare Workers and D1 process requests and operational metadata. Gemini use is subject to Google's current API terms and data handling. Do not submit sensitive personal information.
