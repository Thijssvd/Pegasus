import { describe, it, expect } from "vitest";
import { parseTime, parseDate, cleanTitle } from "../src/assistant.js";

describe("parsing", () => {
  describe("parseTime", () => {
    it("parses 24-hour time", () => {
      expect(parseTime("14:30")).toBe("14:30");
      expect(parseTime("09:00")).toBe("09:00");
      expect(parseTime("23:59")).toBe("23:59");
    });
    it("parses am/pm time", () => {
      expect(parseTime("2pm")).toBe("14:00");
      expect(parseTime("9:30am")).toBe("09:30");
      expect(parseTime("12pm")).toBe("12:00");
      expect(parseTime("12am")).toBe("00:00");
    });
    it("parses time with dot separator", () => {
      expect(parseTime("14.30")).toBe("14:30");
    });
    it("returns empty for invalid input", () => {
      expect(parseTime("")).toBe("");
      expect(parseTime("not a time")).toBe("");
    });
  });

  describe("parseDate", () => {
    const today = new Date();
    const todayStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");

    it("parses today", () => {
      expect(parseDate("today")).toBe(todayStr);
    });
    it("parses tomorrow", () => {
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.getFullYear() + "-" + String(tomorrow.getMonth() + 1).padStart(2, "0") + "-" + String(tomorrow.getDate()).padStart(2, "0");
      expect(parseDate("tomorrow")).toBe(tomorrowStr);
    });
    it("parses weekday names", () => {
      const result = parseDate("monday");
      expect(result.length).toBe(10);
      expect(result.match(/^\d{4}-\d{2}-\d{2}$/)).toBeTruthy();
    });
    it("returns empty for unknown input", () => {
      expect(parseDate("")).toBe("");
      expect(parseDate("sometime next year")).toBe("");
    });
  });

  describe("cleanTitle", () => {
    it("strips command prefixes", () => {
      expect(cleanTitle("add task clean galley")).toBe("Task clean galley");
      expect(cleanTitle("create routine check lights")).toBe("Routine check lights");
      expect(cleanTitle("remind me to buy milk")).toBe("Buy milk");
    });
    it("removes articles before task nouns", () => {
      expect(cleanTitle("add a task to clean the galley")).toBe("Clean the galley");
      expect(cleanTitle("create an routine for lights")).toBe("For lights");
    });
    it("defaults empty to New task", () => {
      expect(cleanTitle("")).toBe("New task");
      expect(cleanTitle(null)).toBe("New task");
    });
  });
});
