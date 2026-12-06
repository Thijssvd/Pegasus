import { aiKey, aiSettings } from "../assistant.js";
import { YACHT_STATUSES, statusLabel } from "../lib/schedule.js";
import { baseAppStatus, tripOnDate, tripTypeLabel } from "../lib/trips.js";
import { AI_ENABLED } from "../constants.js";
import { esc, ymd } from "../lib/util.js";
import { render } from "../render.js";
import { state } from "../store.js";
import { cloudStatusText, isCloud } from "../cloud.js";
import { isManagerRole } from "../perms.js";
import { accountSection, usersSection } from "./account.js";

export function viewSettings(){
  const meta = state.meta || {};
  const last = meta.lastExport ? new Date(meta.lastExport) : null;
  const backupText = last ? ("Last backup "+last.toLocaleDateString("en-GB")) : "No backup yet — export one to protect your data";
  let h = '<div class="toolbar"><h2>Crew &amp; Settings</h2></div>';
  h += accountSection();
  h += usersSection();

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
