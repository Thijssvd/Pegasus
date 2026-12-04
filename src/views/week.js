import { DAYS } from "../constants.js";
import { freqOptions } from "../lib/schedule.js";
import { addDays, esc, mondayOf, parseYmd, rangeLabel, ymd } from "../lib/util.js";
import { crewById, state, ui, yachtById } from "../store.js";
import { ensureWeek, matchesFilters } from "../tasks.js";

export function viewWeek(){
  const base = parseYmd(ui.date);
  const mon = mondayOf(base);
  ensureWeek(base);
  const todayDs = ymd(new Date());
  let h = '<div class="toolbar">';
  h += '<h2>'+rangeLabel(mon)+'</h2>';
  h += '<div class="toolbar-row"><button class="btn lite sm" data-action="weekPrev">‹ Prev</button><button class="btn lite sm" data-action="weekThis">This week</button><button class="btn lite sm" data-action="weekNext">Next ›</button></div>';
  h += '<div class="toolbar-row"><select class="dateinput" id="freqFilter">'+freqOptions()+'</select><button class="btn brass" data-action="addTask">+ Add task</button><button class="btn danger" data-action="clearWeekTasks">Clear week tasks</button></div>';
  h += '</div><div class="weekgrid">';
  for(let i=0;i<7;i++){
    const d = addDays(mon,i); const ds = ymd(d);
    const ts = state.tasks.filter(t=>t.date===ds && matchesFilters(t));
    h += '<div class="daycol'+(ds===todayDs?" today":"")+'">';
    h += '<div class="dayhd"><span class="dn">'+DAYS[i]+'</span><span class="dd">'+d.getDate()+' '+d.toLocaleString("en-GB",{month:"short"})+'</span></div>';
    h += '<div class="daybody">';
    if(!ts.length){ h += '<div class="wmore">—</div>'; }
    else {
      const show = ts.slice(0,6);
      for(const t of show){
        const y = yachtById(t.yachtId);
        h += '<div class="wcard '+t.status+'" data-action="cycle" data-id="'+t.id+'" title="Tap to update">';
        h += '<div class="wt">'+esc(t.title)+'</div>';
        h += '<div class="wm"><span>'+esc(y?y.name:"")+'</span><span>'+esc(t.assignee?(crewById(t.assignee)||{}).name||"":"Unassigned")+'</span></div>';
        h += '<div class="wacts"><button class="mini" data-action="editTask" data-id="'+t.id+'">Edit</button><button class="mini" data-action="delTask" data-id="'+t.id+'" style="color:#b5483d">Remove</button></div>';
        h += '</div>';
      }
      if(ts.length>6) h += '<div class="wmore">+'+(ts.length-6)+' more</div>';
    }
    h += '</div></div>';
  }
  h += '</div>';
  return h;
}
