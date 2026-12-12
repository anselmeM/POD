import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => {
  const prisma = {
    project: { findFirst: vi.fn(), delete: vi.fn() },
    signalEvent: { deleteMany: vi.fn() },
    lead: { deleteMany: vi.fn() },
    aIInsight: { deleteMany: vi.fn() },
    variant: { deleteMany: vi.fn() },
    landingPage: { deleteMany: vi.fn() },
    experiment: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
  };
  (prisma.$transaction as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (ops: unknown[]) => ops);
  return { prisma };
});
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { DELETE as deleteProject } from "@/app/api/projects/[id]/route";

const req = () => new NextRequest("http://localhost:3000/api/projects/proj-1", { method: "DELETE" });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

function mockRole(role: string) {
  (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    user: { id: "usr-1", email: "a@example.com" },
    workspace: { id: "ws-1", name: "WS", plan: "trial" },
    role,
  });
}

describe("DELETE /api/projects/[id] — client data purge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRole("owner");
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "proj-1" });
  });

  it("returns 401 when unauthenticated", async () => {
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await deleteProject(req(), params("proj-1"));
    expect(res.status).toBe(401);
  });

  it("returns 403 for plain members", async () => {
    mockRole("member");
    const res = await deleteProject(req(), params("proj-1"));
    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns 404 for a project outside the caller's workspace", async () => {
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await deleteProject(req(), params("proj-other"));
    expect(res.status).toBe(404);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "proj-other", workspaceId: "ws-1" } })
    );
    expect(prisma.project.delete).not.toHaveBeenCalled();
  });

  it("deletes children before the project in one transaction", async () => {
    const res = await deleteProject(req(), params("proj-1"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const ops = (prisma.$transaction as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(ops).toHaveLength(7);
    expect(prisma.project.delete).toHaveBeenCalledWith({ where: { id: "proj-1" } });
    expect(prisma.lead.deleteMany).toHaveBeenCalledWith({
      where: { experiment: { projectId: "proj-1" } },
    });
  });
});
