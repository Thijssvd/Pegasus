// Pure helpers for trips and the operational status on a date.
// The same rule lives in the database as public.yacht_status_on()
// (supabase/migrations/0006_status_by_date.sql). Keep the two in step.

export const TRIP_TYPES = [
  ["owner", "Owner trip"],
  ["charter", "Charter"],
  ["rental", "Rental stay"],
  ["day", "Day trip"],
];

export const tripTypeLabel = (t) => {
  const found = TRIP_TYPES.find(([k]) => k === t);
  return found ? found[1] : "Trip";
};

export function tripCovers(t, ds) {
  return !!t && t.startsOn <= ds && t.endsOn >= ds;
}

export function tripOnDate(trips, yachtId, ds) {
  return (trips || []).find((t) => t.yachtId === yachtId && tripCovers(t, ds)) || null;
}

// Which base_status a screen status maps to (for local/demo data without the field).
export function baseStatusOf(y) {
  if (y && y.baseStatus) return y.baseStatus;
  const st = y && y.status;
  if (st === "off") return "off_season";
  if (st === "yard") return "yard";
  if (st === "crossing") return "crossing";
  return "in_season";
}

// Operational status on a date: op_status names used by SOP "applies_in".
export function opStatusOn(y, ds, trips) {
  if (!y) return "in_season_guests";
  if (tripOnDate(trips, y.id, ds)) return "in_season_guests";
  const base = baseStatusOf(y);
  if (base === "off_season") return "off_season";
  if (base === "yard") return "yard";
  if (base === "crossing") return "crossing";
  const guests = y.baseStatus ? !!y.guestsAboard : y.status === "in-guests";
  return guests ? "in_season_guests" : "in_season_no_guests";
}

const OP_TO_APP = {
  off_season: "off",
  yard: "yard",
  crossing: "crossing",
  in_season_no_guests: "in-empty",
  in_season_guests: "in-guests",
};
export const appStatusFromOp = (op) => OP_TO_APP[op] || "in-guests";

// The status a manager picks in Settings, before trips are applied for today.
export function baseAppStatus(y) {
  const base = baseStatusOf(y);
  if (base === "off_season") return "off";
  if (base === "yard") return "yard";
  if (base === "crossing") return "crossing";
  const guests = y && y.baseStatus ? !!y.guestsAboard : y && y.status === "in-guests";
  return guests ? "in-guests" : "in-empty";
}

// Update the STORED fields for a status choice. The displayed status is derived later.
export function setBaseFromApp(y, appStatus) {
  if (!y) return y;
  if (appStatus === "off") { y.baseStatus = "off_season"; y.guestsAboard = false; }
  else if (appStatus === "yard") { y.baseStatus = "yard"; y.guestsAboard = false; }
  else if (appStatus === "crossing") { y.baseStatus = "crossing"; y.guestsAboard = false; }
  else { y.baseStatus = "in_season"; y.guestsAboard = appStatus === "in-guests"; }
  return y;
}

// Recompute what the screens show (today's status + next trip) from base status and
// trips. Used after a trip or status change, in both cloud and local mode.
export function refreshYachtsForTrips(st) {
  const d = new Date();
  const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const trips = st.trips || [];
  for (const y of st.yachts || []) {
    const upcoming = trips
      .filter((t) => t.yachtId === y.id && t.endsOn >= today)
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
    y.nextArrival = upcoming ? upcoming.startsOn : "";
    y.nextTrip = upcoming ? { type: upcoming.type, title: upcoming.title, start: upcoming.startsOn, end: upcoming.endsOn } : null;
    y.status = appStatusFromOp(opStatusOn(y, today, trips));
  }
  return st.yachts || [];
}

export function tripsOverlap(a, b) {
  return !!a && !!b && a.id !== b.id && a.yachtId === b.yachtId
    && a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;
}

export function overlappingTrips(trip, trips) {
  return (trips || []).filter((t) => tripsOverlap(trip, t));
}
