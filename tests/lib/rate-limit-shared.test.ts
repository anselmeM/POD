import { describe, it, expect, vi, beforeEach } from "vitest";

type CounterRow = { key: string; count: number; resetAt: Date };

const rows = new Map<string, CounterRow>();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    rateLimitCounter: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) => rows.get(where.key) ?? null),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { key: string };
          create: CounterRow;
          update: { count: number; resetAt: Date };
        }) => {
          if (!rows.has(where.key)) rows.set(where.key, { ...create });
          else rows.set(where.key, { ...rows.get(where.key)!, ...update });
          return rows.get(where.key);
        }
      ),
      update: vi.fn(async ({ where }: { where: { key: string } }) => {
        const row = rows.get(where.key)!;
        row.count += 1;
        rows.set(where.key, row);
        return { count: row.count };
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  },
}));

import { checkRateLimit, _resetRateLimitStore } from "@/lib/rate-limit";

describe("shared (DB-backed) rate limiter", () => {
  beforeEach(() => {
    rows.clear();
    _resetRateLimitStore();
  });

  it("tracks a fixed window in the shared store and blocks past the limit", async () => {
    const opts = { limit: 3, windowMs: 60_000 };
    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push(await checkRateLimit("track:203.0.113.9", opts));
    }

    expect(results.map((r) => r.success)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
    expect(rows.get("track:203.0.113.9")?.count).toBe(3);
  });

  it("resets the counter once the window expires", async () => {
    rows.set("ai:ws-1", { key: "ai:ws-1", count: 20, resetAt: new Date(Date.now() - 1000) });
    const result = await checkRateLimit("ai:ws-1", { limit: 20, windowMs: 60_000 });
    expect(result.success).toBe(true);
    expect(result.remaining).toBe(19);
    expect(rows.get("ai:ws-1")?.count).toBe(1);
  });
});
