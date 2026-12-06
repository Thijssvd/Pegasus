import { ensureRange, isCloud } from "./cloud.js";
import { esc, parseYmd } from "./lib/util.js";
import { syncNav } from "./nav.js";
import { applyPermissions, role } from "./perms.js";
import { hydrateAreaPhotos } from "./photos.js";
import { save, state, ui } from "./store.js";
import { ensureWeek } from "./tasks.js";
import { viewAreas } from "./views/areas.js";
import { viewMyTasks } from "./views/mytasks.js";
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
  const r = role();
  if(ui.tab==="mytasks" && r==="viewer") ui.tab = "today";

  let yh = '<button class="ychip'+(ui.yacht==="all"?" active":"")+'" data-action="setYacht" data-yacht="all" aria-pressed="'+(ui.yacht==="all")+'"><span class="dot" style="color:var(--accent)"></span>All yachts</button>';
  for(const y of state.yachts){
    yh += '<button class="ychip'+(ui.yacht===y.id?" active":"")+'" data-action="setYacht" data-yacht="'+y.id+'" aria-pressed="'+(ui.yacht===y.id)+'"><span class="dot" style="color:'+y.color+'"></span>'+esc(y.name)+'</button>';
  }
  const yb = document.getElementById("yachtbar");
  if(yb) yb.innerHTML = yh;

  const ybs = document.getElementById("yachtbarSide");
  if(ybs){
    let sh = '<button class="side-yacht'+(ui.yacht==="all"?" active":"")+'" data-action="setYacht" data-yacht="all" aria-pressed="'+(ui.yacht==="all")+'"><span class="dot" style="background:var(--accent)"></span><span class="side-yacht-name">All yachts</span></button>';
    for(const y of state.yachts){
      sh += '<button class="side-yacht'+(ui.yacht===y.id?" active":"")+'" data-action="setYacht" data-yacht="'+y.id+'" aria-pressed="'+(ui.yacht===y.id)+'"><span class="dot" style="background:'+y.color+'"></span><span class="side-yacht-name">'+esc(y.name)+'</span></button>';
    }
    ybs.innerHTML = sh;
  }

  const cf = document.getElementById("crewFilter");
  if(cf){
    let co = '<option value="all"'+(ui.crew==="all"?" selected":"")+'>All crew</option>';
    co += '<option value="none"'+(ui.crew==="none"?" selected":"")+'>Unassigned</option>';
    for(const c of state.crew) co += '<option value="'+c.id+'"'+(ui.crew===c.id?" selected":"")+'>'+esc(c.name)+'</option>';
    cf.innerHTML = co;
  }

  const v = document.getElementById("view");
  if(ui.tab==="today") v.innerHTML = viewToday();
  else if(ui.tab==="mytasks") v.innerHTML = viewMyTasks();
  else if(ui.tab==="watch") v.innerHTML = viewWatch();
  else if(ui.tab==="week") v.innerHTML = viewWeek();
  else if(ui.tab==="trips") v.innerHTML = viewTrips();
  else if(ui.tab==="work") v.innerHTML = viewWork();
  else if(ui.tab==="areas") v.innerHTML = viewAreas();
  else if(ui.tab==="sops") v.innerHTML = viewSops();
  else if(ui.tab==="overview") v.innerHTML = viewOverview();
  else v.innerHTML = viewSettings();
  applyPermissions(v);
  syncNav();
  save();
  hydrateAreaPhotos();
}
