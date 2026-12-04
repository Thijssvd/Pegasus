// End-to-end check through the real Supabase API with the app's public key:
// sign in as each demo role and confirm what comes back.
import { describe, it, expect } from "vitest";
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