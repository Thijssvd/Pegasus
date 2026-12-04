// Adapters that let the unit tests call the REAL app modules with explicit data.
// The app functions read the shared `state`/`ui` from src/store.js, so each adapter
// installs the test data as the current state, calls the real function, and returns.
import * as store from "../../src/store.js";
import * as assistant from "../../src/assistant.js";
import * as work from "../../src/views/work.js";
import * as readiness from "../../src/readiness.js";
import * as seed from "../../src/data/seed.js";

const EMPTY = () => ({ yachts: [], crew: [], areas: [], sops: [], tasks: [], findings: [], workOrders: [], readiness: {}, readinessTemplate: [], watchRoster: {}, walks: {} });

export function withState(st, fn, ui) {
  const prevState = store.state, prevUi = store.ui;
  store.setState(st);
  if (ui) store.setUi({ ...prevUi, ...ui });
  try { return fn(); } finally { store.setState(prevState); store.setUi(prevUi); }
}

export const matchYacht = (text, yachts) => withState({ ...EMPTY(), yachts }, () => assistant.matchYacht(text));
export const matchArea = (text, yachtId, areas) => withState({ ...EMPTY(), areas }, () => assistant.matchArea(text, yachtId));
export const resolveYachtName = (v, yachts) => withState({ ...EMPTY(), yachts }, () => assistant.resolveYachtName(v));
export const resolveAreaName = (v, yachtId, areas) => withState({ ...EMPTY(), areas }, () => assistant.resolveAreaName(v, yachtId));
export const searchAll = (q, st) => withState({ ...EMPTY(), ...st }, () => assistant.searchAll(q));
export const pendingApprovals = (tasks, ui) => withState({ ...EMPTY(), tasks }, () => work.pendingApprovals(), ui);
export const readinessRun = (st, yid) => withState(st, () => readiness.readinessRun(yid));
export const startReadiness = (st, yid, force) => withState(st, () => readiness.startReadiness(yid, force));
export const digestText = (st, ui) => withState({ ...EMPTY(), ...st }, () => readiness.digestText(), ui);
export const normalizeSopsAndTasks = (st) => withState(st, () => seed.normalizeSopsAndTasks());
export const ensureAreasState = (st) => withState(st, () => seed.ensureAreasState());
export const buildAreas = (st) => withState(st || EMPTY(), () => seed.buildAreas());