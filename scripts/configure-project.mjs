// Configure the Supabase project (auth settings + function secrets) via the Management API.
import { config } from "dotenv"; config({ path: ".env.local", quiet: true });
const H = { Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN, "Content-Type": "application/json" };
const ref = process.env.SUPABASE_PROJECT_REF, app = process.env.APP_URL;
const auth = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, { method: "PATCH", headers: H, body: JSON.stringify({
  site_url: app,
  uri_allow_list: [app + "/**", "http://localhost:5173/**", "http://localhost:4173/**"].join(","),
  disable_signup: true,
  password_min_length: 8,
  mailer_otp_exp: 86400, // invite / login links stay valid for 24 hours (Supabase maximum)
}) });
console.log("auth config", auth.status, auth.ok ? "" : await auth.text());
const sec = await fetch(`https://api.supabase.com/v1/projects/${ref}/secrets`, { method: "POST", headers: H, body: JSON.stringify([
  { name: "PEGASUS_SERVICE_KEY", value: process.env.SUPABASE_SECRET_KEY },
  { name: "PEGASUS_REDIRECTS", value: [app, "http://localhost:5173", "http://localhost:4173"].join(",") },
]) });
console.log("secrets", sec.status, sec.ok ? "" : await sec.text());