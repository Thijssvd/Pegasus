import { describe, it, expect } from "vitest";
import { defaultReadinessItems } from "../src/data/seed.js";
import { normalizeSopsAndTasks, ensureAreasState, buildAreas } from "./helpers/app.js";

describe("state normalization", () => {
  describe("normalizeSopsAndTasks", () => {
    it("initializes missing arrays and objects", () => {
      const state = { yachts: [], sops: [], tasks: [] };
      normalizeSopsAndTasks(state);
      expect(Array.isArray(state.workOrders)).toBe(true);
      expect(typeof state.readiness).toBe("object");
      expect(Array.isArray(state.readinessTemplate)).toBe(true);
      expect(state.assistant).toBeDefined();
      expect(Array.isArray(state.assistant.messages)).toBe(true);
    });
    it("sets default yacht status", () => {
      const state = { yachts: [{ id: "y1", name: "Y1" }], sops: [], tasks: [] };
      normalizeSopsAndTasks(state);
      expect(state.yachts[0].status).toBe("in-guests");
    });
    it("adds Crew Cabin Clean & Inspect SOP if missing", () => {
      const state = { yachts: [], sops: [], tasks: [] };
      normalizeSopsAndTasks(state);
      expect(state.sops.some(s => s.title === "Crew Cabin Clean & Inspect")).toBe(true);
    });
    it("adds the Daily walkthrough SOP if missing", () => {
      const state = { yachts: [], sops: [], tasks: [] };
      normalizeSopsAndTasks(state);
      expect(state.sops.some(s => s.title === "Daily walkthrough")).toBe(true);
    });
    it("adds the default turnover templates and checklist list", () => {
      const state = { yachts: [], sops: [], tasks: [] };
      normalizeSopsAndTasks(state);
      expect(state.templates.length).toBeGreaterThan(0);
      expect(state.templates.some(t => t.kind === "owner_arrival")).toBe(true);
      expect(Array.isArray(state.checklists)).toBe(true);
    });
    it("normalizes task fields", () => {
      const state = {
        yachts: [],
        sops: [],
        tasks: [{ id: "t1", title: "Test", sopId: null }],
      };
      normalizeSopsAndTasks(state);
      expect(state.tasks[0].approvalStatus).toBe("none");
      expect(state.tasks[0].requiresApproval).toBe(false);
      expect(state.tasks[0].source).toBe("manual");
    });
  });

  describe("ensureAreasState", () => {
    it("builds areas if missing", () => {
      const state = { areas: null };
      ensureAreasState(state);
      expect(Array.isArray(state.areas)).toBe(true);
      expect(state.areas.length).toBeGreaterThan(0);
    });
    it("ensures photos and note on each area", () => {
      const state = { areas: [{ id: "a1", name: "Test" }] };
      ensureAreasState(state);
      expect(Array.isArray(state.areas[0].photos)).toBe(true);
      expect(typeof state.areas[0].note).toBe("string");
    });
  });

  describe("buildAreas", () => {
    it("builds areas for all three yachts", () => {
      const state = {};
      const areas = buildAreas(state);
      const yachtIds = [...new Set(areas.map(a => a.yachtId))];
      expect(yachtIds).toContain("ytl");
      expect(yachtIds).toContain("journey");
      expect(yachtIds).toContain("alexa");
    });
    it("assigns groups", () => {
      const state = {};
      const areas = buildAreas(state);
      const groups = [...new Set(areas.map(a => a.group))];
      expect(groups).toContain("Guest");
      expect(groups).toContain("Crew");
      expect(groups).toContain("Common");
    });
  });

  describe("defaultReadinessItems", () => {
    it("returns default checklist items", () => {
      const items = defaultReadinessItems();
      expect(Array.isArray(items)).toBe(true);
      expect(items.length).toBeGreaterThan(0);
      expect(items[0]).toBe("Cabins set to standard");
    });
  });
});
