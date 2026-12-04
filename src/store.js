import { KEY } from "./constants.js";
import { ensureAreasState, normalizeSopsAndTasks } from "./data/seed.js";
import { ymd } from "./lib/util.js";
import { applyingRemote, schedulePush, sessionUser } from "./sync.js";

export let state = null;

export let ui = { tab:"today", yacht:"all", crew:"all", freq:"all", date:ymd(new Date()) };

export const Store = {
  key: KEY,
  _subs: [],
  load(){ try{ const r = localStorage.getItem(this.key); return r ? JSON.parse(r) : null; } catch(e){ return null; } },
  save(s){ try{ localStorage.setItem(this.key, JSON.stringify(s)); } catch(e){} for(const fn of this._subs){ try{ fn(s); }catch(e){} } },
  subscribe(fn){ this._subs.push(fn); return ()=>{ this._subs = this._subs.filter(f=>f!==fn); }; }
};

export function save(){ Store.save(state); if(sessionUser() && !applyingRemote) schedulePush(); }

export function load(){ return Store.load(); }

export function normalizeLoadedState(){
  if(!state.meta) state.meta = {lastExport:null};
  if(!state.watchRoster) state.watchRoster = {};
  if(!state.walks) state.walks = {};
  if(!state.findings) state.findings = [];
  if(!Array.isArray(state.watchDuties)) state.watchDuties = [];
  if(!state.watchDutyDone) state.watchDutyDone = {};
  if(!state.deletedTaskIds) state.deletedTaskIds = {};
  for(const y of (state.yachts||[])){ if(y.id==="alexa" && y.name==="Alexa of London") y.name = "Alexa"; }
  ensureAreasState();
  normalizeSopsAndTasks();
  if(state.assistant && Array.isArray(state.assistant.messages) && state.assistant.messages.length>100) state.assistant.messages = state.assistant.messages.slice(-100);
}

export function yachtById(id){return state.yachts.find(y=>y.id===id);}

export function crewById(id){return state.crew.find(c=>c.id===id);}

export function yachtName(id){ const y = yachtById(id); return y ? y.name : "—"; }

export function findTask(id){return state.tasks.find(t=>t.id===id);}

// Shared state is reassigned on reset/import/sync. ES module imports are live
// bindings, so other modules always see the current value after these setters run.
export function setState(next){ state = next; }
export function setUi(next){ ui = next; }
