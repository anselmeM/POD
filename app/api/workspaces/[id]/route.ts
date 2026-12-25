import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteParams = { params: Promise<{ id: string }> };

/** GET /api/workspaces/[id] — get workspace details */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const workspace = await prisma.workspace.findUnique({ where: { id } });
  if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

  // Caller must be a member — workspace names, plans, and billing ids are
  // not enumerable by arbitrary authenticated users.
  const membership = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: user.id },
  });
  if (!membership && workspace.ownerId !== user.id) {
    return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
  }

  return NextResponse.json({ data: workspace });
}

/** PATCH /api/workspaces/[id] — update workspace details */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json();

  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // Verify caller is owner or admin
  const membership = await prisma.workspaceMember.findFirst({
    where: {
      workspaceId: id,
      userId: user.id,
      role: { in: ["owner", "admin"] },
    },
  });

  const workspace = await prisma.workspace.findUnique({ where: { id } });
  if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

  if (!membership && workspace.ownerId !== user.id) {
    return NextResponse.json({ error: "Forbidden: insufficient permissions" }, { status: 403 });
  }

  const updated = await prisma.workspace.update({
    where: { id },
    data: {
      ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
      // NOTE: `plan` is deliberately not patchable here — it changes only via
      // the Stripe webhook lifecycle. Allowing it would let any workspace
      // admin self-upgrade to a paid tier for free.
      ...(body.metaPixelId !== undefined ? { metaPixelId: body.metaPixelId ? String(body.metaPixelId).trim() : null } : {}),
      ...(body.googleAdsId !== undefined ? { googleAdsId: body.googleAdsId ? String(body.googleAdsId).trim() : null } : {}),
      ...(body.linkedinPartnerId !== undefined ? { linkedinPartnerId: body.linkedinPartnerId ? String(body.linkedinPartnerId).trim() : null } : {}),
    },
  });

  return NextResponse.json({ data: updated });
}

/** DELETE /api/workspaces/[id] — delete workspace */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const workspace = await prisma.workspace.findUnique({ where: { id } });
  if (!workspace) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

  const membership = await prisma.workspaceMember.findFirst({
    where: { workspaceId: id, userId: user.id, role: "owner" },
  });

  if (!membership && workspace.ownerId !== user.id) {
    return NextResponse.json({ error: "Forbidden: only workspace owner can delete" }, { status: 403 });
  }

  try {
    // Projects are not FK-related to Workspace: purge their client data
    // (experiments, pages, leads/PII, signals, insights) before deleting the
    // workspace so nothing is orphaned outside the retention policy.
    const projects = await prisma.project.findMany({
      where: { workspaceId: id },
      select: { id: true },
    });
    const projectIds = projects.map((project) => project.id);

    await prisma.$transaction([
      prisma.signalEvent.deleteMany({
        where: { experiment: { projectId: { in: projectIds } } },
      }),
      prisma.lead.deleteMany({
        where: { experiment: { projectId: { in: projectIds } } },
      }),
      prisma.aIInsight.deleteMany({
        where: { experiment: { projectId: { in: projectIds } } },
      }),
      prisma.variant.deleteMany({
        where: { experiment: { projectId: { in: projectIds } } },
      }),
      prisma.landingPage.deleteMany({ where: { projectId: { in: projectIds } } }),
      prisma.experiment.deleteMany({ where: { projectId: { in: projectIds } } }),
      prisma.project.deleteMany({ where: { workspaceId: id } }),
      prisma.workspace.delete({ where: { id } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete workspace:", error);
    return NextResponse.json({ error: "Failed to delete workspace" }, { status: 500 });
  }
}
