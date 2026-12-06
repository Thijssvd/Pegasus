import { DAYS } from "../constants.js";
import { biPhase, isoWeekday, parseYmd, weekIndex } from "./util.js";
import { opStatusOn } from "./trips.js";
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

export function isCabinArea(a){ return a && (typeof a.isCabin==="boolean" ? a.isCabin : areaKind(a.name)==="Cabin"); }

export const YACHT_STATUSES = [["in-guests","In-season · guests aboard"],["in-empty","In-season · guests off"],["off","Off-season"],["yard","Yard / refit"],["crossing","Crossing / delivery"]];

// Database status names for a yacht (used by SOP "applies during").
export function opStatus(y){
  if(!y) return "in_season_guests";
  return y.status==="off"?"off_season":y.status==="in-empty"?"in_season_no_guests":y.status==="yard"?"yard":y.status==="crossing"?"crossing":"in_season_guests";
}

export function statusLabel(st){
  if(st==="off") return "Off-season";
  if(st==="yard") return "Yard / refit";
  if(st==="crossing") return "Crossing / delivery";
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
  if(Array.isArray(sop.appliesIn)) return !y || sop.appliesIn.indexOf(opStatus(y))>=0;
  const w = sop.when || "always";
  if(w==="always") return true;
  if(!y) return true;
  if(y.status==="yard"||y.status==="crossing") return false;
  if(w==="in") return y.status!=="off";
  return w===contextOf(y);
}

// Same rule, but for the operational status on a specific date (a trip on that
// day wins over the boat's current status). Used when generating tasks ahead.
export function sopAppliesOn(sop,y,ds,trips){
  const st = opStatusOn(y,ds,trips);
  if(Array.isArray(sop.appliesIn)) return !y || sop.appliesIn.indexOf(st)>=0;
  const w = sop.when || "always";
  if(!y || w==="always") return true;
  if(st==="yard"||st==="crossing") return false;
  if(w==="in") return st!=="off_season";
  if(w==="guests") return st==="in_season_guests";
  if(w==="noguests") return st==="in_season_no_guests";
  if(w==="off") return st==="off_season";
  return true;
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
    case "biweekly": {
      if(wd!==sop.anchor) return false;
      const phase = sop.startsOn ? (((weekIndex(parseYmd(sop.startsOn))%2)+2)%2) : biPhase(sop.id);
      return (((weekIndex(d)%2)+2)%2)===phase;
    }
    case "monthly": return d.getDate()===sop.anchor;
    case "days": return Array.isArray(sop.days) && sop.days.indexOf(wd)>=0;
    default: return false;
  }
}
