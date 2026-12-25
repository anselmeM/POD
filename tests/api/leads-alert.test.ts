import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    lead: { create: vi.fn() },
    experiment: { findUnique: vi.fn(), findFirst: vi.fn() },
    workspace: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(), leadAlertEmail: vi.fn(() => ({ subject: "s", text: "t" })) }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { createNotification } from "@/lib/notifications";
import { POST as captureLead } from "@/app/api/leads/route";

function req(body: unknown) {
  return new NextRequest("http://localhost:3000/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify(body),
  });
}

const validLead = {
  experimentId: "exp-1",
  name: "Jane Doe",
  email: "jane@acme.example",
  company: "Acme Robotics",
  intentScore: 88,
};

describe("POST /api/leads — workspace-scoped alerts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-1", email: "team@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
    (prisma.experiment.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "exp-1",
    });
    (prisma.lead.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: "lead-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })
    );
    (prisma.experiment.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      project: { name: "Acme Robotics — Copilot", workspaceId: "ws-1" },
    });
    (prisma.workspace.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "ws-1",
      ownerId: "usr-owner",
      owner: { email: "owner@example.com" },
    });
  });

  it("notifies the workspace owner in-app (not a global null-user notification)", async () => {
    const res = await captureLead(req(validLead));
    expect(res.status).toBe(201);
    const leadData = (prisma.lead.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(leadData.id).toMatch(/^lead-\d+-[a-z0-9]+$/);
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "usr-owner",
        workspaceId: "ws-1",
        type: "lead",
        title: "New lead: Jane Doe",
      })
    );
    const arg = (createNotification as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(arg.message).toContain("Acme Robotics — Copilot");
    expect(arg.message).toContain("0/100");
  });

  it("requires authentication and workspace ownership of the experiment", async () => {
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    expect((await captureLead(req(validLead))).status).toBe(401);

    (prisma.experiment.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    const res = await captureLead(req(validLead));
    expect(res.status).toBe(404);
    expect(prisma.lead.create).not.toHaveBeenCalled();
  });

  it("ignores client-supplied id, intent score and status", async () => {
    await captureLead(
      req({ ...validLead, id: "forged-id", status: "qualified", intentScore: 100 })
    );
    const leadData = (prisma.lead.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(leadData.id).not.toBe("forged-id");
    expect(leadData.intentScore).toBe(0);
    expect(leadData.status).toBe("new");
  });

  it("still captures the lead when the alert lookup fails", async () => {
    (prisma.experiment.findUnique as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("db down")
    );
    const res = await captureLead(req(validLead));
    expect(res.status).toBe(201);
    expect(createNotification).not.toHaveBeenCalled();
  });

  it("rejects leads without an email", async () => {
    const res = await captureLead(req({ ...validLead, email: "" }));
    expect(res.status).toBe(400);
  });
});
