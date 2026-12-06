import { freqShort, isCabinArea, isDue, sopApplies, sopAppliesOn } from "./lib/schedule.js";
import { keyUuid, newId, taskKey } from "./lib/ids.js";

// Cloud mode: who may create routine tasks (viewers only look). Set by main.js.
let generationAllowed = () => true;
export function setGenerationAllowed(fn){ generationAllowed = fn; }
import { addDays, esc, fmtDate, mondayOf, parseYmd, ymd } from "./lib/util.js";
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

// A task from an earlier day that is still open. Its date never changes; it is
// shown in the Overdue section instead.
export function isOverdue(t, ds){
  if(!t) return false;
  return t.date < ds && (t.status==="todo" || t.status==="doing" || t.status==="flagged");
}

export function stepProgress(t){
  const s = (t && t.steps) || [];
  return { done:s.filter(x=>x.done).length, total:s.length };
}

export function toggleTaskStep(t, i){
  if(!t || !Array.isArray(t.steps) || !t.steps[i]) return false;
  t.steps[i].done = !t.steps[i].done;
  return true;
}

export function tasksForPerson(personId){
  return (state.tasks || []).filter(t => t.assignee === personId);
}

// Unassigned open work a crew member may take: today through the next week.
export function availableTasks(todayDs){
  const weekEnd = ymd(addDays(parseYmd(todayDs), 7));
  return (state.tasks || [])
    .filter(t => !t.assignee && t.status!=="done" && t.status!=="skipped" && t.date>=todayDs && t.date<=weekEnd)
    .sort((a,b)=>a.date.localeCompare(b.date) || String(a.title).localeCompare(String(b.title)));
}

// Crew take an unassigned task. The manager can still reassign it afterwards.
export function claimTask(t, personId){
  if(!t || !personId || t.assignee) return false;
  if(t.status==="done" || t.status==="skipped") return false;
  t.assignee = personId;
  return true;
}

const STATUS_ORDER = { doing:0, flagged:1, todo:2, done:3, skipped:4 };
const byStatus = (a,b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.date.localeCompare(b.date);

// The sections of the "My tasks" screen for one person.
export function mySections(personId, todayDs){
  const mine = personId ? tasksForPerson(personId) : [];
  const open = (t) => t.status!=="done" && t.status!=="skipped";
  const weekEnd = ymd(addDays(parseYmd(todayDs), 7));
  return {
    overdue: mine.filter(t=>isOverdue(t, todayDs)).sort((a,b)=>a.date.localeCompare(b.date)),
    today: mine.filter(t=>t.date===todayDs && open(t)).sort(byStatus),
    upcoming: mine.filter(t=>t.date>todayDs && t.date<=weekEnd && open(t)).sort(byStatus),
    doneToday: mine.filter(t=>t.date===todayDs && t.status==="done").sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt))),
    flagged: mine.filter(t=>t.status==="flagged" && t.date>=todayDs),
  };
}

// "Carry to today" copies an overdue task to today and closes the original as
// skipped, so there is exactly one open task and the history keeps the date.
export function carryTaskToToday(t){
  const ds = ymd(new Date());
  if(!t || t.date >= ds) return null;
  const time = t.dueAt ? String(t.dueAt).slice(11,16) : "";
  const note = (t.note ? t.note + "\n" : "") + "Carried from " + t.date;
  let copy = state.tasks.find(x => x.date===ds && x.yachtId===t.yachtId && x.title===t.title && x.source==="manual" && x.status!=="skipped");
  if(!copy){
    copy = {
      ...t, id:newId(), date:ds, dueAt: time ? ds+"T"+time : null, status:"todo",
      sopId:null, source:"manual", note,
      startedAt:null, completedAt:null, completedBy:null,
      signedOffBy:null, signedOffAt:null, approvalStatus:"none",
      steps:(t.steps||[]).map(s=>({text:s.text, done:false})),
    };
    state.tasks.push(copy);
  }
  t.status = "skipped";
  t.skipReason = "Carried to " + ds;
  return copy;
}

// After an SOP is edited: update its future tasks that nobody has touched, drop
// the ones that no longer apply, and leave history and work in progress alone.
// New occurrences are created by the generator afterwards.
export function resyncSopTasks(sop){
  if(!sop) return;
  const todayDs = ymd(new Date());
  const untouched = (t) => t.status==="todo" && !t.assignee && !t.note && !t.startedAt
    && t.approvalStatus!=="pending" && t.approvalStatus!=="approved" && t.approvalStatus!=="rejected";
  const keep = [];
  for(const t of state.tasks){
    const mine = t.sopId===sop.id && t.source==="sop" && t.date>=todayDs;
    if(!mine || !untouched(t)){ keep.push(t); continue; }

    const ar = t.areaId ? state.areas.find(a=>a.id===t.areaId) : null;
    const arOk = ar && (sop.yachtId==="all" || sop.yachtId===ar.yachtId) && isCabinArea(ar)
      && (sop.scope==="cabin" || (sop.scope==="guestCabin" && ar.group==="Guest") || (sop.scope==="crewCabin" && ar.group==="Crew"));
    let expected;
    if(sop.areaId) expected = !!ar && ar.id===sop.areaId;
    else if(sop.scope && sop.scope!=="yacht") expected = arOk;
    else expected = !t.areaId;

    if(!expected || !isDue(sop, parseYmd(t.date)) || !sopAppliesOn(sop, yachtById(ar?ar.yachtId:t.yachtId), t.date, state.trips)){
      continue;   // no longer planned: drop the untouched task
    }
    t.title = ar ? (sop.title+" — "+ar.name) : sop.title;
    t.category = sop.category;
    t.dur = sop.dur;
    t.dueAt = sop.time ? (t.date+"T"+sop.time) : null;
    t.steps = (sop.steps||[]).map(text=>({text, done:false}));
    t.requiresApproval = !!sop.requiresApproval;
    keep.push(t);
  }
  state.tasks = keep;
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

export function taskCard(t, opts){
  opts = opts || {};
  const todayDs = ymd(new Date());
  const overdue = opts.overdue || isOverdue(t, todayDs);
  const y = yachtById(t.yachtId);
  const s = t.sopId ? state.sops.find(x=>x.id===t.sopId) : null;
  const pr = stepProgress(t);
  const due = t.dueAt ? " · due "+String(t.dueAt).slice(11,16) : "";
  const prio = t.priority && t.priority!=="normal" ? " · "+t.priority : "";
  const stepTxt = pr.total ? " · "+pr.done+"/"+pr.total+" steps" : "";
  const planned = (overdue && opts.overdue) ? " · planned "+esc(fmtDate(parseYmd(t.date))) : "";
  const meta = (s?esc(freqShort(s))+" · ":"")+esc(t.category)+(t.dur?" · "+t.dur+"m":"")+" · "+esc(y?y.name:"")+due+prio+stepTxt+planned;
  let h = '<article class="task st-'+t.status+(overdue?" overdue":"")+'">';
  h += '<button class="stbtn" data-action="cycle" data-id="'+t.id+'" title="Change status" aria-label="Status: '+t.status+'">'+stIcon(t.status)+'</button>';
  h += '<div class="tinfo"><div class="tname">'+esc(t.title)+'</div><div class="tmeta">'+meta+'</div>';
  if(overdue && t.status!=="done" && t.status!=="skipped" && !opts.overdue) h += '<div class="tnote flag">Overdue — planned for '+esc(t.date)+'</div>';
  if(t.status==="flagged") h += '<div class="tnote flag">Flagged'+(t.flagReason?': '+esc(t.flagReason):'')+'</div>';
  if(t.approvalStatus==="pending") h += '<div class="tnote">Waiting for manager sign-off</div>';
  else if(t.approvalStatus==="approved") h += '<div class="tnote ok">Signed off</div>';
  else if(t.approvalStatus==="rejected") h += '<div class="tnote flag">Sign-off rejected — please redo</div>';
  if(t.note) h += '<div class="tnote">'+esc(t.note)+'</div>';
  h += '</div>';
  h += '<div class="tctl"><select data-action="assign" data-id="'+t.id+'" title="Assign to" aria-label="Assign crew">'+crewOptions(t.assignee)+'</select>';
  h += '<button class="mini" data-action="openTask" data-id="'+t.id+'" title="Open task">Open</button>';
  h += '<details class="task-more"><summary class="mini task-more-btn" title="More actions" aria-label="More actions">⋯</summary><div class="task-menu">';
  h += '<button class="mini" data-action="note" data-id="'+t.id+'" title="Add note">Note</button>';
  h += '<button class="mini" data-action="editTask" data-id="'+t.id+'" title="Edit task">Edit</button>';
  if(overdue) h += '<button class="mini" data-action="carryTask" data-id="'+t.id+'" title="Copy to today">Carry to today</button>';
  if(t.status!=="done" && t.status!=="skipped") h += '<button class="mini" data-action="skipTask" data-id="'+t.id+'" title="Skip with a reason">Skip</button>';
  h += '<button class="mini dangertext" data-action="delTask" data-id="'+t.id+'" title="Remove task">Remove</button>';
  h += '</div></details></div>';
  h += '</article>';
  return h;
}

export function progressFor(yid, dates){
  const ts = state.tasks.filter(t=>t.yachtId===yid && dates.includes(t.date) && t.status!=="skipped");
  const done = ts.filter(t=>t.status==="done").length;
  return {done,total:ts.length};
}
