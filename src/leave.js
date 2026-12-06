// Warning helpers that need the screen: "this person is on leave that day".
import { toast } from "./cloud.js";
import { leaveFor, leaveKindLabel } from "./lib/leave.js";
import { personName, state } from "./store.js";

export function personLeaveOn(personId, ds) {
  if (!personId) return null;
  return leaveFor(state.leave, personId, ds);
}

export function warnIfOnLeave(personId, ds) {
  const l = personLeaveOn(personId, ds);
  if (!l) return false;
  toast(personName(personId) + " is on " + leaveKindLabel(l.kind) + " on " + ds + ".");
  return true;
}
