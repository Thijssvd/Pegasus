import { freqShort, isCabinArea, isDue, sopApplies, sopAppliesOn } from "./lib/schedule.js";
import { keyUuid, taskKey } from "./lib/ids.js";

// Cloud mode: who may create routine tasks (viewers only look). Set by main.js.
let generationAllowed = () => true;
export function setGenerationAllowed(fn){ generationAllowed = fn; }
import { addDays, esc, mondayOf, parseYmd, ymd } from "./lib/util.js";
import { state, ui, yachtById } from "./store.js";

export function ensureDay(d){
  const ds = ymd(d);
  if(!generationAllowed(ds)) return;
  const existing = new Set(state.tasks.map(t=>t.sopId ? taskKey(t.sopId,t.yachtId,t.areaId,t.date) : ""));
  for(const sop of state.sops){
    if(!isDue(sop,d)) continue;
    const targetYachts = sop.yachtId==="all" ? state.yachts.map(y=>y.id) : [sop.yachtId];
    const make = (yid, area) => {
      const areaId = area ? area.id : null;
      const key = taskKey(sop.id, yid, areaId, ds);
      if(existing.has(key)) return;
      const legacyId = "t_"+sop.id+"_"+yid+"_"+ds+(areaId?("_"+areaId):"");
      if(state.deletedTaskIds && state.deletedTaskIds[legacyId]) return;
      const id = keyUuid(key);
      existing.add(key);
      const title = area ? (sop.title+" — "+area.name) : sop.title;
      const dueAt = sop.time ? (ds+"T"+sop.time) : null;
      state.tasks.push({id,sopId:sop.id,yachtId:yid,date:ds,areaId:areaId,title:title,category:sop.category,dur:sop.dur,assignee:null,status:"todo",note:"",completedAt:null,dueAt:dueAt,requiresApproval:!!sop.requiresApproval,approvalStatus:"none",startedAt:null,actualMins:null,source:"sop",steps:(sop.steps||[]).map(x=>({text:x,done:false}))});
    };
    if(sop.areaId){
      const ar = state.areas.find(a=>a.id===sop.areaId);
      if(ar && sopAppliesOn(sop, yachtById(ar.yachtId), ds, state.trips)) make(ar.yachtId, ar);
      continue;
    }
    if(sop.scope && sop.scope!=="yacht"){
      for(const yid of targetYachts){
        if(!sopAppliesOn(sop, yachtById(yid), ds, state.trips)) continue;
        const cabins = state.areas.filter(a=>a.yachtId===yid && isCabinArea(a) &&
          (sop.scope==="cabin" || (sop.scope==="guestCabin" && a.group==="Guest") || (sop.scope==="crewCabin" && a.group==="Crew")));
        for(const ar of cabins) make(yid, ar);
      }
      continue;
    }
    for(const yid of targetYachts){ if(sopAppliesOn(sop, yachtById(yid), ds, state.trips)) make(yid, null); }
  }
}

export function ensureWeek(d){const mon=mondayOf(d);for(let i=0;i<7;i++)ensureDay(addDays(mon,i));}

export function reconcileYacht(yid){
  const y = yachtById(yid); if(!y) return;
  state.tasks = state.tasks.filter(t=>{
    if(t.yachtId!==yid || t.status!=="todo" || t.assignee || !t.sopId) return true;
    const s = state.sops.find(x=>x.id===t.sopId);
    if(!s) return true;
    return sopApplies(s,y);
  });
  ensureWeek(parseYmd(ui.date));
}

export function tasksOn(ds,yid){
  return state.tasks.filter(t=>t.date===ds && t.status!=="skipped" && (yid?t.yachtId===yid:true));
}

export function matchesFilters(t){
  if(ui.yacht!=="all" && t.yachtId!==ui.yacht) return false;
  if(ui.crew==="none"){ if(t.assignee) return false; }
  else if(ui.crew!=="all"){ if(t.assignee!==ui.crew) return false; }
  if(ui.freq && ui.freq!=="all"){
    const s = t.sopId ? state.sops.find(x=>x.id===t.sopId) : null;
    const f = s ? s.freq : "manual";
    if(f!==ui.freq) return false;
  }
  return true;
}

export function crewOptions(sel){
  let o = '<option value=""'+(sel?"":" selected")+'>— assign —</option>';
  if(sel && !state.crew.some(c=>c.id===sel)){ const p = state.people && state.people[sel]; o += '<option value="'+esc(sel)+'" selected>'+esc(p?p.name:"Former crew")+'</option>'; }
  for(const c of state.crew){ o += '<option value="'+c.id+'"'+(sel===c.id?" selected":"")+'>'+esc(c.name)+'</option>'; }
  return o;
}

export function stIcon(s){return s==="done"?"✓":s==="doing"?"◐":s==="flagged"?"!":"○";}

export function taskCard(t){
  const y = yachtById(t.yachtId);
  const s = t.sopId ? state.sops.find(x=>x.id===t.sopId) : null;
  const meta = (s?esc(freqShort(s))+" · ":"")+esc(t.category)+(t.dur?" · "+t.dur+"m":"")+" · "+esc(y?y.name:"");
  let h = '<article class="task st-'+t.status+'">';
  h += '<button class="stbtn" data-action="cycle" data-id="'+t.id+'" title="Change status" aria-label="Status: '+t.status+'">'+stIcon(t.status)+'</button>';
  h += '<div class="tinfo"><div class="tname">'+esc(t.title)+'</div><div class="tmeta">'+meta+'</div>';
  if(t.status==="flagged") h += '<div class="tnote flag">Flagged'+(t.flagReason?': '+esc(t.flagReason):'')+'</div>';
  if(t.approvalStatus==="pending") h += '<div class="tnote">Waiting for manager sign-off</div>';
  else if(t.approvalStatus==="approved") h += '<div class="tnote ok">Signed off</div>';
  else if(t.approvalStatus==="rejected") h += '<div class="tnote flag">Sign-off rejected — please redo</div>';
  if(t.note) h += '<div class="tnote">'+esc(t.note)+'</div>';
  h += '</div>';
  h += '<div class="tctl"><select data-action="assign" data-id="'+t.id+'" title="Assign to" aria-label="Assign crew">'+crewOptions(t.assignee)+'</select>';
  h += '<button class="mini" data-action="note" data-id="'+t.id+'" title="Add note" aria-label="Add note">Note</button>';
  h += '<button class="mini" data-action="editTask" data-id="'+t.id+'" title="Edit task" aria-label="Edit task">Edit</button>';
  h += '<button class="mini" data-action="delTask" data-id="'+t.id+'" title="Remove task" style="color:#b5483d" aria-label="Remove task">Remove</button></div>';
  h += '</article>';
  return h;
}

export function progressFor(yid, dates){
  const ts = state.tasks.filter(t=>t.yachtId===yid && dates.includes(t.date) && t.status!=="skipped");
  const done = ts.filter(t=>t.status==="done").length;
  return {done,total:ts.length};
}
