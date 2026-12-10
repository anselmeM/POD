import { prisma } from "@/lib/prisma";
import { serializeInsight } from "@/lib/serialize";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/insights — list AI insights scoped to the caller's workspace.
 * Fail closed: unauthenticated callers get 401, and an experimentId filter
 * can only narrow (never widen) the workspace scope.
 */
export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const experimentId = searchParams.get("experimentId");
    const type = searchParams.get("type");

    const where: Record<string, unknown> = {
      experiment: {
        project: { workspaceId: ctx.workspace.id },
      },
    };
    if (experimentId) where.experimentId = experimentId;
    if (type) where.type = type;

    const insights = await prisma.aIInsight.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ data: insights.map(serializeInsight), total: insights.length });
  } catch (error) {
    console.error("Error fetching insights:", error);
    return NextResponse.json({ data: [], total: 0 });
  }
}
