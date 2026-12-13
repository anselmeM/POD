import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    workspace: { create: vi.fn() },
    workspaceMember: { create: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";

function mockSession() {
  (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    user: { email: "founder@example.com" },
  });
}

function mockUser(memberships: unknown[]) {
  (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    id: "usr-1",
    email: "founder@example.com",
    name: "Founder",
    image: null,
    memberships,
  });
}

const workspace = { id: "ws-1", name: "WS", plan: "trial", ownerId: "usr-1" };

describe("getAuthenticatedWorkspace — roles fail closed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession();
  });

  it("returns the membership role when valid", async () => {
    mockUser([{ id: "mem-1", workspaceId: "ws-1", userId: "usr-1", role: "admin", workspace }]);
    const ctx = await getAuthenticatedWorkspace();
    expect(ctx?.role).toBe("admin");
    expect(ctx?.workspace.id).toBe("ws-1");
  });

  it("downgrades unknown or missing roles to member (never owner)", async () => {
    mockUser([{ id: "mem-1", workspaceId: "ws-1", userId: "usr-1", role: "superuser", workspace }]);
    expect((await getAuthenticatedWorkspace())?.role).toBe("member");

    mockUser([{ id: "mem-1", workspaceId: "ws-1", userId: "usr-1", role: null, workspace }]);
    expect((await getAuthenticatedWorkspace())?.role).toBe("member");
  });

  it("returns null rather than a phantom workspace when the membership is incomplete", async () => {
    mockUser([{ id: "mem-1", workspaceId: "ws-1", userId: "usr-1", role: "owner", workspace: null }]);
    expect(await getAuthenticatedWorkspace()).toBeNull();
  });

  it("auto-heals a user with no memberships into an owned workspace", async () => {
    mockUser([]);
    (prisma.workspace.create as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(workspace);
    (prisma.workspaceMember.create as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "mem-new",
      workspaceId: "ws-1",
      userId: "usr-1",
      role: "owner",
      workspace,
    });
    const ctx = await getAuthenticatedWorkspace();
    expect(ctx?.role).toBe("owner");
    expect(prisma.workspace.create).toHaveBeenCalled();
  });
});
