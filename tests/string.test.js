import { describe, it, expect } from "vitest";
import { esc, uid, initials, biPhase } from "../src/lib/util.js";
import { cleanTitle } from "../src/assistant.js";

describe("string utilities", () => {
  describe("esc", () => {
    it("escapes HTML entities", () => {
      expect(esc("a & b")).toBe("a &amp; b");
      expect(esc("<div>")).toBe("&lt;div&gt;");
      expect(esc('say "hi"')).toBe("say &quot;hi&quot;");
      expect(esc("it's")).toBe("it&#39;s");
    });
    it("handles null and undefined", () => {
      expect(esc(null)).toBe("");
      expect(esc(undefined)).toBe("");
    });
    it("returns non-string values as strings", () => {
      expect(esc(42)).toBe("42");
    });
  });

  describe("uid", () => {
    it("generates unique IDs with prefix", () => {
      const a = uid("t");
      const b = uid("t");
      expect(a).toMatch(/^t_/);
      expect(b).toMatch(/^t_/);
      expect(a).not.toBe(b);
    });
    it("defaults prefix to 'x'", () => {
      const a = uid();
      expect(a).toMatch(/^x_/);
    });
  });

  describe("initials", () => {
    it("returns initials from a name", () => {
      expect(initials("John Doe")).toBe("JD");
      expect(initials("Mary Jane Watson")).toBe("MJ");
      expect(initials("Single")).toBe("S");
      expect(initials("")).toBe("?");
      expect(initials(null)).toBe("?");
    });
  });

  describe("biPhase", () => {
    it("returns 0 or 1 for any string", () => {
      expect([0, 1]).toContain(biPhase("abc"));
      expect([0, 1]).toContain(biPhase("xyz"));
    });
    it("is deterministic", () => {
      expect(biPhase("same")).toBe(biPhase("same"));
    });
  });

  describe("cleanTitle", () => {
    it("strips command words and capitalizes", () => {
      expect(cleanTitle("add task clean galley")).toBe("Task clean galley");
      expect(cleanTitle("please create reminder to check lights")).toBe("Reminder check lights");
      expect(cleanTitle("remember to buy milk")).toBe("Buy milk");
      expect(cleanTitle("set up weekly routine")).toBe("Weekly routine");
    });
    it("returns default for empty input", () => {
      expect(cleanTitle("")).toBe("New task");
      expect(cleanTitle(null)).toBe("New task");
    });
  });
});
