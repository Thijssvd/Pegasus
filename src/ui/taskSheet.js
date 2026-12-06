// The task detail sheet: steps, comments, status, flag, assign and sign-off.
// Used from My tasks, Today and the Week board.
import { addComment, isCloud, listComments, watchTaskComments } from "../cloud.js";
import { applyPermissions, isManagerRole, isStaffRole } from "../perms.js";
import { crewOptions, isOverdue, stepProgress } from "../tasks.js";
import { esc, fmtDate, parseYmd } from "../lib/util.js";
import { personName, state, yachtById } from "../store.js";
import { closeModal, showSheet } from "./modals.js";
import { personLeaveOn } from "../leave.js";
import { leaveKindLabel } from "../lib/leave.js";

let openId = null;
let unwatch = null;
let comments = [];
let commentsFor = null;

const STATUS_WORD = { todo:"To do", doing:"Doing", done:"Done", flagged:"Flagged", skipped:"Skipped" };
const STATUS_CLASS = { todo:"no", doing:"med", done:"ok", flagged:"hi", skipped:"no" };

function fmtAt(at) {
  if (!at) return "";
  const d = new Date(at);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day:"2-digit", month:"short", hour:"2-digit", minute:"2-digit" });
}

function sheetHtml(t) {
  const y = yachtById(t.yachtId);
  const ar = t.areaId ? state.areas.find(a => a.id === t.areaId) : null;
  const pr = stepProgress(t);
  const leave = personLeaveOn(t.assignee, t.date);
  let h = '<div class="sheet-hd"><h3>' + esc(t.title) + '</h3><button data-action="closeModal" aria-label="Close">×</button></div><div class="sheet-bd">';

  h += '<div class="tagrow">';
  h += '<span class="tag y">' + esc(y ? y.name : "") + "</span>";
  if (ar) h += '<span class="tag">' + esc(ar.name) + "</span>";
  h += '<span class="tag">' + esc(fmtDate(parseYmd(t.date))) + "</span>";
  if (t.dueAt) h += '<span class="tag">due ' + esc(String(t.dueAt).slice(11, 16)) + "</span>";
  if (t.reminderAt) h += '<span class="tag">reminder ' + esc(fmtAt(t.reminderAt)) + "</span>";
  if (t.priority && t.priority !== "normal") h += '<span class="tag">' + esc(t.priority) + " priority</span>";
  h += '<span class="badge ' + (STATUS_CLASS[t.status] || "no") + '">' + esc(STATUS_WORD[t.status] || t.status) + "</span>";
  if (isOverdue(t, fmtDateToday())) h += '<span class="badge hi">Overdue</span>';
  h += "</div>";

  if (leave) h += '<div class="tnote flag">' + esc(personName(t.assignee)) + " is on " + esc(leaveKindLabel(leave.kind)) + " on " + esc(t.date) + ".</div>";
  if (t.status === "flagged" && t.flagReason) h += '<div class="tnote flag">Flagged: ' + esc(t.flagReason) + "</div>";
  if (t.note) h += '<div class="tnote">' + esc(t.note) + "</div>";
  if (t.approvalStatus === "pending") h += '<div class="tnote">Waiting for manager sign-off</div>';
  else if (t.approvalStatus === "approved") h += '<div class="tnote ok">Signed off' + (t.signedOffBy ? " by " + esc(personName(t.signedOffBy, t.signedOffBy)) : "") + (t.signedOffAt ? " · " + esc(fmtAt(t.signedOffAt)) : "") + "</div>";
  else if (t.approvalStatus === "rejected") h += '<div class="tnote flag">Sign-off rejected — please redo' + (t.signoffNote ? ": " + esc(t.signoffNote) : "") + "</div>";
  if (t.startedAt && t.completedAt) {
    const mins = Math.max(1, Math.round((new Date(t.completedAt) - new Date(t.startedAt)) / 60000));
    h += '<div class="hint">Took ' + mins + " min" + (t.dur ? " (planned " + t.dur + ")" : "") + "</div>";
  }

  if (isStaffRole()) {
    h += '<div class="field"><label>Assigned to</label><select data-action="assign" data-id="' + t.id + '">' + crewOptions(t.assignee) + "</select></div>";
  }

  h += '<div class="sectitle">Steps' + (pr.total ? " · " + pr.done + "/" + pr.total : "") + "</div>";
  if (!pr.total) h += '<div class="hint">This task has no steps.</div>';
  else {
    h += '<div class="stepscheck">';
    (t.steps || []).forEach((s, i) => {
      h += '<label class="stepcheck"><input type="checkbox" data-action="tickStep" data-id="' + t.id + '" data-step="' + i + '"' + (s.done ? " checked" : "") + "> <span" + (s.done ? ' style="text-decoration:line-through;color:var(--muted)"' : "") + ">" + esc(s.text) + "</span></label>";
    });
    h += "</div>";
  }

  h += '<div class="sectitle">Comments</div><div id="taskComments" class="comments">Loading…</div>';
  if (isStaffRole()) {
    h += '<div class="comment-form"><textarea id="tc_body" rows="2" placeholder="Add a comment for the team…"></textarea>';
    h += '<button class="mini" data-action="addTaskComment" data-id="' + t.id + '">Add comment</button></div>';
  }

  h += "</div><div class=\"sheet-ft\">";
  if (isStaffRole()) {
    if (t.status === "todo" || t.status === "flagged") h += '<button class="btn brass sm" data-action="cycle" data-id="' + t.id + '">Start</button>';
    else if (t.status === "doing") h += '<button class="btn brass sm" data-action="cycle" data-id="' + t.id + '">Mark done</button>';
    else if (t.status === "done") h += '<button class="btn lite sm" data-action="cycle" data-id="' + t.id + '">Reopen</button>';
    if (!t.assignee) h += '<button class="btn brass sm" data-action="claimTask" data-id="' + t.id + '">Claim this task</button>';
    h += '<button class="mini" data-action="flagTask" data-id="' + t.id + '">Flag a problem</button>';
    h += '<button class="mini" data-action="newFinding" data-yacht="' + t.yachtId + '">Log finding</button>';
  }
  if (isManagerRole()) {
    h += '<button class="mini" data-action="editTask" data-id="' + t.id + '">Edit</button>';
    if (t.status !== "done" && t.status !== "skipped") h += '<button class="mini" data-action="skipTask" data-id="' + t.id + '">Skip</button>';
    if (t.requiresApproval && t.approvalStatus === "pending") {
      h += '<button class="mini" data-action="approveTask" data-id="' + t.id + '" style="color:var(--green)">Approve</button>';
      h += '<button class="mini" data-action="rejectTask" data-id="' + t.id + '" style="color:var(--red)">Reject</button>';
    }
  }
  h += '<button class="btn lite sm" data-action="closeModal">Close</button></div>';
  return h;
}

const fmtDateToday = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

function paintComments() {
  const el = document.getElementById("taskComments");
  if (!el || commentsFor !== openId) return;
  if (!comments.length) { el.innerHTML = '<div class="hint">No comments yet.</div>'; return; }
  el.innerHTML = comments.map((c) =>
    '<div class="comment"><div class="cmeta">' + esc(personName(c.authorId) || "Someone") + " · " + esc(fmtAt(c.at)) + "</div>" +
    '<div class="cbody">' + esc(c.body) + "</div></div>").join("");
}

async function loadComments(quiet) {
  const id = commentsFor;
  if (!id) return;
  const el = document.getElementById("taskComments");
  if (!quiet && el) el.textContent = "Loading comments…";
  try {
    const list = await listComments(id);
    if (commentsFor !== id) return;
    comments = list;
    paintComments();
  } catch (e) {
    if (el) el.textContent = "Couldn't load comments.";
  }
}

function cleanup() {
  if (unwatch) { unwatch(); unwatch = null; }
  openId = null; commentsFor = null; comments = [];
}

export function openTaskSheet(id) {
  const t = (state.tasks || []).find(x => x.id === id);
  if (!t) return;
  cleanup();
  openId = id; commentsFor = id; comments = [];
  showSheet(sheetHtml(t));
  applyPermissions(document.getElementById("sheet"));
  loadComments(false);
  if (isCloud()) unwatch = watchTaskComments(id, () => loadComments(true));
}

export function refreshTaskSheet() {
  if (!openId) return;
  const modal = document.getElementById("modal");
  if (modal.classList.contains("hidden")) { cleanup(); return; }
  const t = (state.tasks || []).find(x => x.id === openId);
  if (!t) { cleanup(); closeModal(); return; }
  const typed = document.getElementById("tc_body");
  const keep = typed ? typed.value : "";
  showSheet(sheetHtml(t));
  applyPermissions(document.getElementById("sheet"));
  paintComments();
  const body = document.getElementById("tc_body");
  if (body) body.value = keep;
}

export function setTaskComments(list) {
  comments = list || [];
  paintComments();
}

export async function postTaskComment(id, body) {
  const list = await addComment(id, body);
  setTaskComments(list);
  refreshTaskSheet();
  return list;
}
