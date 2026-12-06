// Trips: owner stays, charters, rental stays and day trips per boat.
// A trip sets the boat's operational status to "guests aboard" on those dates,
// which is what decides which routines the task generator creates.
import { newId } from "../lib/ids.js";
import { isManagerRole } from "../perms.js";
import { closeModal, showSheet } from "../ui/modals.js";
import { render } from "../render.js";
import { state, ui } from "../store.js";
import { flush, generateTurnoversNow, isCloud, reload, toast } from "../cloud.js";
import { addDays, esc, fmtDate, parseYmd, ymd } from "../lib/util.js";
import { statusLabel } from "../lib/schedule.js";
import { checklistProgress, turnoverKindLabel } from "../lib/checklists.js";
import { generateTurnoversLocal } from "../turnovers.js";
import {
  TRIP_TYPES, tripTypeLabel, tripOnDate, overlappingTrips,
  refreshYachtsForTrips, opStatusOn, appStatusFromOp,
} from "../lib/trips.js";

const today = () => ymd(new Date());
const tripDates = (t) => t.startsOn === t.endsOn
  ? fmtDate(parseYmd(t.startsOn))
  : fmtDate(parseYmd(t.startsOn)) + " – " + fmtDate(parseYmd(t.endsOn));

function strip(y, trips, ds) {
  let cells = "";
  for (let i = 0; i < 21; i++) {
    const d = addDays(parseYmd(ds), i);
    const day = ymd(d);
    const t = tripOnDate(trips, y.id, day);
    const cls = "tripcell" + (t ? " on" : "") + (i === 0 ? " today" : "");
    const label = t ? (t.title || tripTypeLabel(t.type)) : "No trip";
    cells += '<div class="' + cls + '" title="' + esc(fmtDate(d) + " · " + label) + '">' + d.getDate() + "</div>";
  }
  return '<div class="tripstrip" aria-label="Next three weeks">' + cells + "</div>";
}

function tripRow(t) {
  const overlaps = overlappingTrips(t, state.trips);
  const guests = t.guests == null ? "" : " · " + t.guests + " guest" + (t.guests === 1 ? "" : "s");
  let h = '<div class="lrow">';
  h += '<span class="tag">' + esc(tripTypeLabel(t.type)) + "</span>";
  h += '<div class="grow"><div class="nm">' + esc(t.title || tripTypeLabel(t.type)) + "</div>";
  h += '<div class="rl">' + esc(tripDates(t)) + guests + (t.notes ? " · " + esc(t.notes) : "") + "</div>";
  if (overlaps.length) h += '<div class="rl" style="color:var(--amber)">Overlaps “' + esc(overlaps[0].title || tripTypeLabel(overlaps[0].type)) + "”</div>";
  const runs = (state.checklists || []).filter((c) => c.tripId === t.id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (runs.length) {
    h += '<div class="tagrow" style="margin-top:6px">';
    for (const c of runs) {
      const pr = checklistProgress(c);
      h += '<button class="mini" data-action="openChecklist" data-id="' + c.id + '">' + esc(turnoverKindLabel(c.kind)) + " " + pr.done + "/" + pr.total + (c.signedOffAt ? " ✓" : "") + "</button>";
    }
    h += "</div>";
  } else if (["owner", "charter", "rental"].indexOf(t.type) >= 0) {
    h += '<div class="rl" style="color:var(--muted)">Turnover checklists are created automatically (arrival 2 days before).</div>';
  }
  h += "</div>";
  if (isManagerRole()) {
    h += '<button class="mini" data-action="editTrip" data-id="' + t.id + '">Edit</button>';
    h += '<button class="mini" data-action="delTrip" data-id="' + t.id + '" style="color:var(--red)">Delete</button>';
  }
  h += "</div>";
  return h;
}

function tripsList(trips, ds) {
  if (!trips.length) {
    return '<div class="empty">No trips planned.' + (isManagerRole() ? ' Tap “+ Add trip” to plan an owner stay, charter or rental.' : "") + "</div>";
  }
  const upcoming = trips.filter((t) => t.endsOn >= ds).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const past = trips.filter((t) => t.endsOn < ds).sort((a, b) => b.startsOn.localeCompare(a.startsOn)).slice(0, 5);
  let h = '<div class="list">' + upcoming.map(tripRow).join("") + "</div>";
  if (past.length) h += '<div class="sectitle" style="margin:12px 0 6px">Past</div><div class="list">' + past.map(tripRow).join("") + "</div>";
  return h;
}

export function viewTrips() {
  const ds = today();
  const yachts = ui.yacht === "all" ? state.yachts : state.yachts.filter((y) => y.id === ui.yacht);
  let h = '<div class="toolbar"><h2>Trips</h2>';
  h += '<div class="toolbar-row"><span class="tag">Owner · charter · rental · day</span>';
  if (isManagerRole()) h += '<button class="btn brass" data-action="addTrip">+ Add trip</button><button class="btn lite sm" data-action="generateTurnovers">Generate checklists</button>';
  h += "</div>";
  h += '<p class="hint" style="margin:-4px 0 0">A trip means “guests aboard” on those dates, so the guest routines run. Same-day changeovers are allowed; overlapping trips are flagged.</p></div>';
  if (!yachts.length) return h + '<div class="empty">No yachts yet.</div>';

  for (const y of yachts) {
    const trips = (state.trips || []).filter((t) => t.yachtId === y.id);
    const now = tripOnDate(trips, y.id, ds);
    h += '<section class="ysec">';
    h += '<div class="yhead"><span class="ydot" style="background:' + y.color + '"></span><span class="yname">' + esc(y.name) + "</span>";
    h += '<span class="tag" style="background:var(--gray-bg);color:var(--ink2)">' + esc(statusLabel(appStatusFromOp(opStatusOn(y, ds, state.trips)))) + "</span>";
    if (now) h += '<span class="tag" style="background:var(--green-bg);color:var(--green)">Guests aboard: ' + esc(now.title || tripTypeLabel(now.type)) + "</span>";
    h += "</div>";
    h += strip(y, trips, ds);
    h += tripsList(trips, ds);
    h += "</section>";
  }
  return h;
}

export function openTripModal(id, presetYachtId) {
  const t = id ? (state.trips || []).find((x) => x.id === id) : null;
  const yid = t ? t.yachtId : (presetYachtId || (ui.yacht !== "all" ? ui.yacht : (state.yachts[0] || {}).id));
  let b = '<div class="sheet-hd"><h3>' + (t ? "Edit trip" : "Add trip") + '</h3><button data-action="closeModal" aria-label="Close">×</button></div><div class="sheet-bd">';
  b += '<div class="fieldrow"><div class="field"><label for="tp_yacht">Yacht</label><select id="tp_yacht">';
  for (const y of state.yachts) b += '<option value="' + y.id + '"' + (yid === y.id ? " selected" : "") + ">" + esc(y.name) + "</option>";
  b += '</select></div><div class="field"><label for="tp_type">Type</label><select id="tp_type">';
  for (const [k, l] of TRIP_TYPES) b += '<option value="' + k + '"' + (t && t.type === k ? " selected" : "") + ">" + l + "</option>";
  b += "</select></div></div>";
  b += '<div class="field"><label for="tp_title">Name / who</label><input id="tp_title" value="' + esc(t ? t.title : "") + '" placeholder="e.g. Owner week — Andersen party"></div>';
  b += '<div class="fieldrow"><div class="field"><label for="tp_start">Start</label><input type="date" id="tp_start" value="' + esc(t ? t.startsOn : today()) + '"></div>';
  b += '<div class="field"><label for="tp_end">End</label><input type="date" id="tp_end" value="' + esc(t ? t.endsOn : today()) + '"></div></div>';
  b += '<div class="field"><label for="tp_guests">Guests (optional)</label><input type="number" id="tp_guests" min="0" max="100" value="' + (t && t.guests != null ? t.guests : "") + '"></div>';
  b += '<div class="field"><label for="tp_notes">Notes</label><textarea id="tp_notes" placeholder="Allergies, preferences, anything the crew should know">' + esc(t ? t.notes : "") + "</textarea></div>";
  b += '<div id="tpMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveTrip" data-id="' + (t ? t.id : "") + '">Save</button></div>';
  showSheet(b, "#tp_title");
}

export function saveTrip(id) {
  const msg = (text) => { const el = document.getElementById("tpMsg"); if (el) el.textContent = text; };
  const yachtId = document.getElementById("tp_yacht").value;
  const type = document.getElementById("tp_type").value;
  const title = document.getElementById("tp_title").value.trim();
  const startsOn = document.getElementById("tp_start").value;
  const endsOn = document.getElementById("tp_end").value || startsOn;
  const guestsRaw = document.getElementById("tp_guests").value.trim();
  const notes = document.getElementById("tp_notes").value.trim();
  if (!yachtId) { msg("Choose a yacht."); return; }
  if (!startsOn) { msg("Choose a start date."); return; }
  if (endsOn < startsOn) { msg("The end date can't be before the start date."); return; }

  const guests = guestsRaw === "" ? null : Math.max(0, Math.min(100, Number(guestsRaw) || 0));
  state.trips = state.trips || [];
  let t = id ? state.trips.find((x) => x.id === id) : null;
  if (t) Object.assign(t, { yachtId, type, title, startsOn, endsOn, guests, notes });
  else {
    t = { id: newId(), yachtId, type, title, startsOn, endsOn, guests, notes, createdBy: null };
    state.trips.push(t);
  }
  const overlaps = overlappingTrips(t, state.trips);
  for (const c of state.checklists || []) {
    if (c.tripId === t.id) c.dueDate = c.kind === "owner_departure" ? endsOn : startsOn;
  }
  if (isCloud()) {
    flush().then(() => generateTurnoversNow(14)).then(() => reload()).catch(() => {});
  } else {
    generateTurnoversLocal();
  }
  refreshYachtsForTrips(state);
  closeModal();
  render();
  if (overlaps.length) toast("Heads up: this trip overlaps “" + (overlaps[0].title || tripTypeLabel(overlaps[0].type)) + "”.");
}

export function deleteTrip(id) {
  state.trips = (state.trips || []).filter((t) => t.id !== id);
  state.checklists = (state.checklists || []).filter((c) => c.tripId !== id);
  refreshYachtsForTrips(state);
  render();
}
