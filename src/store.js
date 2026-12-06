import { KEY } from "./constants.js";
import { ensureAreasState, normalizeSopsAndTasks } from "./data/seed.js";
import { ymd } from "./lib/util.js";
import { isCloud, persist } from "./cloud.js";

export let state = null;

export let ui = { tab:"today", yacht:"all", crew:"all", freq:"all", date:ymd(new Date()) };

export const Store = {
  key: KEY,
  _subs: [],
  load(){ try{ const r = localStorage.getItem(this.key); return r ? JSON.parse(r) : null; } catch(e){ return null; } },
  save(s){ try{ localStorage.setItem(this.key, JSON.stringify(s)); } catch(e){} for(const fn of this._subs){ try{ fn(s); }catch(e){} } },
  subscribe(fn){ this._subs.push(fn); return ()=>{ this._subs = this._subs.filter(f=>f!==fn); }; }
};

// Cloud mode: send changes to the database. Local development mode: keep on this device.
export function save(){ if(!state) return; if(isCloud()) persist(); else Store.save(state); }

export function load(){ return Store.load(); }

export function normalizeLoadedState(){
  if(!state.meta) state.meta = {lastExport:null};
  if(!state.watchRoster) state.watchRoster = {};
  if(!state.walks) state.walks = {};
  if(!state.findings) state.findings = [];
  if(!Array.isArray(state.watchDuties)) state.watchDuties = [];
  if(!state.watchDutyDone) state.watchDutyDone = {};
  if(!state.deletedTaskIds) state.deletedTaskIds = {};
  if(!Array.isArray(state.trips)) state.trips = [];
  if(!Array.isArray(state.leave)) state.leave = [];
  if(!Array.isArray(state.comments)) state.comments = [];
  // Older local data only stored the display status. Split it into the stored
  // fields once, so trips can change the status back and forth correctly.
  for(const y of (state.yachts||[])){
    if(!y.baseStatus){
      y.baseStatus = y.status==="off"?"off_season":y.status==="yard"?"yard":y.status==="crossing"?"crossing":"in_season";
      y.guestsAboard = y.status==="in-guests";
    }
    if(y.nextTrip===undefined) y.nextTrip = null;
  }
  for(const y of (state.yachts||[])){ if(y.id==="alexa" && y.name==="Alexa of London") y.name = "Alexa"; }
  ensureAreasState();
  normalizeSopsAndTasks();
  if(state.assistant && Array.isArray(state.assistant.messages) && state.assistant.messages.length>100) state.assistant.messages = state.assistant.messages.slice(-100);
}

export function yachtById(id){return state.yachts.find(y=>y.id===id);}

export function crewById(id){return state.crew.find(c=>c.id===id) || (state.people && state.people[id]) || null;}

export function personName(id, fallback){ const c = id ? crewById(id) : null; return c ? c.name : (fallback===undefined ? "" : fallback); }

export function yachtName(id){ const y = yachtById(id); return y ? y.name : "—"; }

export function findTask(id){return state.tasks.find(t=>t.id===id);}

// Shared state is reassigned on reset/import/sync. ES module imports are live
// bindings, so other modules always see the current value after these setters run.
export function setState(next){ state = next; }
export function setUi(next){ ui = next; }
