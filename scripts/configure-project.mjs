// Configure the Supabase project (auth settings + function secrets) via the Management API.
import { config } from "dotenv"; config({ path: ".env.local", quiet: true });
import { connect } from "./db.mjs";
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
const secrets = [
  { name: "PEGASUS_SERVICE_KEY", value: process.env.SUPABASE_SECRET_KEY },
  { name: "PEGASUS_REDIRECTS", value: [app, "http://localhost:5173", "http://localhost:4173"].join(",") },
  { name: "PEGASUS_VAPID_PUBLIC_KEY", value: process.env.VAPID_PUBLIC_KEY },
  { name: "PEGASUS_VAPID_PRIVATE_KEY", value: process.env.VAPID_PRIVATE_KEY },
  { name: "PEGASUS_VAPID_SUBJECT", value: process.env.VAPID_SUBJECT || "mailto:pegasus@example.com" },
].filter((s) => s.value);
const sec = await fetch(`https://api.supabase.com/v1/projects/${ref}/secrets`, { method: "POST", headers: H, body: JSON.stringify(secrets) });
console.log("secrets", sec.status, sec.ok ? "" : await sec.text());

// Tell the database where to call send-push, with the shared internal token.
if (process.env.PUSH_INTERNAL_TOKEN && process.env.SUPABASE_URL) {
  const url = process.env.SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/send-push";
  const c = await connect();
  try {
    await c.query("update public.app_settings set push_url = $1, push_token = $2, push_subject = $3 where id", [
      url, process.env.PUSH_INTERNAL_TOKEN, process.env.VAPID_SUBJECT || "mailto:pegasus@example.com",
    ]);
    console.log("push endpoint configured:", url);
  } finally {
    await c.end();
  }
} else {
  console.log("push endpoint not configured (run npm run push:keys first)");
}
