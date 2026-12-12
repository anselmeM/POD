import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { createInitialValidation } from "@/lib/projects";

/** POST /api/projects — create a Project + initial Experiment from onboarding wizard (requires auth) */
export async function POST(request: NextRequest) {
  try {
    const ctx = await getAuthenticatedWorkspace(request);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid or empty JSON body" }, { status: 400 });
    }

    // Validate required fields
    if (!body?.productName) {
      return NextResponse.json({ error: "Product name is required" }, { status: 400 });
    }

    // Create project + experiment + initial draft smoke page, strictly
    // scoped to the caller's active workspace (shared helper with the
    // FirstMileDev intake endpoint so both flows stay identical).
    const { project, experiment, landingPage } = await createInitialValidation({
      workspaceId: ctx.workspace.id,
      productName: body.productName,
      oneLiner: body.oneLiner,
      description: body.description,
      expectedPrice: body.expectedPrice,
      budget: body.budget,
      channel: body.channel,
    });

    return NextResponse.json(
      { project, experiment, landingPage },
      { status: 201 }
    );
  } catch (e) {
    console.error("Failed to create project:", e);
    return NextResponse.json(
      { error: (e as Error).message || "Failed to create project" },
      { status: 500 }
    );
  }
}

/** GET /api/projects — list projects scoped to caller's workspace */
export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await prisma.project.findMany({
      where: { workspaceId: ctx.workspace.id },
      orderBy: { updatedAt: "desc" },
      include: { experiments: true },
    });
    return NextResponse.json({ data, total: data.length });
  } catch (e) {
    console.error("Failed to fetch projects:", e);
    return NextResponse.json({ data: [], total: 0, error: "Failed to fetch projects" });
  }
}
