import { CATS, DAYS } from "../constants.js";
import { freqLabel } from "../lib/schedule.js";
import { newId } from "../lib/ids.js";
import { WHEN_MAP, whenFromApplies } from "../lib/mappers.js";
import { addDays, esc, mondayOf, parseYmd, ymd } from "../lib/util.js";
import { render } from "../render.js";
import { state, ui, yachtById } from "../store.js";
import { closeModal } from "../ui/modals.js";
import { ensureWeek, resyncSopTasks } from "../tasks.js";
import { friendlyError, generateTasksNow, isCloud, reload, toast } from "../cloud.js";
import { areaOptions } from "./areas.js";

export function viewSops(){
  const yachts = state.yachts;
  let h = '<div class="toolbar"><h2>SOP Library</h2>';
  h += '<div class="toolbar-row"><select class="dateinput" id="sopYacht"><option value="all">All yachts &amp; shared</option>';
  for(const y of yachts) h += '<option value="'+y.id+'"'+(ui.sopYacht===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  h += '</select><button class="btn brass" data-action="newSop">+ New SOP</button></div>';

  let sops = state.sops.slice();
  if(ui.sopYacht && ui.sopYacht!=="all") sops = sops.filter(s=>s.yachtId===ui.sopYacht || s.yachtId==="all");
  sops.sort((a,b)=>a.category.localeCompare(b.category) || a.title.localeCompare(b.title));

  h += '<div class="sopgrid">';
  for(const s of sops){
    const y = s.yachtId==="all" ? null : yachtById(s.yachtId);
    h += '<div class="sop">';
    h += '<div class="sop-top"><h3>'+esc(s.title)+'</h3><span class="tag freq">'+esc(freqLabel(s))+'</span></div>';
    h += '<div><span class="tag">'+esc(s.category)+'</span> ';
    h += '<span class="tag '+(y?'y':'')+'">'+esc(y?y.name:"All yachts")+'</span>';
    if(s.areaId){ const ar = state.areas.find(x=>x.id===s.areaId); if(ar) h += ' <span class="tag">'+esc(ar.name)+'</span>'; }
    if(!s.areaId && s.scope && s.scope!=="yacht"){ const lbl = s.scope==="guestCabin"?"Per guest cabin":s.scope==="crewCabin"?"Per crew cabin":"Per cabin"; h += ' <span class="tag">'+lbl+'</span>'; }
    if(s.when && s.when!=="always"){ const wl = WHEN_LABELS[s.when] || "Selected statuses"; h += ' <span class="tag">'+esc(wl)+'</span>'; }
    if(s.dur) h += ' <span class="tag">'+s.dur+' min</span>';
    h += '</div>';
    if(s.steps && s.steps.length){
      h += '<ol class="steps">'+s.steps.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ol>';
    }
    if(s.materials){ h += '<div><div class="lbl">Materials</div><div class="mats">'+esc(s.materials)+'</div></div>'; }
    if(s.safety){ h += '<div><div class="lbl">Safety</div><div class="mats">'+esc(s.safety)+'</div></div>'; }
    h += '<div class="sm">';
    h += '<button class="mini" data-action="editSop" data-id="'+s.id+'">Edit</button>';
    if(s.freq==="once") h += '<button class="mini" data-action="scheduleSop" data-id="'+s.id+'">Add to today</button>';
    h += '<button class="mini" data-action="delSop" data-id="'+s.id+'" style="color:#b5483d">Delete</button>';
    h += '</div></div>';
  }
  h += '</div>';
  if(!sops.length) h = h.replace('<div class="sopgrid"></div>','<div class="empty">No SOPs yet. Create one.</div>');
  return h;
}

const WHEN_LABELS = { in:"In-season", guests:"Guests aboard", noguests:"Guests off", off:"Off-season", yard:"Yard / refit", custom:"Selected statuses" };
const WHEN_OPTIONS = [["always","Always"],["in","In-season (guests on or off)"],["guests","In-season · guests aboard"],["noguests","In-season · guests off"],["off","Off-season"],["yard","Yard / refit"]];

export function openSopModal(id, opts){
  opts = opts || {};
  const s = id ? state.sops.find(x=>x.id===id) : null;
  const isNew = !s;
  let presetArea = opts.areaId || (s ? (s.areaId||"") : "");
  let presetYacht = s ? s.yachtId : (opts.yachtId || "");
  if(presetArea){ const pa = state.areas.find(a=>a.id===presetArea); if(pa) presetYacht = pa.yachtId; }
  const anchor = s ? (s.anchor||1) : 1;
  const scopeVal = s ? (s.scope||"yacht") : "yacht";
  const whenVal = s ? (Array.isArray(s.appliesIn) ? whenFromApplies(s.appliesIn) : (s.when||"always")) : "always";
  let body = '<div class="sheet-hd"><h3>'+(isNew?"New SOP":"Edit SOP")+'</h3><button data-action="closeModal">×</button></div>';
  body += '<div class="sheet-bd">';
  body += '<div class="field"><label>Title</label><input id="f_title" value="'+esc(s?s.title:"")+'" placeholder="e.g. Guest Cabin Deep Clean"></div>';
  body += '<div class="fieldrow">';
  body += '<div class="field"><label>Yacht</label><select id="f_yacht"><option value="all"'+((!presetYacht||presetYacht==="all")?" selected":"")+'>All yachts (shared)</option>';
  for(const y of state.yachts) body += '<option value="'+y.id+'"'+(presetYacht===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  body += '</select></div>';
  body += '<div class="field"><label>Category</label><select id="f_cat">';
  for(const c of CATS) body += '<option'+(s&&s.category===c?" selected":"")+'>'+esc(c)+'</option>';
  body += '</select></div></div>';
  body += '<div class="field"><label>Area / room</label><select id="f_area">'+areaOptions((presetYacht&&presetYacht!=="all")?presetYacht:"all", presetArea)+'</select></div>';
  body += '<div class="field"><label>Schedule as</label><select id="f_scope">';
  for(const sc of [["yacht","Whole yacht (one task)"],["guestCabin","Per guest cabin"],["crewCabin","Per crew cabin"],["cabin","Per cabin (guest + crew)"]]) body += '<option value="'+sc[0]+'"'+(scopeVal===sc[0]?" selected":"")+'>'+sc[1]+'</option>';
  body += '</select><div class="hint">“Per cabin” makes a separate, individually assignable task for each cabin.</div></div>';
  body += '<div class="field"><label>Applies during</label><select id="f_when">';
  for(const w of WHEN_OPTIONS) body += '<option value="'+w[0]+'"'+(whenVal===w[0]?" selected":"")+'>'+w[1]+'</option>';
  if(whenVal==="custom") body += '<option value="custom" selected>Keep current selection</option>';
  body += '</select></div>';
  body += '<div class="fieldrow">';
  body += '<div class="field"><label>Frequency</label><select id="f_freq">';
  const freqs=[["daily","Daily"],["weekly","Weekly"],["biweekly","Every 2 weeks"],["monthly","Monthly"],["days","Selected weekdays (e.g. Mon–Fri)"],["once","One-off"]];
  for(const [v,l] of freqs) body += '<option value="'+v+'"'+(s&&s.freq===v?" selected":"")+'>'+l+'</option>';
  body += '</select></div>';
  body += '<div class="field"><label>Duration (min)</label><input id="f_dur" type="number" min="0" value="'+(s&&s.dur?s.dur:60)+'"></div>';
  body += '</div>';
  body += '<div class="fieldrow" id="anchorRow">';
  body += '<div class="field" id="wdWrap"><label>Weekday</label><select id="f_wd">';
  for(let i=0;i<7;i++) body += '<option value="'+(i+1)+'"'+(anchor===i+1?" selected":"")+'>'+DAYS[i]+'</option>';
  body += '</select></div>';
  body += '<div class="field" id="domWrap"><label>Day of month</label><input id="f_dom" type="number" min="1" max="28" value="'+anchor+'"></div>';
  body += '</div>';
  const sdays = (s && Array.isArray(s.days)) ? s.days : [];
  body += '<div class="field" id="daysWrap"><label>Days of week</label><div style="display:flex;gap:12px;flex-wrap:wrap">';
  for(let i=1;i<=7;i++) body += '<label style="display:flex;align-items:center;gap:4px;font-size:13px;text-transform:none;letter-spacing:0;font-weight:500;color:var(--ink2)"><input type="checkbox" class="f_day" value="'+i+'"'+(sdays.indexOf(i)>=0?" checked":"")+'>'+DAYS[i-1]+'</label>';
  body += '</div></div>';
  body += '<div class="field"><label>Time of day (optional)</label><input id="f_time" type="time" value="'+esc(s&&s.time?s.time:"")+'"></div>';
  body += '<div class="field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-weight:500;color:var(--ink2)"><input type="checkbox" id="f_appr"'+(s&&s.requiresApproval?" checked":"")+'> Requires manager approval when completed</label></div>';
  body += '<div class="field"><label>Steps (one per line)</label><textarea id="f_steps" placeholder="Strip beds&#10;Vacuum&#10;Report damage">'+esc(s&&s.steps?s.steps.join("\n"):"")+'</textarea></div>';
  body += '<div class="field"><label>Materials / equipment</label><input id="f_mats" value="'+esc(s?s.materials:"")+'"></div>';
  body += '<div class="field"><label>Safety notes</label><input id="f_safety" value="'+esc(s?s.safety:"")+'"></div>';
  body += '</div>';
  body += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveSop" data-id="'+(s?s.id:"")+'">Save SOP</button></div>';
  document.getElementById("sheet").innerHTML = body;
  document.getElementById("modal").classList.remove("hidden");
  updateAnchor();
  if(isNew) setTimeout(()=>{const t=document.getElementById("f_title"); if(t)t.focus();},50);
}

export function updateAnchor(){
  const f = document.getElementById("f_freq");
  if(!f) return;
  const v = f.value;
  document.getElementById("wdWrap").style.display = (v==="weekly"||v==="biweekly")?"":"none";
  document.getElementById("domWrap").style.display = (v==="monthly")?"":"none";
  const dw = document.getElementById("daysWrap"); if(dw) dw.style.display = (v==="days")?"":"none";
  document.getElementById("anchorRow").style.display = (v==="weekly"||v==="biweekly"||v==="monthly")?"":"none";
}

export function saveSop(id){
  const title = document.getElementById("f_title").value.trim();
  if(!title){ alert("Please enter a title."); return; }
  const freq = document.getElementById("f_freq").value;
  let anchor = null;
  if(freq==="weekly"||freq==="biweekly") anchor = parseInt(document.getElementById("f_wd").value,10)||1;
  else if(freq==="monthly") anchor = Math.min(28,Math.max(1,parseInt(document.getElementById("f_dom").value,10)||1));
  let days = [];
  if(freq==="days"){
    document.querySelectorAll(".f_day:checked").forEach(cb=>days.push(parseInt(cb.value,10)));
    if(!days.length) days = [1,2,3,4,5];
    days.sort(function(a,b){return a-b;});
  }
  let areaId = (document.getElementById("f_area")||{}).value || null;
  let yachtId = document.getElementById("f_yacht").value;
  if(areaId){
    const ar = state.areas.find(x=>x.id===areaId);
    if(ar) yachtId = ar.yachtId;
  } else if(yachtId==="all"){ areaId = null; }
  const scopeSel = (document.getElementById("f_scope")||{}).value || "yacht";
  const obj = {
    title,
    yachtId: yachtId,
    areaId: areaId,
    scope: areaId ? "yacht" : scopeSel,
    when: (document.getElementById("f_when")||{}).value || "always",
    appliesIn: null,
    category: document.getElementById("f_cat").value,
    freq, anchor,
    days: days,
    time: (document.getElementById("f_time")||{}).value || "",
    requiresApproval: !!(document.getElementById("f_appr") && document.getElementById("f_appr").checked),
    dur: parseInt(document.getElementById("f_dur").value,10)||0,
    steps: document.getElementById("f_steps").value.split("\n").map(x=>x.trim()).filter(Boolean),
    materials: document.getElementById("f_mats").value.trim(),
    safety: document.getElementById("f_safety").value.trim()
  };
  const prev = id ? state.sops.find(x=>x.id===id) : null;
  obj.appliesIn = obj.when==="custom" && prev ? prev.appliesIn : (WHEN_MAP[obj.when] || WHEN_MAP.always);
  if(obj.when==="custom") obj.when = whenFromApplies(obj.appliesIn);
  // Every-2-weeks routines start this week unless they already had a start week on the same weekday.
  if(freq==="biweekly") obj.startsOn = (prev && prev.startsOn && prev.anchor===anchor) ? prev.startsOn : ymd(addDays(mondayOf(new Date()), (anchor||1)-1));
  else obj.startsOn = freq==="once" ? (prev && prev.startsOn) || null : null;
  if(prev){
    Object.assign(prev,obj);
    // Update only future tasks nobody has touched; history and work in progress stay.
    resyncSopTasks(prev);
  } else {
    obj.id = newId();
    state.sops.push(obj);
  }
  closeModal();
  if(!isCloud()) ensureWeek(parseYmd(ui.date));
  render();
  // Create any new occurrences straight away; the nightly job does this too.
  if(isCloud()){
    generateTasksNow(14).then(()=>reload()).catch(e=>toast(friendlyError(e), "error"));
  }
}
