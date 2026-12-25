import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export interface RateLimitOptions {
  limit: number;
  windowMs: number; // e.g. 60000 for 1 minute
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  retryAfterSeconds: number;
}

interface WindowBucket {
  timestamps: number[];
}

/**
 * In-memory fallback store. Only used when the shared DB counter is
 * unavailable (unit tests without the Prisma model, or a transient DB error) —
 * it is per-process and therefore NOT sufficient on serverless by itself.
 */
const memoryStore = new Map<string, WindowBucket>();

// Periodic cleanup of stale keys every 5 minutes
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of memoryStore.entries()) {
      bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < 120000);
      if (bucket.timestamps.length === 0) {
        memoryStore.delete(key);
      }
    }
  }, 300000).unref?.();
}

/**
 * Extracts the client IP, preferring platform-injected headers over
 * client-controlled ones. For a chained `x-forwarded-for`, the rightmost
 * entry is the one appended by the trusted proxy (left entries can be spoofed).
 */
export function getClientIp(request: NextRequest): string {
  const headers = request.headers;

  // Set by Vercel's edge network; not client-spoofable on Vercel deployments.
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0].trim();
    if (first) return first;
  }

  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  const realIp = headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const trustedLast = parts[parts.length - 1];
    if (trustedLast) return trustedLast;
  }

  return "127.0.0.1";
}

/** Sliding-window in-memory fallback (kept for tests and DB-outage resilience). */
function checkMemoryRateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const windowStart = now - options.windowMs;

  let bucket = memoryStore.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    memoryStore.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= options.limit) {
    const oldestTimestamp = bucket.timestamps[0] || now;
    const resetMs = Math.max(0, oldestTimestamp + options.windowMs - now);
    const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));
    return { success: false, limit: options.limit, remaining: 0, resetMs, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  const remaining = Math.max(0, options.limit - bucket.timestamps.length);
  return {
    success: true,
    limit: options.limit,
    remaining,
    resetMs: options.windowMs,
    retryAfterSeconds: Math.ceil(options.windowMs / 1000),
  };
}

type RateLimitModel = {
  findUnique: (args: { where: { key: string } }) => Promise<{ count: number; resetAt: Date | string } | null>;
  upsert: (args: {
    where: { key: string };
    create: { key: string; count: number; resetAt: Date };
    update: { count: number; resetAt: Date };
  }) => Promise<unknown>;
  update: (args: { where: { key: string }; data: { count: { increment: number } } }) => Promise<{ count: number }>;
  deleteMany?: (args: { where: { resetAt: { lt: Date } } }) => Promise<unknown>;
};

function getRateLimitModel(): RateLimitModel | null {
  const model = (prisma as unknown as { rateLimitCounter?: RateLimitModel }).rateLimitCounter;
  return model && typeof model.findUnique === "function" ? model : null;
}

let lastCleanupAt = 0;

/** Fixed-window counter stored in Turso so all serverless instances share it. */
async function checkSharedRateLimit(
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult | null> {
  const model = getRateLimitModel();
  if (!model) return null;

  const now = Date.now();
  try {
    const existing = await model.findUnique({ where: { key } });
    const existingResetAt = existing ? new Date(existing.resetAt).getTime() : 0;

    if (!existing || existingResetAt <= now) {
      const resetAt = new Date(now + options.windowMs);
      await model.upsert({
        where: { key },
        create: { key, count: 1, resetAt },
        update: { count: 1, resetAt },
      });

      // Opportunistic cleanup of expired windows (throttled per instance).
      if (now - lastCleanupAt > 60_000) {
        lastCleanupAt = now;
        try {
          await model.deleteMany?.({ where: { resetAt: { lt: new Date(now - 60_000) } } });
        } catch {
          // cleanup is best-effort
        }
      }

      return {
        success: true,
        limit: options.limit,
        remaining: Math.max(0, options.limit - 1),
        resetMs: options.windowMs,
        retryAfterSeconds: Math.ceil(options.windowMs / 1000),
      };
    }

    const resetMs = Math.max(0, existingResetAt - now);
    if (existing.count >= options.limit) {
      return {
        success: false,
        limit: options.limit,
        remaining: 0,
        resetMs,
        retryAfterSeconds: Math.max(1, Math.ceil(resetMs / 1000)),
      };
    }

    const updated = await model.update({
      where: { key },
      data: { count: { increment: 1 } },
    });
    return {
      success: true,
      limit: options.limit,
      remaining: Math.max(0, options.limit - updated.count),
      resetMs,
      retryAfterSeconds: Math.max(1, Math.ceil(resetMs / 1000)),
    };
  } catch (error) {
    console.warn("Shared rate limiter unavailable; using in-memory fallback:", error);
    return null;
  }
}

/**
 * Checks and increments rate limit for a given key. Uses the shared Turso
 * fixed-window counter in production and falls back to an in-memory sliding
 * window only if the shared store cannot be used.
 */
export async function checkRateLimit(
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const shared = await checkSharedRateLimit(key, options);
  if (shared) return shared;
  return checkMemoryRateLimit(key, options);
}

/**
 * Creates standard HTTP 429 Too Many Requests response with RFC rate limit headers.
 */
export function createRateLimitResponse(result: RateLimitResult): NextResponse {
  const resetTimestamp = Math.ceil((Date.now() + result.resetMs) / 1000);

  return NextResponse.json(
    {
      error: "Too Many Requests",
      message: `Rate limit exceeded. Please retry in ${result.retryAfterSeconds} seconds.`,
      retryAfter: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(resetTimestamp),
        "Retry-After": String(result.retryAfterSeconds),
      },
    }
  );
}

/**
 * Clear the in-memory fallback store (used for test isolation).
 */
export function _resetRateLimitStore(): void {
  memoryStore.clear();
  lastCleanupAt = 0;
}
