import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeExperiment } from "@/lib/serialize";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { hasRole, type WorkspaceRole } from "@/lib/rbac";

/** GET /api/experiments/[id] — get a single experiment with variants (requires auth & workspace check) */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getAuthenticatedWorkspace(request);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const resolvedParams = await params;
    const id = resolvedParams?.id;
    if (!id || id === "undefined") {
      return NextResponse.json({ error: "Experiment ID is required" }, { status: 400 });
    }

    const experiment = await prisma.experiment.findUnique({
      where: { id },
      include: {
        variants: true,
        project: true,
        landingPages: true,
        leads: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!experiment) {
      return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
    }

    // Verify workspace ownership or membership
    if (experiment.project && experiment.project.workspaceId !== ctx.workspace.id) {
      const hasAccess = ctx.user?.id
        ? await prisma.workspaceMember.findFirst({
            where: { workspaceId: experiment.project.workspaceId, userId: ctx.user.id },
          })
        : null;
      if (!hasAccess) {
        return NextResponse.json({ error: "Experiment not found in this workspace" }, { status: 404 });
      }
    }

    return NextResponse.json({ data: serializeExperiment(experiment) });
  } catch (e) {
    console.error("Failed to fetch experiment:", e);
    return NextResponse.json({ error: "Failed to fetch experiment" }, { status: 500 });
  }
}

const EXPERIMENT_STATUSES = ["draft", "running", "paused", "completed", "winner"] as const;

/** PATCH /api/experiments/[id] — update an experiment (requires auth, workspace check, member+) */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const existing = await prisma.experiment.findUnique({
      where: { id },
      include: { project: true },
    });

    if (!existing || existing.project.workspaceId !== ctx.workspace.id) {
      return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
    }

    // Allowlist + validate editable fields. Telemetry metrics (traffic,
    // conversions, rates, high-intent counts) are server-derived from public
    // events only — clients must never be able to overwrite evidence.
    const data: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
      data.name = name;
    }
    if (body.status !== undefined) {
      if (
        typeof body.status !== "string" ||
        !(EXPERIMENT_STATUSES as readonly string[]).includes(body.status)
      ) {
        return NextResponse.json(
          { error: `Invalid status. Allowed: ${EXPERIMENT_STATUSES.join(", ")}` },
          { status: 400 }
        );
      }
      data.status = body.status;
    }
    if (body.budget !== undefined) {
      const budget = Number(body.budget);
      if (!Number.isFinite(budget) || budget < 0) {
        return NextResponse.json({ error: "budget must be a non-negative number" }, { status: 400 });
      }
      data.budget = Math.round(budget);
    }
    if (body.channel !== undefined) {
      if (!Array.isArray(body.channel) || !body.channel.every((c) => typeof c === "string")) {
        return NextResponse.json({ error: "channel must be an array of strings" }, { status: 400 });
      }
      data.channel = JSON.stringify(body.channel);
    }
    for (const key of ["startDate", "endDate"] as const) {
      if (body[key] !== undefined) {
        if (body[key] === null || body[key] === "") {
          data[key] = null;
        } else {
          const date = new Date(String(body[key]));
          if (Number.isNaN(date.getTime())) {
            return NextResponse.json({ error: `${key} must be a valid date or null` }, { status: 400 });
          }
          data[key] = date;
        }
      }
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No supported fields provided" }, { status: 400 });
    }

    const experiment = await prisma.experiment.update({
      where: { id },
      data,
      include: { variants: true },
    });

    return NextResponse.json({ data: serializeExperiment(experiment) });
  } catch (e) {
    console.error("Failed to update experiment:", e);
    return NextResponse.json({ error: "Failed to update experiment" }, { status: 500 });
  }
}

/** DELETE /api/experiments/[id] — delete an experiment (requires admin+ in workspace) */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  try {
    const existing = await prisma.experiment.findUnique({
      where: { id },
      include: { project: true },
    });

    if (!existing || existing.project.workspaceId !== ctx.workspace.id) {
      return NextResponse.json({ error: "Experiment not found" }, { status: 404 });
    }

    // Role check: only admin or owner in the workspace can delete
    if (!hasRole(ctx.role as WorkspaceRole, "admin")) {
      return NextResponse.json({ error: "Forbidden: admin role required" }, { status: 403 });
    }

    await prisma.experiment.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Failed to delete experiment:", e);
    return NextResponse.json({ error: "Failed to delete experiment" }, { status: 500 });
  }
}
