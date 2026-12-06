// Findings: defects and issues spotted on board (leaks, damage, stains…).
// The old morning/afternoon watch rounds are replaced by the "Daily walkthrough"
// routine task (docs/REQUIREMENTS.md §4). A finding can be assigned to crew as a
// task, or turned into a contractor work order, and can carry photos.
import { newId } from "../lib/ids.js";
import { esc, uid, ymd } from "../lib/util.js";
import { render } from "../render.js";
import { personName, state, ui, yachtById } from "../store.js";
import { closeModal, showSheet } from "../ui/modals.js";
import { isCloud, deletePhoto, friendlyError, toast, uploadPhoto } from "../cloud.js";
import { ImageDB, fileToBlob } from "../photos.js";
import { severityPriority, taskFromFinding } from "../lib/findings.js";
import { warnIfOnLeave } from "../leave.js";
import { crewOptions } from "../tasks.js";

export const FINDING_TYPES = ["Leak","Plumbing","Lighting","Security","Damage / wear","Stain","Water / humidity","AV / electronics","Other"];

export function openFindings(){ return state.findings.filter(f=>!f.resolved); }

export function severityBadge(s){ return '<span class="badge '+(s==="High"?"hi":s==="Medium"?"med":"low")+'">'+esc(s||"Low")+'</span>'; }

function findingStatus(f){
  if(f.resolved) return "Resolved";
  if(f.workOrderId){ const w = state.workOrders.find(x=>x.id===f.workOrderId); return "Work order"+(w?": "+w.title:""); }
  if(f.taskId){ const t = state.tasks.find(x=>x.id===f.taskId); return "Assigned to crew"+(t&&t.assignee?" ("+personName(t.assignee)+")":""); }
  return "Open";
}

export function viewWatch(){
  const yFilter = f => ui.yacht==="all" || f.yachtId===ui.yacht;
  const open = openFindings().filter(yFilter);
  let fs = state.findings.filter(yFilter).slice().sort((a,b)=> (a.resolved?1:0)-(b.resolved?1:0) || (b.at||0)-(a.at||0));
  if(!ui.showResolvedFindings) fs = fs.filter(f=>!f.resolved);
  let h = '<div class="toolbar"><h2>Findings</h2>';
  h += '<div class="toolbar-row"><button class="btn lite sm" data-action="toggleResolved">'+(ui.showResolvedFindings?'Hide resolved':'Show resolved')+'</button><button class="btn brass" data-action="newFinding">+ Log finding</button></div></div>';
  h += '<p class="hint" style="margin:-4px 0 16px">Log anything that needs fixing — leaks, damage, stains, broken lights. The daily walkthrough task on each yacht is the moment to check. '+(open.length?'<b>'+open.length+' open.</b>':'Nothing open.')+'</p>';
  h += '<input type="file" id="findingPhotoInput" accept="image/*" class="hidden">';
  if(!fs.length){ h += '<div class="empty">'+(ui.showResolvedFindings?'No findings logged yet.':'No open findings. Tap “+ Log finding” when something needs attention.')+'</div>'; return h; }
  h += '<div class="list">';
  for(const f of fs){
    const y = yachtById(f.yachtId);
    h += '<div class="lrow findrow'+(f.resolved?' done':'')+'">';
    h += severityBadge(f.severity);
    h += '<div class="grow"><div class="findnote">'+esc(f.type)+' — '+esc(f.note||"")+'</div>';
    h += '<div class="findmeta">'+esc(y?y.name:"")+(f.area?' · '+esc(f.area):'')+' · '+esc(f.date||'')+(f.by?' · '+esc(personName(f.by)):'')+' · '+esc(findingStatus(f))+'</div>';
    if((f.photos||[]).length){
      h += '<div class="photogrid" style="margin-top:8px">';
      for(const p of f.photos) h += '<figure class="photo"><img data-photo="'+p.id+'"'+(p.path?' data-path="'+esc(p.path)+'"':'')+' alt="finding photo"><button class="photodel" data-action="findingDelPhoto" data-id="'+f.id+'" data-photo="'+p.id+'" title="Remove">×</button></figure>';
      h += '</div>';
    }
    h += '</div>';
    if(f.taskId) h += '<button class="mini" data-action="openTask" data-id="'+f.taskId+'">Open task</button>';
    if(f.workOrderId) h += '<button class="mini" data-action="editWork" data-id="'+f.workOrderId+'">Work order</button>';
    if(f.resolved){ h += '<button class="mini" data-action="reopenFinding" data-id="'+f.id+'">Reopen</button>'; }
    else {
      if(!f.taskId) h += '<button class="mini" data-action="assignFinding" data-id="'+f.id+'">Assign to crew</button>';
      if(!f.workOrderId) h += '<button class="mini" data-action="findingToWork" data-id="'+f.id+'">→ Work order</button>';
      h += '<button class="mini" data-action="resolveFinding" data-id="'+f.id+'">Resolve</button>';
    }
    h += '<button class="mini" data-action="findingPhoto" data-id="'+f.id+'">+ Photo</button>';
    h += '<button class="mini" data-action="delFinding" data-id="'+f.id+'" style="color:var(--red)">Delete</button>';
    h += '</div>';
  }
  h += '</div>';
  return h;
}

function areaSelect(yachtId){
  let o = '<option value="">— whole yacht / not sure —</option>';
  for(const a of state.areas.filter(x=>x.yachtId===yachtId)) o += '<option value="'+a.id+'">'+esc(a.name)+'</option>';
  return o;
}

export function openFindingModal(yachtId){
  const yid = yachtId || (ui.yacht!=="all" ? ui.yacht : (state.yachts[0]||{}).id);
  let b = '<div class="sheet-hd"><h3>Log finding</h3><button data-action="closeModal" aria-label="Close">×</button></div><div class="sheet-bd">';
  b += '<div class="fieldrow"><div class="field"><label for="g_yacht">Yacht</label><select id="g_yacht">';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(yid===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div><div class="field"><label for="g_area">Area</label><select id="g_area">'+areaSelect(yid)+'</select></div></div>';
  b += '<div class="fieldrow"><div class="field"><label for="g_type">Type</label><select id="g_type">';
  for(const t of FINDING_TYPES) b += '<option>'+esc(t)+'</option>';
  b += '</select></div><div class="field"><label for="g_sev">Severity</label><select id="g_sev"><option>Low</option><option selected>Medium</option><option>High</option></select></div></div>';
  b += '<div class="field"><label for="g_note">What did you find?</label><textarea id="g_note" placeholder="e.g. Water pooling under the vanity, dripping from the supply line"></textarea></div>';
  b += '<div id="gMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveFinding">Save finding</button></div>';
  showSheet(b, "#g_note");
}

export function refreshFindingAreas(){
  const y = document.getElementById("g_yacht"), a = document.getElementById("g_area");
  if(y && a) a.innerHTML = areaSelect(y.value);
}

export function saveFinding(){
  const note = document.getElementById("g_note").value.trim();
  if(!note){ document.getElementById("gMsg").textContent = "Please describe what you found."; return; }
  const areaId = document.getElementById("g_area").value || null;
  const ar = areaId ? state.areas.find(a=>a.id===areaId) : null;
  state.findings.unshift({
    id: newId(), yachtId: document.getElementById("g_yacht").value, areaId, area: ar ? ar.name : "",
    type: document.getElementById("g_type").value, severity: document.getElementById("g_sev").value,
    note, status: "open", resolved: false, resolvedAt: null, photos: [],
    at: Date.now(), date: new Date().toISOString().slice(0,10),
  });
  closeModal(); render();
}

// ---- assign to crew (manager) ----
export function openAssignFindingModal(id){
  const f = state.findings.find(x=>x.id===id); if(!f) return;
  const y = yachtById(f.yachtId);
  let b = '<div class="sheet-hd"><h3>Assign finding to crew</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<p class="hint" style="margin-top:0">'+severityBadge(f.severity)+' <b>'+esc(f.type)+'</b> — '+esc(f.note||"")+'<br>'+esc(y?y.name:"")+(f.area?' · '+esc(f.area):'')+'</p>';
  b += '<div class="fieldrow"><div class="field"><label for="af_assign">Assign to</label><select id="af_assign">'+crewOptions(null)+'</select></div>';
  b += '<div class="field"><label for="af_date">Date</label><input type="date" id="af_date" value="'+ymd(new Date())+'"></div></div>';
  b += '<div class="field"><label for="af_prio">Priority</label><select id="af_prio">';
  for(const [v,l] of [["normal","Normal"],["high","High"],["low","Low"]]) b += '<option value="'+v+'"'+(severityPriority(f.severity)===v?" selected":"")+'>'+l+'</option>';
  b += '</select></div>';
  b += '<div id="afMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="doAssignFinding" data-id="'+f.id+'">Create task</button></div>';
  showSheet(b, "#af_assign");
}

export function saveAssignFinding(id){
  const f = state.findings.find(x=>x.id===id); if(!f) return;
  const assignee = (document.getElementById("af_assign")||{}).value || null;
  const date = (document.getElementById("af_date")||{}).value || ymd(new Date());
  const priority = (document.getElementById("af_prio")||{}).value || severityPriority(f.severity);
  const t = taskFromFinding(f, { assignee, date, priority });
  t.id = newId();
  state.tasks.push(t);
  f.taskId = t.id;
  f.status = "assigned";
  closeModal(); render();
  if(assignee) warnIfOnLeave(assignee, date);
}

// ---- photos ----
export async function addFindingPhoto(id, file){
  const f = state.findings.find(x=>x.id===id); if(!f) return;
  if(isCloud()){
    try{
      toast("Uploading photo…");
      const blob = await fileToBlob(file,1600,0.75);
      const p = await uploadPhoto(blob, { yachtId: f.yachtId, findingId: f.id, kind: "evidence" });
      f.photos = f.photos || []; f.photos.push(p); toast("Photo added."); render();
    }catch(e){ toast("Couldn't add the photo: "+friendlyError(e), "error"); }
    return;
  }
  try{
    const blob = await fileToBlob(file,1280,0.72);
    const pid = uid("fph");
    await ImageDB.put(pid,blob);
    f.photos = f.photos || [];
    f.photos.push({id:pid});
    render();
  }catch(e){ toast("Could not add that image.", "error"); }
}

export async function removeFindingPhoto(id, photoId){
  const f = state.findings.find(x=>x.id===id); if(!f) return;
  const p = (f.photos||[]).find(x=>x.id===photoId); if(!p) return;
  if(isCloud() && p.path){
    try{ await deletePhoto(p); }
    catch(e){ toast("Couldn't remove the photo: "+friendlyError(e), "error"); return; }
  } else {
    ImageDB.del(photoId).catch(()=>{});
  }
  f.photos = (f.photos||[]).filter(x=>x.id!==photoId);
  render();
}
