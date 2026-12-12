import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: { project: { findFirst: vi.fn(), update: vi.fn() } },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { PATCH as patchProject } from "@/app/api/projects/[id]/route";

function req(body: unknown) {
  return new NextRequest("http://localhost:3000/api/projects/proj-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const params = (id: string) => ({ params: Promise.resolve({ id }) });

function mockRole(role: string) {
  (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    user: { id: "usr-1", email: "a@example.com" },
    workspace: { id: "ws-1", name: "WS", plan: "trial" },
    role,
  });
}

describe("PATCH /api/projects/[id] — engagement fields", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole("owner");
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "proj-1" });
    (prisma.project.update as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "proj-1", ...data })
    );
  });

  it("returns 401 unauthenticated and 403 for members", async () => {
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    expect((await patchProject(req({ stage: "paid" }), params("proj-1"))).status).toBe(401);

    mockRole("member");
    expect((await patchProject(req({ stage: "paid" }), params("proj-1"))).status).toBe(403);
  });

  it("returns 404 for projects outside the workspace", async () => {
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await patchProject(req({ stage: "paid" }), params("proj-x"));
    expect(res.status).toBe(404);
  });

  it("rejects unknown stages and empty payloads", async () => {
    expect((await patchProject(req({ stage: "won" }), params("proj-1"))).status).toBe(400);
    expect((await patchProject(req({}), params("proj-1"))).status).toBe(400);
  });

  it("coerces fee/ad spend to integer cents and dates to Date objects", async () => {
    const res = await patchProject(
      req({
        stage: "paid",
        clientName: "Acme Robotics",
        clientEmail: "BILLING@ACME.EXAMPLE",
        contractRef: "PO-2026-14",
        amountCents: 200000,
        paidAt: "2026-12-12",
        sprintStart: "2026-12-13",
        sprintEnd: null,
        adSpendCents: 25000,
        retentionDeleteAfter: "2027-03-12",
        reportSentAt: "2026-12-12",
        followUpOutcome: "mvp",
      }),
      params("proj-1")
    );
    expect(res.status).toBe(200);
    const data = (prisma.project.update as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(data.stage).toBe("paid");
    expect(data.clientEmail).toBe("billing@acme.example");
    expect(data.amountCents).toBe(200000);
    expect(data.adSpendCents).toBe(25000);
    expect(data.paidAt).toBeInstanceOf(Date);
    expect(data.sprintStart).toBeInstanceOf(Date);
    expect(data.sprintEnd).toBeNull();
    expect(data.retentionDeleteAfter).toBeInstanceOf(Date);
    expect(data.reportSentAt).toBeInstanceOf(Date);
    expect(data.followUpOutcome).toBe("mvp");
  });

  it("rejects negative fees, invalid dates and unknown follow-up outcomes", async () => {
    expect((await patchProject(req({ amountCents: -5 }), params("proj-1"))).status).toBe(400);
    expect((await patchProject(req({ paidAt: "not-a-date" }), params("proj-1"))).status).toBe(400);
    expect((await patchProject(req({ followUpOutcome: "won" }), params("proj-1"))).status).toBe(400);
  });
});
