import { statusLabel } from "../lib/schedule.js";
import { addDays, esc, mondayOf, ymd } from "../lib/util.js";
import { digestCard, readinessCard } from "../readiness.js";
import { state, ui, yachtById } from "../store.js";
import { ensureWeek } from "../tasks.js";
import { severityBadge } from "./watch.js";

export function viewOverview(){
  const d = new Date(); const ds = ymd(d);
  const mon = mondayOf(d); const weekDates = []; for(let i=0;i<7;i++)weekDates.push(ymd(addDays(mon,i)));
  ensureWeek(d);

  let totalToday=0, doneToday=0, totalWeek=0, doneWeek=0, unassignedWeek=0;
  const yachtStats = state.yachts.map(y=>{
    const tToday = state.tasks.filter(t=>t.yachtId===y.id && t.date===ds && t.status!=="skipped");
    const tWeek = state.tasks.filter(t=>t.yachtId===y.id && weekDates.includes(t.date) && t.status!=="skipped");
    const dT = tToday.filter(t=>t.status==="done").length;
    const dW = tWeek.filter(t=>t.status==="done").length;
    totalToday+=tToday.length; doneToday+=dT; totalWeek+=tWeek.length; doneWeek+=dW;
    unassignedWeek += tWeek.filter(t=>!t.assignee).length;
    return {y,tTotal:tToday.length,tDone:dT,wTotal:tWeek.length,wDone:dW};
  });

  let h = '<div class="toolbar"><h2>Overview</h2>';
  h += '<div class="toolbar-row"><span class="tag">'+(state.yachts.length===1?"1 yacht":"All "+state.yachts.length+" yachts")+' · this week</span></div>';

  const pct = (a,b)=> b?Math.round(a/b*100):0;
  h += '<div class="stats">';
  h += '<div class="stat"><div class="k">Done today</div><div class="v">'+doneToday+'<span style="font-size:16px;color:var(--muted)"> / '+totalToday+'</span></div><div class="s">'+pct(doneToday,totalToday)+'% complete</div></div>';
  h += '<div class="stat"><div class="k">Done this week</div><div class="v">'+doneWeek+'<span style="font-size:16px;color:var(--muted)"> / '+totalWeek+'</span></div><div class="s">'+pct(doneWeek,totalWeek)+'% complete</div></div>';
  const openFindCount = state.findings.filter(f=>!f.resolved).length;
  h += '<div class="stat"><div class="k">Unassigned</div><div class="v">'+unassignedWeek+'</div><div class="s">tasks this week need an owner</div></div>';
  h += '<div class="stat"><div class="k">Open findings</div><div class="v">'+openFindCount+'</div><div class="s">leaks &amp; issues to resolve</div></div>';
  const flaggedCount = state.tasks.filter(t=>t.status==="flagged" && (ui.yacht==="all"||t.yachtId===ui.yacht)).length;
  h += '<div class="stat"><div class="k">Flagged</div><div class="v">'+flaggedCount+'</div><div class="s">tasks crew couldn&rsquo;t finish</div></div>';
  const apprCount = state.tasks.filter(t=>t.requiresApproval && t.approvalStatus==="pending").length;
  const openWO = state.workOrders.filter(w=>w.status!=="signed-off").length;
  h += '<div class="stat"><div class="k">Awaiting approval</div><div class="v">'+apprCount+'</div><div class="s">tasks to sign off</div></div>';
  h += '<div class="stat"><div class="k">Open work orders</div><div class="v">'+openWO+'</div><div class="s">contractor jobs</div></div>';
  h += '<div class="stat"><div class="k">Active SOPs</div><div class="v">'+state.sops.length+'</div><div class="s">across the fleet</div></div>';
  h += '</div>';

  h += readinessCard();
  h += digestCard();

  if(openFindCount){
    h += '<div class="card" style="margin-bottom:20px"><div style="padding:14px 16px 4px"><div class="sectitle" style="margin:0">Open findings</div></div>';
    for(const f of state.findings.filter(x=>!x.resolved).slice(0,6)){
      const y = yachtById(f.yachtId);
      h += '<div class="lrow">'+severityBadge(f.severity)+'<div class="grow"><div class="findnote">'+esc(f.type)+' — '+esc(f.note||"")+'</div><div class="findmeta">'+esc(y?y.name:"")+(f.area?' · '+esc(f.area):'')+' · '+(f.date||'')+'</div></div></div>';
    }
    h += '</div>';
  }

  h += '<div class="card" style="margin-bottom:20px"><div style="padding:14px 16px 4px"><div class="sectitle" style="margin:0">Per yacht</div></div>';
  for(const ys of yachtStats){
    h += '<div class="yrow"><span class="ydot" style="background:'+ys.y.color+'"></span><span class="yn">'+esc(ys.y.name)+'</span>';
    h += '<span class="tag" style="background:var(--gray-bg);color:var(--ink2)">'+esc(statusLabel(ys.y.status))+'</span>';
    if(ys.y.nextArrival) h += '<span class="tag" style="background:var(--green-bg);color:var(--green)">next '+esc(ys.y.nextArrival)+'</span>';
    h += '<div class="pbar"><i style="width:'+pct(ys.wDone,ys.wTotal)+'%"></i></div>';
    h += '<span class="pv">'+ys.wDone+'/'+ys.wTotal+' wk</span></div>';
  }
  h += '</div>';

  h += '<div class="card" style="margin-bottom:20px"><div style="padding:14px 16px 4px"><div class="sectitle" style="margin:0">Crew workload (this week)</div></div>';
  const rows = state.crew.map(c=>{
    const ts = state.tasks.filter(t=>t.assignee===c.id && weekDates.includes(t.date) && (ui.yacht==="all"||t.yachtId===ui.yacht));
    const done = ts.filter(t=>t.status==="done").length;
    const est = ts.reduce((a,t)=>a+(t.dur||0),0);
    const act = ts.reduce((a,t)=>a+(t.actualMins||0),0);
    return {c, total:ts.length, done, est, act};
  });
  const unassigned = state.tasks.filter(t=>!t.assignee && weekDates.includes(t.date) && (ui.yacht==="all"||t.yachtId===ui.yacht)).length;
  for(const r of rows){
    h += '<div class="barwrap"><span class="bn">'+esc(r.c.name)+'</span><div class="pbar"><i style="width:'+pct(r.done,r.total)+'%"></i></div><span class="pv">'+r.done+'/'+r.total+'</span><span class="pv" style="width:auto" title="actual / estimated minutes">'+(r.act||0)+'/'+(r.est||0)+'m</span></div>';
  }
  h += '<div class="barwrap"><span class="bn" style="color:var(--red)">Unassigned</span><div class="pbar"><i style="width:0%"></i></div><span class="pv">'+unassigned+'</span></div>';
  h += '</div>';

  h += '<div class="card"><div style="padding:14px 16px 4px"><div class="sectitle" style="margin:0">Today by yacht</div></div>';
  for(const ys of yachtStats){
    h += '<div class="barwrap"><span class="bn">'+esc(ys.y.name)+'</span><div class="pbar"><i style="width:'+pct(ys.tDone,ys.tTotal)+'%"></i></div><span class="pv">'+ys.tDone+'/'+ys.tTotal+'</span></div>';
  }
  h += '</div>';
  return h;
}
