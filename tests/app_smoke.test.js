// Smoke tests for the real app file (pwa/index.html), loaded in a simulated browser.
// These catch the failures that took production down: syntax errors, merge-conflict
// markers and broken CSS.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const APP = new URL("../pwa/index.html", import.meta.url);
const TABS = ["today", "watch", "week", "work", "areas", "sops", "overview", "settings"];

function loadApp() {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => errors.push(String(e.message).split("\n")[0]));
  const dom = new JSDOM(readFileSync(APP, "utf8"), {
    runScripts: "dangerously",
    url: "https://pegasus.test/",
    virtualConsole,
    pretendToBeVisual: true,
  });
  return { dom, errors };
}

describe("tracked source files", () => {
  it("contain no merge-conflict markers", () => {
    const files = execSync("git ls-files", { encoding: "utf8" })
      .split(/\r?\n/)
      .filter((f) => /\.(html|js|mjs|cjs|css|json|toml|yml|md)$/.test(f));
    const offenders = [];
    for (const f of files) {
      const text = readFileSync(new URL("../" + f, import.meta.url), "utf8");
      if (/^(<{7} |={7}\s*$|>{7} )/m.test(text)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });
});

describe("app smoke test (pwa/index.html)", () => {
  let dom, errors;
  beforeAll(() => {
    ({ dom, errors } = loadApp());
    dom.window.alert = () => {};
  });
  afterAll(() => dom && dom.window.close());

  it("loads without script or CSS errors", () => {
    expect(errors).toEqual([]);
  });

  it("seeds demo data on first start", () => {
    const raw = dom.window.localStorage.getItem("pegasus_interior_ops_v1");
    expect(raw).toBeTruthy();
    const state = JSON.parse(raw);
    expect(state.yachts.length).toBeGreaterThan(0);
    expect(state.sops.length).toBeGreaterThan(0);
  });

  it.each(TABS)("renders the %s tab", (tab) => {
    const doc = dom.window.document;
    doc.querySelector(`.tab[data-tab="${tab}"]`).click();
    const view = doc.getElementById("view");
    expect(view.textContent.trim().length).toBeGreaterThan(20);
    expect(doc.querySelector(`.tab[data-tab="${tab}"]`).classList.contains("active")).toBe(true);
    expect(errors).toEqual([]);
  });

  it("asks for confirmation before removing a photo", () => {
    const w = dom.window, doc = w.document;
    const state = JSON.parse(w.localStorage.getItem("pegasus_interior_ops_v1"));
    const area = state.areas[0];
    const btn = doc.createElement("button");
    btn.dataset.action = "delPhoto";
    btn.dataset.area = area.id;
    btn.dataset.photo = "ph_test";
    doc.body.appendChild(btn);
    btn.click();
    expect(doc.getElementById("modal").classList.contains("hidden")).toBe(false);
    expect(doc.getElementById("sheet").textContent).toContain("Remove photo");
    doc.querySelector('#sheet [data-action="closeModal"]').click();
    btn.remove();
  });
});