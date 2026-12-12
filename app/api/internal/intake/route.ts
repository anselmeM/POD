/**
 * POST /api/internal/intake — FirstMileDev website lead → PoD project.
 *
 * Machine-to-machine endpoint (no user session). Auth: `x-internal-secret`
 * header compared in constant time against INTERNAL_SECRET. Fails closed:
 * unset env → 503, wrong/missing secret → 401.
 *
 * Body: { clientName, contactName, contactEmail, concept, source }
 * Creates the same shape as the onboarding wizard: Project
 * ("ClientName — Concept") + draft Experiment + draft smoke LandingPage.
 *
 * Target workspace: INTERNAL_WORKSPACE_ID when set, otherwise the oldest
 * workspace (the internal deployment effectively has one team workspace).
 */
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createInitialValidation } from "@/lib/projects";
import { getClientIp, checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

function appUrl(request: NextRequest): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (configured && !/your-domain\.com/i.test(configured)) return configured;
  return (request.nextUrl.origin || "").replace(/\/$/, "");
}

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const expectedSecret = (process.env.INTERNAL_SECRET || "").trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "Internal intake is not configured." },
      { status: 503 }
    );
  }

  const providedSecret = (request.headers.get("x-internal-secret") || "").trim();
  if (!providedSecret || !secretsMatch(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clientIp = getClientIp(request);
  const rateLimit = checkRateLimit(`intake:${clientIp}`, { limit: 10, windowMs: 60000 });
  if (!rateLimit.success) {
    return createRateLimitResponse(rateLimit);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid or empty JSON body" }, { status: 400 });
  }

  const clientName = String(body.clientName || "").trim();
  const contactName = String(body.contactName || "").trim();
  const contactEmail = String(body.contactEmail || "").trim().toLowerCase();
  const concept = String(body.concept || "").trim();
  const source = String(body.source || "").trim();

  const missing: string[] = [];
  if (!clientName) missing.push("clientName");
  if (!contactName) missing.push("contactName");
  if (!contactEmail.includes("@")) missing.push("contactEmail");
  if (!concept) missing.push("concept");
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Missing or invalid fields: ${missing.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    let workspaceId = (process.env.INTERNAL_WORKSPACE_ID || "").trim();
    if (workspaceId) {
      const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { id: true } });
      if (!workspace) {
        console.error(`INTERNAL_WORKSPACE_ID "${workspaceId}" not found; falling back to oldest workspace.`);
        workspaceId = "";
      }
    }
    if (!workspaceId) {
      const fallback = await prisma.workspace.findFirst({
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (!fallback) {
        return NextResponse.json({ error: "No workspace available for intake." }, { status: 503 });
      }
      workspaceId = fallback.id;
    }

    const productName = `${clientName} — ${concept}`;
    const baseUrl = appUrl(request);

    // Idempotency: the website may retry (network timeout, double submit).
    // Same client email + concept inside 10 minutes returns the existing
    // project instead of creating duplicates in the pipeline.
    const existing = await prisma.project.findFirst({
      where: {
        workspaceId,
        clientEmail: contactEmail,
        name: productName,
        createdAt: { gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        experiments: { select: { id: true }, orderBy: { createdAt: "asc" }, take: 1 },
        landingPages: { select: { slug: true }, orderBy: { createdAt: "asc" }, take: 1 },
      },
    });
    if (existing) {
      const experimentId = existing.experiments[0]?.id ?? null;
      return NextResponse.json(
        {
          success: true,
          deduped: true,
          projectId: existing.id,
          experimentId,
          landingPageSlug: existing.landingPages[0]?.slug ?? null,
          dashboardUrl: experimentId ? `${baseUrl}/dashboard/experiments/${experimentId}` : `${baseUrl}/dashboard/portfolio`,
        },
        { status: 200 }
      );
    }

    const { project, experiment, landingPage } = await createInitialValidation({
      workspaceId,
      productName,
      oneLiner: concept,
      description: `Concept: ${concept}`,
      descriptionPrefix: `Client: ${clientName}\nContact: ${contactName} <${contactEmail}>\nSource: ${source || "direct"}`,
      clientName,
      clientEmail: contactEmail,
      contractRef: source || "website",
      stage: "intake",
    });

    return NextResponse.json(
      {
        success: true,
        deduped: false,
        projectId: project.id,
        experimentId: experiment.id,
        landingPageSlug: landingPage?.slug ?? null,
        dashboardUrl: `${baseUrl}/dashboard/experiments/${experiment.id}`,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Internal intake failed:", error);
    return NextResponse.json({ error: "Failed to create intake project" }, { status: 500 });
  }
}
