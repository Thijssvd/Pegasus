// send-push: delivers queued notifications to Web Push subscriptions.
// Called every minute by pg_cron (pegasus-push) with the shared token in
// app_settings.push_token. Deploy with `npm run supabase:deploy`.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("PEGASUS_SERVICE_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = Deno.env.get("PEGASUS_VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE = Deno.env.get("PEGASUS_VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("PEGASUS_VAPID_SUBJECT") ?? "mailto:pegasus@example.com";

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
if (VAPID_PUBLIC && VAPID_PRIVATE) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function authorized(req: Request): Promise<boolean> {
  const token = req.headers.get("x-pegasus-token") ?? "";
  if (!token) return false;
  const { data } = await admin.from("app_settings").select("push_token").eq("id", true).maybeSingle();
  return !!data?.push_token && token === data.push_token;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (!(await authorized(req))) return json(401, { ok: false, error: "unauthorized" });
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return json(500, { ok: false, error: "VAPID keys are not configured" });

  const { data: notes, error } = await admin
    .from("notifications")
    .select("id, profile_id, kind, title, body, url, task_id")
    .is("sent_at", null)
    .order("created_at")
    .limit(100);
  if (error) return json(500, { ok: false, error: error.message });

  let sent = 0, failed = 0, removed = 0;
  for (const n of notes ?? []) {
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth_key")
      .eq("profile_id", n.profile_id);
    const payload = JSON.stringify({
      title: n.title, body: n.body, url: n.url, kind: n.kind, taskId: n.task_id,
    });
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } },
          payload,
        );
        sent++;
      } catch (e) {
        failed++;
        const code = (e as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          removed++;
        }
      }
    }
    await admin.from("notifications").update({ sent_at: new Date().toISOString() }).eq("id", n.id);
  }

  return json(200, { ok: true, notifications: (notes ?? []).length, sent, failed, removed });
});
