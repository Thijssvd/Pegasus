// Information architecture and shared navigation chrome.
// Ten screens are grouped into five destinations so the phone has a real
// bottom bar and the laptop has a stable sidebar. Each tab keeps its own URL
// hash, so existing links such as #trips or #settings still work.
import { role } from "./perms.js";
import { ui } from "./store.js";
import { esc } from "./lib/util.js";

export const SECTIONS = [
  { id: "today", label: "Today", tabs: [{ id: "today", label: "Today" }] },
  { id: "mywork", label: "My work", tabs: [{ id: "mytasks", label: "My tasks" }] },
  { id: "fleet", label: "Fleet", tabs: [{ id: "overview", label: "Overview" }, { id: "trips", label: "Trips" }, { id: "areas", label: "Areas" }] },
  { id: "work", label: "Work", tabs: [{ id: "work", label: "Work" }, { id: "watch", label: "Findings" }] },
  { id: "more", label: "More", tabs: [{ id: "week", label: "Week" }, { id: "sops", label: "SOPs" }, { id: "settings", label: "Crew & Settings" }] }
];

const lastTab = {};

export function sectionOf(tab) {
  return SECTIONS.find((s) => s.tabs.some((t) => t.id === tab)) || null;
}

export function tabForSection(sectionId, currentTab) {
  const section = SECTIONS.find((s) => s.id === sectionId);
  if (!section) return "today";
  const currentSection = sectionOf(currentTab);
  if (currentSection && currentSection.id === sectionId) return currentTab;
  const allowed = section.tabs.some((t) => t.id === lastTab[sectionId]);
  return allowed ? lastTab[sectionId] : section.tabs[0].id;
}

function visibleSection(section) {
  return section.id !== "mywork" || role() !== "viewer";
}

export function syncNav() {
  const section = sectionOf(ui.tab) || SECTIONS[0];
  const tab = section.tabs.find((t) => t.id === ui.tab) || section.tabs[0];
  lastTab[section.id] = tab.id;

  document.querySelectorAll("[data-section]").forEach((el) => {
    const sectionId = el.dataset.section;
    const item = SECTIONS.find((s) => s.id === sectionId);
    const hidden = !item || !visibleSection(item);
    el.hidden = hidden;
    const active = !hidden && sectionId === section.id;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });

  const sub = document.getElementById("subnav");
  if (sub) {
    const signature = SECTIONS.map((s) => s.id + ":" + s.tabs.map((t) => t.id).join(",")).join("|");
    if (sub.dataset.signature !== signature) {
      sub.dataset.signature = signature;
      sub.innerHTML = SECTIONS.map((s) =>
        '<div class="subnav-group" data-group="' + s.id + '"' + (visibleSection(s) ? "" : " hidden") + ">" +
        s.tabs.map((t) => '<button class="tab" type="button" data-action="tab" data-tab="' + t.id + '">' + esc(t.label) + "</button>").join("") +
        "</div>"
      ).join("");
    }
    sub.querySelectorAll(".subnav-group").forEach((group) => {
      group.hidden = group.dataset.group !== section.id;
    });
    sub.classList.toggle("single", section.tabs.length === 1);
  }

  document.querySelectorAll(".tab").forEach((el) => {
    const active = el.dataset.tab === ui.tab;
    el.classList.toggle("active", active);
    if (active) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });

  document.body.dataset.tab = ui.tab;
  const crumb = document.getElementById("crumb");
  if (crumb) {
    const showParent = section.tabs.length > 1 && section.label !== tab.label;
    crumb.innerHTML = showParent
      ? '<span class="crumb-section">' + esc(section.label) + '</span><span class="crumb-sep" aria-hidden="true">/</span><strong>' + esc(tab.label) + "</strong>"
      : "<strong>" + esc(tab.label) + "</strong>";
  }

  if (typeof document !== "undefined") document.title = "Pegasus · " + tab.label;

  // Keep the address bar in step with screens opened from search or account.
  // Skip while the auth gate is open: that hash can be a Supabase invite token.
  if (!document.body.classList.contains("gated") && location.hash.replace("#", "") !== ui.tab) {
    try { history.replaceState(null, "", location.pathname + location.search + "#" + ui.tab); } catch (e) { /* ignore */ }
  }
}
