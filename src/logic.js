// Pure utility and logic functions extracted from pwa/index.html.
// These functions take all dependencies as parameters so they can be
// unit tested without a browser or global state.

export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function uid(p) {
  return (p || "x") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function ymd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + dd;
}

export function parseYmd(s) {
  const p = String(s).split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function isoWeekday(d) {
  const g = d.getDay();
  return g === 0 ? 7 : g;
}

export function mondayOf(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - (isoWeekday(x) - 1));
  return x;
}

export const BASE_WEEK = new Date(2026, 0, 5);

export function weekIndex(d) {
  return Math.round((mondayOf(d) - BASE_WEEK) / (7 * 864e5));
}

export function fmtDate(d) {
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return DAYS[isoWeekday(d) - 1] + " " + d.getDate() + " " + d.toLocaleString("en-GB", { month: "short" });
}

export function rangeLabel(mon) {
  const end = addDays(mon, 6);
  const m1 = mon.toLocaleString("en-GB", { month: "short" });
  const m2 = end.toLocaleString("en-GB", { month: "short" });
  const y = end.getFullYear();
  return mon.getDate() + (m1 === m2 ? "" : " " + m1) + " – " + end.getDate() + " " + m2 + " " + y;
}

export function initials(n) {
  return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
}

export function biPhase(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 2;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function freqLabel(s) {
  if (s.freq === "daily") return "Daily";
  if (s.freq === "weekly") return "Weekly · " + DAYS[(s.anchor || 1) - 1];
  if (s.freq === "biweekly") return "Every 2 wks · " + DAYS[(s.anchor || 1) - 1];
  if (s.freq === "monthly") return "Monthly · day " + s.anchor;
  if (s.freq === "days") {
    const dd = (s.days || []).map(n => DAYS[n - 1]).join(", ");
    return "Days · " + (dd || "—");
  }
  return "One-off";
}

export function freqShort(s) {
  if (!s) return "One-off";
  return s.freq === "daily" ? "Daily" : s.freq === "weekly" ? "Weekly" : s.freq === "biweekly" ? "2-weekly" : s.freq === "monthly" ? "Monthly" : s.freq === "days" ? "Selected days" : "One-off";
}

export function isDue(sop, d) {
  const wd = isoWeekday(d);
  switch (sop.freq) {
    case "daily": return true;
    case "weekly": return wd === sop.anchor;
    case "biweekly": return wd === sop.anchor && (((weekIndex(d) % 2) + 2) % 2) === biPhase(sop.id);
    case "monthly": return d.getDate() === sop.anchor;
    case "days": return Array.isArray(sop.days) && sop.days.indexOf(wd) >= 0;
    default: return false;
  }
}

export function contextOf(y) {
  if (!y) return "guests";
  if (y.status === "off") return "off";
  if (y.status === "in-empty") return "noguests";
  return "guests";
}

export function statusLabel(st) {
  if (st === "off") return "Off-season";
  if (st === "in-empty") return "In-season · guests off";
  return "In-season · guests aboard";
}

export function sopApplies(sop, y) {
  const w = sop.when || "always";
  if (w === "always") return true;
  if (!y) return true;
  if (w === "in") return y.status !== "off";
  return w === contextOf(y);
}

export function areaKind(name) {
  return /cabin|suite|master/i.test(name || "") ? "Cabin" : "Other";
}

export function matchYacht(text, yachts) {
  const t = (text || "").toLowerCase();
  for (const y of yachts) {
    const short = y.name.toLowerCase().replace(/[^a-z]/g, "");
    if (t.includes(y.name.toLowerCase()) || t.includes(y.id) || (short.length > 3 && t.replace(/[^a-z]/g, "").includes(short))) return y;
  }
  const tl = t;
  if (tl.includes("ytl")) return yachts.find(y => y.id === "ytl");
  if (tl.includes("journey")) return yachts.find(y => y.id === "journey");
  if (tl.includes("alexa")) return yachts.find(y => y.id === "alexa");
  return null;
}

export function matchArea(text, yachtId, areas) {
  const t = (text || "").toLowerCase();
  let best = null;
  for (const a of areas) {
    if (yachtId && a.yachtId !== yachtId) continue;
    if (a.name.toLowerCase().includes(t)) {
      if (!best || a.name.length > best.name.length) best = a;
    }
  }
  return best;
}

export function resolveYachtName(v, yachts) {
  if (!v) return null;
  const byId = yachts.find(y => y.id === v);
  if (byId) return byId;
  const q = String(v).toLowerCase();
  return yachts.find(y => y.name.toLowerCase() === q) ||
    yachts.find(y => y.name.toLowerCase().includes(q) || q.includes(y.name.toLowerCase()) || q === y.id) ||
    matchYacht(v, yachts);
}

export function resolveAreaName(v, yachtId, areas) {
  if (!v) return null;
  const byId = areas.find(a => a.id === v);
  if (byId) return byId;
  const q = String(v).toLowerCase();
  return areas.find(a => (!yachtId || a.yachtId === yachtId) && a.name.toLowerCase().includes(q)) || null;
}

export function parseTime(text) {
  let m = /([01]?[0-9]|2[0-3])[:.]([0-5][0-9])/.exec(text);
  if (m) return (m[1].length < 2 ? "0" : "") + m[1] + ":" + m[2];
  m = /([0-9]{1,2})(?::([0-5][0-9]))? ?(am|pm)/i.exec(text);
  if (m) {
    let hh = parseInt(m[1], 10);
    if (/pm/i.test(m[3]) && hh < 12) hh += 12;
    if (/am/i.test(m[3]) && hh === 12) hh = 0;
    return (hh < 10 ? "0" : "") + hh + ":" + (m[2] || "00");
  }
  return "";
}

export function parseDate(text) {
  const t = (text || "").toLowerCase();
  if (t.includes("today")) return ymd(new Date());
  if (t.includes("tomorrow")) return ymd(addDays(new Date(), 1));
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  for (let i = 0; i < 7; i++) {
    if (t.includes(days[i])) {
      const now = new Date();
      let diff = (i - now.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return ymd(addDays(now, diff));
    }
  }
  return "";
}

export function cleanTitle(text) {
  let s = String(text || "");
  s = s.replace(/^(please\s+)?(add|create|make|set up|schedule|remember|remind me|log|put)\b[^a-z0-9]*/i, "");
  s = s.replace(/\b(a|an|the)\s+(task|reminder|routine|job)\b/ig, "");
  s = s.replace(/\bto\s+/i, "");
  s = s.replace(/\s+/g, " ").trim();
  if (s) s = s.charAt(0).toUpperCase() + s.slice(1);
  return s || "New task";
}

export function searchAll(q, state) {
  q = (q || "").toLowerCase().trim().replace(/^(the|a|an)\s+/, "");
  if (!q) return [];
  const res = [];
  const yachtName = (id) => state.yachts.find(y => y.id === id)?.name || "—";
  for (const y of state.yachts) {
    if (y.name.toLowerCase().includes(q)) res.push({ label: y.name, sub: "Yacht", id: y.id, kind: "yacht" });
  }
  for (const a of state.areas) {
    if ((a.name + " " + (a.spec || "") + " " + (a.note || "")).toLowerCase().includes(q)) {
      res.push({ label: a.name, sub: "Area · " + yachtName(a.yachtId), id: a.id, kind: "area" });
    }
  }
  for (const s of state.sops) {
    if ((s.title + " " + (s.steps || []).join(" ") + " " + (s.materials || "")).toLowerCase().includes(q)) {
      res.push({ label: s.title, sub: "SOP · " + (s.yachtId === "all" ? "All yachts" : yachtName(s.yachtId)), id: s.id, kind: "sop" });
    }
  }
  for (const t of state.tasks) {
    if ((t.title + " " + (t.note || "")).toLowerCase().includes(q)) {
      res.push({ label: t.title, sub: "Task · " + t.date, id: t.id, kind: "task" });
    }
  }
  for (const f of state.findings) {
    if ((f.type + " " + (f.note || "")).toLowerCase().includes(q)) {
      res.push({ label: f.type + " — " + (f.note || ""), sub: "Finding · " + yachtName(f.yachtId), id: f.id, kind: "finding" });
    }
  }
  for (const w of state.workOrders) {
    if ((w.title + " " + (w.scope || "")).toLowerCase().includes(q)) {
      res.push({ label: w.title, sub: "Work order · " + woStatusLabel(w.status), id: w.id, kind: "work" });
    }
  }
  for (const c of state.crew || []) {
    if ((c.name + " " + (c.role || "")).toLowerCase().includes(q)) {
      res.push({ label: c.name, sub: "Crew · " + (c.role || "Crew"), id: c.id, kind: "crew" });
    }
  }
  return res;
}

const WO_STATUS = ["scheduled", "in-progress", "done", "signed-off"];

export function woStatusLabel(s) {
  return s === "scheduled" ? "Scheduled" : s === "in-progress" ? "In progress" : s === "done" ? "Done — awaiting sign-off" : "Signed off";
}

export function pendingApprovals(tasks, ui) {
  return tasks.filter(t => t.requiresApproval && t.approvalStatus === "pending" && (ui.yacht === "all" || t.yachtId === ui.yacht));
}

export function readinessRun(state, yid) {
  return state.readiness[yid] || null;
}

export function readinessDone(run) {
  return run ? run.items.filter(i => i.done).length : 0;
}

export function startReadiness(state, yid, force) {
  const cur = state.readiness[yid];
  if (cur && !cur.signedOffAt && !force) return;
  state.readiness[yid] = {
    items: (state.readinessTemplate || defaultReadinessItems()).map(l => ({ id: uid("rd"), label: l, done: false, doneAt: null })),
    startedAt: Date.now(), signedOffAt: null, signedOffBy: null,
  };
}

export function defaultReadinessItems() {
  return ["Cabins set to standard", "Welcome amenities & toiletries placed", "Wine/champagne chilled, glassware set", "Fresh flowers arranged", "Lighting & cabin temperature set", "Final walkthrough & sign-off"];
}

export function normalizeSopsAndTasks(state) {
  if (!Array.isArray(state.workOrders)) state.workOrders = [];
  if (!state.readiness || typeof state.readiness !== "object") state.readiness = {};
  if (!Array.isArray(state.readinessTemplate) || !state.readinessTemplate.length) state.readinessTemplate = defaultReadinessItems();
  if (!state.assistant) state.assistant = { messages: [], settings: { provider: "mock", model: "", key: "" } };
  if (!Array.isArray(state.assistant.messages)) state.assistant.messages = [];
  if (!state.assistant.settings) state.assistant.settings = { provider: "mock", model: "", key: "" };
  for (const y of state.yachts) {
    if (!y.status) y.status = "in-guests";
    if (typeof y.nextArrival !== "string") y.nextArrival = "";
  }
  for (const s of state.sops) {
    if (!s.scope) {
      if (s.title === "Guest Cabin Deep Clean" || s.title === "Turn & Rotate Mattresses" || s.title === "Bedding Air & Flip") s.scope = "guestCabin";
      else s.scope = "yacht";
    }
    if (!s.when) {
      if (s.title === "Guest Cabin Deep Clean" || s.title === "Bedding Air & Flip") s.when = "in";
      else if (s.title === "Turn & Rotate Mattresses" || s.title === "Protective Covers & Cushions In") s.when = "off";
      else s.when = "always";
    }
    if (!Array.isArray(s.days)) s.days = [];
    if (typeof s.time !== "string") s.time = "";
    if (s.requiresApproval === undefined) s.requiresApproval = false;
  }
  if (!state.sops.some(s => s.title === "Crew Cabin Clean & Inspect")) {
    state.sops.push({
      id: "s_crew_cabin_inspect", yachtId: "all", title: "Crew Cabin Clean & Inspect",
      category: "Crew Cabins", freq: "weekly", anchor: 5, dur: 45, scope: "crewCabin", when: "always",
      steps: ["Strip and remake bunks to standard", "Vacuum floor and under bunks", "Dust surfaces, lockers and shelves", "Check storage and personal effects are secure", "Check for leaks, damp or mould", "Report damage or maintenance issues"],
      materials: "Vacuum, cloths, interior cleaner",
      safety: "Respect crew belongings; report, don't move valuables.",
    });
  }
  if (!Array.isArray(state.tasks)) state.tasks = [];
  for (const t of state.tasks) {
    if (t.approvalStatus === undefined) t.approvalStatus = "none";
    if (t.requiresApproval === undefined) t.requiresApproval = false;
    if (t.startedAt === undefined) t.startedAt = null;
    if (t.actualMins === undefined) t.actualMins = null;
    if (t.source === undefined) t.source = t.sopId ? "sop" : "manual";
    if (t.dueAt === undefined) t.dueAt = null;
  }
  state.tasks = state.tasks.filter(t => {
    if (!t.sopId) return true;
    const s = state.sops.find(x => x.id === t.sopId);
    if (!s) return true;
    const scoped = !!s.areaId || (s.scope && s.scope !== "yacht");
    if (scoped && !t.areaId && t.status !== "done") return false;
    const ty = state.yachts.find(y => y.id === t.yachtId);
    if (ty && t.status !== "done" && !sopApplies(s, ty)) return false;
    return true;
  });
}

export function ensureAreasState(state) {
  if (!Array.isArray(state.areas) || !state.areas.length) state.areas = buildAreas(state);
  for (const a of state.areas) {
    if (!Array.isArray(a.photos)) a.photos = [];
    if (typeof a.note !== "string") a.note = "";
  }
}

export function buildAreas(state) {
  const list = [];
  const A = (yachtId, name, group, spec) => list.push({ id: "a_" + yachtId + "_" + list.length, yachtId, name, group, spec: spec || "", note: "", photos: [] });

  A("ytl", "Main saloon", "Guest", "");
  A("ytl", "Guest pantry", "Guest", "");
  A("ytl", "Crew mess", "Crew", "");
  A("ytl", "Owner's suite", "Guest", "Study, bedroom and bathroom");
  A("ytl", "Bridge", "Common", "");
  A("ytl", "Main deck head", "Guest", "");
  A("ytl", "Cabin starboard aft", "Guest", "1 double + 1 single bed, bathroom");
  A("ytl", "Cabin port aft", "Guest", "3 single beds, bathroom");
  A("ytl", "Cabin starboard forward", "Guest", "3 single beds, bathroom");
  A("ytl", "Cabin port forward", "Guest", "3 single beds, bathroom");
  A("ytl", "Crew cabin port", "Crew", "");
  A("ytl", "Crew cabin starboard", "Crew", "");
  A("ytl", "Crew cabin forward", "Crew", "");

  A("journey", "Main saloon", "Guest", "");
  A("journey", "Study", "Guest", "");
  A("journey", "Bridge", "Common", "");
  A("journey", "Dining room & day head", "Guest", "");
  A("journey", "Crew mess & galley", "Crew", "");
  A("journey", "Crew mess pantry", "Crew", "");
  A("journey", "Forward cabin", "Guest", "Double + single bed, bathroom, walk-in closet");
  A("journey", "Cabin port forward", "Guest", "2 single beds, bathroom");
  A("journey", "Cabin starboard forward", "Guest", "2 single beds, bathroom");
  A("journey", "Cabin port aft", "Guest", "2 single beds, bathroom");
  A("journey", "Cabin starboard aft", "Guest", "2 single beds");
  A("journey", "Aft master cabin", "Guest", "Double bed, bathroom, walk-in closet");
  A("journey", "Crew cabin starboard aft", "Crew", "");
  A("journey", "Crew cabin port aft", "Crew", "");
  A("journey", "Crew cabin starboard forward", "Crew", "");
  A("journey", "Crew cabin port forward", "Crew", "");
  A("journey", "Crew bath / day head", "Crew", "");

  A("alexa", "Doghouse", "Common", "");
  A("alexa", "Galley", "Crew", "");
  A("alexa", "Captain's cabin & bathroom", "Crew", "");
  A("alexa", "Main saloon", "Guest", "");
  A("alexa", "Cabin port aft", "Guest", "2 singles (can convert to double), bathroom");
  A("alexa", "Cabin port forward", "Guest", "2 singles (can convert to double), bathroom");
  A("alexa", "Master cabin", "Guest", "Double bed, bathroom");
  A("alexa", "Cabin starboard forward", "Guest", "2 singles + pullout (3 pax), bathroom");
  A("alexa", "Port crew cabin", "Crew", "2 single bunk beds");
  A("alexa", "Crew bathroom", "Crew", "");
  A("alexa", "Forward crew mess / cabin", "Crew", "2 single bunk beds");

  return list;
}

export const WORK_SCHEDULE = [
  { start: "08:00", end: "08:15", type: "break", label: "Morning briefing" },
  { start: "08:15", end: "10:00", type: "work" },
  { start: "10:00", end: "10:30", type: "break", label: "Breakfast" },
  { start: "10:30", end: "12:00", type: "work" },
  { start: "12:00", end: "13:00", type: "break", label: "Lunch" },
  { start: "13:00", end: "15:00", type: "work" },
  { start: "15:00", end: "15:15", type: "break", label: "Coffee break" },
  { start: "15:15", end: "17:00", type: "work" },
];

export function workSlotsForDay() {
  return WORK_SCHEDULE.filter(s => s.type === "work").map(s => ({ start: s.start, end: s.end }));
}

export function availableMinutesPerDay() {
  return workSlotsForDay().reduce((acc, s) => {
    const [sh, sm] = s.start.split(":").map(Number);
    const [eh, em] = s.end.split(":").map(Number);
    return acc + (eh * 60 + em) - (sh * 60 + sm);
  }, 0);
}

function toMinutes(t) { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; }
function toTime(m) { const h = Math.floor(m / 60); const mm = m % 60; return String(h).padStart(2, "0") + ":" + String(mm).padStart(2, "0"); }

export function planSchedule(tasks, deadline, startDate) {
  const items = (tasks || []).map(t => ({
    title: t.title || t.name || "Task",
    minutes: Number(t.minutes || t.dur || t.duration || t.est || 30) || 30,
  }));
  const start = startDate ? (startDate instanceof Date ? new Date(startDate) : parseYmd(String(startDate))) : new Date();
  start.setHours(0, 0, 0, 0);
  const end = deadline instanceof Date ? new Date(deadline) : parseYmd(String(deadline));
  end.setHours(0, 0, 0, 0);
  const slots = workSlotsForDay();
  const plan = [];
  let day = new Date(start);
  let slotIdx = 0;
  let cursor = toMinutes(slots[0].start);
  let taskIdx = 0;
  let remaining = items.length ? items[0].minutes : 0;
  const totalDays = Math.ceil((end - start) / 864e5) + 1;
  let guard = 0;
  while (taskIdx < items.length && guard < totalDays * 1000) {
    guard++;
    if (isoWeekday(day) > 5) { day = addDays(day, 1); slotIdx = 0; cursor = toMinutes(slots[0].start); remaining = items[taskIdx].minutes; continue; }
    if (day > end) break;
    if (slotIdx >= slots.length) { day = addDays(day, 1); slotIdx = 0; cursor = toMinutes(slots[0].start); remaining = items[taskIdx].minutes; continue; }
    const slotEnd = toMinutes(slots[slotIdx].end);
    const avail = slotEnd - cursor;
    if (avail <= 0) { slotIdx++; cursor = slotIdx < slots.length ? toMinutes(slots[slotIdx].start) : cursor; continue; }
    const chunk = Math.min(avail, remaining);
    const blockStart = cursor;
    const blockEnd = cursor + chunk;
    plan.push({ title: items[taskIdx].title, date: ymd(day), start: toTime(blockStart), end: toTime(blockEnd), minutes: chunk });
    cursor = blockEnd;
    remaining -= chunk;
    if (remaining <= 0) { taskIdx++; if (taskIdx < items.length) remaining = items[taskIdx].minutes; }
  }
  return plan;
}

export const planTasks = planSchedule;
export const makePlan = planSchedule;
export const generatePlan = planSchedule;
export const buildPlan = planSchedule;
export const createPlan = planSchedule;
export const schedulePlan = planSchedule;

export function digestText(state, ui) {
  const d = new Date();
  const ds = ymd(d);
  const today = state.tasks.filter(t => t.date === ds);
  const done = today.filter(t => t.status === "done");
  const pend = state.tasks.filter(t => t.requiresApproval && t.approvalStatus === "pending");
  const openF = state.findings.filter(f => !f.resolved);
  const openW = state.workOrders.filter(w => w.status !== "signed-off");
  const lines = [];
  lines.push("Interior handover — " + fmtDate(d));
  lines.push("Watch: " + (ui.watchRoster && ui.watchRoster[ds] ? state.crew.find(c => c.id === ui.watchRoster[ds])?.name || "Unassigned" : "Unassigned"));
  lines.push("Done today (" + done.length + "): " + (done.length ? done.slice(0, 8).map(t => t.title).join("; ") + (done.length > 8 ? " …" : "") : "none"));
  lines.push("Awaiting approval (" + pend.length + "): " + (pend.length ? pend.map(t => t.title).join("; ") : "none"));
  lines.push("Open findings (" + openF.length + "): " + (openF.length ? openF.slice(0, 8).map(f => f.type + " – " + (state.yachts.find(y => y.id === f.yachtId)?.name || "—")).join("; ") : "none"));
  lines.push("Open work orders (" + openW.length + "): " + (openW.length ? openW.slice(0, 8).map(w => w.title + " [" + woStatusLabel(w.status) + "]").join("; ") : "none"));
  for (const y of state.yachts) {
    const run = state.readiness[y.id];
    const r = run ? (readinessDone(run) + "/" + run.items.length + (run.signedOffAt ? " (signed off)" : "")) : "not started";
    const arr = y.nextArrival ? (" · next guests " + y.nextArrival) : "";
    lines.push("Readiness – " + y.name + ": " + r + arr);
  }
  return lines.join("\n");
}
