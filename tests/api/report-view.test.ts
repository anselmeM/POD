import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: { project: { updateMany: vi.fn() } },
}));

import { prisma } from "@/lib/prisma";
import { createReportToken } from "@/lib/report-token";
import { POST as recordView } from "@/app/api/report/[token]/view/route";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

const req = () => new NextRequest("http://localhost:3000/api/report/token/view", { method: "POST" });
const params = (token: string) => ({ params: Promise.resolve({ token }) });

describe("POST /api/report/[token]/view", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setEnv("REPORT_TOKEN_SECRET", "test-report-secret-0123456789");
    (prisma.project.updateMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
  });
  afterEach(() => setEnv("REPORT_TOKEN_SECRET", undefined));

  it("ignores invalid or expired tokens without touching the database", async () => {
    const res = await recordView(req(), params("not-a-token"));
    expect(res.status).toBe(204);
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("increments the view counter for the token's project and version", async () => {
    const token = createReportToken("proj-1", 30, 2)!;
    const res = await recordView(req(), params(token));
    expect(res.status).toBe(204);

    const call = (prisma.project.updateMany as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.where).toEqual({ id: "proj-1", reportTokenVersion: 2 });
    expect(call.data.reportViewCount).toEqual({ increment: 1 });
    expect(call.data.reportLastViewedAt).toBeInstanceOf(Date);
  });

  it("does not bump views when the link version was revoked (update count 0)", async () => {
    (prisma.project.updateMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 0 });
    const res = await recordView(req(), params(createReportToken("proj-1", 30, 1)!));
    expect(res.status).toBe(204);
    expect(prisma.project.updateMany).toHaveBeenCalledTimes(1);
  });
});
