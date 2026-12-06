import { aiKey, aiSettings } from "../assistant.js";
import { YACHT_STATUSES, statusLabel } from "../lib/schedule.js";
import { baseAppStatus, tripOnDate, tripTypeLabel } from "../lib/trips.js";
import { LEAVE_KINDS, leaveKindLabel, upcomingLeave } from "../lib/leave.js";
import { TURNOVER_KINDS, turnoverKindLabel } from "../lib/checklists.js";
import { AI_ENABLED } from "../constants.js";
import { newId } from "../lib/ids.js";
import { esc, ymd } from "../lib/util.js";
import { render } from "../render.js";
import { personName, state } from "../store.js";
import { cloudStatusText, isCloud } from "../cloud.js";
import { isManagerRole } from "../perms.js";
import { closeModal, showSheet } from "../ui/modals.js";
import { pushEnabledFlag, pushPermission, pushSupported } from "../push.js";
import { accountSection, usersSection } from "./account.js";

export function viewSettings(){
  const meta = state.meta || {};
  const last = meta.lastExport ? new Date(meta.lastExport) : null;
  const backupText = last ? ("Last backup "+last.toLocaleDateString("en-GB")) : "No backup yet — export one to protect your data";
  let h = '<div class="toolbar"><h2>Crew &amp; Settings</h2></div>';
  h += accountSection();
  h += usersSection();
  h += pushSection();
  if(isManagerRole()) h += leaveSection();
  if(isManagerRole()) h += templatesSection();

  if(!isCloud()){
    h += '<div class="sectitle">Crew list (for task assignment)</div><div class="list" style="margin-bottom:20px">';
    for(const c of state.crew){
      const n = state.tasks.filter(t=>t.assignee===c.id && t.status!=="done").length;
      h += '<div class="lrow"><span class="swatch" style="background:var(--navy3)"></span><div class="grow"><div class="nm">'+esc(c.name)+'</div><div class="rl">'+esc(c.role||"Crew")+' · '+n+' open tasks</div></div>';
      h += '<button class="mini" data-action="renameCrew" data-id="'+c.id+'">Edit</button>';
      h += '<button class="mini" data-action="delCrew" data-id="'+c.id+'" style="color:#b5483d">Remove</button></div>';
    }
    h += '<div class="lrow"><div class="grow"><div class="rl">Add a crew member (name and role)</div></div><button class="mini" data-action="addCrew">+ Add crew</button></div>';
    h += '</div>';
  }

  h += '<div class="sectitle">Yachts &amp; operating status</div><div class="list" style="margin-bottom:8px">';
  const todayDs = ymd(new Date());
  for(const y of state.yachts){
    const sopN = state.sops.filter(s=>s.yachtId===y.id||s.yachtId==="all").length;
    const tripNow = tripOnDate(state.trips, y.id, todayDs);
    h += '<div class="lrow"><span class="swatch" style="background:'+y.color+'"></span><div class="grow"><div class="nm">'+esc(y.name)+'</div><div class="rl">'+esc(statusLabel(y.status))+' · '+sopN+' SOPs'+(tripNow?' · guests aboard: '+esc(tripNow.title||tripTypeLabel(tripNow.type)):'')+'</div></div>';
    h += '<select data-action="setStatus" data-id="'+y.id+'" aria-label="Status of '+esc(y.name)+'" style="border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:12px;background:#fff">';
    const sel = baseAppStatus(y);
    for(const [v,l] of YACHT_STATUSES) h += '<option value="'+v+'"'+(sel===v?" selected":"")+'>'+esc(l)+'</option>';
    h += '</select>';
    h += '<button class="mini" data-action="renameYacht" data-id="'+y.id+'">Rename</button></div>';
  }
  h += '</div>';
  h += '<p class="hint" style="margin:0 0 20px">Base status applies outside trips. Add an owner stay, charter or rental on the Trips tab and the boat switches to guests aboard on those dates automatically.</p>';

  if(isCloud()){
    h += '<div class="sectitle">Saving</div><div class="list" style="margin-bottom:20px">';
    h += '<div class="lrow"><div class="grow"><div class="nm">Shared fleet data</div><div class="rl" id="syncStatus">'+esc(cloudStatusText())+'</div></div></div>';
    h += '</div>';
  }

  if(AI_ENABLED){
    const ai = aiSettings();
    h += '<div class="sectitle">AI assistant</div><div class="list" style="margin-bottom:20px">';
    h += '<div class="lrow"><div class="grow"><div class="nm">Model</div><div class="rl">Built-in works offline; Gemini needs a key</div></div>';
    h += '<select data-action="setAiProvider" style="border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:12px;background:#fff">';
    h += '<option value="mock"'+(ai.provider==="mock"?" selected":"")+'>Built-in (offline)</option>';
    h += '<option value="gemini"'+(ai.provider==="gemini"?" selected":"")+'>Google Gemini</option>';
    h += '<option value="openai"'+(ai.provider==="openai"?" selected":"")+'>OpenAI (not connected)</option>';
    h += '</select></div>';
    h += '<div class="lrow"><div class="grow"><div class="nm">Gemini API key</div><div class="rl">Stored on this device only, not in backups</div></div>';
    h += '<input type="password" id="aiKeyInput" value="'+esc(aiKey())+'" placeholder="AIza..." style="max-width:160px;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:12px"></div>';
    h += '<div class="lrow"><div class="grow"><div class="nm">Gemini model</div><div class="rl">Default: gemini-3.5-flash-lite</div></div>';
    h += '<input id="aiModelInput" value="'+esc(ai.model||"gemini-3.5-flash-lite")+'" placeholder="gemini-3.5-flash-lite" style="max-width:180px;border:1px solid var(--line2);border-radius:8px;padding:6px 8px;font-size:12px"></div>';
    h += '</div>';
  }

  h += '<div class="sectitle">App</div><div class="list" style="margin-bottom:20px">';
  h += appInstallRow();
  h += '</div>';

  if(isManagerRole()){
    h += '<div class="sectitle">Data</div><div class="list">';
    if(isCloud()){
      h += '<div class="lrow"><div class="grow"><div class="nm">Task planning</div><div class="rl">The server plans routine tasks 14 days ahead every night. Run it now if a change is not showing yet.</div></div><button class="mini" data-action="generateTasks">Generate 14 days</button></div>';
    }
    h += '<div class="lrow"><div class="grow"><div class="nm">Export</div><div class="rl">'+esc(isCloud() ? "Download a copy of the current fleet data (JSON). The database is also backed up by Supabase." : backupText)+'</div></div><button class="mini" data-action="export">Export JSON</button>'+(isCloud()?'':'<button class="mini" data-action="import">Import</button>')+'</div>';
    if(!isCloud()) h += '<div class="lrow"><div class="grow"><div class="nm">Reset to demo data</div><div class="rl">Clears everything on this device and restores the starter SOP library</div></div><button class="mini" data-action="reset" style="color:#b5483d">Reset</button></div>';
    h += '</div>';
  }
  h += '<p style="font-size:12px;color:var(--muted);margin-top:14px">'+(isCloud() ? 'Everything is saved to the shared database straight away and appears on other phones within seconds.' : 'Local development mode: data stays on this device.')+'</p>';
  return h;
}

function pushSection(){
  if(!isCloud()) return "";
  let h = '<div class="sectitle">Notifications</div><div class="list" style="margin-bottom:20px">';
  if(!pushSupported()){
    h += '<div class="lrow"><div class="grow"><div class="nm">Not supported on this device</div><div class="rl">Open Pegasus in Chrome, Edge, Firefox or the installed iPhone app to turn on task alerts.</div></div></div>';
    return h + '</div>';
  }
  const perm = pushPermission();
  const enabled = pushEnabledFlag();
  if(perm==="denied"){
    h += '<div class="lrow"><div class="grow"><div class="nm">Notifications are blocked</div><div class="rl">Allow notifications for this site in the browser settings, then reload Pegasus.</div></div></div>';
  } else if(enabled){
    h += '<div class="lrow"><div class="grow"><div class="nm">Task alerts are on for this device</div><div class="rl">Assigned, flagged, reminders and the daily overdue summary.</div></div>';
    h += '<button class="mini" data-action="testPush">Test</button><button class="mini" data-action="disablePush" style="color:var(--red)">Turn off</button></div>';
  } else {
    h += '<div class="lrow"><div class="grow"><div class="nm">Turn on task alerts</div><div class="rl">Get a phone alert when a task is assigned, flagged, due for a reminder or overdue.</div></div>';
    h += '<button class="mini" data-action="enablePush">Enable</button></div>';
  }
  if(isIOS() && !isStandalone()){
    h += '<div class="hint" style="margin:6px 0 0">On iPhone, add Pegasus to your Home Screen first (Share → Add to Home Screen), then turn notifications on inside the installed app.</div>';
  }
  h += '</div>';
  return h;
}

function leaveSection(){
  const todayDs = ymd(new Date());
  const rows = upcomingLeave(state.leave, todayDs);
  let h = '<div class="sectitle">Leave &amp; days off</div><div class="list" style="margin-bottom:8px">';
  if(!rows.length){
    h += '<div class="lrow"><div class="grow"><div class="rl">No leave planned.</div></div></div>';
  } else {
    for(const l of rows){
      h += '<div class="lrow"><div class="grow"><div class="nm">'+esc(personName(l.profileId))+' · '+esc(leaveKindLabel(l.kind))+'</div>';
      h += '<div class="rl">'+esc(l.startsOn)+(l.endsOn!==l.startsOn?' – '+esc(l.endsOn):'')+(l.note?' · '+esc(l.note):'')+'</div></div>';
      h += '<button class="mini" data-action="editLeave" data-id="'+l.id+'">Edit</button>';
      h += '<button class="mini" data-action="delLeave" data-id="'+l.id+'" style="color:var(--red)">Remove</button></div>';
    }
  }
  h += '<div class="lrow"><div class="grow"><div class="rl">Assigning work to someone who is off shows a warning.</div></div><button class="mini" data-action="addLeave">+ Add leave</button></div>';
  h += '</div>';
  return h;
}

export function openLeaveModal(id){
  const l = id ? (state.leave||[]).find(x=>x.id===id) : null;
  const people = (state.crew||[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
  let b = '<div class="sheet-hd"><h3>'+(l?"Edit leave":"Add leave")+'</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label for="lv_person">Person</label><select id="lv_person">';
  for(const p of people) b += '<option value="'+p.id+'"'+(l&&l.profileId===p.id?" selected":"")+'>'+esc(p.name)+'</option>';
  b += '</select></div>';
  b += '<div class="fieldrow"><div class="field"><label for="lv_start">From</label><input type="date" id="lv_start" value="'+esc(l?l.startsOn:ymd(new Date()))+'"></div>';
  b += '<div class="field"><label for="lv_end">To</label><input type="date" id="lv_end" value="'+esc(l?l.endsOn:ymd(new Date()))+'"></div></div>';
  b += '<div class="field"><label for="lv_kind">Type</label><select id="lv_kind">';
  for(const [k,label] of LEAVE_KINDS) b += '<option value="'+k+'"'+(l&&l.kind===k?" selected":"")+'>'+label+'</option>';
  b += '</select></div>';
  b += '<div class="field"><label for="lv_note">Note</label><input id="lv_note" value="'+esc(l?l.note:"")+'" placeholder="Optional"></div>';
  b += '<div id="lvMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveLeave" data-id="'+(l?l.id:"")+'">Save</button></div>';
  showSheet(b, "#lv_person");
}

export function saveLeave(id){
  const msg = (t) => { const el = document.getElementById("lvMsg"); if(el) el.textContent = t; };
  const profileId = document.getElementById("lv_person").value;
  const startsOn = document.getElementById("lv_start").value;
  const endsOn = document.getElementById("lv_end").value || startsOn;
  const kind = document.getElementById("lv_kind").value;
  const note = document.getElementById("lv_note").value.trim();
  if(!profileId){ msg("Choose a person."); return; }
  if(!startsOn){ msg("Choose a start date."); return; }
  if(endsOn < startsOn){ msg("The end date can't be before the start date."); return; }
  state.leave = state.leave || [];
  let row = id ? state.leave.find(x=>x.id===id) : null;
  if(row) Object.assign(row, { profileId, startsOn, endsOn, kind, note });
  else { row = { id:newId(), profileId, startsOn, endsOn, kind, note }; state.leave.push(row); }
  closeModal(); render();
}

function templatesSection(){
  const rows = (state.templates||[]).filter(t=>t.kind!=="custom");
  let h = '<div class="sectitle">Turnover checklists</div><div class="list" style="margin-bottom:8px">';
  if(!rows.length) h += '<div class="lrow"><div class="grow"><div class="rl">No templates yet.</div></div></div>';
  for(const t of rows){
    const scope = t.yachtId ? ((state.yachts.find(y=>y.id===t.yachtId)||{}).name||"One boat") : "Shared";
    h += '<div class="lrow"><div class="grow"><div class="nm">'+esc(t.name)+'</div><div class="rl">'+esc(turnoverKindLabel(t.kind))+' · '+esc(scope)+' · '+((t.items||[]).length)+' items</div></div>';
    h += '<button class="mini" data-action="editTemplate" data-id="'+t.id+'">Edit</button>';
    h += '<button class="mini" data-action="delTemplate" data-id="'+t.id+'" style="color:var(--red)">Delete</button></div>';
  }
  h += '<div class="lrow"><div class="grow"><div class="rl">Shared unless a boat has its own version. Turnover checklists are created from trips automatically.</div></div><button class="mini" data-action="addTemplate">+ New template</button></div>';
  h += '</div>';
  return h;
}

export function openTemplateModal(id){
  const t = id ? (state.templates||[]).find(x=>x.id===id) : null;
  let b = '<div class="sheet-hd"><h3>'+(t?"Edit checklist template":"New checklist template")+'</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label for="ct_name">Name</label><input id="ct_name" value="'+esc(t?t.name:"")+'" placeholder="e.g. Charter turnover"></div>';
  b += '<div class="fieldrow"><div class="field"><label for="ct_kind">Type</label><select id="ct_kind">';
  for(const [k,l] of TURNOVER_KINDS) b += '<option value="'+k+'"'+(t&&t.kind===k?" selected":"")+'>'+l+'</option>';
  b += '</select></div><div class="field"><label for="ct_yacht">Applies to</label><select id="ct_yacht"><option value="">All boats (shared)</option>';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(t&&t.yachtId===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div></div>';
  b += '<div class="field"><label for="ct_items">Items (one per line)</label><textarea id="ct_items" rows="8" placeholder="Strip beds&#10;Deep clean heads">'+esc(t?(t.items||[]).join("\n"):"")+'</textarea></div>';
  b += '<div id="ctMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveTemplate" data-id="'+(t?t.id:"")+'">Save</button></div>';
  showSheet(b, "#ct_name");
}

export function saveTemplate(id){
  const msg = (x)=>{ const el=document.getElementById("ctMsg"); if(el) el.textContent=x; };
  const name = document.getElementById("ct_name").value.trim();
  const kind = document.getElementById("ct_kind").value;
  const yachtId = document.getElementById("ct_yacht").value || null;
  const items = document.getElementById("ct_items").value.split("\n").map(x=>x.trim()).filter(Boolean);
  if(!name){ msg("Enter a name."); return; }
  if(!items.length){ msg("Add at least one item."); return; }
  state.templates = state.templates || [];
  let t = id ? state.templates.find(x=>x.id===id) : null;
  if(t) Object.assign(t, {name, kind, yachtId, items, active:true});
  else { t = {id:newId(), name, kind, yachtId, items, active:true}; state.templates.push(t); }
  closeModal(); render();
}

export let deferredPrompt = null;
export function isStandalone(){ return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }

export function isIOS(){ return /iphone|ipad|ipod/i.test(navigator.userAgent); }

export function installPrompt(){
  if(!deferredPrompt) return;
  deferredPrompt.prompt();
  deferredPrompt.userChoice.finally(()=>{ deferredPrompt = null; render(); });
}

export function appInstallRow(){
  if(isStandalone()) return '<div class="lrow"><span class="swatch" style="background:var(--green)"></span><div class="grow"><div class="nm">Installed</div><div class="rl">Running as an app on this device</div></div></div>';
  if(deferredPrompt) return '<div class="lrow"><div class="grow"><div class="nm">Install app</div><div class="rl">Add Pegasus to your home screen for offline use</div></div><button class="mini" data-action="installApp">Install</button></div>';
  if(isIOS()) return '<div class="lrow"><div class="grow"><div class="nm">Add to Home Screen</div><div class="rl">Open in Safari, tap Share, then &quot;Add to Home Screen&quot;</div></div></div>';
  return '<div class="lrow"><div class="grow"><div class="nm">Install app</div><div class="rl">Open over HTTPS in Chrome/Edge, then choose &quot;Install app&quot; from the browser menu</div></div></div>';
}

export function initInstallPrompt(){
  window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); deferredPrompt = e; });
  window.addEventListener("appinstalled", ()=>{ deferredPrompt = null; render(); });
}
