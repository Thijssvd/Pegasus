import { describe, it, expect } from "vitest";
import { mySections, tasksForPerson, toggleTaskStep, stepProgress } from "../src/tasks.js";
import { withState } from "./helpers/app.js";
import { addDays, ymd } from "../src/lib/util.js";

const dayOffset = (n) => ymd(addDays(new Date(), n));
const today = () => dayOffset(0);

const task = (over) => ({
  id: "t1", sopId: null, yachtId: "y1", areaId: null, date: today(), title: "Task",
  category: "Other", dur: 0, assignee: "p1", status: "todo", note: "", startedAt: null,
  completedAt: null, approvalStatus: "none", requiresApproval: false, dueAt: null,
  steps: [], source: "manual", ...(over || {}),
});
const st = (tasks) => ({ yachts: [], areas: [], sops: [], tasks, trips: [], leave: [] });

describe("my tasks", () => {
  it("only includes the person's own tasks", () => {
    withState(st([task({ id: "a" }), task({ id: "b", assignee: "p2" })]), () => {
      expect(tasksForPerson("p1").map((t) => t.id)).toEqual(["a"]);
    });
  });

  it("splits overdue, today, upcoming and done today", () => {
    const tasks = [
      task({ id: "over", date: dayOffset(-2), status: "todo" }),
      task({ id: "today1", date: today(), status: "todo" }),
      task({ id: "today2", date: today(), status: "doing" }),
      task({ id: "skip", date: today(), status: "skipped" }),
      task({ id: "up", date: dayOffset(3), status: "todo" }),
      task({ id: "far", date: dayOffset(20), status: "todo" }),
      task({ id: "done", date: today(), status: "done", completedAt: "2026-12-06T10:00:00Z" }),
      task({ id: "other", assignee: "p2", date: today() }),
    ];
    withState(st(tasks), () => {
      const s = mySections("p1", today());
      expect(s.overdue.map((t) => t.id)).toEqual(["over"]);
      expect(s.today.map((t) => t.id).sort()).toEqual(["today1", "today2"]);
      expect(s.upcoming.map((t) => t.id)).toEqual(["up"]);
      expect(s.doneToday.map((t) => t.id)).toEqual(["done"]);
    });
  });

  it("returns empty sections when nothing is assigned", () => {
    withState(st([task({ assignee: "p2" })]), () => {
      const s = mySections("p1", today());
      expect(s.overdue).toEqual([]);
      expect(s.today).toEqual([]);
      expect(s.upcoming).toEqual([]);
    });
  });
});

describe("task steps", () => {
  it("toggles one step and reports progress", () => {
    const t = task({ steps: [{ text: "One", done: false }, { text: "Two", done: true }] });
    expect(stepProgress(t)).toEqual({ done: 1, total: 2 });
    expect(toggleTaskStep(t, 0)).toBe(true);
    expect(t.steps[0].done).toBe(true);
    expect(stepProgress(t)).toEqual({ done: 2, total: 2 });
    expect(toggleTaskStep(t, 9)).toBe(false);
  });
});
