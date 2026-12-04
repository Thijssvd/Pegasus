// Helpers for database permission tests. Each check runs inside a transaction
// that is always rolled back, so the demo data is never changed.
import pg from "pg";
import { config } from "dotenv";
import { resolve } from "node:path";
import { dbConfig } from "../../scripts/db.mjs";

config({ path: resolve(__dirname, "../../.env.local"), quiet: true });

export const DEMO = {
  manager: "pegasus.manager@example.com",
  crew: "pegasus.sophie@example.com",
  crew2: "pegasus.mia@example.com",
  viewer: "pegasus.office@example.com",
  inactive: "pegasus.inactive@example.com",
};

let client;
export const ids = {};

export async function setup() {
  client = new pg.Client(dbConfig());
  await client.connect();
  const rows = (await client.query("select id, email from auth.users where email = any($1)", [Object.values(DEMO)])).rows;
  for (const [k, email] of Object.entries(DEMO)) ids[k] = rows.find((r) => r.email === email)?.id;
  for (const [k, v] of Object.entries(ids)) if (!v) throw new Error(`Demo user ${k} missing - run npm run db:seed`);
}
export async function teardown() { await client?.end(); }

// Run fn(q) as a given demo user (or "anon"), exactly like a request through the API.
export async function as(who, fn) {
  await client.query("begin");
  try {
    if (who === "anon") {
      await client.query("set local role anon");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    } else if (who === "admin") {
      // stays as the database owner (like a server function)
    } else {
      await client.query("set local role authenticated");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids[who], role: "authenticated" })]);
    }
    const q = async (sql, params) => (await client.query(sql, params));
    return await fn(q);
  } finally {
    await client.query("rollback");
  }
}

// Convenience: count visible rows of a table for a user.
export const count = (who, table) => as(who, async (q) => Number((await q(`select count(*)::int n from public.${table}`)).rows[0].n));

// Get any row id (as admin) to target in tests.
export const pick = (sql, params) => as("admin", async (q) => (await q(sql, params)).rows[0]);