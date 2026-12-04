import { freqLabel, statusLabel } from "./lib/schedule.js";
import { addDays, esc, parseYmd, uid, ymd } from "./lib/util.js";
import { startReadiness } from "./readiness.js";
import { crewById, save, state, ui, yachtById, yachtName } from "./store.js";
import { ensureWeek, reconcileYacht } from "./tasks.js";
import { woStatusLabel } from "./views/work.js";

export function aiSettings(){ if(!state.assistant.settings) state.assistant.settings = {provider:"mock"}; return state.assistant.settings; }

export function aiKey(){ try{ return localStorage.getItem("pegasus_ai_key") || ""; }catch(e){ return ""; } }

export function aiSetKey(k){ try{ localStorage.setItem("pegasus_ai_key", k||""); }catch(e){} }

export function toggleChat(){
  const panel = document.getElementById("chatPanel");
  panel.classList.toggle("hidden");
  if(!panel.classList.contains("hidden")){ renderChat(); const inp = document.getElementById("chatInput"); if(inp) setTimeout(function(){ inp.focus(); }, 50); }
}

export function renderChatAttachments(){
  const box = document.getElementById("chatAttachChips"); if(!box) return;
  const atts = ui.chatAttachments || [];
  box.innerHTML = atts.length ? atts.map(function(a,i){ return '<span class="chip-att">'+esc(a.name)+' <button class="mini" style="padding:0 4px;border:none;background:none" data-action="chatRemoveAtt" data-i="'+i+'">×</button></span>'; }).join("") : "";
}

export function renderChat(){
  const box = document.getElementById("chatMessages"); if(!box) return;
  const sub = document.getElementById("chatSub");
  if(sub){
    const prov = aiSettings().provider || "mock";
    sub.textContent = prov==="gemini" ? (aiKey() ? ("Gemini · "+(aiSettings().model||"gemini-3.5-flash-lite")) : "Gemini selected — add your API key in Settings") : "Built-in offline. Ask, add tasks, log findings.";
  }
  const msgs = state.assistant.messages || [];
  let h = "";
  if(!msgs.length) h += '<div class="chatmsg a"><div class="bubble">Ask me to find something, or say what needs doing. Examples:\n• Add a task to sign off the Alexa interior work by Friday\n• Every weekday at 18:30 prepare the saloon lights and wine setup\n• Log a leak in the starboard guest head on YTL</div></div>';
  for(let i=0;i<msgs.length;i++){
    const m = msgs[i];
    h += '<div class="chatmsg '+(m.role==="user"?"u":"a")+'">';
    if(m.attachments && m.attachments.length) h += m.attachments.map(function(a){ return '<div class="att">'+esc(a.name)+'</div>'; }).join("");
    h += '<div class="bubble">'+esc(m.text||"").replace(/\n/g,"<br>")+'</div>';
    if(m.actions && m.actions.length){
      h += '<div class="actcard">';
      for(const a of m.actions) h += '<div class="actrow">'+esc(describeAction(a))+'</div>';
      h += '<div class="actbtns"><button class="mini" data-action="applyActions" data-msg="'+i+'">Apply</button><button class="mini" data-action="cancelActions" data-msg="'+i+'">Cancel</button></div></div>';
    }
    h += '</div>';
  }
  if(ui.chatBusy) h += '<div class="chatmsg a"><div class="bubble">Thinking…</div></div>';
  box.innerHTML = h;
  box.scrollTop = box.scrollHeight;
  renderChatAttachments();
}

export function describeAction(a){
  const d = a.data || {};
  if(a.type==="createTask") return "Create task: “"+d.title+"” on "+d.date+(d.time?" at "+d.time:"");
  if(a.type==="createRoutine") return "Create routine: “"+d.title+"” — "+(d.freq==="days"?"days "+((d.days||[]).join(",")):d.freq)+(d.time?" at "+d.time:"");
  if(a.type==="logFinding") return "Log finding: "+d.type+" on "+yachtName(d.yachtId);
  if(a.type==="createWork") return "Create work order: “"+d.title+"” on "+yachtName(d.yachtId);
  if(a.type==="setYachtStatus") return "Set "+yachtName(d.yachtId)+" to "+statusLabel(d.status);
  if(a.type==="startReadiness") return "Start guest readiness for "+yachtName(d.yachtId);
  return a.type;
}

export function searchAll(q){
  q = (q||"").toLowerCase().trim().replace(/^(the|a|an)\s+/,""); if(!q) return [];
  const res = [];
  for(const a of state.areas){ if((a.name+" "+(a.spec||"")+" "+(a.note||"")).toLowerCase().includes(q)) res.push({label:a.name, sub:"Area · "+yachtName(a.yachtId)}); }
  for(const s of state.sops){ if((s.title+" "+(s.steps||[]).join(" ")+" "+(s.materials||"")).toLowerCase().includes(q)) res.push({label:s.title, sub:"SOP · "+(s.yachtId==="all"?"All yachts":yachtName(s.yachtId))}); }
  for(const t of state.tasks){ if((t.title+" "+(t.note||"")).toLowerCase().includes(q)) res.push({label:t.title, sub:"Task · "+t.date}); }
  for(const f of state.findings){ if((f.type+" "+(f.note||"")).toLowerCase().includes(q)) res.push({label:f.type+" — "+(f.note||""), sub:"Finding · "+yachtName(f.yachtId)}); }
  for(const w of state.workOrders){ if((w.title+" "+(w.scope||"")).toLowerCase().includes(q)) res.push({label:w.title, sub:"Work order · "+woStatusLabel(w.status)}); }
  return res;
}

export function matchYacht(text){
  const t = (text||"").toLowerCase();
  for(const y of state.yachts){
    const short = y.name.toLowerCase().replace(/[^a-z]/g,"");
    if(t.includes(y.name.toLowerCase()) || t.includes(y.id) || (short.length>3 && t.replace(/[^a-z]/g,"").includes(short))) return y;
  }
  if(t.includes("ytl")) return yachtById("ytl");
  if(t.includes("journey")) return yachtById("journey");
  if(t.includes("alexa")) return yachtById("alexa");
  return null;
}

export function matchArea(text, yachtId){
  const t = (text||"").toLowerCase();
  let best = null;
  for(const a of state.areas){
    if(yachtId && a.yachtId!==yachtId) continue;
    if(t.includes(a.name.toLowerCase())){ if(!best || a.name.length>best.name.length) best = a; }
  }
  return best;
}

export function parseTime(text){
  let m = /([01]?[0-9]|2[0-3])[:.]([0-5][0-9])/.exec(text);
  if(m) return (m[1].length<2?"0":"")+m[1]+":"+m[2];
  m = /([0-9]{1,2})(?::([0-5][0-9]))? ?(am|pm)/i.exec(text);
  if(m){ let hh = parseInt(m[1],10); if(/pm/i.test(m[3]) && hh<12) hh+=12; if(/am/i.test(m[3]) && hh===12) hh=0; return (hh<10?"0":"")+hh+":"+(m[2]||"00"); }
  return "";
}

export function parseDate(text){
  const t = (text||"").toLowerCase();
  if(t.includes("today")) return ymd(new Date());
  if(t.includes("tomorrow")) return ymd(addDays(new Date(),1));
  const days = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  for(let i=0;i<7;i++){
    if(t.includes(days[i])){
      const now = new Date(); let diff = (i - now.getDay() + 7) % 7; if(diff===0) diff=7;
      return ymd(addDays(now,diff));
    }
  }
  return "";
}

export function cleanTitle(text){
  let s = String(text||"");
  s = s.replace(/^(please\s+)?(add|create|make|set up|schedule|remember|remind me|log|put)\b[^a-z0-9]*/i,"");
  s = s.replace(/\b(a|an|the)\s+(task|reminder|routine|job)\b/ig,"");
  s = s.replace(/\bto\s+/i,"");
  s = s.replace(/\s+/g," ").trim();
  if(s) s = s.charAt(0).toUpperCase()+s.slice(1);
  return s || "New task";
}

export const ASSISTANT_TOOLS = [
  { name:"create_task", description:"Create a single one-off task. Use for reminders and things to do by a date/time.", parameters:{ type:"OBJECT", properties:{
    title:{type:"STRING", description:"Short task title"},
    date:{type:"STRING", description:"Date YYYY-MM-DD. Default today."},
    time:{type:"STRING", description:"Time HH:MM in 24-hour format, optional"},
    yacht:{type:"STRING", description:"Yacht name or id"},
    area:{type:"STRING", description:"Area or room name"},
    assignee:{type:"STRING", description:"Crew member name"},
    note:{type:"STRING"}
  }, required:["title"] } },
  { name:"create_routine", description:"Create a recurring routine (SOP). Use for anything that repeats daily, on selected weekdays, weekly or monthly.", parameters:{ type:"OBJECT", properties:{
    title:{type:"STRING"},
    freq:{type:"STRING", enum:["daily","days","weekly","monthly"], description:"days = selected weekdays such as Mon-Fri"},
    days:{type:"ARRAY", items:{type:"INTEGER"}, description:"Weekday numbers 1=Mon ... 7=Sun when freq is days"},
    time:{type:"STRING", description:"Time of day HH:MM, optional"},
    yacht:{type:"STRING", description:"Yacht name or id, or omit for all yachts"},
    area:{type:"STRING", description:"Area or room name"},
    scope:{type:"STRING", enum:["yacht","guestCabin","crewCabin","cabin"], description:"Whether one task for the yacht or one per cabin"},
    when:{type:"STRING", enum:["always","in","guests","noguests","off"], description:"Operating context"},
    steps:{type:"ARRAY", items:{type:"STRING"}},
    requiresApproval:{type:"BOOLEAN"}
  }, required:["title","freq"] } },
  { name:"log_finding", description:"Log a defect, leak, damage or issue as a finding.", parameters:{ type:"OBJECT", properties:{
    yacht:{type:"STRING"},
    area:{type:"STRING"},
    type:{type:"STRING", description:"e.g. Leak, Plumbing, Lighting, Security, Damage, Other"},
    severity:{type:"STRING", enum:["Low","Medium","High"]},
    note:{type:"STRING"}
  }, required:["note"] } },
  { name:"create_work_order", description:"Create a contractor work order that needs sign-off.", parameters:{ type:"OBJECT", properties:{
    title:{type:"STRING"},
    yacht:{type:"STRING"},
    area:{type:"STRING"},
    contractor:{type:"STRING"},
    scope:{type:"STRING"},
    dueDate:{type:"STRING", description:"YYYY-MM-DD"},
    dueTime:{type:"STRING"}
  }, required:["title"] } },
  { name:"set_yacht_status", description:"Set a yacht operating status.", parameters:{ type:"OBJECT", properties:{
    yacht:{type:"STRING"},
    status:{type:"STRING", enum:["in-guests","in-empty","off"]}
  }, required:["yacht","status"] } },
  { name:"start_readiness", description:"Start the guest readiness checklist for a yacht.", parameters:{ type:"OBJECT", properties:{ yacht:{type:"STRING"} }, required:["yacht"] } }
];

export function assistantContext(){
  const lines = [];
  lines.push("You are the Ops Assistant inside a yacht interior management app. Be concise, practical and use British English.");
  lines.push("Today is "+ymd(new Date())+".");
  lines.push("When the user asks you to add, change or schedule something, call the matching function. Do not invent data. If a key detail is missing, ask one short follow-up question, unless a sensible default is obvious (use today and the current yacht filter).");
  lines.push("For information questions, answer from the context below. The storage register (what is inside each cupboard or drawer) is not built yet; say so if asked where a physical item is stored.");
  lines.push("");
  lines.push("YACHTS:");
  for(const y of state.yachts) lines.push("- "+y.name+" (id "+y.id+"), status: "+statusLabel(y.status)+(y.nextArrival?", next guests "+y.nextArrival:""));
  lines.push("CREW: "+state.crew.map(function(c){ return c.name+" ("+(c.role||"crew")+")"; }).join(", "));
  lines.push("");
  lines.push("AREAS BY YACHT:");
  for(const y of state.yachts) lines.push("- "+y.name+": "+state.areas.filter(function(a){return a.yachtId===y.id;}).map(function(a){return a.name;}).join("; "));
  lines.push("");
  lines.push("SOPs / ROUTINES:");
  for(const s of state.sops.slice(0,90)) lines.push("- "+s.title+" | "+freqLabel(s)+" | scope "+s.scope+" | "+(s.areaId?(state.areas.find(function(a){return a.id===s.areaId;})||{}).name||"area":(s.yachtId==="all"?"all yachts":yachtName(s.yachtId))));
  lines.push("");
  const ds = ymd(new Date());
  const today = state.tasks.filter(function(t){ return t.date===ds; });
  lines.push("TODAY'S TASKS ("+today.length+"): "+today.slice(0,40).map(function(t){ return t.title+(t.status==="done"?" [done]":"")+(t.assignee?" ("+(crewById(t.assignee)||{}).name+")":""); }).join("; "));
  const of = state.findings.filter(function(f){ return !f.resolved; });
  lines.push("OPEN FINDINGS ("+of.length+"): "+of.slice(0,20).map(function(f){ return f.type+" - "+yachtName(f.yachtId)+" - "+(f.note||""); }).join("; "));
  const ow = state.workOrders.filter(function(w){ return w.status!=="signed-off"; });
  lines.push("OPEN WORK ORDERS ("+ow.length+"): "+ow.slice(0,20).map(function(w){ return w.title+" ["+woStatusLabel(w.status)+"] - "+yachtName(w.yachtId); }).join("; "));
  return lines.join("\n");
}

export function resolveYachtName(v){
  if(!v) return null;
  const byId = yachtById(v); if(byId) return byId;
  const q = String(v).toLowerCase();
  return state.yachts.find(function(y){ return y.name.toLowerCase()===q; }) || state.yachts.find(function(y){ return y.name.toLowerCase().includes(q) || q.includes(y.name.toLowerCase()) || q===y.id; }) || matchYacht(v);
}

export function resolveAreaName(v, yachtId){
  if(!v) return null;
  const byId = state.areas.find(function(a){ return a.id===v; }); if(byId) return byId;
  const q = String(v).toLowerCase();
  return state.areas.find(function(a){ return (!yachtId || a.yachtId===yachtId) && a.name.toLowerCase().includes(q); }) || null;
}

export function geminiCallsToActions(calls){
  const acts = [];
  for(const c of calls){
    const n = c.name, a = c.args || {};
    if(n==="create_task"){
      const y = resolveYachtName(a.yacht) || (ui.yacht!=="all" ? yachtById(ui.yacht) : state.yachts[0]);
      const ar = resolveAreaName(a.area, y && y.id);
      const cr = a.assignee ? state.crew.find(function(x){ return x.name.toLowerCase().includes(String(a.assignee).toLowerCase()); }) : null;
      acts.push({type:"createTask", data:{title:a.title||"New task", yachtId:(y&&y.id)||(state.yachts[0]||{}).id, areaId:ar?ar.id:null, date:a.date||ymd(new Date()), time:a.time||"", assigneeId:cr?cr.id:null, note:a.note||""}});
    } else if(n==="create_routine"){
      const y = resolveYachtName(a.yacht);
      const ar = resolveAreaName(a.area, y && y.id);
      acts.push({type:"createRoutine", data:{title:a.title||"New routine", freq:a.freq||"days", days:Array.isArray(a.days)?a.days:[1,2,3,4,5], time:a.time||"", scope:a.scope||"yacht", when:a.when||"always", category:"Other", steps:Array.isArray(a.steps)?a.steps:[], requiresApproval:!!a.requiresApproval, yachtId:y?y.id:"all", areaId:ar?ar.id:null}});
    } else if(n==="log_finding"){
      const y = resolveYachtName(a.yacht) || (ui.yacht!=="all" ? yachtById(ui.yacht) : state.yachts[0]);
      const ar = resolveAreaName(a.area, y && y.id);
      acts.push({type:"logFinding", data:{yachtId:(y&&y.id)||(state.yachts[0]||{}).id, areaId:ar?ar.id:null, type:a.type||"Other", severity:a.severity||"Medium", note:a.note||""}});
    } else if(n==="create_work_order"){
      const y = resolveYachtName(a.yacht);
      const ar = resolveAreaName(a.area, y && y.id);
      acts.push({type:"createWork", data:{title:a.title||"Contractor work", yachtId:(y&&y.id)||(state.yachts[0]||{}).id, areaId:ar?ar.id:null, contractor:a.contractor||"", scope:a.scope||"", dueDate:a.dueDate||"", dueTime:a.dueTime||""}});
    } else if(n==="set_yacht_status"){
      const y = resolveYachtName(a.yacht);
      if(y) acts.push({type:"setYachtStatus", data:{yachtId:y.id, status:a.status||"in-guests"}});
    } else if(n==="start_readiness"){
      const y = resolveYachtName(a.yacht);
      if(y) acts.push({type:"startReadiness", data:{yachtId:y.id}});
    }
  }
  return acts;
}

export async function geminiAssistant(text, atts){
  const s = aiSettings();
  const key = aiKey();
  if(!key) return {reply:"Add your Gemini API key in Crew & Settings > AI assistant to use the hosted model. The built-in assistant still works without it."};
  const model = s.model || "gemini-3.5-flash-lite";
  const url = "https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent?key="+encodeURIComponent(key);
  const parts = [];
  if(text) parts.push({text:text});
  for(const a of (atts||[])){
    if(a.dataUrl){
      const m = /^data:([^;]+);base64,(.*)$/.exec(a.dataUrl);
      if(m) parts.push({inlineData:{mimeType:m[1], data:m[2]}});
    }
  }
  if(!parts.length) parts.push({text:"(no text)"});
  const body = {
    systemInstruction:{parts:[{text:assistantContext()}]},
    contents:[{role:"user", parts:parts}],
    tools:[{functionDeclarations:ASSISTANT_TOOLS}],
    generationConfig:{temperature:0.2}
  };
  const ctrl = new AbortController();
  const timer = setTimeout(function(){ try{ctrl.abort();}catch(e){} }, 45000);
  let res = null, lastErr = null;
  for(let attempt=0; attempt<3; attempt++){
    try{ res = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:ctrl.signal}); }
    catch(e){ clearTimeout(timer); return {reply:"Could not reach Gemini ("+(e && e.message ? e.message : "network error")+"). Check the connection and that the key is allowed for browser use."}; }
    if(res.ok) break;
    if((res.status===503 || res.status===429) && attempt<2){
      let wait = 1200*(attempt+1);
      try{ const er = await res.json(); if(er.error && er.error.message) lastErr = er.error.message; }catch(e){}
      await new Promise(function(r){ setTimeout(r, wait); });
      res = null;
      continue;
    }
    break;
  }
  clearTimeout(timer);
  if(!res){
    return {reply:"Gemini is busy right now"+(lastErr?(" ("+lastErr+")"):"")+". Please try again in a moment, or switch the model to gemini-3.5-flash-lite in Crew & Settings."};
  }
  if(!res.ok){
    let msg = res.statusText;
    try{ const er = await res.json(); msg = (er.error && (er.error.message||er.error.status)) || msg; }catch(e){}
    return {reply:"Gemini error ("+res.status+"): "+msg};
  }
  const data = await res.json();
  const cand = data.candidates && data.candidates[0];
  const ps = (cand && cand.content && cand.content.parts) || [];
  let reply = ps.filter(function(p){return p.text;}).map(function(p){return p.text;}).join("\n").trim();
  const calls = ps.filter(function(p){return p.functionCall;}).map(function(p){return p.functionCall;});
  const actions = geminiCallsToActions(calls);
  if(!reply) reply = actions.length ? "I've prepared this. Review and apply:" : "I'm not sure - could you rephrase that?";
  return {reply:reply, actions:actions.length?actions:null};
}

export function mockAssistant(text, atts){
  const t = (text||"").toLowerCase();
  const y = matchYacht(text);
  const ar = matchArea(text, y?y.id:null);
  const attNote = (atts && atts.length) ? ("I received "+atts.length+" file(s): "+atts.map(function(a){return a.name;}).join(", ")+". Reading file contents needs a hosted model; for now tell me what to do with them and I will set it up.\n\n") : "";
  const actions = [];

  if(/(where is|where are|where's|locat|stored|find )/.test(t) && !/(add|create|remind|task|routine)/.test(t)){
    const q = String(text||"").replace(/where is|where are|where's|located|stored|find/ig,"").trim();
    const res = searchAll(q).slice(0,6);
    if(!res.length) return {reply:attNote+"I couldn't find that. Note: the storage register (what's in each cupboard/drawer) isn't built yet, so I can only search areas, SOPs, tasks, findings and notes for now."};
    return {reply:attNote+"Here is what I found for “"+q+"”:\n"+res.map(function(r){ return "• "+r.label+" ("+r.sub+")"; }).join("\n")};
  }
  if(/(what.*(due|today|have|on)|todays tasks|overdue)/.test(t)){
    const ds = ymd(new Date()); const ts = state.tasks.filter(function(x){ return x.date===ds && (ui.yacht==="all"||x.yachtId===ui.yacht); });
    if(!ts.length) return {reply:attNote+"Nothing scheduled for today on the current filter."};
    return {reply:attNote+"Today ("+ts.length+"):\n"+ts.slice(0,14).map(function(x){ return "• "+x.title+(x.assignee?" — "+(crewById(x.assignee)||{}).name:""); }).join("\n")};
  }
  if(/(every|daily|weekly|monthly|weekday|mon-?fri)/.test(t) && /(prepare|set ?up|check|clean|make sure|lights|wine|glass|routine|task)/.test(t)){
    let freq = "days", days = [1,2,3,4,5];
    if(/(weekday|weekdays|mon-?fri)/.test(t)){ freq = "days"; days = [1,2,3,4,5]; }
    else if(/(monthly|every month)/.test(t)){ freq = "monthly"; days = []; }
    else if(/(weekly|every week)/.test(t)){ freq = "weekly"; days = []; }
    else if(/(daily|every day)/.test(t)){ freq = "daily"; days = []; }
    actions.push({type:"createRoutine", data:{title:cleanTitle(text), freq:freq, days:days, time:parseTime(text), scope:"yacht", when:"always", category:"Other"}});
    return {reply:attNote+"I will set this up as a recurring routine. Review and apply:", actions:actions};
  }
  if(/(leak|finding|broken|damage|issue)/.test(t)){
    actions.push({type:"logFinding", data:{yachtId:(y?y.id:(state.yachts[0]||{}).id), areaId:ar?ar.id:null, type:/leak/.test(t)?"Leak":"Other", severity:/(high|urgent|major|bad)/.test(t)?"High":"Medium", note:String(text||"").trim()}});
    return {reply:attNote+"I will log this as a finding. Review and apply:", actions:actions};
  }
  if(/(work order|contractor)/.test(t)){
    actions.push({type:"createWork", data:{title:cleanTitle(text), yachtId:(y?y.id:(state.yachts[0]||{}).id), areaId:ar?ar.id:null, scope:String(text||"").trim()}});
    return {reply:attNote+"I will create a work order to track and sign off. Review and apply:", actions:actions};
  }
  if(/(add|create|remind|task|todo|to-do|remember)/.test(t)){
    const date = parseDate(text) || ymd(new Date());
    const time = parseTime(text);
    const yid = y ? y.id : (ui.yacht!=="all" ? ui.yacht : (state.yachts[0]||{}).id);
    actions.push({type:"createTask", data:{title:cleanTitle(text), yachtId:yid, areaId:ar?ar.id:null, date:date, time:time}});
    return {reply:attNote+"I will add this task for "+date+(time?" at "+time:"")+". Review and apply:", actions:actions};
  }
  if(/(sign ?off|sign-off)/.test(t)){
    actions.push({type:"createWork", data:{title:cleanTitle(text), yachtId:(y?y.id:(state.yachts[0]||{}).id), areaId:ar?ar.id:null, scope:String(text||"").trim()}});
    return {reply:attNote+"I will create a work order to track and sign off. Review and apply:", actions:actions};
  }
  const res = searchAll(text).slice(0,5);
  if(res.length) return {reply:attNote+"I found:\n"+res.map(function(r){ return "• "+r.label+" ("+r.sub+")"; }).join("\n")+"\n\nTell me to add a task, log a finding, or create a routine and I will set it up."};
  return {reply:attNote+"I can help you find things, add tasks, create daily/weekly routines, and log findings or work orders. Try: “Add a task to sign off Alexa interior by Friday” or “Every weekday at 18:30 prepare the saloon lights and wine setup”."};
}

export function applyAssistantActions(actions){
  for(const a of actions){
    const d = a.data || {};
    if(a.type==="createTask"){
      state.tasks.push({id:uid("m"),sopId:null,yachtId:d.yachtId,areaId:d.areaId||null,date:d.date,title:d.title,category:"Other",dur:0,assignee:d.assigneeId||null,status:"todo",note:d.note||"",completedAt:null,dueAt:d.time?(d.date+"T"+d.time):null,requiresApproval:false,approvalStatus:"none",startedAt:null,actualMins:null,source:"assistant"});
    } else if(a.type==="createRoutine"){
      state.sops.push({id:uid("s"),yachtId:d.yachtId||"all",areaId:d.areaId||null,title:d.title,category:d.category||"Other",freq:d.freq||"days",anchor:null,days:Array.isArray(d.days)?d.days:[1,2,3,4,5],time:d.time||"",requiresApproval:!!d.requiresApproval,scope:d.scope||"yacht",when:d.when||"always",dur:30,steps:Array.isArray(d.steps)?d.steps:[],materials:"",safety:""});
    } else if(a.type==="logFinding"){
      state.findings.push({id:uid("f"),date:ymd(new Date()),round:null,yachtId:d.yachtId,areaId:d.areaId||null,type:d.type,severity:d.severity||"Medium",area:"",note:d.note,by:null,at:Date.now(),resolved:false,resolvedAt:null});
    } else if(a.type==="createWork"){
      state.workOrders.push({id:uid("wo"),yachtId:d.yachtId,areaId:d.areaId||null,title:d.title,contractor:d.contractor||"",contact:"",scope:d.scope||"",startDate:"",dueDate:d.dueDate||"",dueTime:d.dueTime||"",invoiceRef:"",status:"scheduled",photos:[],findingIds:[],createdAt:Date.now(),signedOffBy:null,signedOffAt:null});
    } else if(a.type==="setYachtStatus"){
      const y = yachtById(d.yachtId);
      if(y){ y.status = d.status; if(d.status==="in-guests") startReadiness(y.id); reconcileYacht(y.id); }
    } else if(a.type==="startReadiness"){
      if(d.yachtId) startReadiness(d.yachtId, true);
    }
  }
  ensureWeek(parseYmd(ui.date));
}

export async function sendChat(){
  const inp = document.getElementById("chatInput"); if(!inp) return;
  const text = inp.value.trim();
  const atts = (ui.chatAttachments||[]).slice();
  if(!text && !atts.length) return;
  const storeAtts = atts.map(function(a){ return {name:a.name, type:a.type}; });
  state.assistant.messages.push({role:"user", text:text, at:Date.now(), attachments:storeAtts});
  inp.value = ""; ui.chatAttachments = [];
  ui.chatBusy = true; save(); renderChat();
  const provider = (aiSettings().provider || "mock");
  let res;
  try{
    if(provider==="gemini") res = await geminiAssistant(text, atts);
    else if(provider==="openai") res = {reply:"OpenAI is not connected yet. Choose Built-in or Google Gemini in Settings."};
    else res = mockAssistant(text, atts);
  }catch(e){ res = {reply:"Assistant error: "+(e && e.message ? e.message : e)}; }
  ui.chatBusy = false;
  state.assistant.messages.push({role:"assistant", text:res.reply, at:Date.now(), actions:res.actions||null});
  if(state.assistant.messages.length>100) state.assistant.messages = state.assistant.messages.slice(-100);
  save(); renderChat();
}

export function startVoice(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ state.assistant.messages.push({role:"assistant", text:"Voice input isn't supported in this browser. You can type instead.", at:Date.now()}); save(); renderChat(); return; }
  try{
    const rec = new SR(); rec.lang = "en-GB"; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = function(e){ const txt = e.results[0][0].transcript; const inp = document.getElementById("chatInput"); if(inp){ inp.value = (inp.value?inp.value+" ":"")+txt; } };
    rec.onerror = function(){};
    rec.start();
  }catch(e){}
}

export function addChatFiles(files){
  ui.chatAttachments = ui.chatAttachments || [];
  for(const f of files){
    const att = {name:f.name, type:f.type||""};
    if(f.size && f.size > 18*1024*1024){ att.tooBig = true; }
    ui.chatAttachments.push(att);
    if(!att.tooBig){
      const reader = new FileReader();
      reader.onload = function(){ att.dataUrl = reader.result; renderChatAttachments(); };
      reader.readAsDataURL(f);
    }
  }
  renderChatAttachments();
}
