import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { buildLandingPageContent } from "@/lib/landing-page-content";
import { withCustomHtmlMeta } from "@/lib/custom-page";
import { pagePreviewFields } from "@/lib/page-preview-token";
import { slugify } from "@/lib/slug";
import type { LandingPageStatus } from "@/lib/types";

/** GET /api/landing-pages — list all landing pages scoped to caller's workspace */
export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const status = request.nextUrl.searchParams.get("status") as LandingPageStatus | null;
    const where: Record<string, unknown> = {
      project: {
        workspaceId: ctx.workspace.id,
      },
    };
    if (status) where.status = status;

    const rows = await prisma.landingPage.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: { customPageHtml: { select: { sizeBytes: true, updatedAt: true } } },
    });
    const data = rows.map((row) => ({
      ...withCustomHtmlMeta(row),
      ...pagePreviewFields(row),
    }));
    return NextResponse.json({ data, total: data.length });
  } catch (e) {
    console.error("Failed to fetch landing pages:", e);
    return NextResponse.json({ data: [], total: 0, error: "Failed to fetch landing pages" });
  }
}

/** POST /api/landing-pages — create a new landing page in caller's workspace */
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

    const required = ["name", "template", "headline", "subheadline", "cta", "slug"];
    for (const field of required) {
      if (!body?.[field]) {
        return NextResponse.json({ error: `Missing required field: ${field}` }, { status: 400 });
      }
    }

    // Find or verify project in caller's workspace or membership
    let projectId = body.projectId;
    if (projectId) {
      const project = await prisma.project.findUnique({
        where: { id: projectId },
      });
      if (project) {
        if (project.workspaceId !== ctx.workspace.id) {
          const hasAccess = ctx.user?.id
            ? await prisma.workspaceMember.findFirst({
                where: { workspaceId: project.workspaceId, userId: ctx.user.id },
              })
            : null;
          if (!hasAccess) {
            return NextResponse.json({ error: "Project not found in your workspace" }, { status: 403 });
          }
        }
        projectId = project.id;
      } else {
        // Fallback to active workspace project
        let projectFallback = await prisma.project.findFirst({
          where: { workspaceId: ctx.workspace.id },
        });
        if (!projectFallback) {
          projectFallback = await prisma.project.create({
            data: {
              workspaceId: ctx.workspace.id,
              name: body.name || "Default Project",
              status: "active",
            },
          });
        }
        projectId = projectFallback.id;
      }
    } else {
      let project = await prisma.project.findFirst({
        where: { workspaceId: ctx.workspace.id },
      });
      if (!project) {
        project = await prisma.project.create({
          data: {
            workspaceId: ctx.workspace.id,
            name: body.name || "Default Project",
            status: "active",
          },
        });
      }
      projectId = project.id;
    }

    // Verify the experiment exists AND belongs to the caller's workspace
    // (prevents linking a foreign experiment and the slug-collision branch
    // below from overwriting another workspace's page).
    let validExperimentId: string | null = null;
    if (body.experimentId) {
      const expOwned = await prisma.experiment.findFirst({
        where: {
          id: String(body.experimentId),
          project: { workspaceId: ctx.workspace.id },
        },
        select: { id: true },
      });
      if (expOwned) {
        validExperimentId = expOwned.id;
      }
    }

    // Optional variant attribution: only when the variant truly belongs to
    // the page's experiment (drives per-variant counters in /api/track).
    let validVariantId: string | null = null;
    if (body.variantId && validExperimentId) {
      const variant = await prisma.variant.findFirst({
        where: { id: String(body.variantId), experimentId: validExperimentId },
        select: { id: true },
      });
      if (variant) validVariantId = variant.id;
    }

    // Ensure safe and unique slug
    const rawSlug = slugify(String(body.slug || "page")) || "smoke-test";

    let finalSlug = rawSlug;
    const existing = await prisma.landingPage.findUnique({ where: { slug: finalSlug } });
    if (existing) {
      if (validExperimentId && existing.experimentId === validExperimentId) {
        const updated = await prisma.landingPage.update({
          where: { id: existing.id },
          data: {
            ...buildLandingPageContent(body),
            variantId: validVariantId,
          },
          include: { customPageHtml: { select: { sizeBytes: true, updatedAt: true } } },
        });
        return NextResponse.json(
          { data: { ...withCustomHtmlMeta(updated), ...pagePreviewFields(updated) } },
          { status: 200 }
        );
      }

      // If belongs to another entity, generate unique slug
      let attempt = 0;
      while (attempt < 10) {
        finalSlug = `${rawSlug}-${Math.random().toString(36).substring(2, 6)}`;
        const collision = await prisma.landingPage.findUnique({ where: { slug: finalSlug }, select: { id: true } });
        if (!collision) break;
        attempt++;
      }
    }

    const data = await prisma.landingPage.create({
      data: {
        id: body.id || undefined,
        projectId,
        experimentId: validExperimentId,
        variantId: validVariantId,
        slug: finalSlug,
        ...buildLandingPageContent(body),
      },
      include: { customPageHtml: { select: { sizeBytes: true, updatedAt: true } } },
    });

    return NextResponse.json(
      { data: { ...withCustomHtmlMeta(data), ...pagePreviewFields(data) } },
      { status: 201 }
    );
  } catch (e) {
    console.error("Failed to create landing page:", e);
    return NextResponse.json(
      { error: (e as Error).message || "Failed to create landing page" },
      { status: 500 }
    );
  }
}
