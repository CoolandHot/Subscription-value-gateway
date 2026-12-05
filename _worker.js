/**
 * Cloudflare Pages Advanced Mode (_worker.js)
 * Subscription Value Gateway
 *
 * Required KV Binding in Cloudflare Pages:
 *   Variable name: SUBSCRIPTIONS
 */

const WORKER_VERSION = "subscription-value-gateway/1.1";

// Allow letters, numbers, underscores (_), hyphens (-), and dots (.)
// Supports keys like "oracle-v2ray", "sub.txt", "rule.js", "clash.yaml"
// Blocks path-traversal segments like "." or ".."
const KEY_PATTERN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Subscription-Function": WORKER_VERSION,
      ...extraHeaders,
    },
  });
}

function getContentTypeForKey(key) {
  const lower = key.toLowerCase();
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) {
    return "application/javascript; charset=utf-8";
  }
  if (lower.endsWith(".json")) {
    return "application/json; charset=utf-8";
  }
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    return "text/yaml; charset=utf-8";
  }
  return "text/plain; charset=utf-8";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const isDebug = url.searchParams.get("debug") === "1";

    // Serve static assets (root index.html, favicon, etc.) via env.ASSETS
    if (pathname === "/" || pathname === "/index.html" || pathname === "/favicon.ico") {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return new Response("Static assets binding (env.ASSETS) unavailable.", { status: 500 });
    }

    // Only allow GET / HEAD for subscription lookups
    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ ok: false, error: "Method Not Allowed" }, 405);
    }

    // Extract KV key from pathname (e.g. "/config.js" -> "config.js")
    const rawKey = pathname.replace(/^\/+/, "");
    let key;
    try {
      key = decodeURIComponent(rawKey);
    } catch {
      return jsonResponse({ ok: false, error: "Invalid URL encoding in key" }, 400);
    }

    if (!key) {
      return env.ASSETS.fetch(request);
    }

    // Validate key characters: letters, digits, underscores (_), hyphens (-), and dots (.)
    if (!KEY_PATTERN.test(key)) {
      return jsonResponse(
        {
          ok: false,
          error: "Invalid key format: only letters, numbers, underscores (_), hyphens (-), and dots (.) are allowed.",
          key,
        },
        400
      );
    }

    // Verify SUBSCRIPTIONS KV binding exists
    if (!env.SUBSCRIPTIONS || typeof env.SUBSCRIPTIONS.get !== "function") {
      return jsonResponse(
        {
          ok: false,
          error: "KV binding 'SUBSCRIPTIONS' is not configured.",
          hint: "Pages -> Settings -> Bindings -> Add KV namespace binding named SUBSCRIPTIONS",
        },
        500
      );
    }

    // Read subscription value from KV
    const value = await env.SUBSCRIPTIONS.get(key, { type: "text" });

    if (value === null) {
      return jsonResponse(
        {
          ok: false,
          error: "Subscription key not found in KV.",
          key,
        },
        404
      );
    }

    // Debug mode returns diagnostic JSON instead of raw subscription payload
    if (isDebug) {
      return jsonResponse({
        ok: true,
        key,
        binding: "SUBSCRIPTIONS",
        contentType: getContentTypeForKey(key),
        valueLength: value.length,
        preview: value.slice(0, 120) + (value.length > 120 ? "..." : ""),
      });
    }

    // Raw subscription / file response
    return new Response(value, {
      status: 200,
      headers: {
        "Content-Type": getContentTypeForKey(key),
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Subscription-Function": WORKER_VERSION,
      },
    });
  },
};
