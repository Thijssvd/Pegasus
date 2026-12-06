import { isCloud, toast, friendlyError, uploadPhoto } from "../cloud.js";
import { newId } from "../lib/ids.js";
import { addDays, esc, parseYmd, uid, ymd } from "../lib/util.js";
import { checklistProgress } from "../lib/checklists.js";
import { ImageDB, fileToBlob } from "../photos.js";
import { render } from "../render.js";
import { personName, state, ui, yachtById } from "../store.js";
import { closeModal, showSheet } from "../ui/modals.js";

export const WO_STATUS = ["scheduled","in-progress","done","signed-off"];

export function woStatusLabel(s){ return s==="scheduled"?"Scheduled":s==="in-progress"?"In progress":s==="done"?"Done — awaiting sign-off":"Signed off"; }

export function woStatusBadge(s){ const cls = s==="signed-off"?"ok":s==="in-progress"?"med":s==="done"?"med":"no"; return '<span class="badge '+cls+'">'+woStatusLabel(s)+'</span>'; }

export function pendingApprovals(){ return state.tasks.filter(t=>t.requiresApproval && t.approvalStatus==="pending" && (ui.yacht==="all" || t.yachtId===ui.yacht)); }

export function workAreaOptions(yachtId, sel){
  let o = '<option value=""'+(sel?"":" selected")+'>— no specific area —</option>';
  for(const a of state.areas.filter(x=>x.yachtId===yachtId)) o += '<option value="'+a.id+'"'+(sel===a.id?" selected":"")+'>'+esc(a.name)+'</option>';
  return o;
}

export function openWorkModal(id, preset){
  const w = id ? state.workOrders.find(x=>x.id===id) : null;
  preset = preset || {};
  const yachtId = w ? w.yachtId : (preset.yachtId || (state.yachts[0]||{}).id);
  const areaId = w ? (w.areaId||"") : (preset.areaId || "");
  const st = w ? w.status : "scheduled";
  let b = '<div class="sheet-hd"><h3>'+(w?"Edit work order":"New work order")+'</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label>Title</label><input id="wo_title" value="'+esc(w?w.title:(preset.title||""))+'" placeholder="e.g. Sign off interior refit — Alexa"></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Yacht</label><select id="f_wo_yacht">';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(yachtId===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div>';
  b += '<div class="field"><label>Area</label><select id="f_wo_area">'+workAreaOptions(yachtId, areaId)+'</select></div></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Contractor</label><input id="wo_contractor" value="'+esc(w?w.contractor:"")+'" placeholder="Name / company"></div>';
  b += '<div class="field"><label>Contact</label><input id="wo_contact" value="'+esc(w?w.contact:"")+'" placeholder="Phone / email"></div></div>';
  b += '<div class="field"><label>Scope / what they are doing</label><textarea id="wo_scope" placeholder="Work to complete and what to check before sign-off">'+esc(w?w.scope:(preset.scope||""))+'</textarea></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Start date</label><input id="wo_start" type="date" value="'+esc(w&&w.startDate?w.startDate:"")+'"></div>';
  b += '<div class="field"><label>Due date</label><input id="wo_due" type="date" value="'+esc(w&&w.dueDate?w.dueDate:"")+'"></div></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Due time</label><input id="wo_time" type="time" value="'+esc(w&&w.dueTime?w.dueTime:"")+'"></div>';
  b += '<div class="field"><label>Invoice ref</label><input id="wo_inv" value="'+esc(w?w.invoiceRef:"")+'"></div></div>';
  b += '<div class="field"><label>Status</label><select id="wo_status">';
  for(const s of WO_STATUS) b += '<option value="'+s+'"'+(st===s?" selected":"")+'>'+woStatusLabel(s)+'</option>';
  b += '</select></div>';
  b += '</div><div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveWork" data-id="'+(w?w.id:"")+'" data-finding="'+esc(preset.findingId||"")+'">Save</button></div>';
  showSheet(b, "#wo_title");
}

export function saveWork(id, findingId){
  const title = document.getElementById("wo_title").value.trim();
  if(!title){ alert("Please enter a title."); return; }
  const obj = {
    title,
    yachtId: document.getElementById("f_wo_yacht").value,
    areaId: document.getElementById("f_wo_area").value || null,
    contractor: document.getElementById("wo_contractor").value.trim(),
    contact: document.getElementById("wo_contact").value.trim(),
    scope: document.getElementById("wo_scope").value.trim(),
    startDate: document.getElementById("wo_start").value || "",
    dueDate: document.getElementById("wo_due").value || "",
    dueTime: document.getElementById("wo_time").value || "",
    invoiceRef: document.getElementById("wo_inv").value.trim(),
    status: document.getElementById("wo_status").value
  };
  if(id){ const w = state.workOrders.find(x=>x.id===id); if(w) Object.assign(w,obj); }
  else {
    obj.id = newId(); obj.photos = []; obj.signedOffBy = null; obj.signedOffAt = null; state.workOrders.push(obj);
    const f = findingId ? state.findings.find(x=>x.id===findingId) : null;
    if(f){ f.workOrderId = obj.id; f.status = "work_order"; }
  }
  closeModal(); render();
}

export function viewWork(){
  const yFilter = w => ui.yacht==="all" || w.yachtId===ui.yacht;
  let wos = state.workOrders.filter(yFilter);
  if(!ui.showSignedOff) wos = wos.filter(w=>w.status!=="signed-off");
  wos = wos.slice().sort((a,b)=> WO_STATUS.indexOf(a.status)-WO_STATUS.indexOf(b.status) || String(a.dueDate||"").localeCompare(String(b.dueDate||"")));
  const pend = pendingApprovals();
  const flagged = state.tasks.filter(t=>t.status==="flagged" && yFilter(t));
  let h = '<div class="toolbar"><h2>Work orders</h2>';
  h += '<div class="toolbar-row"><button class="btn lite sm" data-action="toggleSignedOff">'+(ui.showSignedOff?'Hide signed off':'Show signed off')+'</button><button class="btn brass" data-action="newWork">+ New work order</button></div>';
  h += '<input type="file" id="woPhotoInput" accept="image/*" class="hidden">';

  h += '<div class="sectitle">Needs attention'+(flagged.length?' · '+flagged.length:'')+'</div>';
  if(!flagged.length){ h += '<div class="empty" style="margin-bottom:20px">No flagged tasks.</div>'; }
  else {
    h += '<div class="list" style="margin-bottom:20px">';
    for(const t of flagged){
      const y = yachtById(t.yachtId);
      h += '<div class="lrow" style="border-left:3px solid var(--red)"><div class="grow"><div class="nm">'+esc(t.title)+'</div><div class="rl">'+esc(y?y.name:"")+' · '+esc(t.flagReason||"Flagged by crew")+'</div></div>';
      h += '<button class="mini" data-action="openTask" data-id="'+t.id+'">Open</button></div>';
    }
    h += '</div>';
  }

  const todayDs = ymd(new Date());
  const weekAhead = ymd(addDays(parseYmd(todayDs), 7));
  const turns = (state.checklists || [])
    .filter((c) => !c.signedOffAt && (ui.yacht === "all" || c.yachtId === ui.yacht) && c.dueDate <= weekAhead)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  h += '<div class="sectitle">Turnovers' + (turns.length ? " · " + turns.length : "") + "</div>";
  if (!turns.length) { h += '<div class="empty" style="margin-bottom:20px">No turnover checklists due this week.</div>'; }
  else {
    h += '<div class="list" style="margin-bottom:20px">';
    for (const c of turns) {
      const y = yachtById(c.yachtId);
      const pr = checklistProgress(c);
      h += '<div class="lrow"><div class="grow"><div class="nm">' + esc(c.title) + '</div><div class="rl">' + esc(y ? y.name : "") + " · due " + esc(c.dueDate) + " · " + pr.done + "/" + pr.total + " done</div></div>";
      h += '<button class="mini" data-action="openChecklist" data-id="' + c.id + '">Open</button></div>';
    }
    h += "</div>";
  }

  h += '<div class="sectitle">Awaiting approval' + (pend.length ? " · " + pend.length : "") + "</div>";  if(!pend.length){ h += '<div class="empty" style="margin-bottom:20px">Nothing waiting for approval.</div>'; }
  else {
    h += '<div class="list" style="margin-bottom:20px">';
    for(const t of pend){
      const y = yachtById(t.yachtId);
      h += '<div class="lrow"><div class="grow"><div class="nm">'+esc(t.title)+'</div><div class="rl">'+esc(y?y.name:"")+' · completed '+(t.completedAt?new Date(t.completedAt).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}):"")+'</div></div>';
      h += '<button class="mini" data-action="approveTask" data-id="'+t.id+'" style="color:var(--green)">Approve</button>';
      h += '<button class="mini" data-action="rejectTask" data-id="'+t.id+'" style="color:var(--red)">Reject</button></div>';
    }
    h += '</div>';
  }

  h += '<div class="sectitle">Work orders'+(wos.length?' · '+wos.length:'')+'</div>';
  if(!wos.length){ h += '<div class="empty">No work orders yet. Create one here, or convert a finding from the Watch tab.</div>'; }
  else {
    for(const w of wos){
      const y = yachtById(w.yachtId); const ar = w.areaId ? state.areas.find(a=>a.id===w.areaId) : null;
      h += '<div class="card" style="padding:14px 16px;margin-bottom:12px">';
      h += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">'+woStatusBadge(w.status)+'<span class="tag y">'+esc(y?y.name:"")+'</span>'+(ar?'<span class="tag">'+esc(ar.name)+'</span>':'')+'</div>';
      h += '<div style="font-weight:700;font-size:15px;color:var(--navy)">'+esc(w.title)+'</div>';
      if(w.scope) h += '<div style="font-size:13px;color:var(--ink2);margin-top:4px;white-space:pre-wrap">'+esc(w.scope)+'</div>';
      h += '<div class="findmeta" style="margin-top:6px">'+esc(w.contractor||"Contractor TBC")+(w.dueDate?' · due '+esc(w.dueDate)+(w.dueTime?' '+esc(w.dueTime):''):'')+(w.invoiceRef?' · inv '+esc(w.invoiceRef):'')+(w.signedOffBy?' · signed off by '+esc(personName(w.signedOffBy, w.signedOffBy)):'')+'</div>';
      if((w.photos||[]).length){
        h += '<div class="photogrid" style="margin-top:10px">';
        for(const p of (w.photos||[])) h += '<figure class="photo"><img data-photo="'+p.id+'"'+(p.path?' data-path="'+esc(p.path)+'"':'')+' alt="'+esc(p.kind||"")+' photo"><button class="photodel" data-action="woDelPhoto" data-id="'+w.id+'" data-photo="'+p.id+'" title="Remove">×</button></figure>';
        h += '</div>';
      }
      h += '<div class="sm" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">';
      h += '<button class="mini" data-action="editWork" data-id="'+w.id+'">Edit</button>';
      h += '<button class="mini" data-action="woPhoto" data-id="'+w.id+'" data-kind="before">+ Before photo</button>';
      h += '<button class="mini" data-action="woPhoto" data-id="'+w.id+'" data-kind="after">+ After photo</button>';
      if(w.status==="scheduled") h += '<button class="mini" data-action="woAdvance" data-id="'+w.id+'">Start</button>';
      if(w.status==="in-progress") h += '<button class="mini" data-action="woAdvance" data-id="'+w.id+'">Mark done</button>';
      if(w.status==="done") h += '<button class="mini" data-action="woSignOff" data-id="'+w.id+'" style="color:var(--green)">Sign off</button>';
      h += '<button class="mini" data-action="woDelete" data-id="'+w.id+'" style="color:var(--red)">Delete</button>';
      h += '</div></div>';
    }
  }
  return h;
}

export async function addWorkPhoto(woId,kind,file){
  const w = state.workOrders.find(x=>x.id===woId); if(!w) return;
  if(isCloud()){
    try{
      toast("Uploading photo…");
      const blob = await fileToBlob(file,1600,0.75);
      const p = await uploadPhoto(blob, { yachtId: w.yachtId, workOrderId: w.id, kind: kind||"before" });
      w.photos = w.photos || []; w.photos.push(p); toast("Photo added."); render();
    }catch(e){ toast("Couldn't add the photo: "+friendlyError(e), "error"); }
    return;
  }
  try{
    const blob = await fileToBlob(file,1280,0.72);
    const pid = uid("wp");
    await ImageDB.put(pid,blob);
    w.photos = w.photos || [];
    w.photos.push({id:pid, kind:kind||"before"});
    render();
  }catch(e){ }
}
