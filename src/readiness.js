import { defaultReadinessItems } from "./data/seed.js";
import { newId } from "./lib/ids.js";
import { esc, fmtDate, uid, ymd } from "./lib/util.js";
import { personName, state, yachtName } from "./store.js";
import { woStatusLabel } from "./views/work.js";

export function readinessRun(yid){ return state.readiness[yid] || null; }

export function readinessDone(run){ return run ? run.items.filter(i=>i.done).length : 0; }

export function startReadiness(yid, force){
  const cur = state.readiness[yid];
  if(cur && !cur.signedOffAt && !force) return;
  const items = (state.readinessTemplate && state.readinessTemplate.length ? state.readinessTemplate : defaultReadinessItems());
  state.readiness[yid] = {
    id: newId(), yachtId: yid, templateId: state.readinessTemplateId || null, dueDate: ymd(new Date()),
    items: items.map((l,i)=>({id:"i"+i, label:l, done:false, doneAt:null})),
    startedAt: new Date().toISOString(), signedOffAt:null, signedOffBy:null
  };
}

export function readinessCard(){
  const runs = state.yachts.map(y=>({y, run:readinessRun(y.id)})).filter(x=>x.run && !x.run.signedOffAt);
  let h = '<div class="card" style="margin-bottom:20px"><div style="padding:14px 16px 4px"><div class="sectitle" style="margin:0">Guest readiness</div></div>';
  if(!runs.length){
    h += '<div style="padding:0 16px 10px;font-size:13px;color:var(--muted)">No active readiness checklists. Start one when guests are due.</div>';
    h += '<div style="padding:0 16px 14px;display:flex;gap:6px;flex-wrap:wrap">';
    for(const y of state.yachts) h += '<button class="mini" data-action="readyStart" data-yacht="'+y.id+'">Start for '+esc(y.name)+'</button>';
    h += '</div></div>';
    return h;
  }
  for(const x of runs){
    const run = x.run, done = readinessDone(run), all = run.items.length;
    h += '<div style="padding:4px 16px 12px"><div style="display:flex;align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap"><span class="ydot" style="background:'+x.y.color+'"></span><span class="yname">'+esc(x.y.name)+'</span><span class="tag" style="background:var(--gray-bg)">'+done+'/'+all+'</span>';
    if(done===all) h += '<button class="mini" data-action="readySignOff" data-yacht="'+x.y.id+'" style="color:var(--green);margin-left:auto">Sign off</button>';
    h += '</div>';
    for(const it of run.items){
      h += '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:13px;color:var(--ink2)"><input type="checkbox" data-action="readyToggle" data-yacht="'+x.y.id+'" data-item="'+it.id+'"'+(it.done?" checked":"")+'>'+esc(it.label)+'</label>';
    }
    h += '</div>';
  }
  h += '</div>';
  return h;
}

export function digestText(){
  const d = new Date(); const ds = ymd(d);
  const today = state.tasks.filter(t=>t.date===ds);
  const done = today.filter(t=>t.status==="done");
  const pend = state.tasks.filter(t=>t.requiresApproval && t.approvalStatus==="pending");
  const openF = state.findings.filter(f=>!f.resolved);
  const openW = state.workOrders.filter(w=>w.status!=="signed-off");
  const lines = [];
  lines.push("Interior handover — "+fmtDate(d));
  const flagged = state.tasks.filter(t=>t.status==="flagged");
  lines.push("Flagged ("+flagged.length+"): "+(flagged.length?flagged.map(t=>t.title+" – "+yachtName(t.yachtId)+(t.flagReason?" ("+t.flagReason+")":"")).join("; "):"none"));
  lines.push("Done today ("+done.length+"): "+(done.length?done.slice(0,8).map(t=>t.title).join("; ")+(done.length>8?" …":""):"none"));
  lines.push("Awaiting approval ("+pend.length+"): "+(pend.length?pend.map(t=>t.title).join("; "):"none"));
  lines.push("Open findings ("+openF.length+"): "+(openF.length?openF.slice(0,8).map(f=>f.type+" – "+yachtName(f.yachtId)).join("; "):"none"));
  lines.push("Open work orders ("+openW.length+"): "+(openW.length?openW.slice(0,8).map(w=>w.title+" ["+woStatusLabel(w.status)+"]").join("; "):"none"));
  for(const y of state.yachts){
    const run = readinessRun(y.id);
    const r = run ? (readinessDone(run)+"/"+run.items.length+(run.signedOffAt?" (signed off"+(run.signedOffBy?" by "+personName(run.signedOffBy, run.signedOffBy):"")+")":"")) : "not started";
    const arr = y.nextArrival ? (" · next guests "+y.nextArrival) : "";
    lines.push("Readiness – "+y.name+": "+r+arr);
  }
  return lines.join("\n");
}

export function digestCard(){
  let h = '<div class="card" style="margin-bottom:20px"><div style="padding:14px 16px 4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap"><div class="sectitle" style="margin:0">Daily digest / handover</div><div class="spacer" style="flex:1"></div><button class="mini" data-action="digestCopy">Copy</button><button class="mini" data-action="digestPrint">Print</button></div>';
  h += '<pre style="margin:0;padding:8px 16px 14px;white-space:pre-wrap;font-family:var(--font);font-size:13px;color:var(--ink2);max-height:260px;overflow:auto">'+esc(digestText())+'</pre></div>';
  return h;
}
