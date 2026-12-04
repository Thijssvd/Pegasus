// Pegasus admin-users: manager-only actions that need the server's secret key.
// Creates one-time links instead of sending email, so the manager can share them
// over WhatsApp or email until app email is set up (roadmap step 11).
//
// POST { action: "invite", email, full_name, role, redirect_to }
// POST { action: "link", user_id, redirect_to }        -> sign-in / reset-password link
// Responses: { ok: true, link, user_id } or { ok: false, error }
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("PEGASUS_SERVICE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_REDIRECTS = (Deno.env.get("PEGASUS_REDIRECTS") ?? "https://pegasus-interior.netlify.app,http://localhost:5173,http://localhost:4173")
  .split(",").map((s) => s.trim()).filter(Boolean);
const ROLES = ["manager", "crew", "viewer"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (status: number, error: string) => reply(status, { ok: false, error });

function safeRedirect(r: unknown): string {
  const s = typeof r === "string" ? r : "";
  return ALLOWED_REDIRECTS.some((origin) => s === origin || s.startsWith(origin + "/")) ? s : ALLOWED_REDIRECTS[0];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Method not allowed");

  const admin = createClient(URL_, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  // Who is calling? Must be an active manager.
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return fail(401, "Not signed in");
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return fail(401, "Not signed in");
  const { data: me } = await admin.from("profiles").select("role, active").eq("id", who.user.id).maybeSingle();
  if (!me || !me.active || me.role !== "manager") return fail(403, "Only a manager can do this");

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fail(400, "Invalid request"); }
  const redirectTo = safeRedirect(body.redirect_to);

  try {
    if (body.action === "invite") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const fullName = String(body.full_name ?? "").trim().slice(0, 120);
      const role = String(body.role ?? "crew");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, "Enter a valid email address");
      if (!fullName) return fail(400, "Enter a name");
      if (!ROLES.includes(role)) return fail(400, "Unknown role");

      const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
      if (existing) return fail(409, "This person already has an account. Use 'Login link' on their row instead.");

      const { data, error } = await admin.auth.admin.generateLink({
        type: "invite", email, options: { redirectTo, data: { full_name: fullName } },
      });
      if (error || !data?.user) return fail(400, error?.message ?? "Could not create the invite");
      const id = data.user.id;
      await admin.auth.admin.updateUserById(id, { app_metadata: { pegasus_role: role } });
      const { error: pErr } = await admin.from("profiles").upsert({ id, full_name: fullName, email, role, active: true });
      if (pErr) return fail(500, pErr.message);
      return reply(200, { ok: true, user_id: id, link: data.properties.action_link });
    }

    if (body.action === "link") {
      const id = String(body.user_id ?? "");
      const { data: u, error } = await admin.auth.admin.getUserById(id);
      if (error || !u?.user?.email) return fail(404, "User not found");
      const { data, error: lErr } = await admin.auth.admin.generateLink({
        type: "recovery", email: u.user.email, options: { redirectTo },
      });
      if (lErr || !data) return fail(400, lErr?.message ?? "Could not create the link");
      return reply(200, { ok: true, user_id: id, link: data.properties.action_link });
    }

    return fail(400, "Unknown action");
  } catch (e) {
    console.error(e);
    return fail(500, "Something went wrong. Please try again.");
  }
});