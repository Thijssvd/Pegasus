import { DAYS } from "../constants.js";
import { biPhase, isoWeekday, weekIndex } from "./util.js";
import { ui } from "../store.js";

export function freqLabel(s){
  if(s.freq==="daily")return "Daily";
  if(s.freq==="weekly")return "Weekly · "+DAYS[(s.anchor||1)-1];
  if(s.freq==="biweekly")return "Every 2 wks · "+DAYS[(s.anchor||1)-1];
  if(s.freq==="monthly")return "Monthly · day "+s.anchor;
  if(s.freq==="days"){ const dd=(s.days||[]).map(n=>DAYS[n-1]).join(", "); return "Days · "+(dd||"—"); }
  return "One-off";
}

export function areaKind(name){ return /cabin|suite|master/i.test(name||"") ? "Cabin" : "Other"; }

export function statusLabel(st){
  if(st==="off") return "Off-season";
  if(st==="in-empty") return "In-season · guests off";
  return "In-season · guests aboard";
}

export function contextOf(y){
  if(!y) return "guests";
  if(y.status==="off") return "off";
  if(y.status==="in-empty") return "noguests";
  return "guests";
}

export function sopApplies(sop,y){
  const w = sop.when || "always";
  if(w==="always") return true;
  if(!y) return true;
  if(w==="in") return y.status!=="off";
  return w===contextOf(y);
}

export function freqShort(s){
  if(!s) return "One-off";
  return s.freq==="daily"?"Daily":s.freq==="weekly"?"Weekly":s.freq==="biweekly"?"2-weekly":s.freq==="monthly"?"Monthly":s.freq==="days"?"Selected days":"One-off";
}

export function freqOptions(){
  const opts = [["all","All frequencies"],["daily","Daily"],["weekly","Weekly"],["biweekly","2-weekly"],["monthly","Monthly"],["days","Selected days"]];
  return opts.map(o=>'<option value="'+o[0]+'"'+(((ui.freq||"all")===o[0])?" selected":"")+'>'+o[1]+'</option>').join("");
}

export function isDue(sop,d){
  const wd = isoWeekday(d);
  switch(sop.freq){
    case "daily": return true;
    case "weekly": return wd===sop.anchor;
    case "biweekly": return wd===sop.anchor && (((weekIndex(d)%2)+2)%2)===biPhase(sop.id);
    case "monthly": return d.getDate()===sop.anchor;
    case "days": return Array.isArray(sop.days) && sop.days.indexOf(wd)>=0;
    default: return false;
  }
}
