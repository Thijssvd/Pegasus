import { describe, it, expect } from "vitest";
import { freqLabel, freqShort, isDue } from "../src/lib/schedule.js";
import { parseYmd, addDays, mondayOf } from "../src/lib/util.js";

describe("frequency logic", () => {
  describe("freqLabel", () => {
    it("labels daily", () => {
      expect(freqLabel({ freq: "daily" })).toBe("Daily");
    });
    it("labels weekly with anchor day", () => {
      expect(freqLabel({ freq: "weekly", anchor: 1 })).toBe("Weekly · Mon");
      expect(freqLabel({ freq: "weekly", anchor: 5 })).toBe("Weekly · Fri");
    });
    it("labels biweekly with anchor day", () => {
      expect(freqLabel({ freq: "biweekly", anchor: 3 })).toBe("Every 2 wks · Wed");
    });
    it("labels monthly with day", () => {
      expect(freqLabel({ freq: "monthly", anchor: 15 })).toBe("Monthly · day 15");
    });
    it("labels days with weekday names", () => {
      expect(freqLabel({ freq: "days", days: [1, 2, 3, 4, 5] })).toBe("Days · Mon, Tue, Wed, Thu, Fri");
    });
    it("labels one-off", () => {
      expect(freqLabel({ freq: "once" })).toBe("One-off");
      expect(freqLabel({})).toBe("One-off");
    });
  });

  describe("freqShort", () => {
    it("returns short labels", () => {
      expect(freqShort({ freq: "daily" })).toBe("Daily");
      expect(freqShort({ freq: "weekly" })).toBe("Weekly");
      expect(freqShort({ freq: "biweekly" })).toBe("2-weekly");
      expect(freqShort({ freq: "monthly" })).toBe("Monthly");
      expect(freqShort({ freq: "days" })).toBe("Selected days");
      expect(freqShort(null)).toBe("One-off");
    });
  });

  describe("isDue", () => {
    const monday = parseYmd("2026-01-05");
    const tuesday = parseYmd("2026-01-06");
    const friday = parseYmd("2026-01-09");
    const sunday = parseYmd("2026-01-11");

    it("daily is always due", () => {
      expect(isDue({ freq: "daily" }, monday)).toBe(true);
    });
    it("weekly is due on anchor weekday", () => {
      expect(isDue({ freq: "weekly", anchor: 1 }, monday)).toBe(true);
      expect(isDue({ freq: "weekly", anchor: 1 }, tuesday)).toBe(false);
      expect(isDue({ freq: "weekly", anchor: 5 }, friday)).toBe(true);
    });
    it("monthly is due on anchor day of month", () => {
      expect(isDue({ freq: "monthly", anchor: 5 }, monday)).toBe(true); // Jan 5
      expect(isDue({ freq: "monthly", anchor: 5 }, tuesday)).toBe(false); // Jan 6
    });
    it("days is due on selected weekdays", () => {
      expect(isDue({ freq: "days", days: [1, 3, 5] }, monday)).toBe(true); // Mon
      expect(isDue({ freq: "days", days: [1, 3, 5] }, tuesday)).toBe(false); // Tue
      expect(isDue({ freq: "days", days: [1, 3, 5] }, parseYmd("2026-01-07"))).toBe(true); // Wed
    });
    it("biweekly uses phase", () => {
      const sopA = { freq: "biweekly", anchor: 1, id: "sop_a" };
      const sopB = { freq: "biweekly", anchor: 1, id: "sop_b" };
      // Same anchor, different IDs may have different phases
      const dueA = isDue(sopA, monday);
      const dueB = isDue(sopB, monday);
      // At least one should be due (phases differ)
      expect(dueA || dueB).toBe(true);
    });
    it("returns false for unknown freq", () => {
      expect(isDue({ freq: "unknown" }, monday)).toBe(false);
    });
  });
});
