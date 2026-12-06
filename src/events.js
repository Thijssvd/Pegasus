import { addChatFiles, aiSetKey, aiSettings, applyAssistantActions, renderChat, renderChatAttachments, sendChat, startVoice, toggleChat } from "./assistant.js";
import { ensureAreasState, normalizeSopsAndTasks, seed } from "./data/seed.js";
import { addDays, fmtDate, mondayOf, parseYmd, rangeLabel, uid, ymd } from "./lib/util.js";
import { ImageDB, addAreaPhoto } from "./photos.js";
import { digestText, startReadiness } from "./readiness.js";
import { render } from "./render.js";
import { findTask, save, setState, setUi, state, ui, yachtById } from "./store.js";
import { handleAccountChange, handleAccountClick } from "./accountEvents.js";
import { currentUser } from "./auth.js";
import { deletePhoto, friendlyError, generateTasksNow, generateTurnoversNow, isCloud, reload, toast } from "./cloud.js";
import { newId } from "./lib/ids.js";
import { can } from "./perms.js";
import { ensureWeek, reconcileYacht, carryTaskToToday, toggleTaskStep, claimTask } from "./tasks.js";
import { tabForSection } from "./nav.js";
import { warnIfOnLeave } from "./leave.js";
import { enablePush, disablePush, testPush } from "./push.js";
import { addManualTask, closeModal, doAddTask, doEditTask, initModalA11y, openConfirmModal, openCrewModal, openInputModal, openTaskModal, saveCrew } from "./ui/modals.js";
import { openTaskSheet, postTaskComment, refreshTaskSheet } from "./ui/taskSheet.js";
import { myPersonId } from "./views/mytasks.js";
import { openChecklistSheet, refreshChecklistSheet } from "./ui/checklistSheet.js";
import { generateTurnoversLocal } from "./turnovers.js";
import { openSearch, renderSearchResults } from "./ui/search.js";
import { areaOptions, openAreaModal, saveArea } from "./views/areas.js";
import { installPrompt, openLeaveModal, saveLeave, openTemplateModal, saveTemplate } from "./views/settings.js";
import { openSopModal, saveSop, updateAnchor } from "./views/sops.js";
import { openTripModal, saveTrip, deleteTrip } from "./views/trips.js";
import { openFindingModal, refreshFindingAreas, saveFinding, openAssignFindingModal, saveAssignFinding, addFindingPhoto, removeFindingPhoto } from "./views/watch.js";
import { addWorkPhoto, openWorkModal, saveWork, workAreaOptions } from "./views/work.js";
import { setBaseFromApp, refreshYachtsForTrips } from "./lib/trips.js";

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

async function runGenerateTasks(){
  try{
    toast("Planning the next two weeks…");
    const n = await generateTasksNow(14);
    await reload();
    render();
    toast(n ? ("Created "+n+" task"+(n===1?"":"s")+".") : "Everything was already planned.");
  }catch(e){
    toast("Couldn't generate tasks: "+friendlyError(e), "error");
  }
}

async function runGenerateTurnovers(){
  try{
    if(!isCloud()){
      const n = generateTurnoversLocal();
      render();
      toast(n ? ("Created "+n+" checklist"+(n===1?"":"s")+".") : "No new checklists yet.");
      return;
    }
    toast("Generating checklists…");
    const n = await generateTurnoversNow(14);
    await reload();
    render();
    toast(n ? ("Created "+n+" checklist"+(n===1?"":"s")+".") : "No new checklists yet.");
  }catch(e){
    toast("Couldn't generate checklists: "+friendlyError(e), "error");
  }
}

export function initEvents(){
  document.addEventListener("click",e=>{
    const el = e.target.closest("[data-action]");
    if(!el) return;
    const a = el.dataset.action;
    if(handleAccountClick(a, el)) return;
    if(!can(a)){ toast("You don't have permission to do that.", "error"); return; }
    if(a==="tab"){ ui.tab = el.dataset.tab; try{history.replaceState(null,"",location.pathname+location.search+"#"+ui.tab);}catch(_){} render(); }
    else if(a==="section"){
      const next = tabForSection(el.dataset.section, ui.tab);
      if(next === ui.tab){ window.scrollTo({ top: 0, behavior: "smooth" }); return; }
      ui.tab = next;
      try{history.replaceState(null,"",location.pathname+location.search+"#"+ui.tab);}catch(_){}
      render();
    }
    else if(a==="setYacht"){ ui.yacht = el.dataset.yacht; ui.areaId = null; render(); }
    else if(a==="cycle"){
      const t = findTask(el.dataset.id); if(!t) return;
      const cloud = isCloud();
      if(t.status==="todo" || t.status==="flagged"){ t.status = "doing"; t.startedAt = new Date().toISOString(); t.flagReason = ""; }
      else if(t.status==="doing"){
        t.status = "done"; t.completedAt = new Date().toISOString();
        if(t.startedAt) t.actualMins = Math.max(1, Math.round((Date.now() - Date.parse(t.startedAt))/60000));
        if(t.requiresApproval && !cloud) t.approvalStatus = "pending";   // the database does this in cloud mode
      } else {
        t.status = "todo"; t.completedAt = null; t.startedAt = null; t.actualMins = null;
        if(t.approvalStatus==="pending" && !cloud) t.approvalStatus = "none";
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
        // Routine tasks are kept as "skipped" so they aren't created again and stay in the history.
        if(t.sopId && t.source==="sop"){ t.status = "skipped"; t.skipReason = "Removed by manager"; if(!isCloud()){ state.deletedTaskIds = state.deletedTaskIds || {}; } }
        else state.tasks = state.tasks.filter(x=>x.id!==t.id);
      }
      closeModal(); render();
    }
    else if(a==="skipTask"){ const t = findTask(el.dataset.id); if(t) openInputModal({title:"Skip task", label:t.title, value:t.skipReason||"", multiline:true, placeholder:"Why is it being skipped?", action:"doSkipTask", data:{id:t.id}, saveLabel:"Skip task"}); }
    else if(a==="doSkipTask"){ const t = findTask(el.dataset.id); if(t){ t.status = "skipped"; t.skipReason = (document.getElementById("im_value").value||"").trim() || "Skipped by manager"; } closeModal(); render(); }
    else if(a==="enablePush"){ enablePush().then(()=>{ render(); toast("Notifications are on for this device."); }).catch(e=>toast(e.message||friendlyError(e), "error")); }
    else if(a==="disablePush"){ disablePush().then(()=>{ render(); toast("Notifications are off for this device."); }).catch(e=>toast(e.message||friendlyError(e), "error")); }
    else if(a==="testPush"){ testPush().then(()=>toast("Test notification sent.")).catch(e=>toast(e.message||friendlyError(e), "error")); }
    else if(a==="carryTask"){ const t = findTask(el.dataset.id); if(t){ carryTaskToToday(t); render(); } }
    else if(a==="generateTasks"){ runGenerateTasks(); }
    else if(a==="generateTurnovers"){ runGenerateTurnovers(); }
    else if(a==="openChecklist"){ openChecklistSheet(el.dataset.id); }
    else if(a==="tickCheck"){
      const c = (state.checklists||[]).find(x=>x.id===el.dataset.id);
      const i = parseInt(el.dataset.item,10);
      if(c && c.items && c.items[i]){
        c.items[i].done = !c.items[i].done;
        c.items[i].doneAt = c.items[i].done ? new Date().toISOString() : null;
        c.items[i].doneBy = c.items[i].done ? (isCloud() ? currentUser().id : "Manager") : null;
        render();
      }
    }
    else if(a==="signOffChecklist"){
      const c = (state.checklists||[]).find(x=>x.id===el.dataset.id);
      if(!c) return;
      const items = c.items || [];
      if(!items.length || !items.every(it=>it.done)){ toast("Complete every item before signing off.", "error"); return; }
      openConfirmModal({title:"Sign off turnover", message:"Confirm this turnover is complete and checked. It will be signed off in your name.", action:"doSignOffChecklist", data:{id:c.id}, confirmLabel:"Sign off"});
    }
    else if(a==="doSignOffChecklist"){
      const c = (state.checklists||[]).find(x=>x.id===el.dataset.id);
      if(c){ c.signedOffBy = isCloud() ? currentUser().id : "Manager"; c.signedOffAt = new Date().toISOString(); }
      closeModal(); render();
    }
    else if(a==="addTemplate"){ openTemplateModal(); }
    else if(a==="editTemplate"){ openTemplateModal(el.dataset.id); }
    else if(a==="saveTemplate"){ saveTemplate(el.dataset.id||null); }
    else if(a==="delTemplate"){ openConfirmModal({title:"Delete template", message:"Delete this checklist template? Existing checklists stay, but new ones stop using it.", action:"doDelTemplate", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelTemplate"){ state.templates = (state.templates||[]).filter(t=>t.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="addTask"){ addManualTask(); }
    else if(a==="doAddTask"){ doAddTask(); }
    else if(a==="openTask"){ openTaskSheet(el.dataset.id); }
    else if(a==="claimTask"){ const t = findTask(el.dataset.id); const me = myPersonId(); if(t && me && claimTask(t, me)){ render(); } else { toast("That task is already taken.", "error"); } }
    else if(a==="tickStep"){ const t = findTask(el.dataset.id); if(t && toggleTaskStep(t, parseInt(el.dataset.step,10))){ render(); } }
    else if(a==="addTaskComment"){
      const id = el.dataset.id;
      const bodyEl = document.getElementById("tc_body");
      const body = bodyEl ? bodyEl.value : "";
      if(bodyEl) bodyEl.value = "";
      postTaskComment(id, body).then(()=>render()).catch(e=>toast("Couldn't add the comment: "+friendlyError(e), "error"));
    }
    else if(a==="flagTask"){ const t = findTask(el.dataset.id); if(t) openInputModal({title:"Flag a problem", label:t.title, value:t.flagReason||"", multiline:true, placeholder:"What is wrong? e.g. No cleaning supplies left", action:"doFlagTask", data:{id:t.id}, saveLabel:"Flag task"}); }
    else if(a==="doFlagTask"){ const t = findTask(el.dataset.id); if(t){ t.status = "flagged"; t.flagReason = (document.getElementById("im_value").value||"").trim() || "Flagged"; } closeModal(); render(); }
    else if(a==="addLeave"){ openLeaveModal(); }
    else if(a==="editLeave"){ openLeaveModal(el.dataset.id); }
    else if(a==="saveLeave"){ saveLeave(el.dataset.id||null); }
    else if(a==="delLeave"){ openConfirmModal({title:"Delete leave", message:"Remove this leave record?", action:"doDelLeave", data:{id:el.dataset.id}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doDelLeave"){ state.leave = (state.leave||[]).filter(l=>l.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="todayJump"){ ui.date = ymd(new Date()); if(ui.tab==="week"){} render(); }
    else if(a==="addTrip"){ openTripModal(null); }
    else if(a==="editTrip"){ openTripModal(el.dataset.id); }
    else if(a==="saveTrip"){ saveTrip(el.dataset.id||null); }
    else if(a==="delTrip"){ openConfirmModal({title:"Delete trip", message:"Delete this trip? Turnover checklists created from it are removed too.", action:"doDelTrip", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelTrip"){ closeModal(); deleteTrip(el.dataset.id); }
    else if(a==="weekPrev"){ ui.date = ymd(addDays(mondayOf(parseYmd(ui.date)),-7)); render(); }
    else if(a==="weekNext"){ ui.date = ymd(addDays(mondayOf(parseYmd(ui.date)),7)); render(); }
    else if(a==="weekThis"){ ui.date = ymd(new Date()); render(); }
    else if(a==="clearWeekTasks"){
      const base = parseYmd(ui.date);
      const mon = mondayOf(base);
      const weekDates = [];
      for(let i=0;i<7;i++) weekDates.push(ymd(addDays(mon,i)));
      const count = state.tasks.filter(t=>weekDates.includes(t.date) && t.status!=="done" && t.status!=="skipped").length;
      if(count===0){ alert("No open tasks this week"); return; }
      openConfirmModal({title:"Clear week tasks", message:"Remove all "+count+" unfinished tasks for this week ("+rangeLabel(mon)+")? Finished tasks are kept.", action:"doClearWeekTasks", danger:true, confirmLabel:"Remove all"});
    }
    else if(a==="doClearWeekTasks"){
      const base = parseYmd(ui.date);
      const mon = mondayOf(base);
      const weekDates = [];
      for(let i=0;i<7;i++) weekDates.push(ymd(addDays(mon,i)));
      for(const t of state.tasks){ if(weekDates.includes(t.date) && t.status!=="done" && t.sopId && t.source==="sop"){ t.status = "skipped"; t.skipReason = "Week cleared"; } }
      state.tasks = state.tasks.filter(t=>!(weekDates.includes(t.date) && t.status!=="done" && t.status!=="skipped"));
      closeModal(); render(); toast("Unfinished tasks for the week removed.");
    }
    else if(a==="print"){ window.print(); }
    else if(a==="installApp"){ installPrompt(); }
    else if(a==="newFinding"){ openFindingModal(el.dataset.yacht||null); }
    else if(a==="saveFinding"){ saveFinding(); }
    else if(a==="assignFinding"){ openAssignFindingModal(el.dataset.id); }
    else if(a==="doAssignFinding"){ saveAssignFinding(el.dataset.id); }
    else if(a==="findingPhoto"){ ui.findingPhoto = el.dataset.id; const inp = document.getElementById("findingPhotoInput"); if(inp){ inp.value = ""; inp.click(); } }
    else if(a==="findingDelPhoto"){ openConfirmModal({title:"Remove photo", message:"Remove this photo? This cannot be undone.", action:"doFindingDelPhoto", data:{id:el.dataset.id, photo:el.dataset.photo}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doFindingDelPhoto"){ closeModal(); removeFindingPhoto(el.dataset.id, el.dataset.photo); }
    else if(a==="resolveFinding"){ const f=state.findings.find(x=>x.id===el.dataset.id); if(f){ f.resolved=true; f.status="resolved"; f.resolvedAt=new Date().toISOString(); } render(); }
    else if(a==="reopenFinding"){ const f=state.findings.find(x=>x.id===el.dataset.id); if(f){ f.resolved=false; f.status=f.workOrderId?"work_order":"open"; f.resolvedAt=null; } render(); }
    else if(a==="delFinding"){ openConfirmModal({title:"Delete finding", message:"Delete this finding?", action:"doDelFinding", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doDelFinding"){ state.findings = state.findings.filter(x=>x.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="toggleResolved"){ ui.showResolvedFindings = !ui.showResolvedFindings; render(); }
    else if(a==="newWork"){ openWorkModal(null); }
    else if(a==="editWork"){ openWorkModal(el.dataset.id); }
    else if(a==="saveWork"){ saveWork(el.dataset.id||null, el.dataset.finding||null); }
    else if(a==="woAdvance"){ const w = state.workOrders.find(x=>x.id===el.dataset.id); if(w){ if(w.status==="scheduled") w.status = "in-progress"; else if(w.status==="in-progress") w.status = "done"; } render(); }
    else if(a==="woSignOff"){ openConfirmModal({title:"Sign off work", message:"Confirm the work is complete and checked. It will be signed off in your name.", action:"doWoSignOff", data:{id:el.dataset.id}, confirmLabel:"Sign off"}); }
    else if(a==="doWoSignOff"){ const w = state.workOrders.find(x=>x.id===el.dataset.id); if(w){ w.status = "signed-off"; w.signedOffBy = isCloud() ? currentUser().id : "Manager"; w.signedOffAt = new Date().toISOString(); } closeModal(); render(); }
    else if(a==="woDelete"){ openConfirmModal({title:"Delete work order", message:"Delete this work order? This cannot be undone.", action:"doWoDelete", data:{id:el.dataset.id}, danger:true, confirmLabel:"Delete"}); }
    else if(a==="doWoDelete"){ state.workOrders = state.workOrders.filter(x=>x.id!==el.dataset.id); closeModal(); render(); }
    else if(a==="woPhoto"){ ui.woPhoto = {id:el.dataset.id, kind:el.dataset.kind}; const inp = document.getElementById("woPhotoInput"); if(inp){ inp.value = ""; inp.click(); } }
    else if(a==="woDelPhoto"){ openConfirmModal({title:"Remove photo", message:"Remove this photo? This cannot be undone.", action:"doWoDelPhoto", data:{id:el.dataset.id, photo:el.dataset.photo}, danger:true, confirmLabel:"Remove"}); }
    else if(a==="doWoDelPhoto"){ closeModal(); const w = state.workOrders.find(x=>x.id===el.dataset.id); if(w) removePhoto(w, el.dataset.photo); }
    else if(a==="toggleSignedOff"){ ui.showSignedOff = !ui.showSignedOff; render(); }
    else if(a==="approveTask"){ const t = findTask(el.dataset.id); if(t){ t.approvalStatus = "approved"; t.signedOffBy = isCloud() ? currentUser().id : "Manager"; t.signedOffAt = new Date().toISOString(); } render(); }
    else if(a==="rejectTask"){ const t = findTask(el.dataset.id); if(t) openInputModal({title:"Reject sign-off", label:t.title, value:t.signoffNote||"", multiline:true, placeholder:"What needs redoing?", action:"doRejectTask", data:{id:t.id}, saveLabel:"Reject"}); }
    else if(a==="doRejectTask"){ const t = findTask(el.dataset.id); if(t){ t.approvalStatus = "rejected"; t.signoffNote = (document.getElementById("im_value").value||"").trim(); t.status = "doing"; t.completedAt = null; } closeModal(); render(); }
    else if(a==="findingToWork"){ const f = state.findings.find(x=>x.id===el.dataset.id); if(f) openWorkModal(null, {yachtId:f.yachtId, areaId:f.areaId||"", title:f.type+(f.area?" — "+f.area:""), scope:f.note||"", findingId:f.id}); }
    else if(a==="readyStart"){ startReadiness(el.dataset.yacht, true); render(); }
    else if(a==="readyToggle"){ const run = state.readiness[el.dataset.yacht]; if(run){ const it = run.items.find(i=>i.id===el.dataset.item); if(it){ it.done = !!el.checked; it.doneAt = it.done?new Date().toISOString():null; it.doneBy = it.done && currentUser() ? currentUser().id : null; } } render(); }
    else if(a==="readySignOff"){ openConfirmModal({title:"Sign off readiness", message:"Confirm the yacht is ready for guests. It will be signed off in your name.", action:"doReadySignOff", data:{yacht:el.dataset.yacht}, confirmLabel:"Sign off"}); }
    else if(a==="doReadySignOff"){ const run = state.readiness[el.dataset.yacht]; if(run){ run.signedOffBy = isCloud() ? currentUser().id : "Manager"; run.signedOffAt = new Date().toISOString(); } closeModal(); render(); }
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
    else if(a==="doDelPhoto"){ closeModal(); const ar = state.areas.find(x=>x.id===el.dataset.area); if(ar) removePhoto(ar, el.dataset.photo); }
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
        state.tasks.push({id:newId(),sopId:s.id,yachtId:yid,date:ui.date,title:s.title,category:s.category,dur:s.dur,assignee:null,status:"todo",note:"",completedAt:null,source:"manual",requiresApproval:!!s.requiresApproval,steps:(s.steps||[]).map(x=>({text:x,done:false}))});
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
    else if(a==="import"){ if(!isCloud()) importData(); }
    else if(a==="reset"){ openConfirmModal({title:"Reset data", message:"Reset ALL data to the starter library? This cannot be undone.", action:"doReset", danger:true, confirmLabel:"Reset"}); }
    else if(a==="doReset"){ if(isCloud()) return; setState(seed()); setUi({tab:"today",yacht:"all",crew:"all",freq:"all",date:ymd(new Date())}); ensureAreasState(); normalizeSopsAndTasks(); ensureWeek(parseYmd(ui.date)); closeModal(); render(); }
    if(a==="cycle" || a==="tickStep" || a==="approveTask" || a==="claimTask" || a==="tickCheck") refreshChecklistSheet();
    if(a==="cycle" || a==="tickStep" || a==="approveTask" || a==="claimTask") refreshTaskSheet();
  });
  document.addEventListener("change",e=>{
    const el = e.target.closest("[data-action]");
    if(el){
      const a = el.dataset.action;
      if(handleAccountChange(a, el)) return;
      if(!can(a)){ toast("You don't have permission to do that.", "error"); render(); return; }
      if(a==="assign"){ const t=findTask(el.dataset.id); if(t){ t.assignee = el.value||null; if(t.assignee) warnIfOnLeave(t.assignee, t.date); } render(); refreshTaskSheet(); return; }      if(a==="setStatus"){ const y = yachtById(el.dataset.id); if(y){ setBaseFromApp(y, el.value); refreshYachtsForTrips(state); if(y.status==="in-guests") startReadiness(y.id); reconcileYacht(y.id); } render(); return; }
      if(a==="checkNote"){
        const c = (state.checklists||[]).find(x=>x.id===el.dataset.id);
        const i = parseInt(el.dataset.item,10);
        if(c && c.items && c.items[i]){ c.items[i].note = el.value; render(); refreshChecklistSheet(); }
        return;
      }
      if(a==="setAiProvider"){ aiSettings().provider = el.value; render(); return; }
    }
    if(e.target.id==="aiKeyInput"){ aiSetKey(e.target.value); return; }
    if(e.target.id==="aiModelInput"){ aiSettings().model = e.target.value.trim(); return; }
    if(e.target.id==="crewFilter"){ ui.crew = e.target.value; render(); return; }
    if(e.target.id==="datePick"){ ui.date = e.target.value||ymd(new Date()); render(); return; }
    if(e.target.id==="g_yacht"){ refreshFindingAreas(); return; }
    if(e.target.id==="freqFilter"){ ui.freq = e.target.value; render(); return; }
    if(e.target.id==="sopYacht"){ ui.sopYacht = e.target.value; render(); return; }
    if(e.target.id==="f_freq"){ updateAnchor(); return; }
    if(e.target.id==="f_yacht"){ const fa = document.getElementById("f_area"); if(fa) fa.innerHTML = areaOptions(e.target.value, ""); return; }
    if(e.target.id==="f_wo_yacht"){ const fa = document.getElementById("f_wo_area"); if(fa) fa.innerHTML = workAreaOptions(e.target.value, ""); return; }
    if(e.target.id==="woPhotoInput"){ const f = e.target.files && e.target.files[0]; if(f && ui.woPhoto){ addWorkPhoto(ui.woPhoto.id, ui.woPhoto.kind, f); ui.woPhoto = null; } return; }
    if(e.target.id==="findingPhotoInput"){ const f = e.target.files && e.target.files[0]; if(f && ui.findingPhoto){ addFindingPhoto(ui.findingPhoto, f); ui.findingPhoto = null; } return; }
    if(e.target.id==="chatFileInput"){ if(e.target.files && e.target.files.length) addChatFiles(e.target.files); return; }
    if(e.target.id==="areaNote" && can("saveArea")){ const a = state.areas.find(x=>x.id===e.target.dataset.area); if(a){ a.note = e.target.value; save(); } return; }
    if(e.target.id==="areaPhotoInput"){ const f = e.target.files && e.target.files[0]; if(f) addAreaPhoto(e.target.dataset.area, f); return; }
  });
  document.getElementById("modal").addEventListener("click",e=>{ if(e.target.id==="modal") closeModal(); });
  initModalA11y();
  document.addEventListener("input", e=>{ if(e.target.id==="searchInput") renderSearchResults(e.target.value); });
  document.addEventListener("keydown", e=>{ if((e.ctrlKey||e.metaKey) && (e.key==="k"||e.key==="K")){ e.preventDefault(); openSearch(); } });
  document.addEventListener("keydown", e=>{ if(e.target && e.target.id==="chatInput" && e.key==="Enter"){ e.preventDefault(); sendChat(); } });
}

// Remove a photo (cloud: storage + database; local: this device).
async function removePhoto(owner, photoId){
  const p = (owner.photos||[]).find(x=>x.id===photoId);
  if(!p) return;
  if(isCloud() && p.path){
    try{ await deletePhoto(p); }
    catch(e){ toast("Couldn't remove the photo: "+friendlyError(e), "error"); return; }
  } else {
    ImageDB.del(photoId).catch(()=>{});
  }
  owner.photos = owner.photos.filter(x=>x.id!==photoId);
  render();
}
