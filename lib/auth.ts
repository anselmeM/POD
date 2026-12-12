/**
 * ============================================================================
 * AUTHENTICATION BRIDGE & USER SESSION PROVIDER (Better Auth)
 * ============================================================================
 *
 * This module bridges Better Auth (lib/auth-server.ts) with the Proof of
 * Demand (PoD) local database schema. It replaced the previous Clerk bridge;
 * the exported contract (`auth()` → `AppSession | null`, `getCurrentUser()`)
 * is unchanged so every API route consuming it kept working untouched.
 *
 * How it works now:
 * - Better Auth owns identity: its `User`/`Session`/`Account` rows ARE the
 *   app's User rows (same Prisma model — see modelName mapping in
 *   lib/auth-server.ts), so no separate identity mirror is needed.
 * - `auth()` resolves the session via `auth.api.getSession({ headers })`,
 *   then loads the DB user + workspace memberships to return the familiar
 *   AppSession shape.
 * - Workspace auto-provisioning for brand-new users happens in
 *   lib/workspace.ts (`getAuthenticatedWorkspace` auto-heal) as before.
 * - Resilient fallback: if the DB lookup fails transiently, the validated
 *   Better Auth session claims are returned so users aren't locked out.
 */

import { headers } from "next/headers";
import { auth as authServer } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

/**
 * Standard authenticated session interface consumed throughout PoD API routes.
 */
export interface AppSession {
  user: {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
  };
}

/**
 * Resolves the authenticated user session for the current request.
 *
 * @returns {Promise<AppSession | null>} The active user session, or null if unauthenticated.
 */
export async function auth(): Promise<AppSession | null> {
  try {
    const session = await authServer.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.email) return null;

    const email = session.user.email.toLowerCase().trim();

    try {
      const dbUser = await prisma.user.findUnique({
        where: { email },
        include: {
          memberships: {
            include: { workspace: true },
          },
        },
      });

      if (dbUser) {
        return {
          user: {
            id: dbUser.id,
            email: dbUser.email,
            name: dbUser.name,
            image: dbUser.image,
          },
        };
      }

      // Session validated but no DB row matched by email (should not happen
      // since Better Auth writes to this same table) — fall through to the
      // session-claims fallback below.
    } catch (dbErr) {
      console.error("Database user lookup failed, falling back to Better Auth session:", dbErr);
    }

    return {
      user: {
        id: session.user.id,
        email,
        name: session.user.name ?? null,
        image: session.user.image ?? null,
      },
    };
  } catch {
    return null;
  }
}

/**
 * Convenience helper returning the current authenticated user object or null.
 */
export async function getCurrentUser() {
  const session = await auth();
  return session?.user || null;
}
