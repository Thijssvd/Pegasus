import "./styles.css";
import { updateUserChip } from "./accountEvents.js";
import { isLocalMode, startAuth } from "./auth.js";
import { flush, isCloud, reload, startCloud, stopCloud, toast, friendlyError } from "./cloud.js";
import { KEY } from "./constants.js";
import { ensureAreasState, normalizeSopsAndTasks, seed } from "./data/seed.js";
import { initEvents } from "./events.js";
import { parseYmd } from "./lib/util.js";
import { generateTurnoversLocal } from "./turnovers.js";
import { render } from "./render.js";
import { load, normalizeLoadedState, setState, ui } from "./store.js";
import { ensureWeek, setGenerationAllowed } from "./tasks.js";
import { onUsersChange, resetUsers } from "./users.js";
import { initInstallPrompt } from "./views/settings.js";

initEvents();
initInstallPrompt();

// Routine tasks are created by the nightly server job (generate_tasks, 14 days
// ahead). Local development still creates them on the device so the demo works.
setGenerationAllowed(() => isLocalMode());

function loadLocalData(){
  setState(load() || seed());
  normalizeLoadedState();
  ensureAreasState();
  normalizeSopsAndTasks();
  ensureWeek(parseYmd(ui.date));
  generateTurnoversLocal();
}

const TABS = ["today","mytasks","watch","week","trips","work","areas","sops","overview","settings"];
const hashTab = (location.hash||"").replace("#","");
if(TABS.indexOf(hashTab)>=0) ui.tab = hashTab;

onUsersChange(function(){ if(ui.tab==="settings") render(); });

function showLoading(text){
  document.getElementById("view").innerHTML = '<div class="empty" style="margin-top:24px">'+text+'</div>';
}

// Nothing is shown until the person is signed in (or in local development mode).
startAuth({
  async onSignedIn(profile){
    if(profile && profile.role==="crew" && !location.hash) ui.tab = "mytasks";
    updateUserChip();
    showLoading("Loading the fleet…");
    try{
      await startCloud({ render });
      render();
    }catch(e){
      showLoading("Couldn't load the fleet: "+friendlyError(e)+' <button class="mini" data-action="retryLoad">Try again</button>');
    }
  },
  onLocal(){ loadLocalData(); updateUserChip(); render(); },
  async beforeSignOut(){ try{ await flush(); }catch(e){ /* sign out anyway */ } },
  onSignedOut(){
    stopCloud();
    resetUsers();
    updateUserChip();
    try{ localStorage.removeItem(KEY); }catch(e){}
    setState(null);
    document.getElementById("view").innerHTML = "";
  },
});

document.addEventListener("click", (e)=>{
  if(e.target.closest('[data-action="retryLoad"]')){ showLoading("Loading the fleet…"); startCloud({ render }).then(render).catch((err)=>{ showLoading("Couldn't load the fleet: "+friendlyError(err)+' <button class="mini" data-action="retryLoad">Try again</button>'); toast(friendlyError(err),"error"); }); }
});
window.addEventListener("online", function(){ if(isCloud()) reload(); });
if("serviceWorker" in navigator && location.protocol !== "file:"){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}
