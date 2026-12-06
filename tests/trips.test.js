import { describe, it, expect } from "vitest";
import { tripFromDb, tripToDb } from "../src/lib/mappers.js";
import {
  opStatusOn, appStatusFromOp, baseAppStatus, setBaseFromApp,
  tripOnDate, overlappingTrips, refreshYachtsForTrips, tripTypeLabel,
} from "../src/lib/trips.js";
import { sopAppliesOn } from "../src/lib/schedule.js";

const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dayOffset = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return ymd(d); };

const yacht = (over) => ({ id: "y1", name: "Aurora", baseStatus: "in_season", guestsAboard: false, status: "in-empty", ...(over || {}) });
const trip = (over) => ({ id: "t1", yachtId: "y1", type: "charter", title: "Charter", startsOn: dayOffset(-1), endsOn: dayOffset(1), ...(over || {}) });

describe("trip mapping", () => {
  it("reads a database row", () => {
    const r = tripFromDb({
      id: "t1", yacht_id: "y1", type: "rental", title: "Booking",
      starts_on: "2026-12-10", ends_on: "2026-12-12", guests_count: 2, notes: "x", created_by: "u1",
    });
    expect(r).toEqual({
      id: "t1", yachtId: "y1", type: "rental", title: "Booking",
      startsOn: "2026-12-10", endsOn: "2026-12-12", guests: 2, notes: "x", createdBy: "u1",
    });
  });

  it("writes only stored columns and normalises empty guests", () => {
    expect(tripToDb({ id: "t1", yachtId: "y1", type: "owner", title: "", startsOn: "2026-12-10", endsOn: "2026-12-12", guests: "", notes: "" }))
      .toEqual({ id: "t1", yacht_id: "y1", type: "owner", title: "", starts_on: "2026-12-10", ends_on: "2026-12-12", guests_count: null, notes: "" });
  });

  it("labels trip types", () => {
    expect(tripTypeLabel("charter")).toBe("Charter");
    expect(tripTypeLabel("nope")).toBe("Trip");
  });
});

describe("status on a date", () => {
  it("uses base status + manual guests switch outside trips", () => {
    expect(opStatusOn(yacht(), "2026-12-10", [])).toBe("in_season_no_guests");
    expect(opStatusOn(yacht({ guestsAboard: true }), "2026-12-10", [])).toBe("in_season_guests");
    expect(opStatusOn(yacht({ baseStatus: "off_season" }), "2026-12-10", [])).toBe("off_season");
    expect(opStatusOn(yacht({ baseStatus: "yard", guestsAboard: true }), "2026-12-10", [])).toBe("yard");
    expect(opStatusOn(yacht({ baseStatus: "crossing" }), "2026-12-10", [])).toBe("crossing");
  });

  it("lets a trip win over the base status", () => {
    const t = trip({ startsOn: "2026-12-09", endsOn: "2026-12-11" });
    expect(opStatusOn(yacht({ baseStatus: "off_season" }), "2026-12-10", [t])).toBe("in_season_guests");
    expect(opStatusOn(yacht(), "2026-12-10", [t])).toBe("in_season_guests");
    expect(opStatusOn(yacht(), "2026-12-12", [t])).toBe("in_season_no_guests");
  });

  it("maps between operational and screen statuses", () => {
    expect(appStatusFromOp("in_season_guests")).toBe("in-guests");
    expect(appStatusFromOp("off_season")).toBe("off");
    expect(appStatusFromOp("yard")).toBe("yard");
    expect(appStatusFromOp("crossing")).toBe("crossing");
    expect(appStatusFromOp("in_season_no_guests")).toBe("in-empty");
  });

  it("shows the base status before trips are applied", () => {
    expect(baseAppStatus(yacht())).toBe("in-empty");
    expect(baseAppStatus(yacht({ guestsAboard: true }))).toBe("in-guests");
    expect(baseAppStatus(yacht({ baseStatus: "off_season" }))).toBe("off");
    expect(baseAppStatus(yacht({ baseStatus: "yard" }))).toBe("yard");
    expect(baseAppStatus(yacht({ baseStatus: "crossing" }))).toBe("crossing");
  });

  it("stores a status choice in base fields, not the display status", () => {
    const y = yacht();
    setBaseFromApp(y, "off");
    expect(y.baseStatus).toBe("off_season");
    expect(y.guestsAboard).toBe(false);
    setBaseFromApp(y, "in-guests");
    expect(y.baseStatus).toBe("in_season");
    expect(y.guestsAboard).toBe(true);
    setBaseFromApp(y, "in-empty");
    expect(y.guestsAboard).toBe(false);
  });
});

describe("trips on dates", () => {
  it("finds the trip covering a date", () => {
    const t = trip({ startsOn: "2026-12-09", endsOn: "2026-12-11" });
    expect(tripOnDate([t], "y1", "2026-12-10")).toBe(t);
    expect(tripOnDate([t], "y2", "2026-12-10")).toBe(null);
    expect(tripOnDate([t], "y1", "2026-12-12")).toBe(null);
  });

  it("flags overlaps, including same-day changeovers, without blocking them", () => {
    const a = trip({ id: "a", startsOn: "2026-12-09", endsOn: "2026-12-11" });
    const b = trip({ id: "b", startsOn: "2026-12-11", endsOn: "2026-12-13" });
    expect(overlappingTrips(a, [a, b])).toEqual([b]);
    const c = trip({ id: "c", startsOn: "2026-12-12", endsOn: "2026-12-13" });
    expect(overlappingTrips(a, [a, c])).toEqual([]); // touching dates do not overlap
  });

  it("refreshes today's status and next arrival", () => {
    const y = yacht();
    refreshYachtsForTrips({ yachts: [y], trips: [trip({ startsOn: dayOffset(2), endsOn: dayOffset(4) })] });
    expect(y.nextArrival).toBe(dayOffset(2));
    expect(y.status).toBe("in-empty"); // a future trip does not put guests aboard today

    const y2 = yacht();
    refreshYachtsForTrips({ yachts: [y2], trips: [trip({ startsOn: dayOffset(-1), endsOn: dayOffset(1) })] });
    expect(y2.status).toBe("in-guests");
  });
});

describe("SOP rules on a date", () => {
  it("applies guest-only routines on trip dates only", () => {
    const sop = { when: "guests" };
    expect(sopAppliesOn(sop, yacht(), "2026-12-10", [])).toBe(false);
    expect(sopAppliesOn(sop, yacht(), "2026-12-10", [trip({ startsOn: "2026-12-09", endsOn: "2026-12-11" })])).toBe(true);
  });

  it("skips yard and off-season routines", () => {
    expect(sopAppliesOn({ when: "in" }, yacht({ baseStatus: "yard" }), "2026-12-10", [])).toBe(false);
    expect(sopAppliesOn({ when: "always" }, yacht({ baseStatus: "yard" }), "2026-12-10", [])).toBe(true);
    expect(sopAppliesOn({ appliesIn: ["off_season"] }, yacht({ baseStatus: "off_season" }), "2026-12-10", [])).toBe(true);
  });
});
