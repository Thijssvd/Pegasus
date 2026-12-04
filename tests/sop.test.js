import { describe, it, expect } from "vitest";
import { sopApplies, contextOf, areaKind, statusLabel } from "../src/lib/schedule.js";

describe("SOP and task logic", () => {
  describe("contextOf", () => {
    it("returns guests for null yacht", () => {
      expect(contextOf(null)).toBe("guests");
    });
    it("returns off for off-season yacht", () => {
      expect(contextOf({ status: "off" })).toBe("off");
    });
    it("returns noguests for in-empty yacht", () => {
      expect(contextOf({ status: "in-empty" })).toBe("noguests");
    });
    it("returns guests for in-guests yacht", () => {
      expect(contextOf({ status: "in-guests" })).toBe("guests");
    });
  });

  describe("statusLabel", () => {
    it("labels statuses", () => {
      expect(statusLabel("off")).toBe("Off-season");
      expect(statusLabel("in-empty")).toBe("In-season · guests off");
      expect(statusLabel("in-guests")).toBe("In-season · guests aboard");
    });
  });

  describe("areaKind", () => {
    it("identifies cabins", () => {
      expect(areaKind("Owner's suite")).toBe("Cabin");
      expect(areaKind("Cabin port aft")).toBe("Cabin");
      expect(areaKind("Master cabin")).toBe("Cabin");
    });
    it("identifies other areas", () => {
      expect(areaKind("Galley")).toBe("Other");
      expect(areaKind("Bridge")).toBe("Other");
    });
  });

  describe("sopApplies", () => {
    it("always applies when when is always", () => {
      expect(sopApplies({ when: "always" }, null)).toBe(true);
      expect(sopApplies({ when: "always" }, { status: "off" })).toBe(true);
    });
    it("applies in-season when when is in", () => {
      expect(sopApplies({ when: "in" }, { status: "in-guests" })).toBe(true);
      expect(sopApplies({ when: "in" }, { status: "in-empty" })).toBe(true);
      expect(sopApplies({ when: "in" }, { status: "off" })).toBe(false);
    });
    it("applies guests aboard when when is guests", () => {
      expect(sopApplies({ when: "guests" }, { status: "in-guests" })).toBe(true);
      expect(sopApplies({ when: "guests" }, { status: "in-empty" })).toBe(false);
    });
    it("applies guests off when when is noguests", () => {
      expect(sopApplies({ when: "noguests" }, { status: "in-empty" })).toBe(true);
      expect(sopApplies({ when: "noguests" }, { status: "in-guests" })).toBe(false);
    });
    it("applies off-season when when is off", () => {
      expect(sopApplies({ when: "off" }, { status: "off" })).toBe(true);
      expect(sopApplies({ when: "off" }, { status: "in-guests" })).toBe(false);
    });
    it("defaults to true when when is missing", () => {
      expect(sopApplies({}, { status: "off" })).toBe(true);
    });
  });
});
