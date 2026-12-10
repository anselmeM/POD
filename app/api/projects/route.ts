import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { checkWorkspaceLimit } from "@/lib/plan-limits";

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "smoke-test"
  );
}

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

    // Create the project strictly scoped to the caller's active workspace
    const project = await prisma.project.create({
      data: {
        workspaceId: ctx.workspace.id,
        name: String(body.productName).trim(),
        description: body.description || body.oneLiner || "",
        status: "idea",
      },
    });

    // Create an initial experiment linked to the project
    const experimentId = `exp-${Date.now()}`;
    const experiment = await prisma.experiment.create({
      data: {
        id: experimentId,
        projectId: project.id,
        name: `${body.productName} — Initial Validation`,
        status: "draft",
        budget: Number(body.budget) || 100,
        channel: JSON.stringify(body.channel || ["linkedin", "meta"]),
      },
    });

    // Create the initial smoke-test landing page so onboarding ends with a
    // real, usable page (previously the wizard produced only a draft
    // experiment and every "live page" link 404'd). Non-fatal: if the
    // landing-pages quota is exhausted or creation fails, the project +
    // experiment still succeed and the user can create a page manually.
    let landingPage: Record<string, unknown> | null = null;
    try {
      const quota = await checkWorkspaceLimit(ctx.workspace.id, "landingPages");
      if (quota.allowed) {
        const priceMatch = String(body.expectedPrice || "").match(/\d+/);
        const priceAnchor = priceMatch ? Number(priceMatch[0]) * 100 : 4900;

        let slug = slugify(String(body.productName));
        for (let attempt = 0; attempt < 5; attempt++) {
          const existing = await prisma.landingPage.findUnique({ where: { slug } });
          if (!existing) break;
          slug = `${slugify(String(body.productName))}-${Date.now().toString(36).slice(-4)}${attempt || ""}`;
        }

        landingPage = (await prisma.landingPage.create({
          data: {
            projectId: project.id,
            experimentId,
            name: `${String(body.productName).trim()} Smoke Page`,
            template: "hero",
            headline: String(body.oneLiner || body.productName).trim(),
            subheadline: String(body.description || "").trim(),
            cta: "Reserve Early Access",
            positioning: "",
            status: "draft",
            slug,
            priceAnchor,
          },
        })) as unknown as Record<string, unknown>;
      }
    } catch (landingErr) {
      console.warn("Initial landing page creation failed (non-fatal):", landingErr);
      landingPage = null;
    }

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
