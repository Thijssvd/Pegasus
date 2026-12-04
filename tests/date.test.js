import { describe, it, expect } from "vitest";
import {
  ymd, parseYmd, addDays, isoWeekday, mondayOf, weekIndex, fmtDate, rangeLabel,
} from "../src/lib/util.js";

describe("date utilities", () => {
  describe("ymd", () => {
    it("formats a date as YYYY-MM-DD", () => {
      expect(ymd(new Date(2026, 0, 5))).toBe("2026-01-05");
      expect(ymd(new Date(2026, 11, 31))).toBe("2026-12-31");
      expect(ymd(new Date(2026, 5, 9))).toBe("2026-06-09");
    });
  });

  describe("parseYmd", () => {
    it("parses YYYY-MM-DD into a Date", () => {
      const d = parseYmd("2026-01-05");
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(0);
      expect(d.getDate()).toBe(5);
    });
  });

  describe("addDays", () => {
    it("adds days to a date", () => {
      const d = addDays(new Date(2026, 0, 5), 7);
      expect(ymd(d)).toBe("2026-01-12");
    });
    it("handles month rollover", () => {
      const d = addDays(new Date(2026, 0, 28), 5);
      expect(ymd(d)).toBe("2026-02-02");
    });
    it("handles year rollover", () => {
      const d = addDays(new Date(2026, 11, 30), 3);
      expect(ymd(d)).toBe("2027-01-02");
    });
  });

  describe("isoWeekday", () => {
    it("returns 1 for Monday through 7 for Sunday", () => {
      expect(isoWeekday(new Date(2026, 0, 5))).toBe(1); // Monday
      expect(isoWeekday(new Date(2026, 0, 11))).toBe(7); // Sunday
    });
  });

  describe("mondayOf", () => {
    it("returns the Monday of the week", () => {
      expect(ymd(mondayOf(new Date(2026, 0, 7)))).toBe("2026-01-05"); // Wednesday -> Monday
      expect(ymd(mondayOf(new Date(2026, 0, 5)))).toBe("2026-01-05"); // already Monday
    });
  });

  describe("weekIndex", () => {
    it("returns week index relative to base week", () => {
      expect(weekIndex(new Date(2026, 0, 5))).toBe(0);
      expect(weekIndex(new Date(2026, 0, 12))).toBe(1);
      expect(weekIndex(new Date(2026, 0, 19))).toBe(2);
    });
  });

  describe("fmtDate", () => {
    it("formats date as 'Mon 5 Jan'", () => {
      expect(fmtDate(new Date(2026, 0, 5))).toBe("Mon 5 Jan");
    });
  });

  describe("rangeLabel", () => {
    it("returns label for a week range", () => {
      const label = rangeLabel(new Date(2026, 0, 5));
      expect(label).toContain("5");
      expect(label).toContain("Jan");
      expect(label).toContain("2026");
    });
    it("handles month-spanning weeks", () => {
      const label = rangeLabel(new Date(2026, 0, 26)); // week spanning Jan/Feb
      expect(label).toContain("26 Jan");
      expect(label).toContain("1 Feb");
    });
  });
});
