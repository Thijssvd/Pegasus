// Pure helpers for leave and days off (no screen code).

export const LEAVE_KINDS = [["leave", "Leave"], ["day_off", "Day off"]];

export const leaveKindLabel = (kind) => (kind === "day_off" ? "day off" : "leave");

export function leaveCovers(l, ds) {
  return !!l && l.startsOn <= ds && l.endsOn >= ds;
}

// The first leave/day-off record covering the date for that person, or null.
export function leaveFor(leave, profileId, ds) {
  return (leave || []).find((l) => l.profileId === profileId && leaveCovers(l, ds)) || null;
}

// Upcoming leave for one person (or everyone when profileId is omitted).
export function upcomingLeave(leave, fromDs, profileId) {
  return (leave || [])
    .filter((l) => (profileId ? l.profileId === profileId : true) && l.endsOn >= fromDs)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}
