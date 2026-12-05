# Subscription Value Gateway

A lightweight, serverless key-value proxy and diagnostic gateway built on **Cloudflare Pages Advanced Mode** (`_worker.js`) and **Cloudflare Workers KV**. It exposes stored values (such as subscription links, userscripts, JSON configs, or YAML profiles) over clean URL paths (`/<key>`) with extension-aware `Content-Type` headers and a built-in diagnostic UI.

---

## Architecture & Request Logic

The application uses **Cloudflare Pages Advanced Mode**, where a single root `_worker.js` intercepts every incoming HTTP request before static assets are served:

1. **Static Asset Routing**: Requests to `/`, `/index.html`, or `/favicon.ico` are delegated directly to `env.ASSETS.fetch(request)` to render the built-in dark-mode diagnostics dashboard.
2. **HTTP Method Enforcement**: Only `GET` and `HEAD` requests are permitted for KV lookups; all other HTTP methods return `405 Method Not Allowed`.
3. **Path Normalization & Validation**:
   - The leading slash is stripped and the key is URL-decoded (e.g., `/91huayi_assist.js` $\rightarrow$ `91huayi_assist.js`).
   - Keys are validated against `^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$`, allowing letters, digits, underscores (`_`), hyphens (`-`), and dots (`.`) while blocking empty strings, leading/trailing dots, and `.` / `..` path traversal segments. Invalid keys return `400 Bad Request`.
4. **KV Binding & Lookup**:
   - Verifies that the `SUBSCRIPTIONS` KV namespace binding is attached to `env`. If missing, returns a `500` diagnostic JSON error.
   - Fetches the value from `env.SUBSCRIPTIONS.get(key, { type: "text" })`. Missing keys return `404 Not Found`.
5. **Response Formatting & Content-Type Detection**:
   - **Debug Mode (`?debug=1`)**: Returns a structured JSON payload containing `ok`, `key`, `binding`, detected `contentType`, `valueLength`, and a 120-character `preview` without executing or downloading the full payload.
   - **Raw Mode (default)**: Returns the raw KV value with `Cache-Control: no-store, no-cache, must-revalidate`, the `X-Subscription-Function` verification header, and an automatic `Content-Type` based on the key's extension:
     - `.js`, `.mjs` $\rightarrow$ `application/javascript; charset=utf-8`
     - `.json` $\rightarrow$ `application/json; charset=utf-8`
     - `.yaml`, `.yml` $\rightarrow$ `text/yaml; charset=utf-8`
     - All others (e.g., `.txt` or extensionless keys) $\rightarrow$ `text/plain; charset=utf-8`

---

## Request Workflow

```mermaid
flowchart TD
    A[Incoming Request] --> B{Path is /, /index.html,<br/>or /favicon.ico?}
    B -- Yes --> C[env.ASSETS.fetch]
    C --> D[Return Diagnostics UI / Static Asset]

    B -- No --> E{Method is GET or HEAD?}
    E -- No --> F[405 JSON: Method Not Allowed]

    E -- Yes --> G[Decode & Strip Leading '/' from Path]
    G --> H{Matches Key Regex?<br/>A-Z a-z 0-9 _ - and .}
    H -- No --> I[400 JSON: Invalid Key Format]

    H -- Yes --> J{env.SUBSCRIPTIONS<br/>KV Binding Exists?}
    J -- No --> K[500 JSON: Binding Not Configured]

    J -- Yes --> L[env.SUBSCRIPTIONS.get key]
    L --> M{Value Exists in KV?}
    M -- No --> N[404 JSON: Key Not Found]

    M -- Yes --> O{Query has ?debug=1?}
    O -- Yes --> P[200 JSON: Metadata & 120-char Preview<br/>+ X-Subscription-Function]
    O -- No --> Q[200 Raw Value + Extension Content-Type<br/>+ X-Subscription-Function]
```

---

## Project Structure

```text
.
├── _worker.js       # Cloudflare Pages Advanced Mode request router & KV gateway
├── index.html       # Interactive diagnostics & key-testing dashboard
└── README.md        # Project documentation
```

> **Important:** Do **not** add a `functions/` directory to this repository. Cloudflare Pages ignores `_worker.js` if a `functions/` folder is present.

---

## Deployment Guide

### 1. Prerequisites
- A **Cloudflare account** with a Workers KV namespace (e.g., `EDT2`).
- A Git repository (such as GitHub) connected to **Cloudflare Pages**, or the [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) installed locally.

### 2. Configure the KV Namespace Binding
In the Cloudflare Dashboard, go to **Workers & Pages → `subscription-value-gateway` → Settings → Bindings**. Add a **KV namespace** binding named `SUBSCRIPTIONS` pointing to your namespace for both **Production** and **Preview** environments.
### 3. Configure Cloudflare Pages Build Settings
Because this project consists of static HTML and `_worker.js` with no build step or `package.json`:

1. Go to **Workers & Pages $\rightarrow$ `subscription-value-gateway` $\rightarrow$ Settings $\rightarrow$ Builds & deployments**.
2. Set **Build command** to blank (`None`).
3. Set **Build output directory** to `/` (root).
4. Save and trigger a deployment (push to `main` or click **Retry deployment**).

### 4. Deploy via Wrangler CLI (Alternative)
To deploy directly from your local machine without Git:

```bash
npx wrangler pages deploy . --project-name=subscription-value-gateway
```
*(Avoid drag-and-drop Direct Uploads in the browser UI, as they do not bundle `_worker.js`.)*

---

## Verification & Usage

1. Open your deployed `*.pages.dev` URL in a browser to load the **Subscription Value Gateway** diagnostics page.
2. Enter an existing KV key (e.g., `91huayi_assist.js` or `oracle-v2ray`) and click **运行调试** (*Run Debug*):
   - **Green status (`HTTP 200` + `X-Subscription-Function`)**: `_worker.js`, the `SUBSCRIPTIONS` binding, and the KV entry are working properly.
   - **Warning (`text/html` returned)**: `_worker.js` was not deployed to the output root.
   - **`500` JSON**: The `SUBSCRIPTIONS` KV binding is missing or misnamed.
   - **`404` JSON**: The key does not exist in your KV namespace (keys are case-sensitive).
3. Click **打开原始订阅** (*Open Raw Subscription*) or request `https://<your-domain>/<key>` directly to retrieve the raw payload.
