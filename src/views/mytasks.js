// "My tasks": the mobile-first screen a steward opens in the morning.
import { currentProfile, isLocalMode } from "../auth.js";
import { esc, fmtDate, ymd } from "../lib/util.js";
import { leaveFor, leaveKindLabel } from "../lib/leave.js";
import { availableTasks, mySections, stIcon, stepProgress } from "../tasks.js";
import { personName, state, ui, yachtById } from "../store.js";

export function myPersonId() {
  const p = currentProfile();
  if (p && p.id) return p.id;
  if (isLocalMode()) return "c0";
  return null;
}

function tag(text, cls) { return '<span class="tag' + (cls ? " " + cls : "") + '">' + esc(text) + "</span>"; }

function meta(t) {
  const y = yachtById(t.yachtId);
  const pr = stepProgress(t);
  let s = esc(y ? y.name : "") + " · " + esc(fmtDate(new Date(t.date + "T12:00:00")));
  if (t.dueAt) s += " · due " + esc(String(t.dueAt).slice(11, 16));
  if (pr.total) s += " · " + pr.done + "/" + pr.total + " steps";
  return s;
}

function card(t, todayDs) {
  const pr = stepProgress(t);
  const overdue = t.date < todayDs && t.status !== "done" && t.status !== "skipped";
  let h = '<article class="mytask st-' + t.status + (overdue ? " overdue" : "") + '" data-action="openTask" data-id="' + t.id + '">';
  h += '<button class="stbtn" data-action="cycle" data-id="' + t.id + '" aria-label="Status: ' + t.status + '">' + stIcon(t.status) + "</button>";
  h += '<div class="tinfo"><div class="tname">' + esc(t.title) + '</div><div class="tmeta">' + meta(t) + "</div>";
  const tags = [];
  if (overdue) tags.push('<span class="badge hi">Overdue</span>');
  if (t.status === "flagged") tags.push('<span class="badge hi">Flagged</span>');
  if (t.priority === "high") tags.push('<span class="tag">High</span>');
  if (pr.total && pr.done === pr.total) tags.push('<span class="tag">Steps done</span>');
  if (tags.length) h += '<div class="tagrow" style="margin-top:4px">' + tags.join("") + "</div>";
  h += "</div>";
  h += '<button class="mini" data-action="openTask" data-id="' + t.id + '">Open</button>';
  h += "</article>";
  return h;
}

function availableCard(t) {
  return '<article class="mytask st-todo" data-action="openTask" data-id="' + t.id + '">' +
    '<div class="tinfo"><div class="tname">' + esc(t.title) + '</div><div class="tmeta">' + meta(t) + "</div>" +
    '<div class="tagrow" style="margin-top:4px"><span class="tag">Unassigned</span></div></div>' +
    '<button class="mini" data-action="claimTask" data-id="' + t.id + '">Claim</button></article>';
}

function section(title, tasks, emptyText, todayDs) {
  let h = '<div class="sectitle">' + esc(title) + (tasks.length ? " · " + tasks.length : "") + "</div>";
  if (!tasks.length) return h + '<div class="empty" style="margin-bottom:16px">' + esc(emptyText) + "</div>";
  return h + '<div class="mytasks">' + tasks.map(t => card(t, todayDs)).join("") + "</div>";
}

export function viewMyTasks() {
  const id = myPersonId();
  if (!id) return '<div class="empty">Sign in to see your tasks.</div>';
  const todayDs = ymd(new Date());
  const s = mySections(id, todayDs);
  const avail = availableTasks(todayDs).filter(t => ui.yacht === "all" || t.yachtId === ui.yacht);
  const onLeave = leaveFor(state.leave, id, todayDs);
  const mine = s.overdue.length + s.today.length + s.upcoming.length;

  let h = '<div class="toolbar"><h2>My tasks</h2>';
  h += '<div class="toolbar-row"><span class="tag">' + esc(fmtDate(new Date())) + "</span>";
  h += '<span class="tag">' + (mine ? mine + " open" : "All clear") + "</span></div>";
  if (onLeave) h += '<div class="leavebanner">You are on ' + esc(leaveKindLabel(onLeave.kind)) + " today" + (onLeave.note ? ": " + esc(onLeave.note) : "") + ".</div>";
  h += "</div>";

  if (!s.overdue.length && !s.today.length && !s.upcoming.length && !avail.length) {
    h += '<div class="empty">Nothing is assigned to you. <button class="btn lite sm" data-action="tab" data-tab="today">See the whole fleet</button></div>';
  } else {
    h += section("Overdue", s.overdue, "Nothing overdue.", todayDs);
    h += section("Today", s.today, "Nothing left for today.", todayDs);
    h += section("Next 7 days", s.upcoming, "Nothing planned yet.", todayDs);
    if (avail.length) {
      h += '<div class="sectitle">Available to claim · ' + avail.length + "</div>";
      h += '<div class="mytasks">' + avail.map(availableCard).join("") + "</div>";
    }
  }
  if (s.doneToday.length) {
    h += '<div class="sectitle">Done today · ' + s.doneToday.length + "</div><div class=\"mytasks done\">";
    h += s.doneToday.map(t => card(t, todayDs)).join("") + "</div>";
  }
  h += '<p class="hint" style="margin-top:14px">Tap a task for steps, comments and the manager sign-off. ' + esc(personName(id)) + " · use the yacht buttons above to focus one boat.</p>";
  return h;
}
