/**
 * Provision a PoD user account (internal deployments / admin bootstrap).
 *
 * Usage (PowerShell):
 *   $env:CREATE_USER_EMAIL = "you@firstmiledev.com"
 *   $env:CREATE_USER_PASSWORD = "<set-securely-in-this-shell-only>"
 *   $env:CREATE_USER_NAME = "Your Name"          # optional
 *   $env:INTERNAL_MODE = "0"                     # BA sign-up must be enabled for this run
 *   npx tsx scripts/create-user.mts
 *
 * Notes:
 * - Never pass the password as a CLI argument (shell history / process lists).
 * - Creates the Better Auth user (email+password credential) and, like the
 *   old JIT flow, a personal trial workspace owned by the new user.
 * - Refuses to run when the account already exists (no silent resets —
 *   rotate passwords through the normal sign-in -> settings flow instead).
 * - Target DB is whatever lib/prisma.ts resolves (DATABASE_URL /
 *   TURSO_DATABASE_URL) — point it at pod-internal for production accounts.
 */
import { auth } from "../lib/auth-server";
import { prisma } from "../lib/prisma";

async function main() {
  const email = (process.env.CREATE_USER_EMAIL || "").trim().toLowerCase();
  const password = process.env.CREATE_USER_PASSWORD || "";
  const name =
    (process.env.CREATE_USER_NAME || "").trim() ||
    email.split("@")[0] ||
    "Team member";

  // Print the resolved DB target (host only, never credentials) so the
  // operator can confirm prod-vs-local before anything is written.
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

  if (!email.includes("@")) {
    console.error("CREATE_USER_EMAIL is missing or invalid.");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("CREATE_USER_PASSWORD must be at least 8 characters.");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.error(`Account already exists for ${email} (id=${existing.id}). Refusing to overwrite.`);
    process.exit(1);
  }

  let result;
  try {
    result = await auth.api.signUpEmail({
      body: { name, email, password },
    });
  } catch (err) {
    console.error(
      "Sign-up failed. In internal mode (INTERNAL_MODE=1) Better Auth has sign-up disabled — " +
        "re-run with INTERNAL_MODE=0 for this provisioning shell only.",
      err instanceof Error ? err.message : err
    );
    process.exit(1);
  }

  const userId = result?.user?.id;
  if (!userId) {
    console.error("Sign-up returned no user id.");
    process.exit(1);
  }

  // Personal workspace bootstrap (same shape as the old Clerk JIT flow and
  // the getAuthenticatedWorkspace auto-heal in lib/workspace.ts).
  const workspace = await prisma.workspace.create({
    data: {
      name: `${name}'s Workspace`,
      plan: "trial",
      ownerId: userId,
    },
  });
  await prisma.workspaceMember.create({
    data: { userId, workspaceId: workspace.id, role: "owner" },
  });

  console.log(`Created user ${email} (id=${userId})`);
  console.log(`Created workspace "${workspace.name}" (id=${workspace.id})`);
}

main()
  .catch((err) => {
    console.error("create-user failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
