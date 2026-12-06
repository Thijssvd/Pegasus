// Cloud data layer: the shared Supabase tables are the source of truth.
//
// - loadAll()   reads everything the screens need into the in-memory `state`
// - persist()   called after every change (store.save). It compares each record with
//               the last version known to be in the database and sends only the
//               columns that changed, one record at a time, in order.
// - live updates: changes made on other devices arrive through Supabase Realtime
//               and are merged into `state` within about a second.
// If a save is refused (no permission, bad data, no connection) the person sees
// a message and the data is reloaded, so the screen never shows something that
// isn't really stored.
import { supabase } from "./supabase.js";
import { state, setState } from "./store.js";
import { newId, keyUuid, taskKey, isUuid } from "./lib/ids.js";
import { addDays, parseYmd, ymd } from "./lib/util.js";
import {
  yachtFromDb, yachtToDb, areaFromDb, areaToDb, sopFromDb, sopToDb, taskFromDb, taskToDb,
  findingFromDb, findingToDb, workOrderFromDb, workOrderToDb, readinessFromDb, readinessToDb,
  tripFromDb, tripToDb, leaveFromDb, leaveToDb, commentFromDb, crewFromProfile, changedColumns,
  templateFromDb, templateToDb, checklistFromDb, checklistToDb,
} from "./lib/mappers.js";
import { refreshYachtsForTrips } from "./lib/trips.js";
import { currentUser } from "./auth.js";

const READINESS_TEMPLATE = "Guest readiness";
const WINDOW_DAYS = 42;          // tasks loaded around today; more is fetched when you browse further

let active = false;
let rerender = () => {};
let snap = new Map();            // "coll:id" -> db-shaped record last known to be stored
let queue = Promise.resolve();
let queued = 0;
const pending = new Map();       // "coll:id" -> number of queued operations
let editSeq = 0;
let needsReload = false;
let lastLoadAt = 0;
let range = { from: null, to: null };
let runs = new Map();            // readiness checklist runs by id
let channel = null;
let status = "idle";             // idle | saving | saved | error | offline
let statusListeners = [];

export const isCloud = () => active;
export const cloudStatus = () => status;
export function onCloudStatus(fn) { statusListeners.push(fn); }
function setStatus(s) { status = s; for (const fn of statusListeners) { try { fn(s); } catch (e) { /* ignore */ } } }
export function cloudStatusText() {
  return status === "saving" ? "Saving…" : status === "error" ? "A change could not be saved — reloaded from the server"
    : status === "offline" ? "No connection — changes can't be saved until you're back online" : "All changes saved";
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------
export function friendlyError(e) {
  const m = String((e && (e.message || e.details)) || e || "");
  if (/row-level security|permission denied|Only a manager|no permission|must be created as yourself/i.test(m)) return "You don't have permission to do that.";
  if (/duplicate key/i.test(m)) return "That already exists.";
  if (/does not belong to this yacht/i.test(m)) return "That area belongs to a different yacht.";
  if (/at least one active manager/i.test(m)) return "There must always be at least one active manager.";
  if (/check constraint/i.test(m)) return "Some of the values aren't valid.";
  if (/failed to fetch|network|load failed/i.test(m) || (typeof navigator !== "undefined" && navigator.onLine === false)) return "No connection — your change was not saved.";
  return m || "Something went wrong.";
}
let toastTimer = null;
export function toast(msg, kind) {
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg;
  el.className = "toast show " + (kind || "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = "toast"; }, kind === "error" ? 6000 : 3000);
}

// ---------------------------------------------------------------------------
// Collections: how each part of `state` maps to a table
// ---------------------------------------------------------------------------
const yachtNameOf = (id) => ((state.yachts || []).find((y) => y.id === id) || {}).name || "";
const COLLS = [
  { key: "yachts", table: "yachts", list: (s) => s.yachts, toDb: yachtToDb, noInsert: true, noDelete: true },
  { key: "areas", table: "areas", list: (s) => s.areas, toDb: areaToDb },
  { key: "sops", table: "sops", list: (s) => s.sops, toDb: sopToDb },
  { key: "trips", table: "trips", list: (s) => s.trips, toDb: tripToDb },
  { key: "leave", table: "leave", list: (s) => s.leave, toDb: leaveToDb },
  { key: "tasks", table: "tasks", list: (s) => s.tasks, toDb: taskToDb },
  { key: "workOrders", table: "work_orders", list: (s) => s.workOrders, toDb: workOrderToDb },
  { key: "findings", table: "findings", list: (s) => s.findings, toDb: findingToDb },
  { key: "templates", table: "checklist_templates", list: (s) => s.templates, toDb: templateToDb },
  { key: "checklists", table: "checklist_runs", list: (s) => s.checklists, toDb: checklistToDb, noInsert: true, noDelete: true },
  { key: "readiness", table: "checklist_runs", list: (s) => Object.values(s.readiness || {}).filter(Boolean), toDb: (r) => readinessToDb(r, yachtNameOf(r.yachtId)), noDelete: true },
];
const COLL_BY_TABLE = Object.fromEntries(COLLS.map((c) => [c.table, c]));
const sk = (coll, id) => coll + ":" + id;

function snapshotAll() {
  snap = new Map();
  for (const c of COLLS) for (const r of c.list(state) || []) if (isUuid(r.id)) snap.set(sk(c.key, r.id), c.toDb(r));
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------
async function fetchAll(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
const q = (p) => p.then(({ data, error }) => { if (error) throw error; return data; });

function pickReadiness() {
  const byYacht = {};
  for (const r of runs.values()) {
    const cur = byYacht[r.yachtId];
    // Prefer the open (not signed off) checklist, then the newest one.
    if (!cur || (!!cur.signedOffAt > !!r.signedOffAt) || (!!cur.signedOffAt === !!r.signedOffAt && String(r.startedAt) > String(cur.startedAt))) byYacht[r.yachtId] = r;
  }
  return byYacht;
}
const isReadinessRun = (row, templateId) => row.kind === "custom" && (row.template_id === templateId || String(row.title || "").startsWith(READINESS_TEMPLATE));

function applyTrips(trips) {
  state.trips = trips || [];
  // The status shown for today (and next arrival) follows the trips; the stored
  // base status is left alone so it can never be written back by accident.
  refreshYachtsForTrips(state);
}

function attachPhotos(photos) {
  const byArea = {}, byWo = {}, byFinding = {};
  for (const p of photos) {
    const rec = { id: p.id, path: p.storage_path, kind: p.kind, by: p.uploaded_by };
    if (p.area_id) (byArea[p.area_id] = byArea[p.area_id] || []).push(rec);
    if (p.work_order_id) (byWo[p.work_order_id] = byWo[p.work_order_id] || []).push(rec);
    if (p.finding_id) (byFinding[p.finding_id] = byFinding[p.finding_id] || []).push(rec);
  }
  for (const a of state.areas) a.photos = byArea[a.id] || [];
  for (const w of state.workOrders) w.photos = byWo[w.id] || [];
  for (const f of state.findings) f.photos = byFinding[f.id] || [];
}

function peopleFrom(profiles) {
  state.people = Object.fromEntries(profiles.map((p) => [p.id, crewFromProfile(p)]));
  state.crew = profiles.filter((p) => p.active && p.role !== "viewer").map(crewFromProfile).sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadAll() {
  const seqAtStart = editSeq;
  const today = new Date();
  const from = range.from || ymd(addDays(today, -WINDOW_DAYS));
  const to = range.to || ymd(addDays(today, WINDOW_DAYS));
  const [profiles, yachts, areas, sops, trips, leave, findings, wos, photos, templates, runRows, tasks] = await Promise.all([
    q(supabase.from("profiles").select("id, full_name, email, role, active, color")),
    q(supabase.from("yachts").select("*").eq("archived", false).order("sort")),
    fetchAll(() => supabase.from("areas").select("*").order("sort")),
    fetchAll(() => supabase.from("sops").select("*").eq("active", true)),
    fetchAll(() => supabase.from("trips").select("*")),
    fetchAll(() => supabase.from("leave").select("*")),
    fetchAll(() => supabase.from("findings").select("*").order("created_at", { ascending: false })),
    fetchAll(() => supabase.from("work_orders").select("*")),
    fetchAll(() => supabase.from("photos").select("id, storage_path, kind, area_id, work_order_id, finding_id, uploaded_by")),
    q(supabase.from("checklist_templates").select("*").eq("active", true)),
    fetchAll(() => supabase.from("checklist_runs").select("*")),
    fetchAll(() => supabase.from("tasks").select("*").gte("date", from).lte("date", to).order("date")),
  ]);
  if (seqAtStart !== editSeq || queued > 0) { needsReload = true; return false; }   // edited meanwhile: try again later

  const tpl = templates.find((t) => t.name === READINESS_TEMPLATE) || null;
  const next = {
    yachts: yachts.map(yachtFromDb), crew: [], people: {}, areas: areas.map(areaFromDb), sops: sops.map(sopFromDb),
    tasks: tasks.map(taskFromDb), findings: [], workOrders: wos.map(workOrderFromDb), readiness: {},
    readinessTemplate: tpl ? tpl.items : [], readinessTemplateId: tpl ? tpl.id : null,
    templates: templates.map(templateFromDb), checklists: [],
    trips: [], leave: leave.map(leaveFromDb), comments: [],
    meta: {}, watchRoster: {}, walks: {}, watchDuties: [], watchDutyDone: {}, deletedTaskIds: {},
    assistant: { messages: [], settings: { provider: "mock", model: "", key: "" } },
  };
  setState(next);
  const areaName = Object.fromEntries(next.areas.map((a) => [a.id, a.name]));
  next.findings = findings.map((f) => findingFromDb(f, areaName[f.area_id]));
  peopleFrom(profiles);
  runs = new Map(runRows.filter((r) => isReadinessRun(r, next.readinessTemplateId)).map((r) => [r.id, readinessFromDb(r)]));
  next.readiness = pickReadiness();
  next.checklists = runRows.filter((r) => !isReadinessRun(r, next.readinessTemplateId)).map(checklistFromDb);
  applyTrips(trips.map(tripFromDb));
  attachPhotos(photos);
  range = { from, to };
  snapshotAll();
  needsReload = false;
  lastLoadAt = Date.now();
  if (status === "error" || status === "offline") setStatus("saved");
  return true;
}

// Make sure tasks around `dateStr` are loaded (when browsing weeks far from today).
export async function ensureRange(dateStr) {
  if (!active || !range.from) return;
  const want = { from: ymd(addDays(parseYmd(dateStr), -14)), to: ymd(addDays(parseYmd(dateStr), 14)) };
  if (want.from >= range.from && want.to <= range.to) return;
  const gaps = [];
  if (want.from < range.from) gaps.push([want.from, ymd(addDays(parseYmd(range.from), -1))]);
  if (want.to > range.to) gaps.push([ymd(addDays(parseYmd(range.to), 1)), want.to]);
  range = { from: want.from < range.from ? want.from : range.from, to: want.to > range.to ? want.to : range.to };
  try {
    for (const [a, b] of gaps) {
      const rows = await fetchAll(() => supabase.from("tasks").select("*").gte("date", a).lte("date", b));
      for (const r of rows) mergeRow("tasks", r);
    }
  } catch (e) { toast(friendlyError(e), "error"); }
  rerender();
}
export const inLoadedRange = (ds) => !active || (range.from && ds >= range.from && ds <= range.to);

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------
export function persist() {
  if (!active || !state) return;
  const ops = [];
  const generated = [];
  for (const c of COLLS) {
    const seen = new Set();
    for (const r of c.list(state) || []) {
      if (!r || !isUuid(r.id)) continue;
      seen.add(r.id);
      const key = sk(c.key, r.id);
      const cur = c.toDb(r);
      const before = snap.get(key);
      if (!before) {
        if (c.noInsert) continue;
        snap.set(key, cur);
        if (c.key === "tasks" && r.sopId && r.source === "sop") generated.push(cur);
        else ops.push({ kind: "insert", c, id: r.id, row: cur });
      } else {
        const patch = changedColumns(before, cur);
        if (patch) { snap.set(key, cur); ops.push({ kind: "update", c, id: r.id, patch }); }
      }
    }
    if (!c.noDelete) {
      for (const key of [...snap.keys()]) {
        if (!key.startsWith(c.key + ":")) continue;
        const id = key.slice(c.key.length + 1);
        if (seen.has(id)) continue;
        // Tasks outside the loaded window aren't "deleted", just not loaded.
        if (c.key === "tasks") { const s = snap.get(key); if (!inLoadedRange(s.date)) continue; }
        snap.delete(key);
        ops.push({ kind: "delete", c, id });
      }
    }
  }
  if (generated.length) ops.unshift({ kind: "generate", c: COLLS.find((x) => x.key === "tasks"), rows: generated });
  if (!ops.length) return;
  // Deletes last, children before parents.
  const order = COLLS.map((c) => c.key);
  ops.sort((a, b) => (a.kind === "delete") - (b.kind === "delete") || (a.kind === "delete" ? order.indexOf(b.c.key) - order.indexOf(a.c.key) : 0));
  editSeq++;
  for (const op of ops) enqueue(op);
}

function mark(op, d) {
  const ids = op.kind === "generate" ? op.rows.map((r) => r.id) : [op.id];
  for (const id of ids) {
    const k = sk(op.c.key, id);
    const n = (pending.get(k) || 0) + d;
    if (n > 0) pending.set(k, n); else pending.delete(k);
  }
}

function enqueue(op) {
  queued++;
  mark(op, +1);
  setStatus("saving");
  queue = queue.then(() => run(op)).catch((e) => {
    console.error("Save failed", op, e);
    toast("Couldn't save: " + friendlyError(e) + " The screen has been refreshed.", "error");
    setStatus(navigator.onLine === false ? "offline" : "error");
    needsReload = true;
  }).finally(() => {
    queued--;
    mark(op, -1);
    if (queued === 0) {
      if (status === "saving") setStatus("saved");
      if (needsReload) reload();
    }
  });
}

async function run(op) {
  const t = supabase.from(op.c.table);
  if (op.kind === "insert") {
    const { error } = await t.insert(op.row);
    if (error) throw error;
  } else if (op.kind === "update") {
    const { data, error } = await t.update(op.patch).eq("id", op.id).select("id");
    if (error) throw error;
    if (!data || !data.length) throw new Error("no permission");
  } else if (op.kind === "delete") {
    const { data, error } = await t.delete().eq("id", op.id).select("id");
    if (error) throw error;
    if (!data || !data.length) throw new Error("no permission");
  } else if (op.kind === "generate") {
    const { data, error } = await supabase.rpc("insert_generated_tasks", { rows: op.rows });
    if (error) throw error;
    // Another device (or the server) may already have made some of these tasks:
    // swap our local copy for the stored one.
    const byKey = new Map((data || []).map((r) => [taskKey(r.sop_id, r.yacht_id, r.area_id, r.date), r]));
    let changed = false;
    for (const row of op.rows) {
      const stored = byKey.get(taskKey(row.sop_id, row.yacht_id, row.area_id, row.date));
      if (stored && stored.id !== row.id) {
        state.tasks = state.tasks.filter((x) => x.id !== row.id);
        snap.delete(sk("tasks", row.id));
        mergeRow("tasks", stored);
        changed = true;
      }
    }
    if (changed) rerender();
  }
}

// ---------------------------------------------------------------------------
// Live updates from other devices
// ---------------------------------------------------------------------------
function mergeRow(collKey, row) {
  const c = COLLS.find((x) => x.key === collKey);
  if (collKey === "trips") {
    const rec = tripFromDb(row);
    const list = state.trips || (state.trips = []);
    const i = list.findIndex((x) => x.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
    snap.set(sk(collKey, rec.id), tripToDb(rec));
    refreshYachtsForTrips(state);
    return;
  }
  let rec;
  if (collKey === "tasks") rec = taskFromDb(row);
  else if (collKey === "yachts") rec = yachtFromDb(row);
  else if (collKey === "areas") rec = areaFromDb(row);
  else if (collKey === "sops") rec = sopFromDb(row);
  else if (collKey === "findings") rec = findingFromDb(row, ((state.areas.find((a) => a.id === row.area_id) || {}).name) || "");
  else if (collKey === "workOrders") rec = workOrderFromDb(row);
  else if (collKey === "leave") rec = leaveFromDb(row);
  else if (collKey === "templates") rec = templateFromDb(row);
  else return;
  const list = c.list(state);
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) {
    const old = list[i];
    if (old.photos) rec.photos = old.photos;
    if (collKey === "yachts") { rec.nextArrival = old.nextArrival; rec.nextTrip = old.nextTrip; }
    list[i] = rec;
  } else {
    if (collKey === "sops" && !rec.active) return;
    list.push(rec);
  }
  if (collKey === "sops" && !rec.active) state.sops = state.sops.filter((s) => s.id !== rec.id);
  if (collKey === "templates" && !rec.active) {
    state.templates = state.templates.filter((t) => t.id !== rec.id);
    snap.delete(sk(collKey, rec.id));
    return;
  }
  snap.set(sk(collKey, rec.id), c.toDb(rec));
  if (collKey === "yachts") refreshYachtsForTrips(state);
}

function removeRow(collKey, id) {
  const c = COLLS.find((x) => x.key === collKey);
  if (collKey === "tasks") state.tasks = state.tasks.filter((x) => x.id !== id);
  else if (collKey === "areas") state.areas = state.areas.filter((x) => x.id !== id);
  else if (collKey === "sops") state.sops = state.sops.filter((x) => x.id !== id);
  else if (collKey === "findings") state.findings = state.findings.filter((x) => x.id !== id);
  else if (collKey === "workOrders") state.workOrders = state.workOrders.filter((x) => x.id !== id);
  else if (collKey === "trips") { state.trips = (state.trips || []).filter((x) => x.id !== id); refreshYachtsForTrips(state); }
  else if (collKey === "leave") state.leave = (state.leave || []).filter((x) => x.id !== id);
  else if (collKey === "templates") state.templates = (state.templates || []).filter((x) => x.id !== id);
  if (c) snap.delete(sk(collKey, id));
}

function removeChecklistRun(id) {
  state.checklists = (state.checklists || []).filter((c) => c.id !== id);
  snap.delete(sk("checklists", id));
  if (runs.has(id)) { runs.delete(id); state.readiness = pickReadiness(); }
  rerender();
}

let refetchTimer = null;
const refetchKinds = new Set();
function refetchSoon(kind) {
  refetchKinds.add(kind);
  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(async () => {
    const kinds = [...refetchKinds]; refetchKinds.clear();
    try {
      if (kinds.includes("profiles")) peopleFrom(await q(supabase.from("profiles").select("id, full_name, email, role, active, color")));
      if (kinds.includes("photos")) attachPhotos(await fetchAll(() => supabase.from("photos").select("id, storage_path, kind, area_id, work_order_id, finding_id, uploaded_by")));
      rerender();
    } catch (e) { needsReload = true; }
  }, 250);
}

function onChange(payload) {
  if (!active || !state) return;
  const table = payload.table;
  if (table === "task_comments") { notifyComments(payload); return; }
  if (table === "profiles" || table === "photos") { refetchSoon(table); return; }
  if (table === "checklist_runs") {
    if (payload.eventType === "DELETE") {
      const id = payload.old && payload.old.id;
      if (id) removeChecklistRun(id);
      return;
    }
    const row = payload.new && payload.new.id ? payload.new : null;
    if (!row) return;
    if (isReadinessRun(row, state.readinessTemplateId)) {
      if (pending.get(sk("readiness", row.id))) return;
      runs.set(row.id, readinessFromDb(row));
      state.readiness = pickReadiness();
      snap.set(sk("readiness", row.id), readinessToDb(runs.get(row.id), yachtNameOf(row.yacht_id)));
      rerender();
      return;
    }
    if (pending.get(sk("checklists", row.id))) return;
    const rec = checklistFromDb(row);
    const list = state.checklists || (state.checklists = []);
    const i = list.findIndex((x) => x.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
    snap.set(sk("checklists", rec.id), checklistToDb(rec));
    rerender();
    return;
  }
  const c = COLL_BY_TABLE[table];
  if (!c) return;
  if (payload.eventType === "DELETE") {
    const id = payload.old && payload.old.id;
    if (id && !pending.get(sk(c.key, id))) { removeRow(c.key, id); rerender(); }
    return;
  }
  const row = payload.new;
  if (!row || pending.get(sk(c.key, row.id))) return;     // our own change is still on its way
  if (c.key === "tasks" && !inLoadedRange(row.date) && !state.tasks.some((t) => t.id === row.id)) return;
  mergeRow(c.key, row);
  rerender();
}

function subscribe() {
  if (channel) supabase.removeChannel(channel);
  let wasDown = false;
  channel = supabase.channel("pegasus-live")
    .on("postgres_changes", { event: "*", schema: "public" }, onChange)
    .subscribe((st) => {
      if (st === "SUBSCRIBED") { if (wasDown) reload(); wasDown = false; }
      else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") wasDown = true;
    });
}

let reloading = null;
export function reload() {
  if (!active) return Promise.resolve();
  if (queued > 0) { needsReload = true; return Promise.resolve(); }
  if (reloading) return reloading;
  reloading = loadAll()
    .then((ok) => { if (ok) rerender(); else setTimeout(reload, 500); })
    .catch((e) => { needsReload = true; setStatus(navigator.onLine === false ? "offline" : "error"); toast(friendlyError(e), "error"); })
    .finally(() => { reloading = null; });
  return reloading;
}

export async function startCloud({ render }) {
  rerender = render;
  active = true;
  range = { from: null, to: null };
  await loadAll();
  subscribe();
  setStatus("saved");
}

// Ask the server to plan routine tasks (idempotent; managers only, enforced in
// the database). The nightly job calls the same function.
export async function generateTasksNow(days = 14) {
  const { data, error } = await supabase.rpc("generate_tasks", { p_from: ymd(new Date()), p_days: days });
  if (error) throw error;
  return Number(data) || 0;
}

// Turnover checklists from trips (idempotent; managers only, enforced in the database).
export async function generateTurnoversNow(days = 14) {
  const { data, error } = await supabase.rpc("generate_turnovers", { p_from: ymd(new Date()), p_days: days });
  if (error) throw error;
  return Number(data) || 0;
}

export function stopCloud() {
  active = false;
  if (channel) { supabase.removeChannel(channel); channel = null; }
  snap = new Map(); runs = new Map(); pending.clear();
  range = { from: null, to: null };
}

export function flush() { return queue; }

if (typeof window !== "undefined") {
  window.addEventListener("online", () => { if (active) reload(); });
  document.addEventListener("visibilitychange", () => {
    if (active && document.visibilityState === "visible" && Date.now() - lastLoadAt > 60000) reload();
  });
}

// ---------------------------------------------------------------------------
// Task comments (loaded on demand for the open task)
// ---------------------------------------------------------------------------
const commentWatchers = new Map();   // task id -> Set(callback)
function notifyComments(payload) {
  const id = (payload.new && payload.new.task_id) || (payload.old && payload.old.task_id);
  const set = id && commentWatchers.get(id);
  if (set) for (const cb of set) { try { cb(); } catch (e) { /* ignore */ } }
}
export function watchTaskComments(taskId, cb) {
  if (!commentWatchers.has(taskId)) commentWatchers.set(taskId, new Set());
  commentWatchers.get(taskId).add(cb);
  return () => {
    const set = commentWatchers.get(taskId);
    if (!set) return;
    set.delete(cb);
    if (!set.size) commentWatchers.delete(taskId);
  };
}

export async function listComments(taskId) {
  if (!active) {
    return (state.comments || [])
      .filter((c) => c.taskId === taskId)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  const { data, error } = await supabase.from("task_comments").select("*").eq("task_id", taskId).order("created_at");
  if (error) throw error;
  return (data || []).map(commentFromDb);
}

export async function addComment(taskId, body) {
  const text = String(body || "").trim().slice(0, 2000);
  if (!text) return listComments(taskId);
  if (!active) {
    state.comments = state.comments || [];
    state.comments.push({ id: newId(), taskId, authorId: (currentUser() || {}).id || "c0", body: text, at: new Date().toISOString() });
    return listComments(taskId);
  }
  const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body: text });
  if (error) throw error;
  return listComments(taskId);
}

// ---------------------------------------------------------------------------
// Photos (private storage bucket + photos table)
// ---------------------------------------------------------------------------
const urlCache = new Map();   // path -> { url, until }
export async function signedUrls(paths) {
  const now = Date.now();
  const need = [...new Set(paths)].filter((p) => !(urlCache.get(p) && urlCache.get(p).until > now));
  if (need.length) {
    const { data, error } = await supabase.storage.from("photos").createSignedUrls(need, 3600);
    if (error) throw error;
    for (const d of data || []) if (d.signedUrl) urlCache.set(d.path, { url: d.signedUrl, until: now + 50 * 60000 });
  }
  return Object.fromEntries(paths.map((p) => [p, (urlCache.get(p) || {}).url || null]));
}

export async function uploadPhoto(blob, { yachtId, areaId, workOrderId, findingId, kind }) {
  const id = newId();
  const path = (yachtId || "fleet") + "/" + id + ".jpg";
  const up = await supabase.storage.from("photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (up.error) throw up.error;
  const { error } = await supabase.from("photos").insert({ id, storage_path: path, kind: kind || "reference", area_id: areaId || null, work_order_id: workOrderId || null, finding_id: findingId || null });
  if (error) { await supabase.storage.from("photos").remove([path]); throw error; }
  return { id, path, kind: kind || "reference" };
}

export async function deletePhoto(photo) {
  const { data, error } = await supabase.from("photos").delete().eq("id", photo.id).select("id");
  if (error) throw error;
  if (!data || !data.length) throw new Error("no permission");
  await supabase.storage.from("photos").remove([photo.path]);
}

export { keyUuid, newId };