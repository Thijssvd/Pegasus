// Pure helpers for turnover checklists (no screen code).

export const TURNOVER_KINDS = [
  ["owner_arrival", "Owner arrival"],
  ["owner_departure", "Owner departure"],
  ["charter_turnover", "Charter turnover"],
  ["rental_changeover", "Rental changeover"],
];

const KIND_LABEL = Object.fromEntries(TURNOVER_KINDS);

export const turnoverKindLabel = (kind) => KIND_LABEL[kind] || "Checklist";

export function turnoverKindsForTrip(type) {
  if (type === "owner") return ["owner_arrival", "owner_departure"];
  if (type === "charter") return ["charter_turnover"];
  if (type === "rental") return ["rental_changeover"];
  return [];
}

// Prefer a per-boat template, then the shared one.
export function pickTemplate(templates, kind, yachtId) {
  const list = (templates || []).filter((t) => t.kind === kind && t.active !== false);
  return list.find((t) => t.yachtId && t.yachtId === yachtId)
    || list.find((t) => !t.yachtId)
    || null;
}

export function checklistProgress(c) {
  const items = (c && c.items) || [];
  return { done: items.filter((i) => i.done).length, total: items.length };
}

export const checklistSignedOff = (c) => !!(c && c.signedOffAt);
