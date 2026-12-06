// @vitest-environment jsdom
// Smoke test for the REAL app: builds the page from index.html, runs src/main.js,
// and clicks through every tab. Catches script errors, broken imports and
// merge-conflict text before they can reach production.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");

const TABS = ["today", "mytasks", "watch", "week", "trips", "work", "areas", "sops", "overview", "settings"];
const errors = [];

describe("tracked source files", () => {
  it("contain no merge-conflict markers", () => {
    let listing;
    try { listing = execSync("git ls-files", { encoding: "utf8", cwd: ROOT }); }
    catch { listing = ["index.html", ...readdirSync(resolve(ROOT, "src"), { recursive: true }).map((f) => "src/" + f)].join("\n"); }
    const files = listing
      .split(/\r?\n/)
      .filter((f) => /\.(html|js|mjs|cjs|css|json|toml|yml|md)$/.test(f));
    const offenders = files.filter((f) =>
      /^(<{7} |={7}\s*$|>{7} )/m.test(readFileSync(resolve(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("app smoke test", () => {
  beforeAll(async () => {
    const html = readFileSync(resolve(ROOT, "index.html"), "utf8");
    document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, "");
    localStorage.clear();
    localStorage.setItem("pegasus_dev_local", "1"); // local development mode: no account needed
    window.alert = () => {};
    window.addEventListener("error", (e) => errors.push(e.message));
    await import("../src/main.js");
    // Auth start-up is asynchronous; wait until the app has rendered.
    for (let i = 0; i < 100 && !document.getElementById("view").textContent.trim(); i++) await new Promise((r) => setTimeout(r, 20));
  });

  it("starts without errors and seeds demo data", () => {
    expect(errors).toEqual([]);
    expect(document.getElementById("authGate").classList.contains("hidden")).toBe(true);
    expect(document.body.classList.contains("gated")).toBe(false);
    const state = JSON.parse(localStorage.getItem("pegasus_interior_ops_v1"));
    expect(state.yachts.length).toBeGreaterThan(0);
    expect(state.sops.length).toBeGreaterThan(0);
  });

  it.each(TABS)("renders the %s tab", (tab) => {
    document.querySelector(`.tab[data-tab="${tab}"]`).click();
    expect(document.getElementById("view").textContent.trim().length).toBeGreaterThan(20);
    expect(document.querySelector(`.tab[data-tab="${tab}"]`).classList.contains("active")).toBe(true);
    expect(errors).toEqual([]);
  });

  it("adds a manual task from the Today tab", () => {
    document.querySelector('.tab[data-tab="today"]').click();
    document.querySelector('[data-action="addTask"]').click();
    document.getElementById("im_value").value = "Smoke test task";
    document.querySelector('#sheet [data-action="doAddTask"]').click();
    expect(document.getElementById("atMsg").textContent).toMatch(/yacht/i); // must choose a yacht in "All yachts"
    const sel = document.getElementById("at_yacht"); sel.value = sel.options[1].value;
    document.querySelector('#sheet [data-action="doAddTask"]').click();
    expect(document.getElementById("view").textContent).toContain("Smoke test task");
  });

  it("adds a trip and puts the yacht on guests aboard", () => {
    const now = new Date();
    const ds = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    document.querySelector('.tab[data-tab="trips"]').click();
    document.querySelector('[data-action="addTrip"]').click();
    const yachtId = document.getElementById("tp_yacht").value;
    document.getElementById("tp_title").value = "Smoke trip";
    document.getElementById("tp_start").value = ds;
    document.getElementById("tp_end").value = ds;
    document.querySelector('#sheet [data-action="saveTrip"]').click();

    expect(document.getElementById("view").textContent).toContain("Smoke trip");
    expect(document.getElementById("view").textContent).toContain("Owner arrival");
    const state = JSON.parse(localStorage.getItem("pegasus_interior_ops_v1"));
    expect(state.trips.some((t) => t.title === "Smoke trip")).toBe(true);
    expect(state.yachts.find((y) => y.id === yachtId).status).toBe("in-guests");
  });

  it("ticks a turnover checklist and signs it off", () => {
    const KEY = "pegasus_interior_ops_v1";
    document.querySelector('.tab[data-tab="trips"]').click();
    const open = document.querySelector('[data-action="openChecklist"]');
    expect(open).toBeTruthy();
    open.click();

    for (;;) {
      const box = document.querySelector('#sheet [data-action="tickCheck"]:not(:checked)');
      if (!box) break;
      box.click();
    }
    const sign = document.querySelector('#sheet [data-action="signOffChecklist"]');
    expect(sign).toBeTruthy();
    sign.click();
    document.querySelector('#sheet [data-action="doSignOffChecklist"]').click();

    const state = JSON.parse(localStorage.getItem(KEY));
    expect(state.checklists.some((c) => c.signedOffAt)).toBe(true);
  });

  it("shows overdue tasks and carries one to today", async () => {
    const KEY = "pegasus_interior_ops_v1";
    const saved = JSON.parse(localStorage.getItem(KEY));
    const d = new Date(); d.setDate(d.getDate() - 1);
    const ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    saved.tasks.push({
      id: "t_overdue_test", sopId: null, yachtId: saved.yachts[0].id, date: ds,
      title: "Missed test task", category: "Other", dur: 0, assignee: null, status: "todo",
      note: "", completedAt: null, source: "manual", steps: [],
    });
    const store = await import("../src/store.js");
    const { render } = await import("../src/render.js");
    store.setState(saved);
    store.setUi({ ...store.ui, tab: "today" });
    render();

    const view = document.getElementById("view");
    expect(view.textContent).toContain("Overdue");
    expect(view.textContent).toContain("Missed test task");

    const btn = view.querySelector('[data-action="carryTask"][data-id="t_overdue_test"]');
    expect(btn).toBeTruthy();
    btn.click();
    expect(view.textContent).toContain("Carried from");
    const after = JSON.parse(localStorage.getItem(KEY));
    expect(after.tasks.find((t) => t.id === "t_overdue_test").status).toBe("skipped");
    expect(after.tasks.some((t) => t.source === "manual" && t.title === "Missed test task" && t.status === "todo")).toBe(true);
  });

  it("opens a task sheet, ticks a step and adds a comment", async () => {
    const KEY = "pegasus_interior_ops_v1";
    const store = await import("../src/store.js");
    const task = store.state.tasks.find((t) => (t.steps || []).length);
    expect(task).toBeTruthy();

    store.setUi({ ...store.ui, tab: "today", crew: "all", yacht: "all", date: task.date });
    const { render } = await import("../src/render.js");
    render();
    const open = document.querySelector('[data-action="openTask"][data-id="' + task.id + '"]');
    expect(open).toBeTruthy();
    open.click();

    const sheet = document.getElementById("sheet");
    const claim = sheet.querySelector('[data-action="claimTask"]');
    if (claim) {
      claim.click();
      expect(store.state.tasks.find((t) => t.id === task.id).assignee).toBe("c0");
    }
    const box = sheet.querySelector('[data-action="tickStep"]');
    expect(box).toBeTruthy();
    box.click();
    expect(store.state.tasks.find((t) => t.id === task.id).steps[0].done).toBe(true);

    document.getElementById("tc_body").value = "Smoke comment";
    sheet.querySelector('[data-action="addTaskComment"]').click();
    await new Promise((r) => setTimeout(r, 30));
    expect(document.getElementById("taskComments").textContent).toContain("Smoke comment");
    const after = JSON.parse(localStorage.getItem(KEY));
    expect(after.tasks.find((t) => t.id === task.id).steps[0].done).toBe(true);
    expect(after.comments.some((c) => c.taskId === task.id && c.body === "Smoke comment")).toBe(true);
    sheet.querySelector('[data-action="closeModal"]').click();
  });

  it("logs a finding and assigns it to crew as a task", () => {
    const KEY = "pegasus_interior_ops_v1";
    document.querySelector('.tab[data-tab="watch"]').click();
    document.querySelector('[data-action="newFinding"]').click();
    document.getElementById("g_note").value = "Smoke leak under the sink";
    document.querySelector('#sheet [data-action="saveFinding"]').click();
    expect(document.getElementById("view").textContent).toContain("Smoke leak under the sink");

    const assign = document.querySelector('[data-action="assignFinding"]');
    expect(assign).toBeTruthy();
    assign.click();
    const sel = document.getElementById("af_assign");
    sel.value = sel.options[1].value;
    document.querySelector('#sheet [data-action="doAssignFinding"]').click();

    const state = JSON.parse(localStorage.getItem(KEY));
    const f = state.findings.find((x) => x.note === "Smoke leak under the sink");
    expect(f.status).toBe("assigned");
    expect(f.taskId).toBeTruthy();
    const task = state.tasks.find((t) => t.id === f.taskId);
    expect(task.source).toBe("finding");
    expect(task.assignee).toBe(sel.value);
    expect(document.getElementById("view").textContent).toContain("Assigned to crew");
  });

  it("asks for confirmation before removing a photo", () => {
    const state = JSON.parse(localStorage.getItem("pegasus_interior_ops_v1"));
    const btn = document.createElement("button");
    Object.assign(btn.dataset, { action: "delPhoto", area: state.areas[0].id, photo: "ph_test" });
    document.body.appendChild(btn);
    btn.click();
    expect(document.getElementById("modal").classList.contains("hidden")).toBe(false);
    expect(document.getElementById("sheet").textContent).toContain("Remove photo");
    document.querySelector('#sheet [data-action="closeModal"]').click();
    btn.remove();
  });
});