import { describe, it, expect } from "vitest";
import { searchAll, woStatusLabel, pendingApprovals } from "../src/logic.js";

const baseState = {
  yachts: [
    { id: "ytl", name: "YTL Princess" },
    { id: "alexa", name: "Alexa of London" },
  ],
  crew: [
    { id: "c0", name: "You", role: "Manager" },
    { id: "c1", name: "Crew 1", role: "Interior" },
  ],
  areas: [
    { id: "a1", yachtId: "ytl", name: "Main saloon", group: "Guest", spec: "", note: "" },
    { id: "a2", yachtId: "alexa", name: "Galley", group: "Crew", spec: "", note: "" },
  ],
  sops: [
    { id: "s1", title: "Galley Deep Clean", yachtId: "all", steps: ["clean"], materials: "soap" },
    { id: "s2", title: "Cabin Deep Clean", yachtId: "ytl", steps: ["vacuum"], materials: "cloth" },
  ],
  tasks: [
    { id: "t1", title: "Clean galley", date: "2026-01-05", note: "", yachtId: "alexa", sopId: null },
    { id: "t2", title: "Vacuum cabin", date: "2026-01-05", note: "", yachtId: "ytl", sopId: null },
    { id: "t3", title: "Approval task", date: "2026-01-05", note: "", yachtId: "ytl", sopId: null, requiresApproval: true, approvalStatus: "pending" },
  ],
  findings: [
    { id: "f1", type: "Leak", note: "dripping tap", yachtId: "ytl", resolved: false },
  ],
  workOrders: [
    { id: "w1", title: "Fix plumbing", status: "scheduled", yachtId: "ytl", scope: "" },
    { id: "w2", title: "Sign off lights", status: "signed-off", yachtId: "alexa", scope: "" },
  ],
};

const uiAll = { yacht: "all" };
const uiYtl = { yacht: "ytl" };

describe("searchAll", () => {
  it("returns empty for empty query", () => {
    expect(searchAll("", baseState)).toEqual([]);
  });
  it("finds yachts by name", () => {
    const res = searchAll("YTL", baseState);
    expect(res.some(r => r.label === "YTL Princess")).toBe(true);
  });
  it("finds areas by name", () => {
    const res = searchAll("galley", baseState);
    expect(res.some(r => r.label === "Galley")).toBe(true);
  });
  it("finds SOPs by title", () => {
    const res = searchAll("deep clean", baseState);
    expect(res.some(r => r.label === "Galley Deep Clean")).toBe(true);
  });
  it("finds tasks by title", () => {
    const res = searchAll("clean galley", baseState);
    expect(res.some(r => r.label === "Clean galley")).toBe(true);
  });
  it("finds findings by type", () => {
    const res = searchAll("leak", baseState);
    expect(res.some(r => r.label === "Leak — dripping tap")).toBe(true);
  });
  it("finds work orders by title", () => {
    const res = searchAll("fix plumbing", baseState);
    expect(res.some(r => r.label === "Fix plumbing")).toBe(true);
  });
  it("finds crew by name", () => {
    const res = searchAll("crew 1", baseState);
    expect(res.some(r => r.label === "Crew 1")).toBe(true);
  });
  it("strips leading articles", () => {
    const res = searchAll("the galley", baseState);
    expect(res.some(r => r.label === "Galley")).toBe(true);
  });
});

describe("woStatusLabel", () => {
  it("labels work order statuses", () => {
    expect(woStatusLabel("scheduled")).toBe("Scheduled");
    expect(woStatusLabel("in-progress")).toBe("In progress");
    expect(woStatusLabel("done")).toBe("Done — awaiting sign-off");
    expect(woStatusLabel("signed-off")).toBe("Signed off");
  });
});

describe("pendingApprovals", () => {
  it("returns pending approval tasks filtered by yacht", () => {
    const res = pendingApprovals(baseState.tasks, uiAll);
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("t3");
  });
  it("filters by yacht when not all", () => {
    const res = pendingApprovals(baseState.tasks, uiYtl);
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("t3");
  });
  it("returns empty when no pending", () => {
    const state = { ...baseState, tasks: baseState.tasks.filter(t => t.id !== "t3") };
    expect(pendingApprovals(state.tasks, uiAll)).toEqual([]);
  });
});
