/**
 * PUT /api/landing-pages/[id]/custom-html
 *
 * Uploads (or replaces) the single self-contained HTML document used by a
 * landing page with `template: "custom"`. Requires auth + workspace ownership.
 * Body: `{ html: string }` (max 2 MB). The generic PATCH endpoint never accepts
 * custom HTML — this route is the only write path.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import {
  CUSTOM_PAGE_MAX_BYTES,
  validateCustomHtml,
  withCustomHtmlMeta,
} from "@/lib/custom-page";
import { pagePreviewFields } from "@/lib/page-preview-token";

export async function PUT(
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

  // Reject clearly oversized payloads before parsing the JSON body.
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > CUSTOM_PAGE_MAX_BYTES * 2) {
    return NextResponse.json(
      { error: "Custom HTML must be 2 MB or smaller" },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validation = validateCustomHtml(
    body && typeof body === "object" ? (body as { html?: unknown }).html : undefined
  );
  if (!validation.ok) {
    return NextResponse.json(
      { error: validation.error },
      { status: validation.code === "too_large" ? 413 : 400 }
    );
  }

  const { html, sizeBytes } = validation;

  try {
    const updated = await prisma.landingPage.update({
      where: { id: existing.id },
      data: {
        template: "custom",
        customPageHtml: {
          upsert: {
            create: { html, sizeBytes },
            update: { html, sizeBytes },
          },
        },
      },
      include: { customPageHtml: { select: { sizeBytes: true, updatedAt: true } } },
    });

    try {
      await prisma.activityLog.create({
        data: {
          userId: ctx.user.id,
          action: "landing_page.custom_html_uploaded",
          entityType: "LandingPage",
          entityId: existing.id,
          detail: `Uploaded custom HTML for "${existing.name}" (${(sizeBytes / 1024).toFixed(1)} KB)`,
        },
      });
    } catch (logError) {
      console.warn("Failed to record custom HTML upload activity:", logError);
    }

    return NextResponse.json({
      data: { ...withCustomHtmlMeta(updated), ...pagePreviewFields(updated) },
    });
  } catch (error) {
    console.error("Failed to save custom HTML:", error);
    return NextResponse.json({ error: "Failed to save custom HTML" }, { status: 500 });
  }
}
