import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** GET /api/workspaces — list workspaces for current user */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = await prisma.user.findUnique({ where: { email: session.user.email } });
    if (!user) {
      return NextResponse.json({ data: [] });
    }

    const memberships = await prisma.workspaceMember.findMany({
      where: { userId: user.id },
      include: { workspace: true },
    });

    const owned = await prisma.workspace.findMany({ where: { ownerId: user.id } });
    const ownedIds = new Set(memberships.map((m) => m.workspaceId));
    const extraOwned = owned.filter((w) => !ownedIds.has(w.id));

    const data = [
      ...memberships.map((m) => ({ ...m.workspace, role: m.role })),
      ...extraOwned.map((w) => ({ ...w, role: "owner" as const })),
    ];

    return NextResponse.json({ data });
  } catch (e) {
    console.error("Failed to fetch workspaces:", e);
    return NextResponse.json({ data: [] });
  }
}
