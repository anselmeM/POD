import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { createReportToken, isReportSigningConfigured } from "@/lib/report-token";
import { hasRole, type WorkspaceRole } from "@/lib/rbac";

function appUrl(request: NextRequest): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  // Ignore the .env.example placeholder — it resolves to an unrelated parked
  // domain. Fall back to the origin that actually served the request.
  if (configured && !/your-domain\.com/i.test(configured)) return configured;
  return request.nextUrl.origin.replace(/\/$/, "");
}

/**
 * GET /api/internal/report-link?projectId=. - mint a client report link for
 * the project's current token version (any workspace member).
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
    select: { id: true, reportTokenVersion: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found in your workspace" }, { status: 404 });
  }

  const token = createReportToken(project.id, undefined, project.reportTokenVersion);
  if (!token) {
    return NextResponse.json({ error: "Failed to create report link" }, { status: 500 });
  }

  return NextResponse.json({
    url: `${appUrl(request)}/r/${token}`,
    version: project.reportTokenVersion,
  });
}

/**
 * POST /api/internal/report-link  body: { projectId }
 *
 * Revokes every previously shared report link (increments token version,
 * resets view tracking) and returns a fresh URL. Owner/admin only.
 */
export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(ctx.role as WorkspaceRole, "admin")) {
    return NextResponse.json(
      { error: "Forbidden: only owners or admins can revoke report links" },
      { status: 403 }
    );
  }
  if (!isReportSigningConfigured()) {
    return NextResponse.json(
      { error: "Report links are not configured (REPORT_TOKEN_SECRET missing)." },
      { status: 503 }
    );
  }

  let body: { projectId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const projectId = String(body.projectId || "").trim();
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

  const updated = await prisma.project.update({
    where: { id: project.id },
    data: {
      reportTokenVersion: { increment: 1 },
      reportViewCount: 0,
      reportLastViewedAt: null,
    },
    select: { reportTokenVersion: true },
  });

  const token = createReportToken(project.id, undefined, updated.reportTokenVersion);
  if (!token) {
    return NextResponse.json({ error: "Failed to create report link" }, { status: 500 });
  }

  return NextResponse.json({
    url: `${appUrl(request)}/r/${token}`,
    version: updated.reportTokenVersion,
  });
}
