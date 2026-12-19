/**
 * Better Auth server instance (replaced Clerk in the internal migration).
 *
 * - Database: Prisma adapter over the app's existing Prisma client
 *   (local SQLite via better-sqlite3, production Turso/LibSQL).
 * - Model mapping: BA `user` → existing `User` model, with its boolean
 *   `emailVerified` field mapped to the `emailVerifiedStatus` column
 *   (the legacy DATETIME `emailVerified` column is retained unused).
 * - Production deployments: public email sign-up is disabled at the auth
 *   layer itself — accounts are provisioned by an administrator (e.g. via
 *   scripts/create-user.mts or direct DB insert + workspace setup via the
 *   existing JIT auto-heal in lib/workspace.ts). Local development keeps the
 *   endpoint available for E2E provisioning.
 */
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import { sendEmail, resetPasswordEmail } from "@/lib/email";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "sqlite",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL,
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.NODE_ENV === "production",
    // "Forgot password" flow: Better Auth emails a one-time link that
    // redirects to /reset-password?token=… where the user sets a new
    // password. Requires RESEND_API_KEY + EMAIL_FROM in the environment.
    resetPasswordTokenExpiresIn: 3600,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const { subject, text, html } = resetPasswordEmail(url);
      await sendEmail({ to: user.email, subject, text, html });
    },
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
