import { describe, it, expect } from "vitest";
import { leaveCovers, leaveFor, upcomingLeave, leaveKindLabel } from "../src/lib/leave.js";

const leave = (over) => ({
  id: "l1", profileId: "p1", startsOn: "2026-12-10", endsOn: "2026-12-12", kind: "leave", note: "", ...(over || {}),
});

describe("leave", () => {
  it("covers its first and last day", () => {
    const l = leave();
    expect(leaveCovers(l, "2026-12-10")).toBe(true);
    expect(leaveCovers(l, "2026-12-11")).toBe(true);
    expect(leaveCovers(l, "2026-12-12")).toBe(true);
    expect(leaveCovers(l, "2026-12-09")).toBe(false);
    expect(leaveCovers(l, "2026-12-13")).toBe(false);
    expect(leaveCovers(null, "2026-12-10")).toBe(false);
  });

  it("finds leave for the right person only", () => {
    const rows = [leave(), leave({ id: "l2", profileId: "p2", startsOn: "2026-12-10", endsOn: "2026-12-10" })];
    expect(leaveFor(rows, "p1", "2026-12-11").id).toBe("l1");
    expect(leaveFor(rows, "p2", "2026-12-11")).toBe(null);
    expect(leaveFor(rows, "p1", "2026-12-20")).toBe(null);
  });

  it("labels leave kinds", () => {
    expect(leaveKindLabel("leave")).toBe("leave");
    expect(leaveKindLabel("day_off")).toBe("day off");
  });

  it("lists upcoming leave in date order and can filter one person", () => {
    const rows = [
      leave({ id: "late", startsOn: "2027-01-05", endsOn: "2027-01-06" }),
      leave({ id: "gone", startsOn: "2026-01-01", endsOn: "2026-01-02" }),
      leave({ id: "soon", startsOn: "2026-12-20", endsOn: "2026-12-22" }),
    ];
    expect(upcomingLeave(rows, "2026-12-01").map((l) => l.id)).toEqual(["soon", "late"]);
    expect(upcomingLeave(rows, "2026-12-01", "p2")).toEqual([]);
  });
});
