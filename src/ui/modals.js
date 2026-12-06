import { newId } from "../lib/ids.js";
import { esc, uid } from "../lib/util.js";
import { isManagerRole } from "../perms.js";
import { render } from "../render.js";
import { findTask, state, ui } from "../store.js";
import { crewOptions } from "../tasks.js";
import { warnIfOnLeave } from "../leave.js";

export function dataAttrs(obj){
  let s = "";
  if(obj){ for(const k in obj){ if(obj[k]!==undefined && obj[k]!==null) s += " data-"+k+'="'+esc(String(obj[k]))+'"'; } }
  return s;
}

let lastFocused = null;
let a11yInit = false;

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function focusableIn(sheet){
  return Array.from(sheet.querySelectorAll(FOCUSABLE)).filter((el) => el.getClientRects().length > 0 || el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);
}

export function initModalA11y(){
  if (a11yInit || typeof document === "undefined") return;
  a11yInit = true;
  document.addEventListener("keydown", (e) => {
    const modal = document.getElementById("modal");
    if (!modal || modal.classList.contains("hidden")) return;
    if (e.key === "Escape") { e.preventDefault(); closeModal(); return; }
    if (e.key !== "Tab") return;
    const sheet = document.getElementById("sheet");
    const items = focusableIn(sheet);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) {
      e.preventDefault(); first.focus();
    }
  });
}

function initialFocus(sheet, focusSel){
  if (focusSel) {
    const el = sheet.querySelector(focusSel);
    if (el) return el;
  }
  return sheet.querySelector(".sheet-bd input:not([type=hidden]), .sheet-bd select, .sheet-bd textarea") ||
    sheet.querySelector('.sheet-ft .btn.lite') ||
    focusableIn(sheet)[0] ||
    sheet;
}

function setBackgroundInert(on){
  document.querySelectorAll(".appshell, .bottomnav").forEach((el) => {
    if (on) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  });
}

export function showSheet(html, focusSel){
  const modal = document.getElementById("modal");
  const sheet = document.getElementById("sheet");
  if (!modal || !sheet) return;
  if (modal.classList.contains("hidden")) lastFocused = document.activeElement;
  sheet.innerHTML = html;
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setBackgroundInert(true);
  sheet.querySelectorAll('.sheet-hd button[data-action="closeModal"]').forEach((b) => {
    if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", "Close");
  });
  const title = sheet.querySelector(".sheet-hd h3");
  if (title) {
    title.id = title.id || "sheetTitle";
    sheet.setAttribute("aria-labelledby", title.id);
  } else {
    sheet.removeAttribute("aria-labelledby");
  }
  sheet.tabIndex = -1;
  setTimeout(() => {
    const el = initialFocus(sheet, focusSel);
    if (!el) return;
    el.focus();
    if (el.select && el.tagName === "INPUT") el.select();
  }, 40);
}

export function openInputModal(o){
  let b = '<div class="sheet-hd"><h3>'+esc(o.title)+'</h3><button data-action="closeModal" aria-label="Close">×</button></div>';
  b += '<div class="sheet-bd"><div class="field"><label>'+esc(o.label||"Value")+'</label>';
  if(o.multiline) b += '<textarea id="im_value" placeholder="'+esc(o.placeholder||"")+'">'+esc(o.value||"")+'</textarea>';
  else b += '<input id="im_value" value="'+esc(o.value||"")+'" placeholder="'+esc(o.placeholder||"")+'">';
  b += '</div></div><div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button>';
  b += '<button class="btn '+(o.danger?'danger':'brass')+'" data-action="'+o.action+'"'+dataAttrs(o.data)+'>'+esc(o.saveLabel||"Save")+'</button></div>';
  showSheet(b, "#im_value");
}

export function openConfirmModal(o){
  let b = '<div class="sheet-hd"><h3>'+esc(o.title)+'</h3><button data-action="closeModal">×</button></div>';
  b += '<div class="sheet-bd"><p style="margin:0;font-size:14px;color:var(--ink2);line-height:1.55">'+esc(o.message)+'</p></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button>';
  b += '<button class="btn '+(o.danger?'danger':'brass')+'" data-action="'+o.action+'"'+dataAttrs(o.data)+'>'+esc(o.confirmLabel||"Confirm")+'</button></div>';
  showSheet(b);
}

export function openCrewModal(id){
  const c = id ? state.crew.find(x=>x.id===id) : null;
  let b = '<div class="sheet-hd"><h3>'+(c?"Edit crew":"Add crew")+'</h3><button data-action="closeModal">×</button></div>';
  b += '<div class="sheet-bd"><div class="field"><label>Name</label><input id="cw_name" value="'+esc(c?c.name:"")+'" placeholder="e.g. Maria"></div>';
  b += '<div class="field"><label>Role</label><input id="cw_role" value="'+esc(c?(c.role||""):"Interior")+'" placeholder="e.g. Interior / Stewardess"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveCrew" data-id="'+(c?c.id:"")+'">Save</button></div>';
  showSheet(b, "#cw_name");
}

export function saveCrew(id){
  const name = document.getElementById("cw_name").value.trim();
  const role = document.getElementById("cw_role").value.trim();
  if(!name) return;
  if(id){ const c = state.crew.find(x=>x.id===id); if(c){ c.name = name; c.role = role; } }
  else { state.crew.push({id:uid("c"), name:name, role:role||"Interior"}); }
  closeModal(); render();
}

export function closeModal(){
  const modal = document.getElementById("modal");
  const sheet = document.getElementById("sheet");
  if (!modal || !sheet) return;
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  sheet.innerHTML = "";
  document.body.classList.remove("modal-open");
  setBackgroundInert(false);
  if (lastFocused && document.contains(lastFocused) && typeof lastFocused.focus === "function") {
    lastFocused.focus();
  }
  lastFocused = null;
}

export function addManualTask(){
  const yid = ui.yacht!=="all" ? ui.yacht : "";
  let b = '<div class="sheet-hd"><h3>Add task</h3><button data-action="closeModal" aria-label="Close">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label for="im_value">Task</label><input id="im_value" placeholder="e.g. Replace bathroom sealant"></div>';
  b += '<div class="fieldrow"><div class="field"><label for="at_yacht">Yacht</label><select id="at_yacht">'+(yid?'':'<option value="">— choose yacht —</option>');
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(yid===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div><div class="field"><label for="at_date">Date</label><input type="date" id="at_date" value="'+esc(ui.date)+'"></div></div>';
  b += '<div class="fieldrow"><div class="field"><label for="at_assign">Assign to</label><select id="at_assign">'+crewOptions(null)+'</select></div>';
  b += '<div class="field"><label for="at_prio">Priority</label><select id="at_prio"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></div></div>';
  b += '<div class="field"><label for="at_time">Due time (optional)</label><input type="time" id="at_time"></div>';
  b += '<div class="field"><label for="at_remind">Remind me (optional)</label><input type="datetime-local" id="at_remind"></div>';
  b += '<div id="atMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="doAddTask">Add task</button></div>';
  showSheet(b, "#im_value");
}

export function doAddTask(){
  const title = document.getElementById("im_value").value.trim();
  const msg = (t)=>{ const el = document.getElementById("atMsg"); if(el) el.textContent = t; };
  if(!title){ msg("Describe the task."); return; }
  const ysel = document.getElementById("at_yacht");
  const yid = ysel ? ysel.value : (ui.yacht==="all" ? "" : ui.yacht);
  if(!yid){ msg("Choose the yacht."); return; }
  const date = (document.getElementById("at_date")||{}).value || ui.date;
  const assignee = (document.getElementById("at_assign")||{}).value||null;
  const prio = (document.getElementById("at_prio")||{}).value||"normal";
  const time = (document.getElementById("at_time")||{}).value||"";
  const remind = (document.getElementById("at_remind")||{}).value||"";
  state.tasks.push({id:newId(),sopId:null,yachtId:yid,date:date,title:title,category:"Other",dur:0,priority:prio,assignee:assignee,status:"todo",note:"",completedAt:null,dueAt: time ? date+"T"+time : null,reminderAt: remind ? new Date(remind).toISOString() : null,source:"manual",steps:[]});
  closeModal(); render();
  if(assignee) warnIfOnLeave(assignee, date);
}

function localInput(iso){
  if(!iso) return "";
  const d = new Date(iso);
  if(isNaN(d.getTime())) return "";
  const p = (n)=>String(n).padStart(2,"0");
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes());
}

export function openTaskModal(id){  const t = findTask(id); if(!t) return;
  let b = '<div class="sheet-hd"><h3>Edit task</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label>Task</label><input id="et_title" value="'+esc(t.title||"")+'"></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Yacht</label><select id="et_yacht"'+(isManagerRole()?'':' disabled')+'>';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(t.yachtId===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div>';
  b += '<div class="field"><label>Date</label><input type="date" id="et_date" value="'+esc(t.date||"")+'"></div>';
  b += '</div>';
  b += '<div class="field"><label>Assign to</label><select id="et_assign">'+crewOptions(t.assignee)+'</select></div>';
  b += '<div class="fieldrow"><div class="field"><label>Priority</label><select id="et_prio">';
  for(const [v,l] of [["normal","Normal"],["high","High"],["low","Low"]]) b += '<option value="'+v+'"'+((t.priority||"normal")===v?" selected":"")+'>'+l+'</option>';
  b += '</select></div><div class="field"><label>Due time</label><input type="time" id="et_time" value="'+esc(t.dueAt?String(t.dueAt).slice(11,16):"")+'"></div></div>';
  b += '<div class="field"><label>Remind me</label><input type="datetime-local" id="et_remind" value="'+esc(localInput(t.reminderAt))+'"></div>';
  b += '<div class="field"><label>Note</label><textarea id="et_note" placeholder="Optional note">'+esc(t.note||"")+'</textarea></div>';
  b += '</div><div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button>';
  b += '<button class="btn brass" data-action="doEditTask" data-id="'+t.id+'">Save</button></div>';
  showSheet(b, "#et_title");
}

export function doEditTask(id){
  const t = findTask(id); if(!t) return;
  const title = document.getElementById("et_title").value.trim();
  if(!title) return;
  t.title = title;
  t.yachtId = document.getElementById("et_yacht").value;
  t.date = document.getElementById("et_date").value || t.date;
  t.assignee = document.getElementById("et_assign").value || null;
  t.priority = (document.getElementById("et_prio")||{}).value || "normal";
  const time = (document.getElementById("et_time")||{}).value || "";
  t.dueAt = time ? t.date + "T" + time : null;
  const remind = (document.getElementById("et_remind")||{}).value || "";
  const nextReminder = remind ? new Date(remind).toISOString() : null;
  if(nextReminder !== t.reminderAt) t.reminderSentAt = null;
  t.reminderAt = nextReminder;
  t.note = document.getElementById("et_note").value.trim();
  closeModal(); render();
  if(t.assignee) warnIfOnLeave(t.assignee, t.date);
}
