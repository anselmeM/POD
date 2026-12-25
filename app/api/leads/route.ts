import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeLead } from "@/lib/serialize";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { createNotification } from "@/lib/notifications";
import { sendEmail, leadAlertEmail } from "@/lib/email";
import { resolveAppUrl } from "@/lib/app-url";

interface CapturedLead {
  experimentId: string;
  name: string;
  email: string;
  company: string;
  intentScore: number;
}

/**
 * Workspace-scoped alert for a new lead: in-app notification for the owner
 * (reliable) plus an email when Resend is configured (best effort, after the
 * response). Never throws — lead capture must succeed regardless.
 */
async function dispatchLeadAlert(lead: CapturedLead, origin: string) {
  try {
    const experiment = await prisma.experiment.findUnique({
      where: { id: lead.experimentId },
      select: {
        project: { select: { name: true, workspaceId: true } },
      },
    });
    if (!experiment?.project.workspaceId) return;
    const workspace = await prisma.workspace.findUnique({
      where: { id: experiment.project.workspaceId },
      select: {
        id: true,
        ownerId: true,
        owner: { select: { email: true } },
      },
    });
    if (!workspace) return;

    const projectName = experiment.project.name || "your project";
    await createNotification({
      userId: workspace.ownerId,
      workspaceId: workspace.id,
      type: "lead",
      title: `New lead: ${lead.name}`,
      message: `${lead.name} (${lead.company || lead.email}) — ${projectName}, intent ${lead.intentScore}/100.`,
    });

    const to = workspace.owner?.email;
    if (!to) return;
    const demandUrl = `${resolveAppUrl(origin)}/dashboard/demand`;
    const email = leadAlertEmail({
      projectName,
      leadName: lead.name,
      leadEmail: lead.email,
      company: lead.company,
      intentScore: lead.intentScore,
      demandUrl,
    });
    try {
      after(() => sendEmail({ to, ...email }));
    } catch {
      void sendEmail({ to, ...email });
    }
  } catch (err) {
    console.error("Lead alert dispatch failed:", err);
  }
}

/** GET /api/leads — list all leads scoped to caller's workspace */
export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const experimentId = request.nextUrl.searchParams.get("experimentId");
  const status = request.nextUrl.searchParams.get("status");

  const where: Record<string, unknown> = {
    experiment: {
      project: {
        workspaceId: ctx.workspace.id,
      },
    },
  };
  if (experimentId) where.experimentId = experimentId;
  if (status) where.status = status;

  try {
    const data = await prisma.lead.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ data: data.map(serializeLead), total: data.length });
  } catch (e) {
    console.error("Failed to fetch leads:", e);
    return NextResponse.json({ data: [], total: 0, error: "Failed to fetch leads" });
  }
}

/**
 * POST /api/leads — manually add a lead from the dashboard.
 *
 * Authenticated + workspace-scoped. Public landing-page capture happens via
 * POST /api/track (which enforces attribution/rate limits); this endpoint must
 * never accept anonymous writes or client-chosen ids/scores, otherwise anyone
 * who knows a public experiment id could forge validation evidence.
 */
export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.experimentId) {
    return NextResponse.json({ error: "Experiment ID is required" }, { status: 400 });
  }
  if (!body.name) {
    return NextResponse.json({ error: "Lead name is required" }, { status: 400 });
  }
  if (!body.email) {
    return NextResponse.json({ error: "Lead email is required" }, { status: 400 });
  }

  try {
    // The target experiment must belong to the caller's workspace.
    const experiment = await prisma.experiment.findFirst({
      where: {
        id: String(body.experimentId),
        project: { workspaceId: ctx.workspace.id },
      },
      select: { id: true },
    });
    if (!experiment) {
      return NextResponse.json(
        { error: "Experiment not found in your workspace" },
        { status: 404 }
      );
    }

    const leadId = `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const lead = await prisma.lead.create({
      data: {
        id: leadId,
        experimentId: experiment.id,
        variantId: typeof body.variantId === "string" ? body.variantId : "",
        name: String(body.name),
        email: String(body.email),
        company: typeof body.company === "string" ? body.company : "",
        role: typeof body.role === "string" ? body.role : "",
        source: typeof body.source === "string" ? body.source : "",
        // Server-derived defaults: never trust client-supplied scores/status.
        intentScore: 0,
        pricingInteraction: false,
        status: "new",
        events: JSON.stringify([]),
      },
    });
    // Dispatch workspace-scoped alerts (notification now, email after response)
    await dispatchLeadAlert(
      {
        experimentId: lead.experimentId,
        name: lead.name,
        email: lead.email,
        company: lead.company,
        intentScore: lead.intentScore,
      },
      request.nextUrl.origin
    );

    return NextResponse.json({ data: serializeLead(lead) }, { status: 201 });
  } catch (e) {
    console.error("Failed to create lead:", e);
    return NextResponse.json({ error: "Failed to create lead" }, { status: 500 });
  }
}
