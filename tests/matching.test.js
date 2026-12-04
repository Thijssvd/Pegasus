import { describe, it, expect } from "vitest";
import { matchYacht, matchArea, resolveYachtName, resolveAreaName } from "./helpers/app.js";

const yachts = [
  { id: "ytl", name: "YTL Princess" },
  { id: "journey", name: "The Journey" },
  { id: "alexa", name: "Alexa of London" },
];

const areas = [
  { id: "a1", yachtId: "ytl", name: "Main saloon", group: "Guest" },
  { id: "a2", yachtId: "ytl", name: "Crew cabin port", group: "Crew" },
  { id: "a3", yachtId: "journey", name: "Main saloon", group: "Guest" },
  { id: "a4", yachtId: "alexa", name: "Galley", group: "Crew" },
];

describe("matching", () => {
  describe("matchYacht", () => {
    it("matches by full name", () => {
      expect(matchYacht("YTL Princess", yachts)?.id).toBe("ytl");
    });
    it("matches by id", () => {
      expect(matchYacht("alexa", yachts)?.id).toBe("alexa");
    });
    it("matches by partial name", () => {
      expect(matchYacht("journey", yachts)?.id).toBe("journey");
    });
    it("returns null for no match", () => {
      expect(matchYacht("nonexistent", yachts)).toBe(null);
    });
  });

  describe("matchArea", () => {
    it("matches area by name within yacht", () => {
      expect(matchArea("main saloon", "ytl", areas)?.id).toBe("a1");
    });
    it("respects yacht filter", () => {
      expect(matchArea("main saloon", "journey", areas)?.id).toBe("a3");
    });
    it("returns null for no match", () => {
      expect(matchArea("nowhere", "ytl", areas)).toBe(null);
    });
  });

  describe("resolveYachtName", () => {
    it("resolves by id", () => {
      expect(resolveYachtName("ytl", yachts)?.id).toBe("ytl");
    });
    it("resolves by exact name", () => {
      expect(resolveYachtName("Alexa of London", yachts)?.id).toBe("alexa");
    });
    it("resolves by partial match", () => {
      expect(resolveYachtName("journey", yachts)?.id).toBe("journey");
    });
    it("returns null for no match", () => {
      expect(resolveYachtName("unknown", yachts)).toBe(null);
    });
  });

  describe("resolveAreaName", () => {
    it("resolves by id", () => {
      expect(resolveAreaName("a2", "ytl", areas)?.id).toBe("a2");
    });
    it("resolves by name within yacht", () => {
      expect(resolveAreaName("galley", "alexa", areas)?.id).toBe("a4");
    });
    it("respects yacht filter", () => {
      expect(resolveAreaName("saloon", "journey", areas)?.id).toBe("a3");
    });
    it("returns null for no match", () => {
      expect(resolveAreaName("nowhere", "ytl", areas)).toBe(null);
    });
  });
});
