/**
 * Restore a logical backup (scripts/backup.mts output) into an EMPTY database.
 *
 * Usage (PowerShell):
 *   $env:BACKUP_DIR = "backups/2026-12-12T05-19-32-796Z"
 *   $env:TURSO_DATABASE_URL = "libsql://pod-restore-drill-…"   # scratch DB only!
 *   $env:TURSO_AUTH_TOKEN = "<token>"
 *   npx tsx scripts/restore.mts
 *
 * Safety: refuses to run without BACKUP_DIR, refuses when the target already
 * has users (use a fresh database), inserts parents before children inside a
 * single transaction.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import "dotenv/config";

// Parents before children (FK-safe).
const TABLE_ORDER = [
  "User",
  "Workspace",
  "WorkspaceMember",
  "Project",
  "Audience",
  "AudienceSegment",
  "Experiment",
  "Variant",
  "LandingPage",
  "Lead",
  "SignalEvent",
  "AIInsight",
  "AIConversation",
  "AIMessage",
  "Notification",
  "ActivityLog",
  "Webhook",
  "auth_account",
  "auth_session",
  "auth_verification",
  // Legacy empty tables that may exist from the init migration
  "Account",
  "Session",
  "VerificationToken",
];

const url = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./dev.db").trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || "").trim();
const backupDir = process.env.BACKUP_DIR;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  if (!backupDir) fail("BACKUP_DIR is required (e.g. backups/<timestamp>).");
  const dir = path.resolve(backupDir);
  if (!fs.existsSync(path.join(dir, "manifest.json"))) fail(`No manifest.json in ${dir}.`);

  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")) as {
    createdAt: string;
    target: string;
    tables: Record<string, number>;
  };

  const client = authToken ? createClient({ url, authToken }) : createClient({ url });

  const existing = await client.execute('SELECT count(*) AS n FROM "User"');
  if (Number(existing.rows[0]?.n || 0) > 0) {
    fail('Target database already contains users — refusing to restore into a non-empty database.');
  }

  const statements: Array<{ sql: string; args: unknown[] }> = [];
  for (const table of TABLE_ORDER) {
    const file = path.join(dir, `${table}.jsonl`);
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    for (const line of lines) {
      const row = JSON.parse(line) as Record<string, unknown>;
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      statements.push({
        sql: `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        args: cols.map((c) => row[c] ?? null),
      });
    }
  }

  const tx = await client.transaction("write");
  try {
    for (const stmt of statements) {
      await tx.execute(stmt);
    }
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }

  console.log(`Restored ${statements.length} rows from ${manifest.createdAt} (source: ${manifest.target}) into ${url}`);
}

main().catch((err) => {
  console.error("Restore failed:", err);
  process.exit(1);
});
