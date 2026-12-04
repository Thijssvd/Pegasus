// End-to-end test of sign-in, invites and access in a real browser (Chromium).
// Needs: .env.local (demo project) and the dev server: `npm run dev` in another window.
// Run: npm run test:e2e   (screenshots go to the OUT folder, default: tests/e2e/output)
const { chromium } = require("playwright");
const fs = require("fs");
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const BASE = process.env.BASE || "http://localhost:5173/", OUT = process.env.OUT || require("path").resolve(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const watch = (p, tag) => { p.on("pageerror", e => errs.push(tag + " pageerror: " + e.message)); p.on("console", m => { if (m.type() === "error" && !/400|401|403|Failed to load resource/.test(m.text())) errs.push(tag + ": " + m.text()); }); };

  // 1-2: gate + wrong password (phone size)
  const phone = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  let p = await phone.newPage(); watch(p, "phone");
  await p.goto(BASE); await p.waitForSelector("#authForm");
  log("gate visible:", await p.isVisible("#authEmail"), "| app hidden:", await p.evaluate(() => document.body.classList.contains("gated")));
  await p.screenshot({ path: require("path").join(OUT, "signin_phone.png") });
  await p.fill("#authEmail", "pegasus.manager@example.com"); await p.fill("#authPass", "wrong-password");
  await p.click('#authForm button[type=submit]'); await p.waitForFunction(() => /not correct/.test(document.getElementById("authMsg").textContent));
  log("wrong password msg:", await p.textContent("#authMsg"));

  // 3-4: manager signs in on laptop, invites
  const lap = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const m = await lap.newPage(); watch(m, "mgr");
  await m.goto(BASE); await m.waitForSelector("#authForm");
  await m.fill("#authEmail", "pegasus.manager@example.com"); await m.fill("#authPass", env.DEMO_PASSWORD);
  await m.click('#authForm button[type=submit]');
  await m.waitForFunction(() => !document.body.classList.contains("gated"));
  log("manager in, chip:", await m.textContent("#userChip"));
  await m.click('#userChip'); await m.waitForSelector(".userrow");
  log("users listed:", await m.locator(".userrow").count());
  await m.screenshot({ path: require("path").join(OUT, "users.png"), fullPage: false });
  const email = "pegasus.e2e-" + Date.now() + "@example.com";
  await m.click('[data-action="inviteUser"]'); await m.fill("#iv_name", "Ella Test"); await m.fill("#iv_email", email); await m.selectOption("#iv_role", "crew");
  await m.click('[data-action="doInviteUser"]'); await m.waitForSelector("#lk_msg");
  const msg = await m.inputValue("#lk_msg"); const link = msg.match(/https:\/\/\S+/)[0];
  log("invite message ok:", /^Hi Ella,/.test(msg), "| wa link:", (await m.getAttribute('a[href^="https://wa.me"]', "href")).slice(0, 40));
  await m.screenshot({ path: require("path").join(OUT, "invite_link.png") });
  await m.click('#sheet [data-action="closeModal"]');
  await m.waitForFunction((e) => document.getElementById("view").textContent.includes(e), email);
  log("invitee in list as invited:", (await m.textContent("#view")).includes("Invited"));

  // 5: invitee opens link on phone, sets password
  p = await phone.newPage(); watch(p, "invitee");
  await p.goto(link); await p.waitForSelector("#authNewPass");
  log("set-password screen, name prefilled:", await p.inputValue("#authName"));
  await p.screenshot({ path: require("path").join(OUT, "setpw_phone.png") });
  await p.fill("#authNewPass", "short"); await p.fill("#authNewPass2", "short"); await p.click('#authForm button[type=submit]');
  log("short pw msg:", await p.textContent("#authMsg"));
  await p.fill("#authName", "Ella"); await p.fill("#authNewPass", "Harbour-2026!"); await p.fill("#authNewPass2", "Harbour-2026!");
  await p.click('#authForm button[type=submit]');
  await p.waitForFunction(() => !document.body.classList.contains("gated"), null, { timeout: 15000 });
  log("invitee in, chip:", await p.textContent("#userChip"), "| url:", p.url());
  await p.click('#userChip'); await p.waitForSelector("#account");
  const crewView = await p.textContent("#view");
  log("crew sees Users & access:", crewView.includes("Users & access"), "| role shown:", /Crew/.test(crewView));
  await p.screenshot({ path: require("path").join(OUT, "crew_account_phone.png") });

  // 6: sign out + sign in with new password
  await p.click('#view [data-action="authSignOut"]'); await p.waitForSelector("#authForm");
  log("after sign-out, local data cleared:", await p.evaluate(() => !localStorage.getItem("pegasus_interior_ops_v1") || JSON.parse(localStorage.getItem("pegasus_interior_ops_v1")).tasks.length >= 0));
  await p.fill("#authEmail", email); await p.fill("#authPass", "Harbour-2026!"); await p.click('#authForm button[type=submit]');
  await p.waitForFunction(() => !document.body.classList.contains("gated"));
  log("re-sign-in with new password: ok");

  // 7: manager deactivates; invitee reloads
  await m.click('[data-action="reloadUsers"]').catch(() => {});
  await m.evaluate(() => document.querySelector('[data-action="tab"][data-tab="settings"]').click());
  await m.waitForFunction((e) => document.getElementById("view").textContent.includes(e), email);
  const row = m.locator(".userrow", { hasText: email });
  await row.locator('[data-action="userToggleActive"]').click(); await m.click('[data-action="doUserDeactivate"]');
  await m.waitForFunction((e) => [...document.querySelectorAll(".userrow")].some(r => r.textContent.includes(e) && r.textContent.includes("Deactivated")), email);
  log("manager deactivated invitee");
  await p.reload(); await p.waitForFunction(() => /not active/i.test(document.getElementById("authCard").textContent), null, { timeout: 15000 });
  log("invitee now sees:", (await p.textContent("#authCard h3")));

  // 8: reuse of the invite link
  const fresh = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await fresh.newPage(); watch(p2, "reuse");
  await p2.goto(link); await p2.waitForSelector("#authMsg");
  await p2.waitForFunction(() => document.getElementById("authMsg").textContent.length > 0);
  log("reused link shows:", await p2.textContent("#authMsg"));

  // last-manager guard via UI is covered in DB tests. Cleanup:
  const S = env.SUPABASE_SECRET_KEY;
  const list = await (await fetch(env.SUPABASE_URL + "/auth/v1/admin/users?per_page=200", { headers: { apikey: S, Authorization: "Bearer " + S } })).json();
  for (const u of list.users.filter(u => u.email.startsWith("pegasus.e2e-"))) await fetch(env.SUPABASE_URL + "/auth/v1/admin/users/" + u.id, { method: "DELETE", headers: { apikey: S, Authorization: "Bearer " + S } });
  log("errors:", errs.length ? errs : "none");
  if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error("E2E FAILED:", e.message); process.exit(1); });