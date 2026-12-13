/**
 * ============================================================================
 * MULTI-TENANT WORKSPACE RESOLUTION & RBAC CONTEXT
 * ============================================================================
 *
 * This module provides the central multi-tenancy abstraction for Proof of Demand.
 * Every project, experiment, variant, lead, and integration in PoD is partitioned
 * by `workspaceId`.
 *
 * Security & Data Isolation Architecture:
 * ---------------------------------------
 * 1. Multi-Tenant Enforcement:
 *    A user can belong to multiple workspaces (e.g. personal startup tests,
 *    studio venture builder workspaces, client projects).
 *
 * 2. Cross-Tenant IDOR Prevention:
 *    When a client requests a specific workspace via the `x-workspace-id` HTTP header
 *    or the `?workspaceId=` query parameter, this module verifies that the authenticated
 *    caller actually has a valid `WorkspaceMember` membership for that workspace.
 *    If not, it safely ignores the unpermitted workspace ID and defaults to their
 *    authorized primary workspace.
 *
 * 3. Graceful Auto-Healing:
 *    If an authenticated user has zero workspaces in the database (e.g. after a manual
 *    database reset or external import), this resolver creates a new `"trial"`
 *    workspace and grants them the `"owner"` role without throwing 500 errors.
 */

import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { WorkspaceRole } from "@/lib/rbac";

type UserWithMemberships = Prisma.UserGetPayload<{
  include: { memberships: { include: { workspace: true } } };
}>;

const WORKSPACE_ROLES: readonly WorkspaceRole[] = ["owner", "admin", "member"];

/** Unknown/missing roles fail closed to the least-privileged role. */
function toWorkspaceRole(value: string | null | undefined): WorkspaceRole {
  return WORKSPACE_ROLES.includes(value as WorkspaceRole)
    ? (value as WorkspaceRole)
    : "member";
}

/**
 * The verified user and active workspace context for an authenticated request.
 */
export interface AuthenticatedWorkspaceContext {
  user: {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
  };
  workspace: {
    id: string;
    name: string;
    plan: string;
    ownerId: string | null;
    stripeCustomerId?: string | null;
    stripeSubscriptionId?: string | null;
  };
  /** Role in the resolved workspace: "owner" | "admin" | "member" */
  role: WorkspaceRole;
}

/**
 * Resolves the authenticated user and their active workspace context.
 *
 * Resolution Order:
 * 1. Resolves user session via `auth()`. Returns `null` if unauthenticated.
 * 2. Queries database for `User` and all `WorkspaceMember` records.
 * 3. Checks for workspace override via `x-workspace-id` header or `?workspaceId=` query param.
 * 4. Verifies the user actually has permission to access the requested workspace ID.
 * 5. Falls back to the user's primary membership, or auto-creates a default workspace.
 *
 * @param {NextRequest} [request] Optional incoming HTTP request to extract workspace headers/params.
 * @returns {Promise<AuthenticatedWorkspaceContext | null>} Resolved context, or null if unauthorized.
 *
 * @example
 * ```ts
 * export async function GET(request: NextRequest) {
 *   const ctx = await getAuthenticatedWorkspace(request);
 *   if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 *
 *   const projects = await prisma.project.findMany({
 *     where: { workspaceId: ctx.workspace.id }
 *   });
 *   return NextResponse.json({ data: projects });
 * }
 * ```
 */
export async function getAuthenticatedWorkspace(
  request?: NextRequest
): Promise<AuthenticatedWorkspaceContext | null> {
  // Step 1: Resolve authenticated identity
  const session = await auth();
  if (!session?.user?.email) {
    return null;
  }

  const email = session.user.email.toLowerCase().trim();
  let dbUser: UserWithMemberships | null = null;

  // Step 2: Query database user & workspace memberships
  try {
    dbUser = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { workspace: true },
        },
      },
    });
  } catch (dbErr) {
    console.error("Database user lookup failed in getAuthenticatedWorkspace:", dbErr);
  }

  // Fail closed: a valid session without a database user is abnormal (auth()
  // JIT-provisions users on sign-in). Never synthesize an owner context for a
  // fake workspace — downstream ownership checks must see null, not a phantom
  // tenant that bypasses authorization.
  if (!dbUser) {
    return null;
  }

  // Step 3: Extract membership list
  const memberships = dbUser.memberships;
  let membership = memberships[0];

  // Step 4: Check if client explicitly requested a specific workspace
  let requestedWorkspaceId: string | null = null;
  if (request?.headers?.get) {
    requestedWorkspaceId = request.headers.get("x-workspace-id");
  }
  if (!requestedWorkspaceId && request) {
    if (request.nextUrl?.searchParams?.get) {
      requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
    } else if (typeof request.url === "string") {
      try {
        requestedWorkspaceId = new URL(request.url).searchParams.get("workspaceId");
      } catch {
        // ignore malformed URLs
      }
    }
  }
  // Workspace switcher preference (cookie set client-side). Still validated
  // against membership below — a spoofed cookie for a non-member workspace
  // is ignored and falls back to the primary membership.
  if (!requestedWorkspaceId && request?.headers?.get) {
    const cookieHeader = request.headers.get("cookie") || "";
    const cookieMatch = cookieHeader.match(/(?:^|;\s*)pod-workspace-id=([^;]+)/);
    if (cookieMatch) {
      try {
        requestedWorkspaceId = decodeURIComponent(cookieMatch[1]);
      } catch {
        requestedWorkspaceId = cookieMatch[1];
      }
    }
  }

  // Step 5: Verify the caller belongs to the requested workspace (anti-IDOR guard)
  if (requestedWorkspaceId) {
    const match = memberships.find((m) => m.workspaceId === requestedWorkspaceId);
    if (match) {
      membership = match;
    }
  }

  // Step 6: Auto-heal if user has no workspaces
  if (!membership) {
    const defaultName = dbUser.name ? `${dbUser.name}'s Workspace` : "My Workspace";
    const workspace = await prisma.workspace.create({
      data: {
        name: defaultName,
        plan: "trial",
        ownerId: dbUser.id,
      },
    });

    const newMember = await prisma.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: dbUser.id,
        role: "owner",
      },
      include: { workspace: true },
    });

    membership = newMember;
  }

  if (!membership?.workspace) {
    return null;
  }

  return {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      image: dbUser.image,
    },
    workspace: membership.workspace,
    role: toWorkspaceRole(membership.role),
  };
}
