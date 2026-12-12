import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workspace: { findUnique: vi.fn(), findFirst: vi.fn() },
    project: { create: vi.fn(), findFirst: vi.fn() },
    experiment: { create: vi.fn() },
    landingPage: { findUnique: vi.fn(), create: vi.fn(), count: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { POST as intakePost } from "@/app/api/internal/intake/route";

const SECRET = "test-internal-secret-123";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

function makeReq(body: unknown, secret?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  if (secret) headers.set("x-internal-secret", secret);
  return new NextRequest("http://localhost:3000/api/internal/intake", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const validBody = {
  clientName: "Acme Robotics",
  contactName: "Jane Doe",
  contactEmail: "jane@acme.example",
  concept: "Ops Reporting Copilot",
  source: "mvp-calculator",
};

describe("POST /api/internal/intake (FirstMileDev lead → project)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setEnv("INTERNAL_SECRET", SECRET);
    setEnv("INTERNAL_WORKSPACE_ID", undefined);
    (prisma.workspace.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "ws-internal" });
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (prisma.project.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "proj-intake", ...data })
    );
    (prisma.experiment.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ ...data })
    );
    (prisma.landingPage.count as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(0);
    (prisma.landingPage.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (prisma.landingPage.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "lp-intake", ...data })
    );
  });

  afterEach(() => {
    setEnv("INTERNAL_SECRET", undefined);
    setEnv("INTERNAL_WORKSPACE_ID", undefined);
  });

  it("returns 503 when INTERNAL_SECRET is not configured (fails closed)", async () => {
    setEnv("INTERNAL_SECRET", undefined);
    const res = await intakePost(makeReq(validBody, SECRET));
    expect(res.status).toBe(503);
    expect(prisma.project.create).not.toHaveBeenCalled();
  });

  it("returns 401 for missing or wrong secret", async () => {
    const missing = await intakePost(makeReq(validBody));
    expect(missing.status).toBe(401);
    const wrong = await intakePost(makeReq(validBody, "wrong-secret"));
    expect(wrong.status).toBe(401);
    expect(prisma.project.create).not.toHaveBeenCalled();
  });

  it("returns 400 listing missing fields", async () => {
    const res = await intakePost(makeReq({ clientName: "Acme" }, SECRET));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("contactEmail");
    expect(json.error).toContain("concept");
  });

  it("creates project + experiment + draft page with intake metadata in the description", async () => {
    const res = await intakePost(makeReq(validBody, SECRET));
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.projectId).toBe("proj-intake");
    expect(json.landingPageSlug).toBe("acme-robotics-ops-reporting-copilot".slice(0, 48));
    expect(json.dashboardUrl).toContain(`/dashboard/experiments/${json.experimentId}`);

    expect(prisma.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workspaceId: "ws-internal",
          name: "Acme Robotics — Ops Reporting Copilot",
        }),
      })
    );
    const projectData = (prisma.project.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(projectData.description).toContain("Client: Acme Robotics");
    expect(projectData.description).toContain("jane@acme.example");
    expect(projectData.description).toContain("Source: mvp-calculator");

    const pageData = (prisma.landingPage.create as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].data;
    expect(pageData.status).toBe("draft");
    expect(pageData.experimentId).toBe(json.experimentId);
  });

  it("uses INTERNAL_WORKSPACE_ID when set and valid", async () => {
    setEnv("INTERNAL_WORKSPACE_ID", "ws-explicit");
    (prisma.workspace.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "ws-explicit" });
    const res = await intakePost(makeReq(validBody, SECRET));
    expect(res.status).toBe(201);
    expect(prisma.project.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ workspaceId: "ws-explicit" }) })
    );
  });

  it("returns the existing project for duplicate submissions inside 10 minutes", async () => {
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "proj-existing",
      experiments: [{ id: "exp-existing" }],
      landingPages: [{ slug: "existing-slug" }],
    });
    const res = await intakePost(makeReq(validBody, SECRET));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.deduped).toBe(true);
    expect(json.projectId).toBe("proj-existing");
    expect(json.experimentId).toBe("exp-existing");
    expect(json.landingPageSlug).toBe("existing-slug");
    expect(json.dashboardUrl).toContain("/dashboard/experiments/exp-existing");
    expect(prisma.project.create).not.toHaveBeenCalled();

    const where = (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0].where;
    expect(where.workspaceId).toBe("ws-internal");
    expect(where.clientEmail).toBe("jane@acme.example");
    expect(where.name).toBe("Acme Robotics — Ops Reporting Copilot");
    expect(where.createdAt.gte).toBeInstanceOf(Date);
  });
});
