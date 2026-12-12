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
import { FOLLOW_UP_OUTCOMES } from "@/lib/engagement";

const STAGES = ["intake", "proposal", "paid", "sprint", "report_due", "delivered", "archived"] as const;

function parseDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function parseCents(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

/**
 * PATCH /api/projects/[id] — update engagement / business-ops fields.
 * Owner/admin only; workspace-scoped; all fields validated + coerced.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRole(ctx.role as WorkspaceRole, "admin")) {
    return NextResponse.json(
      { error: "Forbidden: only owners or admins can edit engagements" },
      { status: 403 }
    );
  }

  const { id } = await params;
  const existing = await prisma.project.findFirst({
    where: { id, workspaceId: ctx.workspace.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Project not found in your workspace" }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.stage !== undefined && !STAGES.includes(String(body.stage) as (typeof STAGES)[number])) {
    return NextResponse.json(
      { error: `Invalid stage. Allowed: ${STAGES.join(", ")}` },
      { status: 400 }
    );
  }

  const data: Record<string, unknown> = {};
  if (body.stage !== undefined) data.stage = String(body.stage);
  if (body.clientName !== undefined) data.clientName = String(body.clientName).trim();
  if (body.clientEmail !== undefined) data.clientEmail = String(body.clientEmail).trim().toLowerCase();
  if (body.contractRef !== undefined) data.contractRef = String(body.contractRef).trim();

  if (body.followUpOutcome !== undefined) {
    const outcome = String(body.followUpOutcome).trim();
    if (!FOLLOW_UP_OUTCOMES.includes(outcome as (typeof FOLLOW_UP_OUTCOMES)[number])) {
      return NextResponse.json(
        { error: `followUpOutcome must be one of: ${FOLLOW_UP_OUTCOMES.map((o) => o || "(empty)").join(", ")}` },
        { status: 400 }
      );
    }
    data.followUpOutcome = outcome;
  }

  const amount = parseCents(body.amountCents);
  if (body.amountCents !== undefined) {
    if (amount === undefined) return NextResponse.json({ error: "amountCents must be a non-negative integer" }, { status: 400 });
    data.amountCents = amount;
  }
  const adSpend = parseCents(body.adSpendCents);
  if (body.adSpendCents !== undefined) {
    if (adSpend === undefined) return NextResponse.json({ error: "adSpendCents must be a non-negative integer" }, { status: 400 });
    data.adSpendCents = adSpend;
  }

  for (const key of ["paidAt", "sprintStart", "sprintEnd", "retentionDeleteAfter", "reportSentAt"] as const) {
    if (body[key] !== undefined) {
      const parsed = parseDate(body[key]);
      if (parsed === undefined) {
        return NextResponse.json({ error: `${key} must be a valid date or null` }, { status: 400 });
      }
      data[key] = parsed;
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "No supported fields provided" }, { status: 400 });
  }

  const updated = await prisma.project.update({ where: { id }, data });
  return NextResponse.json({ data: updated });
}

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
