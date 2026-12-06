#!/usr/bin/env node
// Pegasus database tool.
//   node scripts/db.mjs status    show which migrations are applied
//   node scripts/db.mjs migrate   apply new files from supabase/migrations (each in a transaction)
//   node scripts/db.mjs seed      wipe app data and load the demo fleet (only when PEGASUS_ENV=demo)
//   node scripts/db.mjs fleet     wipe app data and load the real fleet (needs --yes)
// Connection details come from .env.local (never committed).
import pg from "pg";
import { config } from "dotenv";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
config({ path: resolve(ROOT, ".env.local"), quiet: true });

export function dbConfig() {
  const need = ["SUPABASE_DB_HOST", "SUPABASE_DB_USER", "SUPABASE_DB_PASSWORD"];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error("Missing in .env.local: " + missing.join(", "));
  return {
    host: process.env.SUPABASE_DB_HOST,
    port: Number(process.env.SUPABASE_DB_PORT || 5432),
    user: process.env.SUPABASE_DB_USER,
    password: process.env.SUPABASE_DB_PASSWORD,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
  };
}

export async function connect() {
  const c = new pg.Client(dbConfig());
  await c.connect();
  return c;
}

const MIGRATIONS_DIR = resolve(ROOT, "supabase", "migrations");

async function ensureMigrationsTable(c) {
  await c.query(`create schema if not exists private;
    create table if not exists private.schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
}

async function status(c) {
  await ensureMigrationsTable(c);
  const applied = new Set((await c.query("select name from private.schema_migrations")).rows.map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) console.log((applied.has(f) ? "applied  " : "PENDING  ") + f);
  return files.filter((f) => !applied.has(f));
}

async function migrate(c) {
  const pending = await status(c);
  if (!pending.length) { console.log("Database is up to date."); return; }
  for (const f of pending) {
    const sql = readFileSync(resolve(MIGRATIONS_DIR, f), "utf8");
    process.stdout.write("Applying " + f + " … ");
    try {
      await c.query("begin");
      await c.query(sql);
      await c.query("insert into private.schema_migrations (name) values ($1)", [f]);
      await c.query("commit");
      console.log("done");
    } catch (e) {
      await c.query("rollback");
      console.log("FAILED");
      throw new Error(f + ": " + e.message + (e.position ? " (at character " + e.position + ")" : ""));
    }
  }
}

async function main() {
  const cmd = process.argv[2];
  if (!["status", "migrate", "seed", "fleet"].includes(cmd)) {
    console.log("Usage: node scripts/db.mjs <status|migrate|seed|fleet [--yes] [--remove-demo-users] [--dry-run]>");
    process.exit(1);
  }
  const c = await connect();
  try {
    if (cmd === "status") await status(c);
    if (cmd === "migrate") await migrate(c);
    if (cmd === "seed") {
      if (process.env.PEGASUS_ENV !== "demo") throw new Error("Refusing to seed: PEGASUS_ENV is not 'demo' in .env.local. Seeding wipes all app data.");
      const { seedDemo } = await import("./seed-demo.mjs");
      await seedDemo(c);
    }
    if (cmd === "fleet") {
      const dryRun = process.argv.includes("--dry-run");
      if (!dryRun && !process.argv.includes("--yes")) {
        throw new Error("Refusing to load the fleet: pass --yes (this wipes all app data). Use --dry-run to rehearse.");
      }
      const { seedFleet } = await import("./seed-fleet.mjs");
      await seedFleet(c, { removeDemoUsers: process.argv.includes("--remove-demo-users"), dryRun });
    }
  } finally {
    await c.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error("\nError: " + e.message); if (process.env.DEBUG) console.error(e); process.exit(1); });
}