import { describe, it, expect } from "vitest";
import { isOverdue, carryTaskToToday, resyncSopTasks } from "../src/tasks.js";
import { withState } from "./helpers/app.js";
import { isoWeekday, ymd, addDays } from "../src/lib/util.js";

const dayOffset = (n) => ymd(addDays(new Date(), n));
const today = () => dayOffset(0);

const yacht = { id: "y1", name: "Aurora", status: "in-guests", baseStatus: "in_season", guestsAboard: true };
const area = { id: "a1", yachtId: "y1", name: "Cabin port", group: "Guest", isCabin: true };
const sop = (over) => ({
  id: "s1", yachtId: "all", areaId: null, scope: "guestCabin", title: "Cabin clean",
  category: "Guest Areas", freq: "daily", anchor: null, days: [], time: "", dur: 30,
  steps: ["Strip", "Vacuum"], requiresApproval: false, when: "always", appliesIn: null, active: true,
  ...(over || {}),
});
const task = (over) => ({
  id: "t1", sopId: "s1", yachtId: "y1", areaId: "a1", date: dayOffset(1),
  title: "Cabin clean — Cabin port", category: "Guest Areas", dur: 30, assignee: null,
  status: "todo", note: "", startedAt: null, completedAt: null, approvalStatus: "none",
  requiresApproval: false, dueAt: null, steps: [{ text: "Strip", done: false }],
  source: "sop", ...(over || {}),
});
const stateWith = (over) => ({ yachts: [yacht], areas: [area], sops: [sop()], tasks: [], trips: [], ...(over || {}) });

describe("overdue", () => {
  it("is only an earlier day that is still open", () => {
    expect(isOverdue(task({ date: dayOffset(-1) }), today())).toBe(true);
    expect(isOverdue(task({ date: dayOffset(-1), status: "doing" }), today())).toBe(true);
    expect(isOverdue(task({ date: dayOffset(-1), status: "flagged" }), today())).toBe(true);
    expect(isOverdue(task({ date: dayOffset(-1), status: "done" }), today())).toBe(false);
    expect(isOverdue(task({ date: dayOffset(-1), status: "skipped" }), today())).toBe(false);
    expect(isOverdue(task({ date: today() }), today())).toBe(false);
    expect(isOverdue(task({ date: dayOffset(1) }), today())).toBe(false);
  });
});

describe("cancel and carry", () => {
  it("carry copies to today and closes the overdue original as skipped", () => {
    const original = task({ id: "t9", date: dayOffset(-3), title: "Clean the heads", note: "under the sink" });
    const st = stateWith({ tasks: [original] });
    withState(st, () => carryTaskToToday(original));

    expect(original.status).toBe("skipped");
    expect(original.skipReason).toMatch(/Carried to/);
    const copy = st.tasks.find((t) => t.source === "manual");
    expect(copy).toBeTruthy();
    expect(copy.date).toBe(today());
    expect(copy.status).toBe("todo");
    expect(copy.sopId).toBe(null);
    expect(copy.title).toBe("Clean the heads");
    expect(copy.note).toMatch(/Carried from/);
    expect(copy.note).toMatch(/under the sink/);
  });

  it("does not carry a task that is not overdue", () => {
    const t = task({ date: today() });
    const st = stateWith({ tasks: [t] });
    withState(st, () => carryTaskToToday(t));
    expect(t.status).toBe("todo");
    expect(st.tasks).toHaveLength(1);
  });
});

describe("SOP edits only touch future untouched tasks", () => {
  it("updates untouched future tasks in place", () => {
    const future = task({ id: "future", date: dayOffset(1), title: "Old title" });
    const st = stateWith({ tasks: [future] });
    const edited = sop({ title: "New title", dur: 45, steps: ["A", "B"] });
    withState(st, () => resyncSopTasks(edited));

    expect(future.title).toBe("New title — Cabin port");
    expect(future.dur).toBe(45);
    expect(future.steps).toEqual([{ text: "A", done: false }, { text: "B", done: false }]);
  });

  it("leaves touched future tasks and history alone", () => {
    const assigned = task({ id: "assigned", date: dayOffset(1), assignee: "c1", title: "Mine" });
    const past = task({ id: "past", date: dayOffset(-2), title: "History" });
    const st = stateWith({ tasks: [assigned, past] });
    withState(st, () => resyncSopTasks(sop({ title: "New title" })));
    expect(assigned.title).toBe("Mine");
    expect(past.title).toBe("History");
  });

  it("drops untouched future tasks that are no longer planned", () => {
    const st = stateWith({ tasks: [task({ id: "gone", date: dayOffset(1) })] });
    withState(st, () => resyncSopTasks(sop({ scope: "yacht" })));   // no longer per-cabin
    expect(st.tasks).toHaveLength(0);
  });

  it("drops an untouched future task when the day is no longer due", () => {
    const tomorrow = dayOffset(1);
    const tomorrowWd = isoWeekday(addDays(new Date(), 1));
    const anchor = tomorrowWd === 7 ? 1 : tomorrowWd + 1; // a different weekday
    const st = stateWith({ tasks: [task({ id: "gone", date: tomorrow })] });
    withState(st, () => resyncSopTasks(sop({ freq: "weekly", anchor })));
    expect(st.tasks).toHaveLength(0);
  });
});
