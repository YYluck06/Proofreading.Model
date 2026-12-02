/**
 * Node/Hono server for the screening engine.
 *
 * The API is the same contract as the Cloudflare Worker (apps/worker), so the
 * shipped front-end and the parity tests keep working unchanged. What this
 * server adds for a single-host deployment:
 *
 *   - static assets served straight from disk (no Cloudflare ASSETS binding),
 *   - a per-IP token bucket on /api/evaluate (the Worker relies on the edge),
 *   - optional HTTP basic auth in front of everything but /health,
 *   - one JSON log line per request (never the answers themselves),
 *   - graceful shutdown on SIGTERM so container restarts do not cut requests.
 *
 * Privacy: answers are held only for the duration of a request. Nothing is
 * logged, cached or written to disk.
 */

import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { Context, Next } from "hono";

import { CONFIG } from "../../worker/src/generated/config.js";
import { ScoringError, evaluate } from "../../worker/src/engine.js";
import type { AnswerMap, Evaluation } from "../../worker/src/types.js";

const SERVICE = "proofreading-risk-server";
const VERSION = "2.1.0";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ANSWER_KEYS = 200;

const PORT = Number(process.env.PORT ?? 8787);
const ENVIRONMENT = process.env.ENVIRONMENT ?? "production";
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);
const BASIC_USER = process.env.BASIC_AUTH_USER ?? "";
const BASIC_PASS = process.env.BASIC_AUTH_PASS ?? "";
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MIN ?? 30);

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "geolocation=(), microphone=(), camera=()",
};

/* ------------------------------------------------------------------ */
/* rate limiting: fixed-window counter per client, in memory           */
/* ------------------------------------------------------------------ */

const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string): { limited: boolean; retryAfter: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + windowMs });
    return { limited: false, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > RATE_LIMIT) {
    return { limited: true, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { limited: false, retryAfter: 0 };
}

// keep the map from growing without bound on a long-lived process
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of hits) {
    if (entry.resetAt <= now) hits.delete(ip);
  }
}, 60_000).unref();

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function clientIp(c: Context): string {
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  const real = c.req.header("x-real-ip");
  if (real) return real;
  return "unknown";
}

function corsHeaders(c: Context): Record<string, string> {
  const origin = c.req.header("origin");
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    vary: "origin",
  };
}

function jsonBody(c: Context, body: unknown, status = 200, extra: Record<string, string> = {}) {
  return c.body(JSON.stringify(body, null, 2), status as never, {
    ...SECURITY_HEADERS,
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...extra,
  });
}

function fail(c: Context, code: string, message: string, status: number) {
  return jsonBody(c, { error: { code, message } }, status, corsHeaders(c));
}

function publicQuestionnaire() {
  return {
    questionnaire_version: CONFIG.questionnaire_version,
    engine_version: CONFIG.engine_version,
    title: CONFIG.title,
    description: CONFIG.description,
    scale: CONFIG.scale,
    sections: CONFIG.sections,
    groups: CONFIG.groups,
    thresholds: CONFIG.thresholds,
    coverage_floor: CONFIG.coverage_floor,
    neutral_coefficient: CONFIG.neutral_coefficient,
    protection_cap: CONFIG.protection_cap,
    alerts: CONFIG.alerts,
    roles: [...new Set(Object.values(CONFIG.calibration.maps).flatMap((byRole) => Object.keys(byRole)))].sort(),
    default_role: CONFIG.calibration.default_role,
    disclaimer: CONFIG.disclaimer,
  };
}

function readAnswers(payload: unknown): { answers: AnswerMap; role?: string } {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ScoringError("request body must be a JSON object");
  }
  const record = payload as Record<string, unknown>;
  const answers = record.answers;
  if (answers === null || answers === undefined || typeof answers !== "object" || Array.isArray(answers)) {
    throw new ScoringError("'answers' must be an object keyed by item key");
  }
  const keys = Object.keys(answers as Record<string, unknown>);
  if (keys.length > MAX_ANSWER_KEYS) {
    throw new ScoringError(`'answers' has more than ${MAX_ANSWER_KEYS} entries`);
  }
  const role = record.role;
  if (role !== undefined && typeof role !== "string") {
    throw new ScoringError("'role' must be a string");
  }
  return { answers: answers as AnswerMap, role: role as string | undefined };
}

/* ------------------------------------------------------------------ */
/* app                                                                 */
/* ------------------------------------------------------------------ */

const app = new Hono();

// request id + one JSON log line per request (no payloads, no answers)
app.use("*", async (c: Context, next: Next) => {
  const started = performance.now();
  const requestId = crypto.randomUUID();
  c.header("x-request-id", requestId);
  await next();
  const line = {
    ts: new Date().toISOString(),
    level: c.res.status >= 500 ? "error" : "info",
    request_id: requestId,
    method: c.req.method,
    path: new URL(c.req.url).pathname,
    status: c.res.status,
    ms: Math.round(performance.now() - started),
  };
  process.stdout.write(JSON.stringify(line) + "\n");
});

// optional basic auth, everything but /health
app.use("*", async (c: Context, next: Next) => {
  if (!BASIC_USER || new URL(c.req.url).pathname === "/health") return next();
  const header = c.req.header("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const index = decoded.indexOf(":");
    const user = decoded.slice(0, index);
    const pass = decoded.slice(index + 1);
    if (user === BASIC_USER && pass === BASIC_PASS) return next();
  }
  return c.body("Authentication required", 401, {
    ...SECURITY_HEADERS,
    "www-authenticate": 'Basic realm="Proofreading.Model", charset="UTF-8"',
  });
});

app.options("*", (c: Context) => c.body(null, 204, { ...SECURITY_HEADERS, ...corsHeaders(c) }));

app.get("/health", (c: Context) =>
  jsonBody(c, {
    status: "ok",
    service: SERVICE,
    version: VERSION,
    environment: ENVIRONMENT,
    questionnaire_version: CONFIG.questionnaire_version,
    engine_version: CONFIG.engine_version,
    utc: new Date().toISOString(),
  }),
);

app.get("/api/questionnaire", (c: Context) =>
  jsonBody(c, publicQuestionnaire(), 200, { ...corsHeaders(c), "cache-control": "public, max-age=300" }),
);

app.post("/api/evaluate", async (c: Context) => {
  const { limited, retryAfter } = rateLimited(clientIp(c));
  if (limited) {
    return c.body(
      JSON.stringify({ error: { code: "rate_limited", message: "Too many evaluations, slow down" } }),
      429,
      {
        ...SECURITY_HEADERS,
        "content-type": "application/json; charset=utf-8",
        "retry-after": String(retryAfter),
        ...corsHeaders(c),
      },
    );
  }

  const contentType = (c.req.header("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return fail(c, "unsupported_media_type", "Content-Type must be application/json", 415);
  }

  const declared = Number(c.req.header("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return fail(c, "payload_too_large", `Request body exceeds ${MAX_BODY_BYTES} bytes`, 413);
  }

  const text = await c.req.text();
  if (text.length > MAX_BODY_BYTES) {
    return fail(c, "payload_too_large", `Request body exceeds ${MAX_BODY_BYTES} bytes`, 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return fail(c, "invalid_json", "Request body is not valid JSON", 400);
  }

  try {
    const { answers, role } = readAnswers(payload);
    const evaluation: Evaluation = await evaluate(CONFIG, answers, { role });
    return jsonBody(c, evaluation, 200, corsHeaders(c));
  } catch (error) {
    if (error instanceof ScoringError) {
      return fail(c, "invalid_answers", error.message, 422);
    }
    return fail(c, "internal_error", "The evaluation could not be completed", 500);
  }
});

app.all("/api/*", (c: Context) => fail(c, "not_found", `No API route for ${new URL(c.req.url).pathname}`, 404));

// static UI shipped with the Worker
app.use("/*", serveStatic({ root: "./public" }));
app.use("/*", serveStatic({ root: "./public", path: "index.html" }));

const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
  process.stdout.write(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "info",
      msg: "listening",
      port: info.port,
      environment: ENVIRONMENT,
      auth: BASIC_USER ? "basic" : "none",
      rate_limit_per_min: RATE_LIMIT,
    }) + "\n",
  );
});

function shutdown(signal: string) {
  process.stdout.write(JSON.stringify({ ts: new Date().toISOString(), level: "info", msg: "shutdown", signal }) + "\n");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
