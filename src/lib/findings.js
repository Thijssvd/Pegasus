// Pure helpers for findings and the task they become when assigned to crew.

export const severityPriority = (sev) =>
  sev === "High" ? "high" : sev === "Low" ? "low" : "normal";

export const findingTaskTitle = (f) =>
  String(f.type || "Finding") + (f.area ? " — " + f.area : "");

// The task a manager creates when assigning a finding to a crew member.
// The caller sets the id (newId) and the finding is linked afterwards.
export function taskFromFinding(f, { assignee, date, priority } = {}) {
  return {
    id: null, sopId: null, yachtId: f.yachtId, areaId: f.areaId || null,
    date, title: findingTaskTitle(f), category: "Other", dur: 0,
    priority: priority || severityPriority(f.severity),
    assignee: assignee || null, status: "todo", note: "Finding: " + (f.note || ""),
    dueAt: null, source: "finding", steps: [],
    requiresApproval: false, approvalStatus: "none",
  };
}
