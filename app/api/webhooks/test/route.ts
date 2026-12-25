/**
 * ============================================================================
 * AD CONVERSION WEBHOOK TEST & DIAGNOSTIC ENDPOINT
 * ============================================================================
 *
 * Route: POST /api/webhooks/test
 *
 * Allows solo founders and developers to test outbound conversion payloads
 * to their webhook receptors (Zapier, Make, n8n, Meta CAPI receiver,
 * Google Ads webhook intake, LinkedIn webhook, etc.) with 1 click.
 */

import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { hasRole, type WorkspaceRole } from "@/lib/rbac";
import { createSampleAdPayload, isSafeWebhookUrlResolved } from "@/lib/webhooks";

export async function POST(req: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // This endpoint makes the server fetch a caller-supplied URL. Restrict it
  // to workspace admins and public https targets only (SSRF guard) — a plain
  // member must not be able to probe internal/metadata endpoints.
  if (!hasRole(ctx.role as WorkspaceRole, "admin")) {
    return NextResponse.json({ error: "Forbidden: only owners or admins can test webhooks" }, { status: 403 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { url, isPreorder = true } = body;

    const samplePayload = createSampleAdPayload(isPreorder);

    if (!url) {
      // Just return sample payload for schema inspection
      return NextResponse.json({
        success: true,
        sample: true,
        payload: samplePayload,
      });
    }

    // Validate URL (SSRF guard: public https only, no private/localhost IPs,
    // and every DNS-resolved address must be public too)
    if (!(await isSafeWebhookUrlResolved(url))) {
      return NextResponse.json(
        { error: "Invalid webhook URL format: must be a public https URL" },
        { status: 400 }
      );
    }

    const startTime = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const pingResponse = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-PoD-Event": samplePayload.event,
          "User-Agent": "ProofOfDemand-AdWebhookEngine/1.0",
        },
        body: JSON.stringify(samplePayload),
        // SSRF guard: never follow redirects to internal/metadata hosts.
        redirect: "manual",
        signal: controller.signal,
      });

      const responseTimeMs = Date.now() - startTime;
      const responseText = pingResponse.ok
        ? await pingResponse.text().catch(() => "")
        : "";

      return NextResponse.json({
        success: pingResponse.ok,
        statusCode: pingResponse.status,
        statusText: pingResponse.statusText,
        responseTimeMs,
        // Only echo a body from a successful (non-redirect) response.
        ...(pingResponse.ok ? { responseSnippet: responseText.slice(0, 300) } : {}),
        payload: samplePayload,
      });
    } catch (fetchErr: any) {
      const responseTimeMs = Date.now() - startTime;
      const isAbort = fetchErr.name === "AbortError";

      return NextResponse.json({
        success: false,
        statusCode: isAbort ? 504 : 502,
        error: isAbort ? "Request timed out after 6000ms" : (fetchErr.message || "Failed to reach endpoint"),
        responseTimeMs,
        payload: samplePayload,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(req?: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    success: true,
    samplePayload: createSampleAdPayload(true),
  });
}
