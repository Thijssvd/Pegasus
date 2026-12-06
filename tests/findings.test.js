import { describe, it, expect } from "vitest";
import { severityPriority, findingTaskTitle, taskFromFinding } from "../src/lib/findings.js";

const finding = (over) => ({
  type: "Leak", severity: "High", yachtId: "y1", areaId: "a1", area: "Guest cabin port",
  note: "Water under the shower tray", ...(over || {}),
});

describe("findings", () => {
  it("maps severity to task priority", () => {
    expect(severityPriority("High")).toBe("high");
    expect(severityPriority("Medium")).toBe("normal");
    expect(severityPriority("Low")).toBe("low");
    expect(severityPriority(undefined)).toBe("normal");
  });

  it("builds a readable task title", () => {
    expect(findingTaskTitle(finding())).toBe("Leak — Guest cabin port");
    expect(findingTaskTitle(finding({ area: "" }))).toBe("Leak");
  });

  it("creates a task that links back to the finding", () => {
    const t = taskFromFinding(finding(), { assignee: "p2", date: "2026-12-07" });
    expect(t.source).toBe("finding");
    expect(t.yachtId).toBe("y1");
    expect(t.areaId).toBe("a1");
    expect(t.date).toBe("2026-12-07");
    expect(t.assignee).toBe("p2");
    expect(t.priority).toBe("high");
    expect(t.status).toBe("todo");
    expect(t.note).toMatch(/Water under the shower tray/);
    expect(t.sopId).toBe(null);
  });

  it("honours an explicit priority", () => {
    expect(taskFromFinding(finding(), { assignee: null, date: "2026-12-07", priority: "low" }).priority).toBe("low");
  });
});
