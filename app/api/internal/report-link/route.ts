import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { createReportToken, isReportSigningConfigured } from "@/lib/report-token";

/**
 * GET /api/internal/report-link?projectId=… — mint a client report link.
 * Auth + workspace-scoped: the project must belong to the caller's workspace.
 */
export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isReportSigningConfigured()) {
    return NextResponse.json(
      { error: "Report links are not configured (REPORT_TOKEN_SECRET missing)." },
      { status: 503 }
    );
  }

  const projectId = request.nextUrl.searchParams.get("projectId") || "";
  if (!projectId) {
    return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, workspaceId: ctx.workspace.id },
    select: { id: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found in your workspace" }, { status: 404 });
  }

  const token = createReportToken(project.id);
  if (!token) {
    return NextResponse.json({ error: "Failed to create report link" }, { status: 500 });
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
  return NextResponse.json({ url: `${appUrl}/r/${token}` });
}
