import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    workspace: { findUnique: vi.fn(), delete: vi.fn() },
    workspaceMember: { findFirst: vi.fn() },
    project: { findMany: vi.fn(), deleteMany: vi.fn() },
    signalEvent: { deleteMany: vi.fn() },
    lead: { deleteMany: vi.fn() },
    aIInsight: { deleteMany: vi.fn() },
    variant: { deleteMany: vi.fn() },
    landingPage: { deleteMany: vi.fn() },
    experiment: { deleteMany: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DELETE as deleteWorkspace } from "@/app/api/workspaces/[id]/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;

describe("DELETE /api/workspaces/[id] — purges client project data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fn(auth).mockResolvedValue({ user: { email: "owner@example.com" } });
    fn(prisma.user.findUnique).mockResolvedValue({ id: "usr-1", email: "owner@example.com" });
    fn(prisma.workspace.findUnique).mockResolvedValue({ id: "ws-1", ownerId: "usr-1" });
    fn(prisma.workspaceMember.findFirst).mockResolvedValue({ role: "owner" });
    fn(prisma.project.findMany).mockResolvedValue([{ id: "proj-1" }, { id: "proj-2" }]);
    fn(prisma.$transaction).mockImplementation(async (ops: unknown[]) => ops);
  });

  it("deletes projects, leads, pages, signals and insights in the same transaction", async () => {
    const req = new NextRequest("http://localhost:3000/api/workspaces/ws-1", { method: "DELETE" });
    const res = await deleteWorkspace(req, { params: Promise.resolve({ id: "ws-1" }) });
    expect(res.status).toBe(200);

    const scope = { experiment: { projectId: { in: ["proj-1", "proj-2"] } } };
    expect(prisma.signalEvent.deleteMany).toHaveBeenCalledWith({ where: scope });
    expect(prisma.lead.deleteMany).toHaveBeenCalledWith({ where: scope });
    expect(prisma.aIInsight.deleteMany).toHaveBeenCalledWith({ where: scope });
    expect(prisma.variant.deleteMany).toHaveBeenCalledWith({ where: scope });
    expect(prisma.landingPage.deleteMany).toHaveBeenCalledWith({
      where: { projectId: { in: ["proj-1", "proj-2"] } },
    });
    expect(prisma.experiment.deleteMany).toHaveBeenCalledWith({
      where: { projectId: { in: ["proj-1", "proj-2"] } },
    });
    expect(prisma.project.deleteMany).toHaveBeenCalledWith({ where: { workspaceId: "ws-1" } });
    expect(prisma.workspace.delete).toHaveBeenCalledWith({ where: { id: "ws-1" } });
    // All deletes run inside one transaction array.
    expect(fn(prisma.$transaction).mock.calls[0][0]).toHaveLength(8);
  });

  it("rejects non-owners without deleting anything", async () => {
    fn(prisma.workspaceMember.findFirst).mockResolvedValue(null);
    fn(prisma.workspace.findUnique).mockResolvedValue({ id: "ws-1", ownerId: "usr-owner" });
    const req = new NextRequest("http://localhost:3000/api/workspaces/ws-1", { method: "DELETE" });
    const res = await deleteWorkspace(req, { params: Promise.resolve({ id: "ws-1" }) });
    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
