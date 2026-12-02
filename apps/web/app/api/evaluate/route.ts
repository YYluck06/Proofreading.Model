import { NextResponse } from "next/server";

import { CONFIG } from "@/engine/generated/config";
import { ScoringError, evaluate } from "@/engine/engine";
import type { AnswerMap } from "@/engine/types";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_ANSWER_KEYS = 200;

/** In-memory fixed-window limiter; the deployment is a single container. */
const hits = new Map<string, { count: number; resetAt: number }>();
const LIMIT = Number(process.env.RATE_LIMIT_PER_MIN ?? 60);

function limited(ip: string): { blocked: boolean; retryAfter: number } {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    return { blocked: false, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > LIMIT) {
    return { blocked: true, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { blocked: false, retryAfter: 0 };
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "unknown";
}

function bad(code: string, message: string, status: number, extra: Record<string, string> = {}) {
  return NextResponse.json({ error: { code, message } }, { status, headers: extra });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const { blocked, retryAfter } = limited(ip);
  if (blocked) {
    return bad("rate_limited", "Too many evaluations, slow down", 429, { "retry-after": String(retryAfter) });
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return bad("unsupported_media_type", "Content-Type must be application/json", 415);
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return bad("payload_too_large", `Request body exceeds ${MAX_BODY_BYTES} bytes`, 413);
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return bad("payload_too_large", `Request body exceeds ${MAX_BODY_BYTES} bytes`, 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return bad("invalid_json", "Request body is not valid JSON", 400);
  }

  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return bad("invalid_answers", "request body must be a JSON object", 422);
  }

  const record = payload as Record<string, unknown>;
  const answers = record.answers;
  if (answers === null || answers === undefined || typeof answers !== "object" || Array.isArray(answers)) {
    return bad("invalid_answers", "'answers' must be an object keyed by item key", 422);
  }
  if (Object.keys(answers as Record<string, unknown>).length > MAX_ANSWER_KEYS) {
    return bad("invalid_answers", `'answers' has more than ${MAX_ANSWER_KEYS} entries`, 422);
  }
  const role = record.role;
  if (role !== undefined && typeof role !== "string") {
    return bad("invalid_answers", "'role' must be a string", 422);
  }

  try {
    const evaluation = await evaluate(CONFIG, answers as AnswerMap, { role: role as string | undefined });
    return NextResponse.json(evaluation, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof ScoringError) {
      return bad("invalid_answers", error.message, 422);
    }
    return bad("internal_error", "The evaluation could not be completed", 500);
  }
}
