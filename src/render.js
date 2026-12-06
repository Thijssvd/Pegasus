import { ensureRange, isCloud } from "./cloud.js";
import { esc, parseYmd } from "./lib/util.js";
import { applyPermissions } from "./perms.js";
import { hydrateAreaPhotos } from "./photos.js";
import { save, state, ui } from "./store.js";
import { ensureWeek } from "./tasks.js";
import { viewAreas } from "./views/areas.js";
import { viewOverview } from "./views/overview.js";
import { viewSettings } from "./views/settings.js";
import { viewSops } from "./views/sops.js";
import { viewToday } from "./views/today.js";
import { viewTrips } from "./views/trips.js";
import { viewWatch } from "./views/watch.js";
import { viewWeek } from "./views/week.js";
import { viewWork } from "./views/work.js";

export function render(){
  if(!state) return;
  if(isCloud()) ensureRange(ui.date);
  ensureWeek(parseYmd(ui.date));
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===ui.tab));

  const yb = document.getElementById("yachtbar");
  let yh = '<button class="ychip'+(ui.yacht==="all"?" active":"")+'" data-action="setYacht" data-yacht="all"><span class="dot" style="color:#c9a24a"></span>All yachts</button>';
  for(const y of state.yachts){
    yh += '<button class="ychip'+(ui.yacht===y.id?" active":"")+'" data-action="setYacht" data-yacht="'+y.id+'"><span class="dot" style="color:'+y.color+'"></span>'+esc(y.name)+'</button>';
  }
  yb.innerHTML = yh;

  const cf = document.getElementById("crewFilter");
  let co = '<option value="all"'+(ui.crew==="all"?" selected":"")+'>All crew</option>';
  co += '<option value="none"'+(ui.crew==="none"?" selected":"")+'>Unassigned</option>';
  for(const c of state.crew) co += '<option value="'+c.id+'"'+(ui.crew===c.id?" selected":"")+'>'+esc(c.name)+'</option>';
  cf.innerHTML = co;

  const v = document.getElementById("view");
  if(ui.tab==="today") v.innerHTML = viewToday();
  else if(ui.tab==="watch") v.innerHTML = viewWatch();
  else if(ui.tab==="week") v.innerHTML = viewWeek();
  else if(ui.tab==="trips") v.innerHTML = viewTrips();
  else if(ui.tab==="work") v.innerHTML = viewWork();
  else if(ui.tab==="areas") v.innerHTML = viewAreas();
  else if(ui.tab==="sops") v.innerHTML = viewSops();
  else if(ui.tab==="overview") v.innerHTML = viewOverview();
  else v.innerHTML = viewSettings();
  applyPermissions(v);
  save();
  hydrateAreaPhotos();
}
