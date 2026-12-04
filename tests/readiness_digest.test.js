import { describe, it, expect } from "vitest";
import { readinessDone } from "../src/readiness.js";
import { defaultReadinessItems } from "../src/data/seed.js";
import { readinessRun, startReadiness, digestText } from "./helpers/app.js";

const baseState = {
  yachts: [
    { id: "ytl", name: "YTL Princess", nextArrival: "2026-01-10" },
    { id: "alexa", name: "Alexa of London", nextArrival: "" },
  ],
  readiness: {
    ytl: {
      items: [
        { id: "r1", label: "Cabins set", done: true, doneAt: 1 },
        { id: "r2", label: "Flowers", done: false, doneAt: null },
      ],
      startedAt: Date.now(),
      signedOffAt: null,
      signedOffBy: null,
    },
  },
  readinessTemplate: defaultReadinessItems(),
  tasks: [],
  findings: [],
  workOrders: [],
};

const ui = { watchRoster: {} };

describe("readiness", () => {
  describe("readinessRun", () => {
    it("returns the run for a yacht", () => {
      const run = readinessRun(baseState, "ytl");
      expect(run).toBeDefined();
      expect(run.items.length).toBe(2);
    });
    it("returns null for yacht without run", () => {
      expect(readinessRun(baseState, "alexa")).toBe(null);
    });
  });

  describe("readinessDone", () => {
    it("counts done items", () => {
      const run = readinessRun(baseState, "ytl");
      expect(readinessDone(run)).toBe(1);
    });
    it("returns 0 for null run", () => {
      expect(readinessDone(null)).toBe(0);
    });
  });

  describe("startReadiness", () => {
    it("creates a new readiness run", () => {
      const state = { ...baseState, readiness: {} };
      startReadiness(state, "alexa", true);
      const run = state.readiness["alexa"];
      expect(run).toBeDefined();
      expect(run.items.length).toBe(defaultReadinessItems().length);
      expect(run.items.every(i => i.done === false)).toBe(true);
    });
    it("does not overwrite existing unsigned run unless forced", () => {
      const state = { ...baseState };
      const original = state.readiness.ytl;
      startReadiness(state, "ytl", false);
      expect(state.readiness.ytl).toBe(original);
    });
    it("overwrites existing run when forced", () => {
      const state = { ...baseState, readiness: { ...baseState.readiness, ytl: { ...baseState.readiness.ytl } } };
      startReadiness(state, "ytl", true);
      expect(state.readiness.ytl.items).not.toBe(baseState.readiness.ytl.items);
    });
  });
});

describe("digestText", () => {
  it("generates a digest string", () => {
    const text = digestText(baseState, ui);
    expect(typeof text).toBe("string");
    expect(text).toContain("Interior handover");
    expect(text).toContain("YTL Princess");
    expect(text).toContain("Alexa of London");
  });
  it("includes today's tasks", () => {
    const state = {
      ...baseState,
      tasks: [{ id: "t1", title: "Test task", date: new Date().toISOString().split("T")[0], status: "done" }],
    };
    const text = digestText(state, ui);
    expect(text).toContain("Done today");
  });
  it("includes open findings", () => {
    const state = {
      ...baseState,
      findings: [{ id: "f1", type: "Leak", note: "drip", yachtId: "ytl", resolved: false }],
    };
    const text = digestText(state, ui);
    expect(text).toContain("Open findings");
  });
  it("includes open work orders", () => {
    const state = {
      ...baseState,
      workOrders: [{ id: "w1", title: "Fix pipe", status: "scheduled", yachtId: "ytl" }],
    };
    const text = digestText(state, ui);
    expect(text).toContain("Open work orders");
  });
});
