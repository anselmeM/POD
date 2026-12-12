/**
 * Issue a one-time password-reset link for a user (no email service needed).
 *
 * Usage (PowerShell):
 *   $env:RESET_LINK_EMAIL = "you@firstmiledev.com"
 *   $env:TURSO_DATABASE_URL = "libsql://pod-internal-…"   # omit for local DB
 *   $env:TURSO_AUTH_TOKEN = "<db-token>"                    # omit for local DB
 *   $env:APP_URL = "https://pod-blue-nine.vercel.app"
 *   npx tsx scripts/create-reset-link.mts
 *
 * Writes the URL to a local file (never prints it) and creates a Better Auth
 * verification row `reset-password:<token>` valid for 30 minutes. Open the
 * URL, set a new password, sign in.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { prisma } from "../lib/prisma";

async function main() {
  const email = (process.env.RESET_LINK_EMAIL || "").trim().toLowerCase();
  const appUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

  if (!email.includes("@")) {
    console.error("RESET_LINK_EMAIL is missing or invalid.");
    process.exit(1);
  }

  const dbUrl = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./dev.db").trim();
  let targetLabel = dbUrl;
  try {
    if (dbUrl.startsWith("libsql://") || dbUrl.startsWith("https://")) targetLabel = new URL(dbUrl).host;
  } catch {
    targetLabel = "(unparseable DATABASE_URL)";
  }
  console.log(`Target database: ${targetLabel}`);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user found for ${email}. Provision the account first (scripts/create-user.mts).`);
    process.exit(1);
  }

  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.authVerification.create({
    data: {
      id: randomBytes(24).toString("base64url"),
      identifier: `reset-password:${token}`,
      value: user.id,
      expiresAt,
    },
  });

  const url = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const filePath = process.env.RESET_LINK_FILE || `${process.env.TEMP || "."}\\pod-reset-link.txt`;
  writeFileSync(filePath, url, "utf8");

  console.log(`Reset link written to: ${filePath} (valid 30 minutes)`);
  console.log(`Open it, set a new password, delete the file.`);
}

main()
  .catch((err) => {
    console.error("create-reset-link failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
