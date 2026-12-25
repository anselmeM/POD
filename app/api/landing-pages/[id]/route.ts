import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { isPreorderAvailableInThisEnv } from "@/lib/stripe";
import {
  isLandingPageTemplate,
  pickLandingPageUpdates,
  sanitizeBrandingUpdates,
} from "@/lib/landing-page-content";
import { customHtmlMeta, withCustomHtmlMeta } from "@/lib/custom-page";
import { pagePreviewFields } from "@/lib/page-preview-token";

/** GET /api/landing-pages/:id — get single page (by id or slug, public for visitor rendering).
 * Read-only: never auto-creates records. Page creation is an authenticated
 * write via POST /api/landing-pages. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const page = await prisma.landingPage.findFirst({
    where: { OR: [{ id }, { slug: id }, { experimentId: id }] },
    include: {
      // Only the owning workspace is needed for tracking pixels — never
      // serialize the internal Project record (client PII, fees) publicly.
      project: { select: { workspaceId: true } },
      customPageHtml: { select: { sizeBytes: true, updatedAt: true } },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Landing page not found" }, { status: 404 });
  }

  // Non-live pages are preview-only: only members of the owning workspace may
  // load them. Anonymous visitors get the same 404 as a missing page, so a
  // draft slug can't be used to enumerate unpublished designs.
  let canPreviewDraft = false;
  if (page.status !== "live") {
    const ctx = await getAuthenticatedWorkspace(request);
    canPreviewDraft = Boolean(
      ctx && page.project?.workspaceId && ctx.workspace.id === page.project.workspaceId
    );
    if (!canPreviewDraft) {
      return NextResponse.json({ error: "Landing page not found" }, { status: 404 });
    }
  }

  let trackingPixels = {
    metaPixelId: null as string | null,
    googleAdsId: null as string | null,
    linkedinPartnerId: null as string | null,
  };

  if (page.project?.workspaceId) {
    const ws = await prisma.workspace.findUnique({
      where: { id: page.project.workspaceId },
      select: {
        metaPixelId: true,
        googleAdsId: true,
        linkedinPartnerId: true,
      },
    });
    if (ws) {
      trackingPixels = ws;
    }
  }

  const { project: _project, customPageHtml, ...publicPage } = page;

  return NextResponse.json({
    data: {
      ...publicPage,
      ...customHtmlMeta(customPageHtml),
      // Authorized draft previews get a page-scoped token for /raw/[slug].
      ...(canPreviewDraft ? pagePreviewFields(page) : {}),
      trackingPixels,
      // Client-side decides between the card reservation flow and a plain
      // waitlist based on this flag (production without live Stripe → false).
      preorderAvailable: Boolean(page.preorderEnabled) && isPreorderAvailableInThisEnv(),
    },
  });
}

/** PATCH /api/landing-pages/:id — update fields (requires auth and workspace ownership) */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.landingPage.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: { project: true },
  });

  if (!existing || existing.project.workspaceId !== ctx.workspace.id) {
    return NextResponse.json({ error: "Landing page not found in your workspace" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { id: _id, createdAt: _ca, updatedAt: _ua, ...fields } = body as Record<string, unknown>;

  if ("template" in fields && !isLandingPageTemplate(fields.template)) {
    return NextResponse.json({ error: "Invalid template" }, { status: 400 });
  }

  // Field allowlist + branding sanitizers: drops metrics, relation fields and
  // IDs, and makes custom HTML (written only by its upload endpoint) unpatchable.
  const updates = sanitizeBrandingUpdates(pickLandingPageUpdates(fields));

  // If slug is being changed, check uniqueness
  if (updates.slug && updates.slug !== existing.slug) {
    const slugTaken = await prisma.landingPage.findUnique({ where: { slug: updates.slug } });
    if (slugTaken) {
      return NextResponse.json({ error: `Slug "${updates.slug}" already exists` }, { status: 409 });
    }
  }

  const data = await prisma.landingPage.update({
    where: { id: existing.id },
    data: updates,
    include: { customPageHtml: { select: { sizeBytes: true, updatedAt: true } } },
  });

  // Publishing the first page starts the validation sprint: experiments no
  // longer report as "draft" in the client report, and the start date is set
  // once (subsequent publishes keep it).
  if (updates.status === "live" && existing.experimentId) {
    await prisma.experiment.updateMany({
      where: { id: existing.experimentId, status: "draft" },
      data: { status: "running", startDate: new Date() },
    });
  }

  return NextResponse.json({
    data: { ...withCustomHtmlMeta(data), ...pagePreviewFields(data) },
  });
}

/** DELETE /api/landing-pages/:id — delete page (requires auth and workspace ownership) */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;

  const existing = await prisma.landingPage.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: { project: true },
  });

  if (!existing || existing.project.workspaceId !== ctx.workspace.id) {
    return NextResponse.json({ error: "Landing page not found in your workspace" }, { status: 404 });
  }

  const data = await prisma.landingPage.delete({ where: { id: existing.id } });
  return NextResponse.json({ data, message: "Landing page deleted" });
}
