/**
 * Reset a user's password directly (admin recovery path when the user is
 * locked out of the change-password flow, e.g. lost temporary password).
 *
 * Usage (PowerShell):
 *   $env:RESET_USER_EMAIL = "you@firstmiledev.com"
 *   $env:RESET_USER_PASSWORD = "<temporary-password-set-in-this-shell>"
 *   $env:TURSO_DATABASE_URL = "libsql://pod-internal-…"   # omit for local DB
 *   $env:TURSO_AUTH_TOKEN = "<db-token>"                    # omit for local DB
 *   npx tsx scripts/reset-password.mts
 *
 * Updates the Better Auth credential account hash (scrypt via
 * better-auth/crypto) and revokes all existing sessions for the user, so
 * the next sign-in must use the new temporary password — change it from
 * Settings → Change password immediately after signing in.
 */
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../lib/prisma";

async function main() {
  const email = (process.env.RESET_USER_EMAIL || "").trim().toLowerCase();
  const password = process.env.RESET_USER_PASSWORD || "";

  if (!email.includes("@")) {
    console.error("RESET_USER_EMAIL is missing or invalid.");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("RESET_USER_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  const dbUrl = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./dev.db").trim();
  let targetLabel = dbUrl;
  try {
    if (dbUrl.startsWith("libsql://") || dbUrl.startsWith("https://")) {
      targetLabel = new URL(dbUrl).host;
    }
  } catch {
    targetLabel = "(unparseable DATABASE_URL)";
  }
  console.log(`Target database: ${targetLabel}`);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user found for ${email}.`);
    process.exit(1);
  }

  const account = await prisma.authAccount.findFirst({
    where: { userId: user.id, providerId: "credential" },
  });
  if (!account) {
    console.error(`No credential account found for ${email} (OAuth-only user?).`);
    process.exit(1);
  }

  const hash = await hashPassword(password);
  await prisma.authAccount.update({
    where: { id: account.id },
    data: { password: hash },
  });
  const revoked = await prisma.authSession.deleteMany({ where: { userId: user.id } });

  console.log(`Password reset for ${email}; revoked ${revoked.count} existing session(s).`);
  console.log("Sign in with the new temporary password, then change it in Settings.");
}

main()
  .catch((err) => {
    console.error("reset-password failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
