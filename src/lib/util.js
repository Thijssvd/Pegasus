import { DAYS } from "../constants.js";

export function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

export function uid(p){return (p||"x")+"_"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}

export function ymd(d){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),dd=String(d.getDate()).padStart(2,"0");return y+"-"+m+"-"+dd;}

export function parseYmd(s){const p=String(s).split("-").map(Number);return new Date(p[0],p[1]-1,p[2]);}

export function addDays(d,n){const x=new Date(d);x.setDate(x.getDate()+n);return x;}

export function isoWeekday(d){const g=d.getDay();return g===0?7:g;}

export function mondayOf(d){const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-(isoWeekday(x)-1));return x;}

export function weekIndex(d){const base=new Date(2026,0,5);return Math.round((mondayOf(d)-base)/(7*864e5));}

export function fmtDate(d){return DAYS[isoWeekday(d)-1]+" "+d.getDate()+" "+d.toLocaleString("en-GB",{month:"short"});}

export function rangeLabel(mon){const end=addDays(mon,6);const m1=mon.toLocaleString("en-GB",{month:"short"});const m2=end.toLocaleString("en-GB",{month:"short"});const y=end.getFullYear();return mon.getDate()+(m1===m2?"":" "+m1)+" – "+end.getDate()+" "+m2+" "+y;}

export function initials(n){return String(n||"?").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");}

export function biPhase(id){let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))|0;return Math.abs(h)%2;}
