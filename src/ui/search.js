import { freqLabel } from "../lib/schedule.js";
import { esc } from "../lib/util.js";
import { state, yachtName } from "../store.js";
import { closeModal, showSheet } from "./modals.js";
import { woStatusLabel } from "../views/work.js";

export function openSearch(){
  const b = '<div class="sheet-hd"><h3>Search</h3><button data-action="closeModal">×</button></div><div class="sheet-bd" style="padding-top:12px"><div class="field" style="margin-bottom:10px"><input id="searchInput" placeholder="Areas, SOPs, tasks, findings, work orders, crew…" autocomplete="off"></div><div id="searchResults"></div></div>';
  showSheet(b, "#searchInput");
  renderSearchResults("");
}

export function renderSearchResults(q){
  const box = document.getElementById("searchResults"); if(!box) return;
  q = (q||"").trim().toLowerCase();
  const out = [];
  const add = (kind,id,title,sub,date)=>out.push({kind,id,title,sub,date});
  if(!q){
    add("view","today","Today","Daily tasks across the fleet");
    add("view","mytasks","My tasks","Your assigned work");
    add("view","trips","Trips","Owner stays, charters and rentals");
    add("view","watch","Findings","Defects and issues");
    add("view","week","Week","Weekly board");
    add("view","work","Work orders","Contractor jobs & sign-off");
    add("view","areas","Areas","Rooms, photos and SOPs");
    add("view","sops","SOP Library","Routines and standards");
    add("view","overview","Overview","Dashboard, readiness and digest");
    add("view","settings","Crew & Settings","Your account, users, yachts");
  } else {
    for(const y of state.yachts) if((y.name).toLowerCase().includes(q)) add("yacht",y.id,y.name,"Yacht");
    for(const a of state.areas) if((a.name+" "+(a.spec||"")+" "+(a.note||"")).toLowerCase().includes(q)) add("area",a.id,a.name,yachtName(a.yachtId)+" · "+a.group);
    for(const s of state.sops) if((s.title+" "+(s.steps||[]).join(" ")+" "+(s.materials||"")).toLowerCase().includes(q)) add("sop",s.id,s.title,(s.yachtId==="all"?"All yachts":yachtName(s.yachtId))+" · "+freqLabel(s));
    for(const t of state.tasks) if((t.title+" "+(t.note||"")).toLowerCase().includes(q)) add("task",t.id,t.title,t.date+" · "+yachtName(t.yachtId),t.date);
    for(const f of state.findings) if((f.type+" "+(f.note||"")+" "+(f.area||"")).toLowerCase().includes(q)) add("finding",f.id,f.type+" — "+(f.note||""),yachtName(f.yachtId)+" · "+(f.date||""));
    for(const w of state.workOrders) if((w.title+" "+(w.scope||"")+" "+(w.contractor||"")).toLowerCase().includes(q)) add("work",w.id,w.title,"Work order · "+yachtName(w.yachtId)+" · "+woStatusLabel(w.status));
    for(const c of state.crew) if((c.name+" "+(c.role||"")).toLowerCase().includes(q)) add("crew",c.id,c.name,c.role||"Crew");
  }
  if(!out.length){ box.innerHTML = '<div class="empty">No matches.</div>'; return; }
  let h = '<div class="list">';
  for(const r of out.slice(0,30)){
    h += '<button class="lrow" data-action="goResult" data-kind="'+r.kind+'" data-id="'+esc(r.id)+'"'+(r.date?' data-date="'+esc(r.date)+'"':'')+' style="width:100%;background:#fff;border:none;border-bottom:1px solid var(--line);text-align:left;cursor:pointer"><div class="grow"><div class="nm">'+esc(r.title)+'</div><div class="rl">'+esc(r.sub||"")+'</div></div><span class="tag">'+esc(r.kind)+'</span></button>';
  }
  h += '</div>';
  box.innerHTML = h;
}
