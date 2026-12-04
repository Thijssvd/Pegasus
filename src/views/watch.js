// Findings: defects and issues spotted on board (leaks, damage, stains…).
// The old morning/afternoon watch rounds are replaced by the "Daily walkthrough"
// routine task (docs/REQUIREMENTS.md §4).
import { newId } from "../lib/ids.js";
import { esc } from "../lib/util.js";
import { render } from "../render.js";
import { personName, state, ui, yachtById } from "../store.js";
import { closeModal, showSheet } from "../ui/modals.js";

export const FINDING_TYPES = ["Leak","Plumbing","Lighting","Security","Damage / wear","Stain","Water / humidity","AV / electronics","Other"];

export function openFindings(){ return state.findings.filter(f=>!f.resolved); }

export function severityBadge(s){ return '<span class="badge '+(s==="High"?"hi":s==="Medium"?"med":"low")+'">'+esc(s||"Low")+'</span>'; }

function findingStatus(f){
  if(f.resolved) return "Resolved";
  if(f.workOrderId){ const w = state.workOrders.find(x=>x.id===f.workOrderId); return "Work order"+(w?": "+w.title:""); }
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
  if(!fs.length){ h += '<div class="empty">'+(ui.showResolvedFindings?'No findings logged yet.':'No open findings. Tap “+ Log finding” when something needs attention.')+'</div>'; return h; }
  h += '<div class="list">';
  for(const f of fs){
    const y = yachtById(f.yachtId);
    h += '<div class="lrow findrow'+(f.resolved?' done':'')+'">';
    h += severityBadge(f.severity);
    h += '<div class="grow"><div class="findnote">'+esc(f.type)+' — '+esc(f.note||"")+'</div>';
    h += '<div class="findmeta">'+esc(y?y.name:"")+(f.area?' · '+esc(f.area):'')+' · '+esc(f.date||'')+(f.by?' · '+esc(personName(f.by)):'')+' · '+esc(findingStatus(f))+'</div></div>';
    if(f.resolved){ h += '<button class="mini" data-action="reopenFinding" data-id="'+f.id+'">Reopen</button>'; }
    else {
      if(!f.workOrderId) h += '<button class="mini" data-action="findingToWork" data-id="'+f.id+'">→ Work order</button>';
      h += '<button class="mini" data-action="resolveFinding" data-id="'+f.id+'">Resolve</button>';
    }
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
    note, status: "open", resolved: false, resolvedAt: null, at: Date.now(), date: new Date().toISOString().slice(0,10),
  });
  closeModal(); render();
}