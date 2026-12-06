// Deploy the Supabase server functions in supabase/functions (needs SUPABASE_ACCESS_TOKEN in .env.local).
import { config } from "dotenv";
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
config({ path: ".env.local", quiet: true });
const ref = process.env.SUPABASE_PROJECT_REF;
if (!process.env.SUPABASE_ACCESS_TOKEN || !ref) throw new Error("SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF are required in .env.local");

// Keep the CLI's home/cache inside the project when the user profile is not writable.
const home = resolve(".tools/home");
mkdirSync(home, { recursive: true });
const env = {
  ...process.env,
  USERPROFILE: home,
  HOME: home,
  DO_NOT_TRACK: "1",
  SUPABASE_TELEMETRY_DISABLED: "1",
  npm_config_cache: resolve(".tools/npm-cache"),
};

for (const fn of readdirSync("supabase/functions", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  console.log("Deploying " + fn + " …");
  execSync(`npx --yes supabase@latest functions deploy ${fn} --remote=${ref} --no-verify-jwt --yes`, { stdio: "inherit", env });
}
