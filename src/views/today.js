import { freqOptions, statusLabel } from "../lib/schedule.js";
import { esc, fmtDate, parseYmd, ymd } from "../lib/util.js";
import { state, ui } from "../store.js";
import { ensureDay, isOverdue, matchesFilters, taskCard, tasksOn } from "../tasks.js";

export function viewToday(){
  const d = parseYmd(ui.date);
  ensureDay(d);
  const ds = ymd(d);
  const todayDs = ymd(new Date());
  const over = state.tasks
    .filter(t=>isOverdue(t, todayDs) && matchesFilters(t))
    .sort((a,b)=>a.date.localeCompare(b.date) || String(a.title).localeCompare(String(b.title)));
  const yachts = ui.yacht==="all" ? state.yachts : state.yachts.filter(y=>y.id===ui.yacht);
  let h = '<div class="toolbar">';
  h += '<h2>'+fmtDate(d)+'</h2>';
  h += '<div class="toolbar-row"><select class="dateinput" id="freqFilter">'+freqOptions()+'</select><input class="dateinput" type="date" id="datePick" value="'+ds+'"></div>';
  h += '<div class="toolbar-row"><button class="btn lite" data-action="todayJump">Today</button><button class="btn brass" data-action="addTask">+ Add task</button><button class="btn lite" data-action="newFinding">Log finding</button></div>';
  h += '</div>';

  if(over.length){
    h += '<section class="ysec overdue"><div class="yhead"><span class="yname" style="color:var(--red)">Overdue</span>';
    h += '<span class="tag" style="background:var(--gray-bg);color:var(--red)">'+over.length+'</span></div>';
    h += '<div class="tasks">'+over.map(t=>taskCard(t,{overdue:true})).join("")+'</div></section>';
  }

  let totalTasks=0;
  for(const y of yachts){
    const all = tasksOn(ds,y.id).filter(matchesFilters);
    const done = all.filter(t=>t.status==="done").length;
    totalTasks += all.length;
    h += '<section class="ysec">';
    h += '<div class="yhead"><span class="ydot" style="background:'+y.color+'"></span><span class="yname">'+esc(y.name)+'</span>';
    h += '<span class="tag" style="background:var(--gray-bg);color:var(--ink2);margin-left:2px">'+esc(statusLabel(y.status))+'</span>';
    h += '<span class="yprog"><span>'+done+'/'+all.length+' done</span><span class="minibar"><i style="width:'+(all.length?Math.round(done/all.length*100):0)+'%"></i></span></span></div>';
    if(!all.length){ h += '<div class="empty">No tasks scheduled'+(ui.crew!=="all"?" for this filter":"")+'.</div>'; }
    else { h += '<div class="tasks">'+all.map(taskCard).join("")+'</div>'; }
    h += '</section>';
  }
  if(!totalTasks && yachts.length) { /* sections already show empties */ }
  return h;
}
