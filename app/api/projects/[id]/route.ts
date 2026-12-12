/**
 * DELETE /api/projects/[id] — permanently delete a client concept and all of
 * its validation data (experiments, variants, landing pages, leads, signal
 * events, AI insights). Used when a client asks for data deletion after a
 * sprint, or to purge a mistake.
 *
 * Auth: owner/admin of the project's workspace. Cross-tenant ids → 404.
 * Deletion is ordered child → parent inside one transaction.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { hasRole, type WorkspaceRole } from "@/lib/rbac";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasRole(ctx.role as WorkspaceRole, "admin")) {
    return NextResponse.json(
      { error: "Forbidden: only owners or admins can delete projects" },
      { status: 403 }
    );
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Project id is required" }, { status: 400 });
  }

  const project = await prisma.project.findFirst({
    where: { id, workspaceId: ctx.workspace.id },
    select: { id: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found in your workspace" }, { status: 404 });
  }

  try {
    await prisma.$transaction([
      prisma.signalEvent.deleteMany({
        where: { experiment: { projectId: project.id } },
      }),
      prisma.lead.deleteMany({
        where: { experiment: { projectId: project.id } },
      }),
      prisma.aIInsight.deleteMany({
        where: { experiment: { projectId: project.id } },
      }),
      prisma.variant.deleteMany({
        where: { experiment: { projectId: project.id } },
      }),
      prisma.landingPage.deleteMany({ where: { projectId: project.id } }),
      prisma.experiment.deleteMany({ where: { projectId: project.id } }),
      prisma.project.delete({ where: { id: project.id } }),
    ]);

    return NextResponse.json({ success: true, deletedProjectId: project.id });
  } catch (error) {
    console.error("Failed to delete project:", error);
    return NextResponse.json({ error: "Failed to delete project" }, { status: 500 });
  }
}
