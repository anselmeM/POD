import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyReportToken } from "@/lib/report-token";

/**
 * POST /api/report/[token]/view — record that the client opened the report.
 *
 * Called by a client component on /r/<token>. The update is conditioned on the
 * token version so revoked links cannot bump the counter. Returns 204 either
 * way for the client (no information leak); unknown/revoked tokens are not
 * tracked.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const verified = verifyReportToken(decodeURIComponent(token));
  if (!verified) {
    return new NextResponse(null, { status: 204 });
  }

  try {
    await prisma.project.updateMany({
      where: { id: verified.projectId, reportTokenVersion: verified.version },
      data: {
        reportViewCount: { increment: 1 },
        reportLastViewedAt: new Date(),
      },
    });
  } catch (err) {
    console.error("Failed to record report view:", err);
  }

  return new NextResponse(null, { status: 204 });
}
