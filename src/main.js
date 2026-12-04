import "./styles.css";
import { updateUserChip } from "./accountEvents.js";
import { currentUser, startAuth } from "./auth.js";
import { KEY } from "./constants.js";
import { ensureAreasState, normalizeSopsAndTasks, seed } from "./data/seed.js";
import { initEvents } from "./events.js";
import { parseYmd } from "./lib/util.js";
import { render } from "./render.js";
import { load, normalizeLoadedState, setState, ui } from "./store.js";
import { flushPush, startSync, stopSync } from "./sync.js";
import { onUsersChange, resetUsers } from "./users.js";
import { ensureWeek } from "./tasks.js";
import { initInstallPrompt } from "./views/settings.js";

initEvents();
initInstallPrompt();

function loadLocalData(){
  setState(load() || seed());
  normalizeLoadedState();
  ensureAreasState();
  normalizeSopsAndTasks();
  ensureWeek(parseYmd(ui.date));
}
loadLocalData();

const TABS = ["today","watch","week","work","areas","sops","overview","settings"];
const hashTab = (location.hash||"").replace("#","");
if(TABS.indexOf(hashTab)>=0) ui.tab = hashTab;

onUsersChange(function(){ if(ui.tab==="settings") render(); });

// Nothing is shown until the person is signed in (or in local development mode).
startAuth({
  onSignedIn(){ updateUserChip(); render(); startSync(); },
  onLocal(){ updateUserChip(); render(); },
  async beforeSignOut(){ await flushPush(); },
  onSignedOut(){
    stopSync();
    resetUsers();
    updateUserChip();
    // Don't leave the previous person's data on a shared device.
    try{ localStorage.removeItem(KEY); }catch(e){}
    loadLocalData();
    document.getElementById("view").innerHTML = "";
  },
});

window.addEventListener("online", function(){ if(currentUser()) startSync(); });
if("serviceWorker" in navigator && location.protocol !== "file:"){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}