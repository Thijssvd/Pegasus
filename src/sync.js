// Temporary cloud sync of the whole app data as one JSON row per user (table app_state).
// Replaced by proper tables in roadmap step 5.
import { renderChat } from "./assistant.js";
import { currentUser } from "./auth.js";
import { render } from "./render.js";
import { normalizeLoadedState, save, setState, state } from "./store.js";
import { supabase } from "./supabase.js";

export let syncState = "off";
export let lastRemoteAt = null;
export let syncTimer = null;
export let pushTimer = null;
export let applyingRemote = false;

export function sessionUser(){ return currentUser(); }

export function syncStatusText(){
  if(!currentUser()) return "Not signed in — data stays on this device";
  if(syncState==="syncing") return "Syncing…";
  if(syncState==="synced") return "Synced"+(lastRemoteAt?" · "+new Date(lastRemoteAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}):"");
  if(syncState==="error") return "Sync error — changes are saved on this device and will retry";
  return "Connected";
}

export function updateSyncStatus(){ const el = document.getElementById("syncStatus"); if(el) el.textContent = syncStatusText(); }

function setSync(s){ syncState = s; updateSyncStatus(); }

export async function syncPull(force){
  const u = currentUser(); if(!u) return false;
  setSync("syncing");
  const { data: row, error } = await supabase.from("app_state").select("data, updated_at").eq("user_id", u.id).maybeSingle();
  if(error){ setSync("error"); throw error; }
  if(!row){ setSync("synced"); return false; }
  const remoteMs = new Date(row.updated_at).getTime();
  const lastMs = lastRemoteAt ? new Date(lastRemoteAt).getTime() : 0;
  if(!force && remoteMs <= lastMs){ setSync("synced"); return false; }
  applyingRemote = true;
  try{
    setState(row.data);
    normalizeLoadedState();
    lastRemoteAt = row.updated_at;
    save();
    render();
    const chat = document.getElementById("chatPanel");
    if(chat && !chat.classList.contains("hidden")) renderChat();
  } finally { applyingRemote = false; }
  setSync("synced");
  return true;
}

export async function syncPush(){
  const u = currentUser(); if(!u) return;
  setSync("syncing");
  const { data, error } = await supabase.from("app_state").upsert({ user_id: u.id, data: state }, { onConflict: "user_id" }).select("updated_at").maybeSingle();
  if(error){ setSync("error"); throw error; }
  if(data && data.updated_at) lastRemoteAt = data.updated_at;
  setSync("synced");
}

export function schedulePush(){
  if(pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(function(){ pushTimer=null; syncPush().catch(function(){ setSync("error"); }); }, 900);
}

// Send any change that is still waiting, e.g. right before signing out.
export async function flushPush(){
  if(!pushTimer) return;
  clearTimeout(pushTimer); pushTimer = null;
  await syncPush();
}

export async function startSync(){
  if(!currentUser()){ setSync("off"); return; }
  setSync("syncing");
  try{
    const had = await syncPull(true);
    if(!had) await syncPush();
    setSync("synced");
    if(!syncTimer) syncTimer = setInterval(function(){ if(currentUser() && navigator.onLine){ syncPull(false).catch(function(){ setSync("error"); }); } }, 8000);
  }catch(e){ setSync("error"); }
}

export function stopSync(){
  if(syncTimer){ clearInterval(syncTimer); syncTimer=null; }
  if(pushTimer){ clearTimeout(pushTimer); pushTimer=null; }
  lastRemoteAt = null;
  syncState="off";
}