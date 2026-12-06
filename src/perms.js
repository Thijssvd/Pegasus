// What each role may do in the screens. The database enforces the same rules;
// this only hides buttons people can't use and blocks the click early.
import { currentProfile, isLocalMode } from "./auth.js";

export function role() {
  if (isLocalMode()) return "manager";
  const p = currentProfile();
  return p && p.active ? p.role : null;
}
export const isManagerRole = () => role() === "manager";
export const isStaffRole = () => role() === "manager" || role() === "crew";

const MANAGER_ONLY = new Set(("newSop editSop saveSop delSop doDelSop newSopForArea scheduleSop addArea editArea saveArea delArea doDelArea " +
  "pickPhoto delPhoto doDelPhoto newWork editWork saveWork woAdvance woSignOff doWoSignOff woDelete doWoDelete approveTask rejectTask " +
  "resolveFinding reopenFinding delFinding doDelFinding findingToWork readyStart readySignOff doReadySignOff setStatus renameYacht doRenameYacht " +
  "addTrip editTrip saveTrip delTrip doDelTrip " +
  "carryTask skipTask doSkipTask generateTasks doRejectTask " +
  "addLeave saveLeave delLeave doDelLeave editLeave assignFinding doAssignFinding " +
  "signOffChecklist doSignOffChecklist generateTurnovers addTemplate saveTemplate editTemplate delTemplate doDelTemplate " +
  "clearWeekTasks doClearWeekTasks delTask doDelTask export import reset doReset").split(" "));
const STAFF = new Set(("cycle note doNote editTask doEditTask addTask doAddTask assign claimTask newFinding saveFinding readyToggle woPhoto woDelPhoto " +
  "tickStep addTaskComment flagTask doFlagTask findingPhoto findingDelPhoto doFindingDelPhoto tickCheck checkNote").split(" "));
// Shown but disabled (rather than hidden) when not allowed, so the layout stays readable.
const KEEP_DISABLED = new Set(["cycle", "assign", "setStatus", "readyToggle"]);

export function can(action) {
  const r = role();
  if (r === "manager") return true;
  if (MANAGER_ONLY.has(action)) return false;
  if (STAFF.has(action)) return r === "crew";
  return true;
}

export function applyPermissions(root) {
  if (!root) return;
  root.querySelectorAll("[data-action]").forEach((el) => {
    const a = el.dataset.action;
    if (can(a)) return;
    if (KEEP_DISABLED.has(a) || /^(SELECT|INPUT|TEXTAREA)$/.test(el.tagName)) { el.disabled = true; el.classList.add("locked"); }
    else el.remove();
  });
  if (!isManagerRole()) root.querySelectorAll("[data-manager-edit]").forEach((el) => { el.disabled = true; });
}