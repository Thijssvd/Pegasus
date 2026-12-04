import { freqLabel, isCabinArea } from "../lib/schedule.js";
import { newId } from "../lib/ids.js";
import { esc } from "../lib/util.js";
import { render } from "../render.js";
import { state, ui, yachtById } from "../store.js";
import { closeModal } from "../ui/modals.js";

export function areaOptions(yachtId,sel){
  let o = '<option value=""'+(sel?"":" selected")+'>— general (no specific area) —</option>';
  if(yachtId && yachtId!=="all"){
    for(const a of state.areas.filter(x=>x.yachtId===yachtId)) o += '<option value="'+a.id+'"'+(sel===a.id?" selected":"")+'>'+esc(a.name)+'</option>';
  }
  return o;
}

export function viewAreas(){
  if(ui.areaId){ const a = state.areas.find(x=>x.id===ui.areaId); if(a) return viewAreaDetail(a); ui.areaId = null; }
  const yachts = ui.yacht==="all" ? state.yachts : state.yachts.filter(y=>y.id===ui.yacht);
  let h = '<div class="toolbar"><h2>Areas &amp; Instructions</h2>';
  h += '<div class="toolbar-row"><span class="tag">'+(ui.yacht==="all"?"All yachts":esc((yachtById(ui.yacht)||{}).name||""))+'</span></div>';
  h += '<p style="font-size:13px;color:var(--muted);margin:-4px 0 18px">Tap an area for setup photos, its SOPs and specific instructions. Use the yacht chips above to focus one boat.</p>';
  for(const y of yachts){
    const areas = state.areas.filter(a=>a.yachtId===y.id);
    h += '<div class="ysec"><div class="yhead"><span class="ydot" style="background:'+y.color+'"></span><span class="yname">'+esc(y.name)+'</span><span class="yprog">'+areas.length+' areas</span><button class="mini" data-action="addArea" data-yacht="'+y.id+'" style="margin-left:8px">+ Area</button></div>';
    for(const g of ["Guest","Crew","Common"]){
      const ga = areas.filter(a=>a.group===g);
      if(!ga.length) continue;
      h += '<div class="sectitle" style="margin:6px 0 8px">'+g+'</div><div class="areagrid">';
      for(const a of ga){
        const sopCount = state.sops.filter(s=>s.areaId===a.id).length;
        const openF = state.findings.filter(f=>f.areaId===a.id && !f.resolved).length;
        const nPhotos = (a.photos||[]).length;
        let meta = sopCount+' SOP'+(sopCount===1?'':'s');
        if(nPhotos) meta += ' · '+nPhotos+' photo'+(nPhotos===1?'':'s');
        if(openF) meta += ' · <span style="color:var(--red)">'+openF+' open</span>';
        h += '<button class="areacard" data-action="openArea" data-id="'+a.id+'"><div class="acname">'+esc(a.name)+'</div><div class="acmeta">'+meta+'</div></button>';
      }
      h += '</div>';
    }
    h += '</div>';
  }
  return h;
}

export function viewAreaDetail(a){
  const y = yachtById(a.yachtId);
  const sops = state.sops.filter(s=>s.areaId===a.id);
  const photos = a.photos || [];
  let h = '<div class="toolbar"><h2>'+esc(a.name)+'</h2>';
  h += '<div class="toolbar-row"><button class="btn lite sm" data-action="closeArea">‹ Areas</button><button class="btn lite sm" data-action="editArea" data-id="'+a.id+'">Edit area</button><button class="btn lite sm" data-action="delArea" data-id="'+a.id+'" style="color:var(--red)">Delete</button></div>';
  h += '</div><div class="card" style="padding:14px 16px;margin-bottom:16px">';
  h += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="tag y">'+esc(y?y.name:"")+'</span><span class="tag">'+esc(a.group)+'</span></div>';
  if(a.spec) h += '<div style="font-size:13px;color:var(--ink2);margin-top:8px">'+esc(a.spec)+'</div>';
  h += '<div class="sectitle" style="margin:12px 0 6px">Note / specific instructions</div>';
  h += '<textarea id="areaNote" data-manager-edit data-area="'+a.id+'" placeholder="Specific cleaning products, quirks, what good looks like..." style="width:100%;min-height:70px;border:1px solid var(--line2);border-radius:9px;padding:9px 11px">'+esc(a.note||"")+'</textarea>';
  h += '</div>';

  h += '<div class="toolbar" style="margin-bottom:10px"><div class="sectitle" style="margin:0">Setup photos</div>';
  h += '<div class="toolbar-row"><input type="file" id="areaPhotoInput" data-area="'+a.id+'" accept="image/*" class="hidden"><button class="btn brass sm" data-action="pickPhoto" data-area="'+a.id+'">+ Add photo</button></div>';
  if(!photos.length){
    h += '<div class="empty" style="margin-bottom:16px">No photos yet — add pictures of how this area should be set up.</div>';
  } else {
    h += '<div class="photogrid" style="margin-bottom:16px">';
    for(const p of photos){
      h += '<figure class="photo"><img data-photo="'+p.id+'"'+(p.path?' data-path="'+esc(p.path)+'"':'')+' alt="'+esc(a.name)+' setup"><button class="photodel" data-action="delPhoto" data-area="'+a.id+'" data-photo="'+p.id+'" title="Remove photo">×</button></figure>';
    }
    h += '</div>';
  }

  h += '<div class="toolbar" style="margin-bottom:10px"><div class="sectitle" style="margin:0">SOPs &amp; instructions</div>';
  h += '<div class="toolbar-row"><button class="btn brass sm" data-action="newSopForArea" data-area="'+a.id+'">+ Add SOP</button></div>';
  if(!sops.length){
    h += '<div class="empty">No SOPs for this area yet.</div>';
  } else {
    h += '<div class="sopgrid">';
    for(const s of sops){
      h += '<div class="sop"><div class="sop-top"><h3>'+esc(s.title)+'</h3><span class="tag freq">'+esc(freqLabel(s))+'</span></div>';
      h += '<div><span class="tag">'+esc(s.category)+'</span>'+(s.dur?' <span class="tag">'+s.dur+' min</span>':'')+'</div>';
      if(s.steps&&s.steps.length) h += '<ol class="steps">'+s.steps.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ol>';
      if(s.materials) h += '<div><div class="lbl">Materials</div><div class="mats">'+esc(s.materials)+'</div></div>';
      if(s.safety) h += '<div><div class="lbl">Safety</div><div class="mats">'+esc(s.safety)+'</div></div>';
      h += '<div class="sm"><button class="mini" data-action="editSop" data-id="'+s.id+'">Edit</button>';
      h += '<button class="mini" data-action="delSop" data-id="'+s.id+'" style="color:var(--red)">Delete</button></div></div>';
    }
    h += '</div>';
  }
  return h;
}

export function openAreaModal(id, presetYacht){
  const a = id ? state.areas.find(x=>x.id===id) : null;
  const yachtId = a ? a.yachtId : (presetYacht || (state.yachts[0]||{}).id);
  let b = '<div class="sheet-hd"><h3>'+(a?"Edit area":"New area")+'</h3><button data-action="closeModal">×</button></div><div class="sheet-bd">';
  b += '<div class="field"><label>Name</label><input id="ar_name" value="'+esc(a?a.name:"")+'" placeholder="e.g. Cabin port aft"></div>';
  b += '<div class="fieldrow">';
  b += '<div class="field"><label>Yacht</label><select id="ar_yacht">';
  for(const y of state.yachts) b += '<option value="'+y.id+'"'+(yachtId===y.id?" selected":"")+'>'+esc(y.name)+'</option>';
  b += '</select></div>';
  b += '<div class="field"><label>Group</label><select id="ar_group">';
  for(const g of ["Guest","Crew","Common"]) b += '<option'+(a&&a.group===g?" selected":"")+'>'+g+'</option>';
  b += '</select></div></div>';
  b += '<div class="field"><label>Details (beds, bathroom, etc.)</label><input id="ar_spec" value="'+esc(a?a.spec:"")+'"></div>';
  b += '<div class="field"><label style="display:flex;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-weight:500"><input type="checkbox" id="ar_cabin"'+((a ? isCabinArea(a) : false)?" checked":"")+'> This is a cabin (gets “per cabin” routines)</label></div>';
  b += '</div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="saveArea" data-id="'+(a?a.id:"")+'">Save area</button></div>';
  document.getElementById("sheet").innerHTML = b;
  document.getElementById("modal").classList.remove("hidden");
  setTimeout(()=>{const t=document.getElementById("ar_name"); if(t)t.focus();},50);
}

export function saveArea(id){
  const name = document.getElementById("ar_name").value.trim();
  if(!name){ alert("Please enter an area name."); return; }
  const yachtId = document.getElementById("ar_yacht").value;
  const group = document.getElementById("ar_group").value;
  const spec = document.getElementById("ar_spec").value.trim();
  if(id){
    const a = state.areas.find(x=>x.id===id);
    if(!a) return;
    a.name = name; a.group = group; a.spec = spec; a.isCabin = document.getElementById("ar_cabin").checked;
    if(a.yachtId !== yachtId){
      a.yachtId = yachtId;
      state.sops.forEach(s=>{ if(s.areaId===a.id) s.yachtId = yachtId; });
    }
  } else {
    state.areas.push({ id:newId(), yachtId, name, group, spec, isCabin: document.getElementById("ar_cabin").checked, note:"", photos:[] });
  }
  closeModal(); render();
}
