import { describe, it, expect } from "vitest";
import { turnoverKindsForTrip, turnoverKindLabel, pickTemplate, checklistProgress } from "../src/lib/checklists.js";
import { defaultChecklistTemplates } from "../src/data/seed.js";
import { generateTurnoversLocal } from "../src/turnovers.js";
import { withState } from "./helpers/app.js";
import { addDays, ymd } from "../src/lib/util.js";

const dayOffset = (n) => ymd(addDays(new Date(), n));
const today = () => dayOffset(0);
const yacht = { id: "y1", name: "Aurora" };
const trip = (over) => ({ id: "tr1", yachtId: "y1", type: "owner", title: "Owner week", startsOn: today(), endsOn: today(), guests: 2, notes: "", ...(over || {}) });
const st = (trips) => ({ yachts: [yacht], templates: defaultChecklistTemplates(), trips, checklists: [] });

describe("turnover kinds", () => {
  it("maps trip types to checklists", () => {
    expect(turnoverKindsForTrip("owner")).toEqual(["owner_arrival", "owner_departure"]);
    expect(turnoverKindsForTrip("charter")).toEqual(["charter_turnover"]);
    expect(turnoverKindsForTrip("rental")).toEqual(["rental_changeover"]);
    expect(turnoverKindsForTrip("day")).toEqual([]);
  });

  it("labels kinds", () => {
    expect(turnoverKindLabel("owner_arrival")).toBe("Owner arrival");
    expect(turnoverKindLabel("nope")).toBe("Checklist");
  });

  it("prefers a per-boat template over the shared one", () => {
    const shared = { id: "s", kind: "owner_arrival", yachtId: null, items: ["Shared"] };
    const own = { id: "o", kind: "owner_arrival", yachtId: "y1", items: ["Boat"] };
    expect(pickTemplate([shared, own], "owner_arrival", "y1").id).toBe("o");
    expect(pickTemplate([shared, own], "owner_arrival", "y2").id).toBe("s");
    expect(pickTemplate([own], "owner_arrival", "y2")).toBe(null);
  });

  it("counts progress", () => {
    expect(checklistProgress({ items: [{ done: true }, { done: false }] })).toEqual({ done: 1, total: 2 });
    expect(checklistProgress(null)).toEqual({ done: 0, total: 0 });
  });
});

describe("local turnover generation", () => {
  it("creates owner arrival and departure for an owner trip today", () => {
    const state = st([trip({ type: "owner" })]);
    withState(state, () => generateTurnoversLocal(today()));
    expect(state.checklists.map((c) => c.kind).sort()).toEqual(["owner_arrival", "owner_departure"]);
    const arrival = state.checklists.find((c) => c.kind === "owner_arrival");
    expect(arrival.items.length).toBeGreaterThan(0);
    expect(arrival.dueDate).toBe(today());
    expect(arrival.signedOffAt).toBe(null);
  });

  it("is idempotent", () => {
    const state = st([trip({ type: "charter" })]);
    withState(state, () => { generateTurnoversLocal(today()); generateTurnoversLocal(today()); });
    expect(state.checklists).toHaveLength(1);
    expect(state.checklists[0].kind).toBe("charter_turnover");
  });

  it("creates a changeover for rentals and nothing for day trips", () => {
    const rentals = st([trip({ type: "rental" })]);
    withState(rentals, () => generateTurnoversLocal(today()));
    expect(rentals.checklists.map((c) => c.kind)).toEqual(["rental_changeover"]);

    const days = st([trip({ type: "day" })]);
    withState(days, () => generateTurnoversLocal(today()));
    expect(days.checklists).toHaveLength(0);
  });

  it("waits two days before creating an arrival checklist", () => {
    const later = st([trip({ type: "owner", startsOn: dayOffset(5), endsOn: dayOffset(8) })]);
    withState(later, () => generateTurnoversLocal(today()));
    expect(later.checklists.map((c) => c.kind)).toEqual(["owner_departure"]); // due within 14 days
  });
});
