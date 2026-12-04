// Deploy the Supabase server functions in supabase/functions (needs SUPABASE_ACCESS_TOKEN in .env.local).
import { config } from "dotenv";
import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
config({ path: ".env.local", quiet: true });
const ref = process.env.SUPABASE_PROJECT_REF;
if (!process.env.SUPABASE_ACCESS_TOKEN || !ref) throw new Error("SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF are required in .env.local");
for (const fn of readdirSync("supabase/functions", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  console.log("Deploying " + fn + " …");
  execSync(`npx --yes supabase@latest functions deploy ${fn} --remote=${ref} --use-api --no-verify-jwt --yes`, { stdio: "inherit", env: process.env });
}