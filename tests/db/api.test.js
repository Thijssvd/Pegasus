// End-to-end check through the real Supabase API with the app's public key:
// sign in as each demo role and confirm what comes back.
import { describe, it, expect, afterAll } from "vitest";
import { config } from "dotenv";
import { resolve } from "node:path";
import { DEMO } from "./helpers.js";

config({ path: resolve(__dirname, "../../.env.local"), quiet: true });
const URL_ = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_PUBLISHABLE_KEY, PW = process.env.DEMO_PASSWORD;

async function signIn(email) {
  const r = await fetch(URL_ + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PW }) });
  const j = await r.json();
  if (!r.ok) throw new Error("sign-in failed: " + JSON.stringify(j));
  return j.access_token;
}
async function get(path, token) {
  const r = await fetch(URL_ + "/rest/v1/" + path, { headers: { apikey: KEY, ...(token ? { Authorization: "Bearer " + token } : {}) } });
  return { status: r.status, body: await r.json() };
}

describe("through the API", () => {
  it("anonymous requests get nothing", async () => {
    const r = await get("yachts?select=id");
    expect(r.status === 401 || (Array.isArray(r.body) && r.body.length === 0)).toBe(true);
  });
  it("crew signs in and sees the 4 demo yachts and contacts", async () => {
    const tok = await signIn(DEMO.crew);
    expect((await get("yachts?select=name", tok)).body).toHaveLength(4);
    expect((await get("contacts?select=id", tok)).body.length).toBeGreaterThan(0);
  });
  it("viewer sees yachts but no contacts", async () => {
    const tok = await signIn(DEMO.viewer);
    expect((await get("yachts?select=name", tok)).body).toHaveLength(4);
    expect((await get("contacts?select=id", tok)).body).toHaveLength(0);
  });
  it("inactive user sees no yachts", async () => {
    const tok = await signIn(DEMO.inactive);
    expect((await get("yachts?select=name", tok)).body).toHaveLength(0);
  });
});
describe("admin-users server function", () => {
  const SECRET = process.env.SUPABASE_SECRET_KEY;
  const call = async (token, body) => {
    const r = await fetch(URL_ + "/functions/v1/admin-users", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  };
  const created = [];
  afterAll(async () => {
    for (const id of created) await fetch(URL_ + "/auth/v1/admin/users/" + id, { method: "DELETE", headers: { apikey: SECRET, Authorization: "Bearer " + SECRET } });
  });

  it("refuses requests without a manager login", async () => {
    expect((await call("not-a-token", { action: "invite" })).status).toBe(401);
    for (const who of [DEMO.crew, DEMO.viewer, DEMO.inactive]) {
      const r = await call(await signIn(who), { action: "invite", email: "nobody@example.com", full_name: "X", role: "crew" });
      expect(r.status).toBe(403);
    }
  });

  it("validates the invite", async () => {
    const tok = await signIn(DEMO.manager);
    expect((await call(tok, { action: "invite", email: "not-an-email", full_name: "X", role: "crew" })).status).toBe(400);
    expect((await call(tok, { action: "invite", email: "a@example.com", full_name: "", role: "crew" })).status).toBe(400);
    expect((await call(tok, { action: "invite", email: "a@example.com", full_name: "A", role: "owner" })).status).toBe(400);
    expect((await call(tok, { action: "invite", email: DEMO.crew, full_name: "Dup", role: "crew" })).status).toBe(409);
  });

  it("a manager invites someone: active profile with the chosen role and a working one-time link", async () => {
    const tok = await signIn(DEMO.manager);
    const email = "pegasus.test-invite-" + Date.now() + "@example.com";
    const r = await call(tok, { action: "invite", email, full_name: "Test Invitee", role: "viewer", redirect_to: "http://localhost:5173/" });
    expect(r.status).toBe(200);
    created.push(r.body.user_id);
    expect(r.body.link).toMatch(/\/auth\/v1\/verify\?token=.+type=invite/);

    const users = await (await fetch(URL_ + "/rest/v1/rpc/admin_list_users", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: "{}" })).json();
    expect(users.find((u) => u.id === r.body.user_id)).toMatchObject({ full_name: "Test Invitee", role: "viewer", active: true, joined: false });

    // Opening the link signs the person in and sends them back to the app.
    const v = await fetch(r.body.link, { redirect: "manual" });
    expect(v.status).toBe(303);
    expect(v.headers.get("location")).toMatch(/^http:\/\/localhost:5173\/#access_token=.+type=invite/);
    // The same link cannot be used twice.
    const again = await fetch(r.body.link, { redirect: "manual" });
    expect(again.headers.get("location")).toMatch(/error/);
  });

  it("creates a login link for an existing person, but never redirects off-site", async () => {
    const tok = await signIn(DEMO.manager);
    const crew = (await (await fetch(URL_ + "/rest/v1/profiles?select=id&email=eq." + encodeURIComponent(DEMO.crew), { headers: { apikey: KEY, Authorization: "Bearer " + tok } })).json())[0];
    const r = await call(tok, { action: "link", user_id: crew.id, redirect_to: "https://evil.example.com/" });
    expect(r.status).toBe(200);
    expect(r.body.link).toMatch(/type=recovery/);
    expect(r.body.link).not.toContain("evil.example.com");
  });
});