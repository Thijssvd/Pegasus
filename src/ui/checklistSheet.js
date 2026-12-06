// Turnover checklist sheet: tick items, add a note, manager sign-off.
import { applyPermissions, isManagerRole, isStaffRole } from "../perms.js";
import { personName, state, yachtById } from "../store.js";
import { esc, fmtDate, parseYmd } from "../lib/util.js";
import { checklistProgress, turnoverKindLabel } from "../lib/checklists.js";
import { showSheet, closeModal } from "./modals.js";

let openId = null;

function fmtAt(at) {
  if (!at) return "";
  const d = new Date(at);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function sheetHtml(c) {
  const y = yachtById(c.yachtId);
  const trip = (state.trips || []).find((t) => t.id === c.tripId);
  const pr = checklistProgress(c);
  let h = '<div class="sheet-hd"><h3>' + esc(c.title) + '</h3><button data-action="closeModal" aria-label="Close">×</button></div><div class="sheet-bd">';
  h += '<div class="tagrow">';
  h += '<span class="tag y">' + esc(y ? y.name : "") + "</span>";
  h += '<span class="tag">' + esc(turnoverKindLabel(c.kind)) + "</span>";
  h += '<span class="tag">due ' + esc(fmtDate(parseYmd(c.dueDate))) + "</span>";
  if (trip) h += '<span class="tag">' + esc(trip.title || trip.type) + "</span>";
  h += '<span class="tag">' + pr.done + "/" + pr.total + "</span>";
  h += "</div>";
  if (c.signedOffAt) {
    h += '<div class="tnote ok">Signed off' + (c.signedOffBy ? " by " + esc(personName(c.signedOffBy, c.signedOffBy)) : "") + " · " + esc(fmtAt(c.signedOffAt)) + "</div>";
  }

  h += '<div class="sectitle">Checklist</div><div class="stepscheck checklist-items">';
  (c.items || []).forEach((it, i) => {
    h += '<div class="checkitem">';
    h += '<label class="stepcheck"><input type="checkbox" data-action="tickCheck" data-id="' + c.id + '" data-item="' + i + '"' + (it.done ? " checked" : "") + "> <span" + (it.done ? ' style="text-decoration:line-through;color:var(--muted)"' : "") + ">" + esc(it.text) + "</span></label>";
    h += '<input class="itemnote" data-action="checkNote" data-id="' + c.id + '" data-item="' + i + '" value="' + esc(it.note || "") + '" placeholder="Note (optional)">';
    h += "</div>";
  });
  h += "</div>";

  h += '</div><div class="sheet-ft">';
  if (isManagerRole() && !c.signedOffAt) {
    h += '<button class="btn brass sm" data-action="signOffChecklist" data-id="' + c.id + '">Sign off</button>';
  }
  h += '<button class="btn lite sm" data-action="closeModal">Close</button></div>';
  return h;
}

export function openChecklistSheet(id) {
  const c = (state.checklists || []).find((x) => x.id === id);
  if (!c) return;
  openId = id;
  showSheet(sheetHtml(c));
  applyPermissions(document.getElementById("sheet"));
}

export function refreshChecklistSheet() {
  if (!openId) return;
  const modal = document.getElementById("modal");
  if (modal.classList.contains("hidden")) { openId = null; return; }
  const c = (state.checklists || []).find((x) => x.id === openId);
  if (!c) { openId = null; closeModal(); return; }
  const focused = document.activeElement;
  const item = focused && focused.dataset ? focused.dataset.item : null;
  showSheet(sheetHtml(c));
  applyPermissions(document.getElementById("sheet"));
  if (item != null) {
    const next = document.querySelector('[data-action="checkNote"][data-item="' + item + '"]');
    if (next) next.focus();
  }
}
