import "./styles.css";
import { initEvents } from "./events.js";
import { initInstallPrompt } from "./views/settings.js";
import { ensureAreasState, normalizeSopsAndTasks, seed } from "./data/seed.js";
import { parseYmd } from "./lib/util.js";
import { render } from "./render.js";
import { load, normalizeLoadedState, setState, ui } from "./store.js";
import { getSession, showAuthGate, startSync } from "./sync.js";
import { ensureWeek } from "./tasks.js";

initEvents();
initInstallPrompt();

const hashTab = (location.hash||"").replace("#","");

setState(load() || seed());
normalizeLoadedState();
ensureAreasState();
normalizeSopsAndTasks();
ensureWeek(parseYmd(ui.date));
if(["today","watch","week","work","areas","sops","overview","settings"].indexOf(hashTab)>=0) ui.tab = hashTab;
render();
if(getSession()){
  startSync();
} else if(localStorage.getItem("pegasus_auth_dismissed") !== "1"){
  showAuthGate();
}
window.addEventListener("online", function(){ if(getSession()) startSync(); });
if("serviceWorker" in navigator && location.protocol !== "file:"){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}
