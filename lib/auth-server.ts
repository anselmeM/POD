/**
 * Better Auth server instance (replaced Clerk in the internal migration).
 *
 * - Database: Prisma adapter over the app's existing Prisma client
 *   (local SQLite via better-sqlite3, production Turso/LibSQL).
 * - Model mapping: BA `user` → existing `User` model, with its boolean
 *   `emailVerified` field mapped to the `emailVerifiedStatus` column
 *   (the legacy DATETIME `emailVerified` column is retained unused).
 * - Internal mode (`INTERNAL_MODE=1`): email sign-up disabled at the
 *   auth layer itself — accounts are provisioned by an administrator
 *   (e.g. via BA admin creation or direct DB insert + workspace setup via
 *   the existing JIT auto-heal in lib/workspace.ts).
 */
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import { isInternalMode } from "@/lib/internal-mode";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "sqlite",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL,
  emailAndPassword: {
    enabled: true,
    disableSignUp: isInternalMode(),
  },
  user: {
    modelName: "User",
    fields: {
      emailVerified: "emailVerifiedStatus",
    },
  },
  session: {
    modelName: "AuthSession",
  },
  account: {
    modelName: "AuthAccount",
  },
  verification: {
    modelName: "AuthVerification",
  },
  plugins: [nextCookies()],
});
