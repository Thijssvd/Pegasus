import { addChatFiles, aiSetKey, aiSettings, applyAssistantActions, renderChat, renderChatAttachments, sendChat, startVoice, toggleChat } from "./assistant.js";
import { ensureAreasState, normalizeSopsAndTasks, seed } from "./data/seed.js";
import { addDays, fmtDate, mondayOf, parseYmd, rangeLabel, uid, ymd } from "./lib/util.js";
import { ImageDB, addAreaPhoto } from "./photos.js";
import { digestText, startReadiness } from "./readiness.js";
import { render } from "./render.js";
import { findTask, save, setState, setUi, state, ui, yachtById } from "./store.js";
import { doAuthOffline, doAuthSignIn, doAuthSignOut, doAuthSignUp, showAuthGate } from "./sync.js";
import { ensureWeek, reconcileYacht } from "./tasks.js";
import { addManualTask, closeModal, doAddTask, doEditTask, openConfirmModal, openCrewModal, openInputModal, openTaskModal, saveCrew } from "./ui/modals.js";
import { openSearch, renderSearchResults } from "./ui/search.js";
import { areaOptions, openAreaModal, saveArea } from "./views/areas.js";
import { installPrompt } from "./views/settings.js";
import { openSopModal, saveSop, updateAnchor } from "./views/sops.js";
import { openFindingModal, saveFinding, setWatch, toggleWalk } from "./views/watch.js";
import { addWorkPhoto, openWorkModal, saveWork, workAreaOptions } from "./views/work.js";

export function exportData(){
  state.meta = state.meta || {};
  state.meta.lastExport = Date.now();
  save();
  const data = JSON.stringify(state,null,2);
  const blob = new Blob([data],{type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "pegasus-interior-ops-"+ymd(new Date())+".json";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  render();
}

export function importData(){
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".json,application/json";
  inp.onchange = ()=>{
    const f = inp.files[0]; if(!f) return;
    const r = new FileReader();
    r.onload = ()=>{
      try{
        const obj = JSON.parse(r.result);
        if(!obj.sops || !obj.yachts || !obj.crew) throw new Error("bad file");
        setState(obj); if(!Array.isArray(state.tasks)) state.tasks=[];
        if(!state.meta) state.meta = {lastExport:null};
        if(!state.watchRoster) state.watchRoster = {};
        if(!state.walks) state.walks = {};
        if(!state.findings) state.findings = [];
        ensureAreasState();
        normalizeSopsAndTasks();
        render(); alert("Imported successfully.");
      }catch(err){ alert("Could not import this file."); }
    };
    r.readAsText(f);
  };
  inp.click();
}

export function initEvents(){
  document.addEventListener("click",e=>{
    const el = e.target.closest("[data-action]");
    if(!el) return;
    const a = el.dataset.action;
    if(a==="tab"){ ui.tab = el.dataset.tab; document.body.classList.remove("navopen"); try{history.replaceState(null,"","#"+ui.tab);}catch(_){} render(); }
    else if(a==="setYacht"){ ui.yacht = el.dataset.yacht; ui.areaId = null; render(); }
    else if(a==="toggleNav"){ document.body.classList.toggle("navopen"); }
    else if(a==="cycle"){
      const t = findTask(el.dataset.id); if(!t) return;
      if(t.status==="todo"){ t.status = "doing"; t.startedAt = Date.now(); }
      else if(t.status==="doing"){
        t.status = "done"; t.completedAt = new Date().toISOString();
        if(t.startedAt) t.actualMins = Math.max(1, Math.round((Date.now() - t.startedAt)/60000));
        if(t.requiresApproval) t.approvalStatus = "pending";
      } else {
        t.status = "todo"; t.completedAt = null; t.startedAt = null; t.actualMins = null;
        if(t.approvalStatus==="pending") t.approvalStatus = "none";
      }
      render();
    }
    else if(a==="note"){ const t = findTask(el.dataset.id); if(t) openInputModal({title:"Task note", label:t.title, value:t.note||"", multiline:true, placeholder:"Add a note...", action:"doNote", data:{id:t.id}}); }
    else if(a==="doNote"){ const t = findTask(el.dataset.id); if(t){ t.note = document.getElementById("im_value").value.trim(); } closeModal(); render(); }
    else if(a==="editTask"){ openTaskModal(el.dataset.id); }
    else if(a==="doEditTask"){ doEditTask(el.dataset.id); }
    else if(a==="delTask"){ const t = findTask(el.dataset.id); if(t) openConfirmModal({title:"Remove task", message:'Remove "'+t.title+'"? This cannot be undone.', action:"doDelTask", data:{id:t.id}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doDelTask"){
      const t = findTask(el.dataset.id);
      if(t){
        if(t.sopId && t.id.indexOf("t_"+t.sopId+"_")===0){ state.deletedTaskIds = state.deletedTaskIds || {}; state.deletedTaskIds[t.id] = true; }
        state.tasks = state.tasks.filter(x=>x.id!==t.id);
      }
      closeModal(); render();
    }
    else if(a==="addTask"){ addManualTask(); }
    else if(a==="doAddTask"){ doAddTask(); }
    else if(a==="todayJump"){ ui.date = ymd(new Date()); if(ui.tab==="week"){} render(); }
    else if(a==="weekPrev"){ ui.date = ymd(addDays(mondayOf(parseYmd(ui.date)),-7)); render(); }
    else if(a==="weekNext"){ ui.date = ymd(addDays(mondayOf(parseYmd(ui.date)),7)); render(); }
    else if(a==="weekThis"){ ui.date = ymd(new Date()); render(); }
    else if(a==="clearWeekTasks"){
      const base = parseYmd(ui.date);
      const mon = mondayOf(base);
      const weekDates = [];
      for(let i=0;i<7;i++) weekDates.push(ymd(addDays(mon,i)));
      const count = state.tasks.filter(t=>weekDates.includes(t.date)).length;
      if(count===0){ alert("No tasks this week"); return; }
      openConfirmModal({title:"Clear week tasks", message:"Remove all "+count+" tasks for this week ("+rangeLabel(mon)+")? This cannot be undone.", action:"doClearWeekTasks", danger:true, confirmLabel:"Remove all"});
    }
    else if(a==="doClearWeekTasks"){
      const base = parseYmd(ui.date);
      const mon = mondayOf(base);
      const weekDates = [];
      for(let i=0;i<7;i++) weekDates.push(ymd(addDays(mon,i)));
      state.tasks = state.tasks.filter(t=>!weekDates.includes(t.date));
      closeModal(); render(); alert("Week tasks cleared");
    }
    else if(a==="print"){ window.print(); }
    else if(a==="installApp"){ installPrompt(); }
    else if(a==="watchToday"){ ui.date = ymd(new Date()); render(); }
    else if(a==="markWalk"){ toggleWalk(el.dataset.round, el.dataset.yacht); }
    else if(a==="addDuty"){ openInputModal({title:"Add watch duty", label:"Duty", placeholder:"e.g. Check the linen store", action:"doAddDuty", saveLabel:"Add duty"}); }
    else if(a==="doAddDuty"){ const v = document.getElementById("im_value").value.trim(); if(v){ state.watchDuties = state.watchDuties || []; state.watchDuties.push({id:uid("d"), label:v}); } closeModal(); render(); }
    else if(a==="toggleDuty"){ const k = el.dataset.date+"|"+el.dataset.round+"|"+el.dataset.duty; state.watchDutyDone = state.watchDutyDone || {}; if(state.watchDutyDone[k]) delete state.watchDutyDone[k]; else state.watchDutyDone[k] = Date.now(); render(); }
    else if(a==="delDuty"){ const id = el.dataset.duty; state.watchDuties = (state.watchDuties||[]).filter(x=>x.id!==id); state.watchDutyDone = state.watchDutyDone || {}; for(const k in state.watchDutyDone){ if(k.split("|")[2]===id) delete state.watchDutyDone[k]; } render(); }
    else if(a==="newFinding"){ openFindingModal(el.dataset.yacht||null, el.dataset.round||null); }
    else if(a==="saveFinding"){ saveFinding(el.dataset.date||ui.date, el.dataset.round||null); }
    else if(a==="resolveFinding"){ const f=state.findings.find(x=>x.id===el.dataset.id); if(f){ f.resolved=true; f.resolvedAt=Date.now(); } render(); }
    else if(a==="reopenFinding"){ const f=state.findings.find(x=>x.id===el.dataset.id); if(f){ f.resolved=false; f.resolvedAt=null; } render(); }
    else if(a==="delFinding"){ openConfirmModal({title:"Delete finding", message:"Delete this finding?", action:"doDelFinding", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelFinding"){ state.findings = state.findings.filter(x=>x.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="toggleResolved"){ ui.showResolvedFindings = !ui.showResolvedFindings; render(); }
    else if(a==="newWork"){ openWorkModal(null); }
    else if(a==="editWork"){ openWorkModal(el.dataset.id); }
    else if(a==="saveWork"){ saveWork(el.dataset.id||null); }
    else if(a==="woAdvance"){ const w = state.workOrders.find(x=>x.id===el.dataset.id); if(w){ if(w.status==="scheduled") w.status = "in-progress"; else if(w.status==="in-progress") w.status = "done"; } render(); }
    else if(a==="woSignOff"){ openInputModal({title:"Sign off work", label:"Signed off by", placeholder:"Your name", value:"", action:"doWoSignOff", data:{id:el.dataset.id}, saveLabel:"Sign off"}); }
    else if(a==="doWoSignOff"){ const w = state.workOrders.find(x=>x.id===el.dataset.id); const nm = document.getElementById("im_value").value.trim(); if(w){ w.status = "signed-off"; w.signedOffBy = nm || "Manager"; w.signedOffAt = Date.now(); } closeModal(); render(); }
    else if(a==="woDelete"){ openConfirmModal({title:"Delete work order", message:"Delete this work order? This cannot be undone.", action:"doWoDelete", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doWoDelete"){ state.workOrders = state.workOrders.filter(x=>x.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="woPhoto"){ ui.woPhoto = {id:el.dataset.id, kind:el.dataset.kind}; const inp = document.getElementById("woPhotoInput"); if(inp){ inp.value = ""; inp.click(); } }
    else if(a==="woDelPhoto"){ openConfirmModal({title:"Remove photo", message:"Remove this photo? This cannot be undone.", action:"doWoDelPhoto", data:{id:el.dataset.id, photo:el.dataset.photo}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doWoDelPhoto"){ closeModal(); const w = state.workOrders.find(x=>x.id===el.dataset.id); if(w){ w.photos = (w.photos||[]).filter(p=>p.id!==el.dataset.photo); ImageDB.del(el.dataset.photo).catch(function(){}); } render(); }
    else if(a==="toggleSignedOff"){ ui.showSignedOff = !ui.showSignedOff; render(); }
    else if(a==="approveTask"){ const t = findTask(el.dataset.id); if(t){ t.approvalStatus = "approved"; t.approvedAt = Date.now(); } render(); }
    else if(a==="rejectTask"){ const t = findTask(el.dataset.id); if(t){ t.approvalStatus = "rejected"; t.status = "doing"; t.completedAt = null; } render(); }
    else if(a==="findingToWork"){ const f = state.findings.find(x=>x.id===el.dataset.id); if(f) openWorkModal(null, {yachtId:f.yachtId, areaId:f.areaId||"", title:"Sign off: "+f.type, scope:f.note||""}); }
    else if(a==="readyStart"){ startReadiness(el.dataset.yacht, true); render(); }
    else if(a==="readyToggle"){ const run = state.readiness[el.dataset.yacht]; if(run){ const it = run.items.find(i=>i.id===el.dataset.item); if(it){ it.done = !!el.checked; it.doneAt = it.done?Date.now():null; } } render(); }
    else if(a==="readySignOff"){ openInputModal({title:"Sign off readiness", label:"Signed off by", value:"", action:"doReadySignOff", data:{yacht:el.dataset.yacht}, saveLabel:"Sign off"}); }
    else if(a==="doReadySignOff"){ const run = state.readiness[el.dataset.yacht]; const nm = document.getElementById("im_value").value.trim(); if(run){ run.signedOffBy = nm || "Manager"; run.signedOffAt = Date.now(); } closeModal(); render(); }
    else if(a==="digestCopy"){ if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(digestText()).catch(function(){}); } }
    else if(a==="digestPrint"){ window.print(); }
    else if(a==="openSearch"){ openSearch(); }
    else if(a==="goResult"){
      const kind = el.dataset.kind, id = el.dataset.id;
      closeModal();
      if(kind==="area"){ ui.tab = "areas"; ui.areaId = id; render(); }
      else if(kind==="sop"){ openSopModal(id); }
      else if(kind==="task"){ ui.tab = "today"; if(el.dataset.date) ui.date = el.dataset.date; render(); }
      else if(kind==="finding"){ ui.tab = "watch"; render(); }
      else if(kind==="work"){ ui.tab = "work"; render(); }
      else if(kind==="yacht"){ ui.yacht = id; ui.areaId = null; ui.tab = "today"; render(); }
      else if(kind==="crew"){ ui.tab = "settings"; render(); }
      else if(kind==="view"){ ui.tab = id; render(); }
    }
    else if(a==="toggleChat"){ toggleChat(); }
    else if(a==="openAssistant"){ if(document.getElementById("chatPanel").classList.contains("hidden")) toggleChat(); }
    else if(a==="authOpen"){ showAuthGate(); }
    else if(a==="authSignIn"){ doAuthSignIn(); }
    else if(a==="authSignUp"){ doAuthSignUp(); }
    else if(a==="authOffline"){ doAuthOffline(); }
    else if(a==="authSignOut"){ doAuthSignOut(); }
    else if(a==="sendChat"){ sendChat(); }
    else if(a==="chatVoice"){ startVoice(); }
    else if(a==="chatAttach"){ const inp = document.getElementById("chatFileInput"); if(inp){ inp.value = ""; inp.click(); } }
    else if(a==="chatRemoveAtt"){ const i = parseInt(el.dataset.i,10); if(ui.chatAttachments){ ui.chatAttachments.splice(i,1); renderChatAttachments(); } }
    else if(a==="applyActions"){ const i = parseInt(el.dataset.msg,10); const m = state.assistant.messages[i]; if(m && m.actions){ applyAssistantActions(m.actions); m.actions = null; state.assistant.messages.push({role:"assistant", text:"Done — applied to the system.", at:Date.now()}); save(); render(); renderChat(); } }
    else if(a==="cancelActions"){ const i = parseInt(el.dataset.msg,10); const m = state.assistant.messages[i]; if(m){ m.actions = null; } save(); renderChat(); }
    else if(a==="openArea"){ ui.areaId = el.dataset.id; render(); }
    else if(a==="closeArea"){ ui.areaId = null; render(); }
    else if(a==="newSopForArea"){ openSopModal(null, {areaId: el.dataset.area}); }
    else if(a==="pickPhoto"){ const inp = document.getElementById("areaPhotoInput"); if(inp){ inp.value = ""; inp.click(); } }
    else if(a==="delPhoto"){ openConfirmModal({title:"Remove photo", message:"Remove this setup photo? This cannot be undone.", action:"doDelPhoto", data:{area:el.dataset.area, photo:el.dataset.photo}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doDelPhoto"){ closeModal(); const ar = state.areas.find(x=>x.id===el.dataset.area); if(ar){ ar.photos = (ar.photos||[]).filter(p=>p.id!==el.dataset.photo); ImageDB.del(el.dataset.photo).catch(()=>{}); render(); } }
    else if(a==="addArea"){ openAreaModal(null, el.dataset.yacht); }
    else if(a==="editArea"){ openAreaModal(el.dataset.id); }
    else if(a==="saveArea"){ saveArea(el.dataset.id||null); }
    else if(a==="delArea"){ const ar = state.areas.find(x=>x.id===el.dataset.id); if(ar) openConfirmModal({title:"Delete area", message:'Delete "'+ar.name+'"? Its SOPs stay but become general.', action:"doDelArea", data:{id:ar.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelArea"){ const ar = state.areas.find(x=>x.id===el.dataset.id); if(ar){ state.sops.forEach(s=>{ if(s.areaId===ar.id) s.areaId = null; }); state.findings.forEach(f=>{ if(f.areaId===ar.id) f.areaId = null; }); state.areas = state.areas.filter(x=>x.id!==ar.id); ui.areaId = null; } closeModal(); render(); }
    else if(a==="newSop"){ openSopModal(null); }
    else if(a==="editSop"){ openSopModal(el.dataset.id); }
    else if(a==="closeModal"){ closeModal(); }
    else if(a==="saveSop"){ saveSop(el.dataset.id||null); }
    else if(a==="delSop"){ const s = state.sops.find(x=>x.id===el.dataset.id); if(s) openConfirmModal({title:"Delete SOP", message:'Delete "'+s.title+'"? Existing scheduled tasks stay.', action:"doDelSop", data:{id:s.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelSop"){ state.sops = state.sops.filter(x=>x.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="scheduleSop"){
      const s = state.sops.find(x=>x.id===el.dataset.id); if(!s) return;
      const yids = s.yachtId==="all"?state.yachts.map(y=>y.id):[s.yachtId];
      for(const yid of yids){
        state.tasks.push({id:uid("m"),sopId:s.id,yachtId:yid,date:ui.date,title:s.title,category:s.category,dur:s.dur,assignee:null,status:"todo",note:"",completedAt:null});
      }
      alert("Added to "+fmtDate(parseYmd(ui.date))+". Open the Today tab to see and assign it.");
      render();
    }
    else if(a==="addCrew"){ openCrewModal(null); }
    else if(a==="saveCrew"){ saveCrew(el.dataset.id||null); }
    else if(a==="delCrew"){ const c = state.crew.find(x=>x.id===el.dataset.id); if(c) openConfirmModal({title:"Remove crew", message:"Remove "+c.name+"? Their open tasks become unassigned.", action:"doDelCrew", data:{id:c.id}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doDelCrew"){ const c = state.crew.find(x=>x.id===el.dataset.id); if(c){ state.tasks.forEach(t=>{ if(t.assignee===c.id) t.assignee=null; }); state.crew = state.crew.filter(x=>x.id!==c.id); } closeModal(); render(); }
    else if(a==="renameCrew"){ const c = state.crew.find(x=>x.id===el.dataset.id); if(c) openCrewModal(c.id); }
    else if(a==="renameYacht"){ const y = yachtById(el.dataset.id); if(y) openInputModal({title:"Rename yacht", label:"Yacht name", value:y.name, action:"doRenameYacht", data:{id:y.id}}); }
    else if(a==="doRenameYacht"){ const y = yachtById(el.dataset.id); const v = document.getElementById("im_value").value.trim(); if(y && v){ y.name = v; } closeModal(); render(); }
    else if(a==="export"){ exportData(); }
    else if(a==="import"){ importData(); }
    else if(a==="reset"){ openConfirmModal({title:"Reset data", message:"Reset ALL data to the starter library? This cannot be undone.", action:"doReset", danger:true, confirmLabel:"Reset"}); }
    else if(a==="doReset"){ setState(seed()); setUi({tab:"today",yacht:"all",crew:"all",freq:"all",date:ymd(new Date())}); ensureAreasState(); normalizeSopsAndTasks(); ensureWeek(parseYmd(ui.date)); closeModal(); render(); }
  });
  document.addEventListener("change",e=>{
    const el = e.target.closest("[data-action]");
    if(el){
      const a = el.dataset.action;
      if(a==="assign"){ const t=findTask(el.dataset.id); if(t){ t.assignee = el.value||null; render(); } return; }
      if(a==="setWatch"){ const dt = el.dataset.date; const rd = el.dataset.round || "AM"; setWatch(dt, rd, el.value||""); render(); return; }
      if(a==="setStatus"){ const y = yachtById(el.dataset.id); if(y){ y.status = el.value; if(el.value==="in-guests") startReadiness(y.id); reconcileYacht(y.id); } render(); return; }
      if(a==="setNextArrival"){ const y = yachtById(el.dataset.id); if(y){ y.nextArrival = el.value || ""; } render(); return; }
      if(a==="setAiProvider"){ aiSettings().provider = el.value; render(); return; }
    }
    if(e.target.id==="aiKeyInput"){ aiSetKey(e.target.value); return; }
    if(e.target.id==="aiModelInput"){ aiSettings().model = e.target.value.trim(); return; }
    if(e.target.id==="crewFilter"){ ui.crew = e.target.value; render(); return; }
    if(e.target.id==="datePick"){ ui.date = e.target.value||ymd(new Date()); render(); return; }
    if(e.target.id==="watchDate"){ ui.date = e.target.value||ymd(new Date()); render(); return; }
    if(e.target.id==="freqFilter"){ ui.freq = e.target.value; render(); return; }
    if(e.target.id==="sopYacht"){ ui.sopYacht = e.target.value; render(); return; }
    if(e.target.id==="f_freq"){ updateAnchor(); return; }
    if(e.target.id==="f_yacht"){ const fa = document.getElementById("f_area"); if(fa) fa.innerHTML = areaOptions(e.target.value, ""); return; }
    if(e.target.id==="f_wo_yacht"){ const fa = document.getElementById("f_wo_area"); if(fa) fa.innerHTML = workAreaOptions(e.target.value, ""); return; }
    if(e.target.id==="woPhotoInput"){ const f = e.target.files && e.target.files[0]; if(f && ui.woPhoto){ addWorkPhoto(ui.woPhoto.id, ui.woPhoto.kind, f); ui.woPhoto = null; } return; }
    if(e.target.id==="chatFileInput"){ if(e.target.files && e.target.files.length) addChatFiles(e.target.files); return; }
    if(e.target.id==="areaNote"){ const a = state.areas.find(x=>x.id===e.target.dataset.area); if(a){ a.note = e.target.value; save(); } return; }
    if(e.target.id==="areaPhotoInput"){ const f = e.target.files && e.target.files[0]; if(f) addAreaPhoto(e.target.dataset.area, f); return; }
  });
  document.getElementById("modal").addEventListener("click",e=>{ if(e.target.id==="modal") closeModal(); });
  document.addEventListener("click", e=>{
    if(!document.body.classList.contains("navopen")) return;
    if(e.target.closest("#tabs") || e.target.closest('[data-action="toggleNav"]')) return;
    document.body.classList.remove("navopen");
  });
  document.addEventListener("input", e=>{ if(e.target.id==="searchInput") renderSearchResults(e.target.value); });
  document.addEventListener("keydown", e=>{ if((e.ctrlKey||e.metaKey) && (e.key==="k"||e.key==="K")){ e.preventDefault(); openSearch(); } });
  document.addEventListener("keydown", e=>{ if(e.target && e.target.id==="chatInput" && e.key==="Enter"){ e.preventDefault(); sendChat(); } });
}
