# Subscription Value Gateway (Cloudflare Pages Advanced Mode)

Subscription Value Gateway is a Cloudflare Pages Advanced Mode worker that serves subscription values from Cloudflare Workers KV. It also serves as agnostics and KV subscription proxy, updated to allow dots (`.`) in key names (e.g. `sub.txt`, `rule.js`, `clash.yaml`).

## Allowed Key Format
`^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$`
- Allows letters, numbers, underscores (`_`), hyphens (`-`), and dots (`.`).
- Prevents empty names, leading/trailing dots, and `.` / `..` path traversal segments.

## Files Included
- `_worker.js` — Cloudflare Pages Advanced Mode worker that handles `/<key>` and `/<key>?debug=1` lookups against `env.SUBSCRIPTIONS`, sets appropriate `Content-Type` headers for `.js`, `.json`, `.yaml`/`.yml`, and `.txt`/plain text, and delegates `/` and static assets to `env.ASSETS.fetch(request)`.
- `index.html` — Diagnostics UI for testing KV keys, `X-Subscription-Function` headers, and binding status.
- `wrangler.toml` — Optional Wrangler configuration if deploying via CLI (`npx wrangler pages deploy .`).
