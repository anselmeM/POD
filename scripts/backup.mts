/**
 * Logical backup: dump every table to NDJSON under backups/<timestamp>/.
 *
 * Usage (PowerShell):
 *   $env:TURSO_DATABASE_URL = "libsql://pod-internal-…"   # omit for local dev.db
 *   $env:TURSO_AUTH_TOKEN   = "<db-token>"
 *   npx tsx scripts/backup.mts
 *
 * Output:
 *   backups/2026-12-12T04-00-00Z/manifest.json
 *   backups/2026-12-12T04-00-00Z/<table>.jsonl
 *
 * Restore approach (manual, documented in DEPLOYMENT.md): recreate an empty
 * database, apply prisma migrations, then INSERT rows from the JSONL files
 * (parents → children). Never run restore against production while it is live.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import "dotenv/config";

const url = (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || "file:./dev.db").trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || "").trim();

function targetLabel(u: string): string {
  try {
    if (u.startsWith("libsql://") || u.startsWith("https://")) return new URL(u).host;
  } catch {
    /* fall through */
  }
  return u;
}

async function main() {
  const client = authToken ? createClient({ url, authToken }) : createClient({ url });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(process.cwd(), "backups", stamp);
  fs.mkdirSync(dir, { recursive: true });

  const tableRows = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%' ORDER BY name"
  );
  const tables = tableRows.rows.map((r) => String(r.name));

  const manifest = {
    createdAt: new Date().toISOString(),
    target: targetLabel(url),
    tables: {} as Record<string, number>,
  };

  for (const table of tables) {
    const res = await client.execute(`SELECT * FROM "${table}"`);
    const lines = res.rows.map((row) => JSON.stringify(row));
    fs.writeFileSync(path.join(dir, `${table}.jsonl`), lines.join("\n") + (lines.length ? "\n" : ""), "utf8");
    manifest.tables[table] = res.rows.length;
  }

  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");

  const total = Object.values(manifest.tables).reduce((s, n) => s + n, 0);
  console.log(`Backup written: ${dir}`);
  console.log(`Target: ${manifest.target}`);
  console.log(`Tables: ${tables.length} · Rows: ${total}`);
  for (const [table, count] of Object.entries(manifest.tables)) {
    console.log(`  ${table}: ${count}`);
  }
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
