import { DAYS } from "../constants.js";
import { addDays, esc, fmtDate, isoWeekday, mondayOf, parseYmd, uid, ymd } from "../lib/util.js";
import { render } from "../render.js";
import { crewById, state, ui, yachtById } from "../store.js";
import { closeModal } from "../ui/modals.js";

export const ROUNDS = [["AM","Morning round"],["PM","Afternoon round"]];

export function roundKey(date,round,yachtId){ return date+"|"+round+"|"+yachtId; }

export function getWatch(date,round){
  const v = state.watchRoster[date];
  if(!v) return "";
  if(typeof v === "string") return v;
  if(round) return v[round] || "";
  return v.AM || v.PM || "";
}

export function setWatch(date,round,val){
  let v = state.watchRoster[date];
  if(typeof v === "string" || !v){ v = {AM:"",PM:""}; if(typeof state.watchRoster[date]==="string") v.AM = v.PM = state.watchRoster[date]; }
  v[round] = val;
  state.watchRoster[date] = v;
}

export function watchName(id){ const c = crewById(id); return c ? c.name : "Unassigned"; }

export function openFindings(){ return state.findings.filter(f=>!f.resolved); }

export function roundCount(date,round){ let n=0; for(const y of state.yachts){ if(state.walks[roundKey(date,round,y.id)]) n++; } return n; }

export function weekDatesOf(d){ const mon=mondayOf(d); const arr=[]; for(let i=0;i<7;i++) arr.push(ymd(addDays(mon,i))); return arr; }

export function watchOptions(sel){
  let o = '<option value=""'+(sel?"":" selected")+'>— unassigned —</option>';
  for(const c of state.crew) o += '<option value="'+c.id+'"'+(sel===c.id?" selected":"")+'>'+esc(c.name)+'</option>';
  return o;
}

export function severityBadge(s){ return '<span class="badge '+(s==="High"?"hi":s==="Medium"?"med":"low")+'">'+esc(s||"Low")+'</span>'; }

export function viewWatch(){
  const d = parseYmd(ui.date);
  const date = ymd(d);
  const todayStr = ymd(new Date());
  let h = '<div class="toolbar"><h2>Interior Watch</h2>';
  h += '<div class="toolbar-row"><input class="dateinput" type="date" id="watchDate" value="'+date+'"><button class="btn lite" data-action="watchToday">Today</button></div>';
  h += '</div>';

  h += '<div class="card" style="margin-bottom:18px;padding:14px 16px">';
  h += '<div class="sectitle" style="margin:0 0 8px">On watch — '+esc(fmtDate(d))+'</div>';
  h += '<div class="watchsel" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">';
  for(const pair of ROUNDS){
    const round = pair[0], label = pair[1];
    h += '<div style="display:flex;align-items:center;gap:6px"><span class="roundhint" style="margin:0">'+esc(label)+'</span>';
    h += '<select data-action="setWatch" data-date="'+date+'" data-round="'+round+'">'+watchOptions(getWatch(date,round))+'</select></div>';
  }
  h += '</div>';
  h += '<div class="roundhint" style="margin-top:8px">Morning and afternoon rounds can be assigned to different people. Each person covers all 3 yachts for their round.</div>';
  h += '</div>';

  h += '<div class="sectitle">This week\'s roster</div><div class="list" style="margin-bottom:20px">';
  for(const wd of weekDatesOf(d)){
    const dd = parseYmd(wd);
    h += '<div class="lrow"><div class="grow"><div class="nm">'+DAYS[isoWeekday(dd)-1]+' '+dd.getDate()+' '+dd.toLocaleString("en-GB",{month:"short"})+(wd===todayStr?' <span class="badge ok">today</span>':'')+'</div></div>';
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
    for(const pair of ROUNDS){
      h += '<select data-action="setWatch" data-date="'+wd+'" data-round="'+pair[0]+'" title="'+esc(pair[1])+'" style="border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:12px;background:#fff">'+watchOptions(getWatch(wd,pair[0]))+'</select>';
    }
    h += '</div></div>';
  }
  h += '</div>';

  for(const pair of ROUNDS){
    const round = pair[0], label = pair[1];
    const hint = round==="AM" ? "Start of shift — turn on lights where needed." : "End of day — turn off lights and secure the interior.";
    const cnt = roundCount(date,round);
    h += '<div class="card" style="margin-bottom:16px">';
    h += '<div class="roundhead"><div><div class="rt">'+label+'</div><div class="rh">'+hint+'</div></div>';
    h += '<span class="rp badge '+(cnt===state.yachts.length?'ok':'no')+'">'+cnt+'/'+state.yachts.length+' walked</span></div>';
    for(const y of state.yachts){
      const w = state.walks[roundKey(date,round,y.id)];
      const openForY = openFindings().filter(f=>f.yachtId===y.id).length;
      h += '<div class="lrow">';
      h += '<span class="swatch" style="background:'+y.color+'"></span>';
      h += '<div class="grow"><div class="nm">'+esc(y.name)+(openForY?' <span class="badge hi">'+openForY+' open</span>':'')+'</div>';
      h += '<div class="rl">'+(w?('Walked '+new Date(w.at).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})+' · '+esc(watchName(w.crewId))):'Not walked yet')+'</div></div>';
      h += '<button class="mini" data-action="markWalk" data-round="'+round+'" data-yacht="'+y.id+'"'+(w?' style="color:var(--green)"':'')+'>'+(w?'Undo':'Mark walked')+'</button>';
      h += '<button class="mini" data-action="newFinding" data-yacht="'+y.id+'" data-round="'+round+'">Log finding</button>';
      h += '</div>';
    }
    h += '</div>';
  }

  const duties = state.watchDuties || [];
  const dutyDone = state.watchDutyDone || {};
  h += '<div class="card" style="margin-bottom:16px">';
  h += '<div class="roundhead"><div><div class="rt">Additional watch duties</div><div class="rh">Extra tasks for the person on watch. Tick AM and/or PM per day.</div></div>';
  h += '<button class="mini" data-action="addDuty">+ Add duty</button></div>';
  if(!duties.length){
    h += '<div class="empty" style="padding:10px 0">No extra duties yet. Add things like "check the linen store" or "water the plants".</div>';
  } else {
    for(const du of duties){
      h += '<div class="lrow">';
      h += '<div class="grow"><div class="nm">'+esc(du.label)+'</div></div>';
      for(const pair of ROUNDS){
        const k = date+"|"+pair[0]+"|"+du.id;
        const on = !!dutyDone[k];
        h += '<button class="mini" data-action="toggleDuty" data-duty="'+du.id+'" data-round="'+pair[0]+'" data-date="'+date+'"'+(on?' style="color:var(--green)"':'')+'>'+pair[0]+(on?" ✓":"")+'</button>';
      }
      h += '<button class="mini" data-action="delDuty" data-duty="'+du.id+'" style="color:#b5483d">Remove</button>';
      h += '</div>';
    }
  }
  h += '</div>';

  const showResolved = ui.showResolvedFindings;
  let fs = state.findings.slice().sort((a,b)=> (a.resolved?1:0)-(b.resolved?1:0) || (b.at||0)-(a.at||0));
  if(!showResolved) fs = fs.filter(f=>!f.resolved);
  h += '<div class="toolbar" style="margin-bottom:10px"><div class="sectitle" style="margin:0">Findings'+(openFindings().length?' · '+openFindings().length+' open':'')+'</div>';
  h += '<div class="toolbar-row"><button class="btn lite sm" data-action="toggleResolved">'+(showResolved?'Hide resolved':'Show resolved')+'</button><button class="btn brass sm" data-action="newFinding">+ Log finding</button></div>';
  if(!fs.length){ h += '<div class="empty">No findings logged.</div>'; }
  else {
    h += '<div class="list">';
    for(const f of fs){
      const y = yachtById(f.yachtId);
      h += '<div class="lrow findrow'+(f.resolved?' done':'')+'">';
      h += severityBadge(f.severity);
      h += '<div class="grow"><div class="findnote">'+esc(f.type)+' — '+esc(f.note||"")+'</div>';
      h += '<div class="findmeta">'+esc(y?y.name:"")+(f.area?' · '+esc(f.area):'')+' · '+(f.date||'')+(f.by?' · '+esc(watchName(f.by)):'')+'</div></div>';
      if(f.resolved){ h += '<button class="mini" data-action="reopenFinding" data-id="'+f.id+'">Reopen</button>'; }
      else { h += '<button class="mini" data-action="findingToWork" data-id="'+f.id+'">→ Work</button><button class="mini" data-action="resolveFinding" data-id="'+f.id+'">Resolve</button>'; }
      h += '<button class="mini" data-action="delFinding" data-id="'+f.id+'" style="color:var(--red)">Delete</button>';
      h += '</div>';
    }
    h += '</div>';
  }
  return h;
}

export function openFindingModal(yachtId, round){
  const date = ui.date;
  let b = '<div class="sheet-hd"><h3>Log finding</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Yacht</label><select id="g_yacht">';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(yachtId===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div>';
  b += '<div class="field"><label>Type</label><select id="g_type">';
  for(const t of ["Leak","Plumbing","Lighting","Security","Damage / wear","Water / humidity","Other"]) b += '<option>'+esc(t)+'</option>';
  b += '</select></div></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Severity</label><select id="g_sev"><option>Low</option><option>Medium</option><option>High</option></select></div>';
  b += '<div class="field"><label>Area / location</label><input id="g_area" placeholder="e.g. starboard guest head"></div>';
  b += '</div>';
  b += '<div class="field"><label>What did you find?</label><textarea id="g_note" placeholder="Water pooling under the vanity, dripping from the supply line..."></textarea></div>';
  b += '</div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveFinding" data-date="'+date+'" data-round="'+(round||"")+'">Save finding</button></div>';
  document.getElementById("sheet").innerHTML = b;
  document.getElementById("modal").classList.remove("hidden");
  setTimeout(()=>{const t=document.getElementById("g_note"); if(t)t.focus();},50);
}

export function saveFinding(date,round){
  const note = document.getElementById("g_note").value.trim();
  if(!note){ alert("Please describe what you found."); return; }
  state.findings.push({
    id: uid("f"), date: date, round: round||null,
    yachtId: document.getElementById("g_yacht").value,
    type: document.getElementById("g_type").value,
    severity: document.getElementById("g_sev").value,
    area: document.getElementById("g_area").value.trim(),
    note: note, by: getWatch(date,round)||null, at: Date.now(), resolved:false, resolvedAt:null
  });
  closeModal(); render();
}

export function toggleWalk(round,yachtId){
  const date = ui.date;
  const key = roundKey(date,round,yachtId);
  if(state.walks[key]) delete state.walks[key];
  else state.walks[key] = { crewId: getWatch(date,round)||null, at: Date.now() };
  render();
}
