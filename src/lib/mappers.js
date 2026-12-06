// Convert between database rows and the shapes the screens use.
// Pure functions: no network, no DOM. `toDb` returns only stored columns, so
// comparing two toDb() results tells us exactly which columns changed.

export const ALL_STATUSES = ["off_season", "in_season_no_guests", "in_season_guests", "yard", "crossing"];
export const WHEN_MAP = {
  always: ALL_STATUSES,
  in: ["in_season_no_guests", "in_season_guests"],
  guests: ["in_season_guests"],
  noguests: ["in_season_no_guests"],
  off: ["off_season"],
  yard: ["yard"],
};
export function whenFromApplies(arr) {
  const a = [...(arr || [])].sort().join(",");
  for (const [k, v] of Object.entries(WHEN_MAP)) if ([...v].sort().join(",") === a) return k;
  return "custom";
}

const SCOPE_TO_APP = { yacht: "yacht", guest_cabin: "guestCabin", crew_cabin: "crewCabin", cabin: "cabin" };
const SCOPE_TO_DB = { yacht: "yacht", guestCabin: "guest_cabin", crewCabin: "crew_cabin", cabin: "cabin" };
const GRP_TO_APP = { guest: "Guest", crew: "Crew", common: "Common" };
const SEV_TO_APP = { low: "Low", medium: "Medium", high: "High" };
const WO_TO_APP = { scheduled: "scheduled", in_progress: "in-progress", done: "done", signed_off: "signed-off" };
const WO_TO_DB = { scheduled: "scheduled", "in-progress": "in_progress", done: "done", "signed-off": "signed_off" };

const time5 = (t) => (t ? String(t).slice(0, 5) : "");
const orNull = (v) => (v === "" || v === undefined ? null : v);
const iso = (v) => (v == null || v === "" ? null : typeof v === "number" ? new Date(v).toISOString() : new Date(v).toISOString());

// ---- yachts: app status combines base status + guests aboard ----
export function yachtStatus(base, guests) {
  if (base === "off_season") return "off";
  if (base === "yard") return "yard";
  if (base === "crossing") return "crossing";
  return guests ? "in-guests" : "in-empty";
}
export function yachtFromDb(r) {
  const baseStatus = r.base_status || "in_season";
  const guestsAboard = !!r.guests_aboard;
  return {
    id: r.id, name: r.name, color: r.color,
    status: yachtStatus(baseStatus, guestsAboard),      // "now" status; refreshed from trips on load
    baseStatus, guestsAboard,
    shortCode: r.short_code || "", sort: r.sort || 0, nextArrival: "", nextTrip: null,
  };
}
export function yachtToDb(y) {
  // Only the stored fields are sent. The displayed status is derived from
  // base status + manual switch + trips, so it must never be written back.
  const base = y.baseStatus
    || (y.status === "off" ? "off_season" : y.status === "yard" ? "yard" : y.status === "crossing" ? "crossing" : "in_season");
  const guests = y.baseStatus ? !!y.guestsAboard : y.status === "in-guests";
  return { id: y.id, name: y.name, color: y.color, base_status: base, guests_aboard: guests };
}

// ---- trips ----
export function tripFromDb(r) {
  return {
    id: r.id, yachtId: r.yacht_id, type: r.type, title: r.title || "",
    startsOn: r.starts_on, endsOn: r.ends_on,
    guests: r.guests_count == null ? null : r.guests_count,
    notes: r.notes || "", createdBy: r.created_by || null,
  };
}
export function tripToDb(t) {
  return {
    id: t.id, yacht_id: t.yachtId, type: t.type || "owner", title: t.title || "",
    starts_on: t.startsOn, ends_on: t.endsOn,
    guests_count: t.guests === "" || t.guests == null ? null : Number(t.guests),
    notes: t.notes || "",
  };
}

// ---- areas ----
export function areaFromDb(r) {
  return { id: r.id, yachtId: r.yacht_id, name: r.name, group: GRP_TO_APP[r.grp] || "Common", isCabin: !!r.is_cabin, spec: r.details || "", note: r.notes || "", sort: r.sort || 0, photos: [] };
}
export function areaToDb(a) {
  return { id: a.id, yacht_id: a.yachtId, name: a.name, grp: String(a.group || "common").toLowerCase(), is_cabin: !!a.isCabin, details: a.spec || "", notes: a.note || "" };
}

// ---- SOPs ----
export function sopFromDb(r) {
  return {
    id: r.id, yachtId: r.yacht_id || "all", areaId: r.area_id || null, title: r.title, category: r.category,
    freq: r.freq, anchor: r.anchor, days: r.days || [], startsOn: r.starts_on || null, time: time5(r.due_time),
    scope: SCOPE_TO_APP[r.scope] || "yacht", appliesIn: r.applies_in || ALL_STATUSES, when: whenFromApplies(r.applies_in),
    dur: r.duration_min || 0, steps: r.steps || [], materials: r.materials || "", safety: r.safety || "",
    requiresApproval: !!r.requires_signoff, active: r.active !== false,
  };
}
export function sopToDb(s) {
  return {
    id: s.id, yacht_id: s.yachtId === "all" ? null : s.yachtId, area_id: s.areaId || null, title: s.title, category: s.category || "Other",
    freq: s.freq, anchor: s.anchor == null ? null : Number(s.anchor), days: s.days || [], starts_on: s.startsOn || null,
    due_time: orNull(s.time), scope: SCOPE_TO_DB[s.scope] || "yacht",
    applies_in: Array.isArray(s.appliesIn) ? s.appliesIn : (WHEN_MAP[s.when] || ALL_STATUSES),
    duration_min: Number(s.dur) || 0, steps: s.steps || [], materials: s.materials || "", safety: s.safety || "",
    requires_signoff: !!s.requiresApproval,
  };
}

// ---- tasks ----
export function taskFromDb(r) {
  const started = r.started_at ? Date.parse(r.started_at) : null;
  const completed = r.completed_at ? Date.parse(r.completed_at) : null;
  return {
    id: r.id, sopId: r.sop_id || null, yachtId: r.yacht_id, areaId: r.area_id || null, tripId: r.trip_id || null, date: r.date,
    dueAt: r.due_time ? r.date + "T" + time5(r.due_time) : null, title: r.title, category: r.category, priority: r.priority || "normal",
    dur: r.duration_min || 0, assignee: r.assignee_id || null, status: r.status, flagReason: r.flag_reason || "", skipReason: r.skip_reason || "",
    steps: r.steps || [], note: r.note || "", requiresApproval: !!r.requires_signoff, approvalStatus: r.signoff_status || "none",
    signoffNote: r.signoff_note || "",
    signedOffBy: r.signed_off_by || null, signedOffAt: r.signed_off_at || null,
    startedAt: r.started_at || null, completedAt: r.completed_at || null, completedBy: r.completed_by || null,
    reminderAt: r.reminder_at || null, reminderSentAt: r.reminder_sent_at || null,
    actualMins: started && completed ? Math.max(1, Math.round((completed - started) / 60000)) : null,
    source: r.source || "manual", createdBy: r.created_by || null,
  };
}
export function taskToDb(t) {
  return {
    id: t.id, sop_id: t.sopId || null, yacht_id: t.yachtId, area_id: t.areaId || null, date: t.date,
    due_time: t.dueAt ? String(t.dueAt).slice(11, 16) || null : null, title: t.title, category: t.category || "Other",
    priority: t.priority || "normal", duration_min: Number(t.dur) || 0, assignee_id: t.assignee || null, status: t.status || "todo",
    flag_reason: t.flagReason || "", skip_reason: t.skipReason || "", steps: t.steps || [], note: t.note || "",
    requires_signoff: !!t.requiresApproval, signoff_status: t.approvalStatus || "none",
    signoff_note: t.signoffNote || "",
    started_at: iso(t.startedAt), completed_at: iso(t.completedAt), source: t.source || "manual",
    reminder_at: iso(t.reminderAt), reminder_sent_at: t.reminderSentAt ? iso(t.reminderSentAt) : null,
  };
}

// ---- findings ----
export function findingFromDb(r, areaName) {
  return {
    id: r.id, yachtId: r.yacht_id, areaId: r.area_id || null, area: areaName || "", type: r.type, severity: SEV_TO_APP[r.severity] || "Medium",
    note: r.note || "", status: r.status, resolved: r.status === "resolved", resolvedAt: r.resolved_at || null,
    taskId: r.task_id || null, workOrderId: r.work_order_id || null, by: r.reported_by || null,
    at: r.created_at ? Date.parse(r.created_at) : null, date: r.created_at ? String(r.created_at).slice(0, 10) : "",
    photos: [],
  };
}
export function findingToDb(f) {
  const status = f.resolved ? "resolved" : (f.status && f.status !== "resolved" ? f.status : "open");
  return {
    id: f.id, yacht_id: f.yachtId, area_id: f.areaId || null, type: f.type || "Other", severity: String(f.severity || "medium").toLowerCase(),
    note: f.note || "", status, task_id: f.taskId || null, work_order_id: f.workOrderId || null, resolved_at: f.resolved ? iso(f.resolvedAt || Date.now()) : null,
  };
}

// ---- work orders ----
export function workOrderFromDb(r) {
  return {
    id: r.id, yachtId: r.yacht_id, areaId: r.area_id || null, title: r.title, contractor: r.contractor || "", contact: r.contact_info || "",
    scope: r.scope || "", startDate: r.start_date || "", dueDate: r.due_date || "", dueTime: time5(r.due_time), invoiceRef: r.invoice_ref || "",
    status: WO_TO_APP[r.status] || "scheduled", signedOffBy: r.signed_off_by || null, signedOffAt: r.signed_off_at || null, photos: [],
  };
}
export function workOrderToDb(w) {
  return {
    id: w.id, yacht_id: w.yachtId, area_id: w.areaId || null, title: w.title, contractor: w.contractor || "", contact_info: w.contact || "",
    scope: w.scope || "", start_date: orNull(w.startDate), due_date: orNull(w.dueDate), due_time: orNull(w.dueTime), invoice_ref: w.invoiceRef || "",
    status: WO_TO_DB[w.status] || "scheduled", signed_off_by: w.signedOffBy || null, signed_off_at: iso(w.signedOffAt),
  };
}

// ---- guest readiness (a checklist run) ----
export function readinessFromDb(r) {
  return {
    id: r.id, yachtId: r.yacht_id, templateId: r.template_id || null, title: r.title, dueDate: r.due_date,
    items: (r.items || []).map((it, i) => ({ id: "i" + i, label: it.text, done: !!it.done, doneAt: it.done_at || null, doneBy: it.done_by || null })),
    startedAt: r.created_at || null, signedOffAt: r.signed_off_at || null, signedOffBy: r.signed_off_by || null,
  };
}
export function readinessToDb(run, yachtName) {
  return {
    id: run.id, yacht_id: run.yachtId, template_id: run.templateId || null, kind: "custom",
    title: run.title || "Guest readiness — " + (yachtName || ""), due_date: run.dueDate,
    items: (run.items || []).map((it) => ({ text: it.label, done: !!it.done, ok: it.done ? true : null, note: "", done_by: it.doneBy || null, done_at: it.done ? iso(it.doneAt || Date.now()) : null })),
    signed_off_by: run.signedOffBy || null, signed_off_at: iso(run.signedOffAt),
  };
}

// ---- task comments ----
export function commentFromDb(r) {
  return { id: r.id, taskId: r.task_id, authorId: r.author_id || null, body: r.body || "", at: r.created_at || null };
}

// ---- leave ----
export function leaveFromDb(r) {
  return { id: r.id, profileId: r.profile_id, startsOn: r.starts_on, endsOn: r.ends_on, kind: r.kind || "leave", note: r.note || "" };
}
export function leaveToDb(l) {
  return { id: l.id, profile_id: l.profileId, starts_on: l.startsOn, ends_on: l.endsOn, kind: l.kind || "leave", note: l.note || "" };
}

// ---- checklist templates and turnover runs ----
export function templateFromDb(r) {
  return { id: r.id, name: r.name, kind: r.kind, yachtId: r.yacht_id || null, items: r.items || [], active: r.active !== false };
}
export function templateToDb(t) {
  return { id: t.id, name: t.name, kind: t.kind, yacht_id: t.yachtId || null, items: t.items || [], active: t.active !== false };
}
export function checklistFromDb(r) {
  return {
    id: r.id, yachtId: r.yacht_id, tripId: r.trip_id || null, templateId: r.template_id || null,
    kind: r.kind, title: r.title, dueDate: r.due_date,
    items: (r.items || []).map((it) => ({
      text: it.text || "", done: !!it.done, ok: it.ok === undefined ? null : it.ok,
      note: it.note || "", doneBy: it.done_by || null, doneAt: it.done_at || null,
    })),
    signedOffBy: r.signed_off_by || null, signedOffAt: r.signed_off_at || null, startedAt: r.created_at || null,
  };
}
export function checklistToDb(c) {
  return {
    id: c.id, yacht_id: c.yachtId, trip_id: c.tripId || null, template_id: c.templateId || null,
    kind: c.kind, title: c.title, due_date: c.dueDate,
    items: (c.items || []).map((it) => ({
      text: it.text, done: !!it.done, ok: it.ok === undefined ? null : it.ok, note: it.note || "",
      done_by: it.doneBy || null, done_at: it.done ? iso(it.doneAt || Date.now()) : null,
    })),
    signed_off_by: c.signedOffBy || null, signed_off_at: iso(c.signedOffAt),
  };
}

// ---- people ----
export const crewFromProfile = (p) => ({ id: p.id, name: p.full_name || p.email || "?", role: p.role === "manager" ? "Manager" : p.role === "viewer" ? "Viewer" : "Crew", appRole: p.role, active: p.active, color: p.color || null });

// Which columns differ between two toDb() results (null when identical).
export function changedColumns(before, after) {
  const patch = {};
  let n = 0;
  for (const k of Object.keys(after)) {
    if (k === "id") continue;
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) { patch[k] = after[k]; n++; }
  }
  return n ? patch : null;
}