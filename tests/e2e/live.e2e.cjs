const { chromium } = require("playwright");
const fs = require("fs");
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const BASE = "http://localhost:5173/";
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function login(email, w, h) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
    p.on("pageerror", e => errs.push(email + " pageerror: " + e.message));
    p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(email + ": " + m.text()); });
    await p.goto(BASE); await p.waitForSelector("#authForm");
    await p.fill("#authEmail", email); await p.fill("#authPass", env.DEMO_PASSWORD); await p.click("#authForm button[type=submit]");
    await p.waitForSelector(".ysec, .tasks, .empty", { timeout: 30000 }); await p.waitForTimeout(1500);
    return p;
  }
  const m = await login("pegasus.manager@example.com", 1280, 900);
  const c = await login("pegasus.sophie@example.com", 390, 844);
  const v = await login("pegasus.office@example.com", 1280, 900);
  const chips = await m.locator(".ychip").allTextContents();
  console.log("yachts:", chips.join(", "));
  console.log("manager tasks today:", await m.locator("article.task").count(), "| crew:", await c.locator("article.task").count(), "| viewer:", await v.locator("article.task").count());
  console.log("crew sees Add task:", await c.isVisible('[data-action="addTask"]'), "| Remove buttons:", await c.locator('[data-action="delTask"]').count());
  console.log("viewer Add task:", await v.isVisible('[data-action="addTask"]'), "| status buttons disabled:", await v.locator('button[data-action="cycle"][disabled]').count());

  // manager adds a task for Aurora assigned to Sophie
  const title = "Live test " + Date.now();
  await m.click('[data-action="addTask"]'); await m.fill("#im_value", title);
  await m.selectOption("#at_yacht", { label: "Aurora" });
  const sophie = await m.locator("#at_assign option", { hasText: "Sophie" }).first().getAttribute("value");
  await m.selectOption("#at_assign", sophie); await m.click('#sheet [data-action="doAddTask"]');
  const t0 = Date.now();
  await c.waitForFunction(t => document.getElementById("view").textContent.includes(t), title, { timeout: 15000 });
  console.log("crew phone shows manager's new task after", Date.now() - t0, "ms");

  // crew starts + completes it
  const card = c.locator("article.task", { hasText: title });
  await card.locator('[data-action="cycle"]').click(); await c.waitForTimeout(800);
  await card.locator('[data-action="cycle"]').click();
  await m.waitForFunction(t => [...document.querySelectorAll("article.task")].some(a => a.textContent.includes(t) && a.classList.contains("st-done")), title, { timeout: 15000 });
  console.log("manager sees crew's 'done' live: yes");

  // crew logs a finding
  await c.click('.tab[data-tab="watch"]').catch(async () => { await c.click('[data-action="toggleNav"]'); await c.click('.tab[data-tab="watch"]'); });
  await c.click('[data-action="newFinding"]'); await c.fill("#g_note", "Live test finding " + title); await c.click('#sheet [data-action="saveFinding"]');
  await m.click('.tab[data-tab="watch"]');
  await m.waitForFunction(t => document.getElementById("view").textContent.includes(t), "Live test finding " + title, { timeout: 15000 });
  console.log("manager sees crew's finding: yes | crew has Resolve button:", await c.locator('[data-action="resolveFinding"]').count());

  // reload persists
  await m.reload(); await m.waitForSelector(".tab", { timeout: 20000 }); await m.waitForTimeout(2000);
  await m.click('.tab[data-tab="today"]');
  console.log("after reload task still there:", (await m.textContent("#view")).includes(title));
  await m.screenshot({ path: "tests/e2e/output/step5_manager.png" });
  await c.screenshot({ path: "tests/e2e/output/step5_crew_phone.png" });
  // toasts with errors?
  console.log("error toasts:", await m.locator(".toast.error.show").count(), await c.locator(".toast.error.show").count());
  console.log("errors:", errs.length ? errs : "none");
  // cleanup
  const pg = require("pg"); const cl = new pg.Client({ host: env.SUPABASE_DB_HOST, port: 5432, user: env.SUPABASE_DB_USER, password: env.SUPABASE_DB_PASSWORD, database: "postgres", ssl: { rejectUnauthorized: false } });
  await cl.connect(); await cl.query("delete from public.tasks where title like 'Live test %'"); await cl.query("delete from public.findings where note like 'Live test finding %'"); await cl.end();
  await b.close();
})().catch(e => { console.error("CHECK FAILED:", e.message); process.exit(1); });