import { renderChat } from "./assistant.js";
import { AUTH_KEY, SUPA_KEY, SUPA_URL } from "./constants.js";
import { render } from "./render.js";
import { normalizeLoadedState, save, setState, state } from "./store.js";

export let syncState = "off";

export let lastRemoteAt = null;

export let syncTimer = null;

export let pushTimer = null;

export let applyingRemote = false;

export function getSession(){ try{ return JSON.parse(localStorage.getItem(AUTH_KEY)||"null"); }catch(e){ return null; } }

export function setSession(s){ try{ if(s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY); }catch(e){} }

export function sessionUser(){ const s = getSession(); return s && s.user ? s.user : null; }

export function syncStatusText(){
  const s = getSession(); if(!s) return "Not connected — data stays on this device";
  if(syncState==="syncing") return "Syncing…";
  if(syncState==="synced") return "Synced"+(lastRemoteAt?" · "+new Date(lastRemoteAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}):"");
  if(syncState==="error") return "Sync error — changes saved on this device";
  return "Connected as "+(s.user.email||"account");
}

export function updateSyncStatus(){ const el = document.getElementById("syncStatus"); if(el) el.textContent = syncStatusText(); }

export async function ensureToken(){
  let s = getSession(); if(!s) return null;
  const now = Math.floor(Date.now()/1000);
  if(!s.expires_at || s.expires_at - now < 60){
    try{
      const res = await fetch(SUPA_URL+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPA_KEY},body:JSON.stringify({refresh_token:s.refresh_token})});
      if(!res.ok) return null;
      const d = await res.json();
      d.expires_at = Math.floor(Date.now()/1000) + (d.expires_in||3600);
      if(!d.user && s.user) d.user = s.user;
      setSession(d); s = d;
    }catch(e){ return s; }
  }
  return s;
}

export async function syncPull(force){
  const s = await ensureToken(); if(!s) return false;
  syncState = "syncing"; updateSyncStatus();
  const res = await fetch(SUPA_URL+"/rest/v1/app_state?user_id=eq."+encodeURIComponent(s.user.id)+"&select=data,updated_at",{headers:{"apikey":SUPA_KEY,"Authorization":"Bearer "+s.access_token}});
  if(!res.ok){ syncState="error"; updateSyncStatus(); throw new Error("sync pull "+res.status); }
  const rows = await res.json();
  if(!rows.length){ syncState="synced"; updateSyncStatus(); return false; }
  const row = rows[0];
  const remoteMs = new Date(row.updated_at).getTime();
  const lastMs = lastRemoteAt ? new Date(lastRemoteAt).getTime() : 0;
  if(!force && remoteMs <= lastMs){ syncState="synced"; updateSyncStatus(); return false; }
  applyingRemote = true;
  setState(row.data);
  normalizeLoadedState();
  lastRemoteAt = row.updated_at;
  save();
  render();
  if(!document.getElementById("chatPanel").classList.contains("hidden")) renderChat();
  applyingRemote = false;
  syncState="synced"; updateSyncStatus();
  return true;
}

export async function syncPush(){
  const s = await ensureToken(); if(!s) return;
  syncState = "syncing"; updateSyncStatus();
  const res = await fetch(SUPA_URL+"/rest/v1/app_state?on_conflict=user_id",{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPA_KEY,"Authorization":"Bearer "+s.access_token,"Prefer":"resolution=merge-duplicates,return=representation"},body:JSON.stringify([{user_id:s.user.id, data:state}])});
  if(!res.ok){ syncState="error"; updateSyncStatus(); throw new Error("sync push "+res.status); }
  try{ const rows = await res.json(); if(rows && rows[0] && rows[0].updated_at) lastRemoteAt = rows[0].updated_at; }catch(e){}
  syncState="synced"; updateSyncStatus();
}

export function schedulePush(){
  if(pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(function(){ pushTimer=null; syncPush().catch(function(){ syncState="error"; updateSyncStatus(); }); }, 900);
}

export async function startSync(){
  if(!getSession()){ syncState="off"; updateSyncStatus(); return; }
  syncState="syncing"; updateSyncStatus();
  try{
    const had = await syncPull(true);
    if(!had) await syncPush();
    syncState="synced"; updateSyncStatus();
    if(!syncTimer) syncTimer = setInterval(function(){ if(sessionUser() && navigator.onLine){ syncPull(false).catch(function(){ syncState="error"; updateSyncStatus(); }); } }, 8000);
  }catch(e){ syncState="error"; updateSyncStatus(); }
}

export function stopSync(){ if(syncTimer){ clearInterval(syncTimer); syncTimer=null; } if(pushTimer){ clearTimeout(pushTimer); pushTimer=null; } syncState="off"; }

export async function supaSignIn(email,password){
  const res = await fetch(SUPA_URL+"/auth/v1/token?grant_type=password",{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPA_KEY},body:JSON.stringify({email:email,password:password})});
  const d = await res.json();
  if(!res.ok) throw new Error(d.error_description || d.msg || d.message || "Sign in failed");
  d.expires_at = Math.floor(Date.now()/1000) + (d.expires_in||3600);
  setSession(d);
  return d;
}

export async function supaSignUp(email,password){
  const res = await fetch(SUPA_URL+"/auth/v1/signup",{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPA_KEY},body:JSON.stringify({email:email,password:password})});
  const d = await res.json();
  if(!res.ok) throw new Error(d.error_description || d.msg || d.message || "Could not create account");
  if(d.session){ d.session.expires_at = Math.floor(Date.now()/1000) + (d.session.expires_in||3600); setSession(d.session); return {confirmed:true}; }
  return {confirmed:false};
}

export function showAuthGate(){ const g = document.getElementById("authGate"); if(g) g.classList.remove("hidden"); }

export function hideAuthGate(){ const g = document.getElementById("authGate"); if(g) g.classList.add("hidden"); }

export function setAuthMsg(t){ const el = document.getElementById("authMsg"); if(el) el.textContent = t||""; }

export async function doAuthSignIn(){
  const email = (document.getElementById("authEmail")||{}).value||"";
  const pass = (document.getElementById("authPass")||{}).value||"";
  if(!email || !pass){ setAuthMsg("Enter your email and password."); return; }
  setAuthMsg("Signing in…");
  try{
    await supaSignIn(email.trim(), pass);
    setAuthMsg(""); hideAuthGate();
    try{ localStorage.setItem("pegasus_auth_dismissed","0"); }catch(e){}
    await startSync(); render();
  }catch(e){ setAuthMsg(e.message||"Sign in failed"); }
}

export async function doAuthSignUp(){
  const email = (document.getElementById("authEmail")||{}).value||"";
  const pass = (document.getElementById("authPass")||{}).value||"";
  if(!email || !pass){ setAuthMsg("Enter an email and a password (6+ characters)."); return; }
  setAuthMsg("Creating account…");
  try{
    const r = await supaSignUp(email.trim(), pass);
    if(r.confirmed){ hideAuthGate(); await startSync(); render(); }
    else setAuthMsg("Account created. Check your email to confirm, then sign in.");
  }catch(e){ setAuthMsg(e.message||"Could not create account"); }
}

export function doAuthOffline(){ try{ localStorage.setItem("pegasus_auth_dismissed","1"); }catch(e){} hideAuthGate(); }

export function doAuthSignOut(){ setSession(null); stopSync(); render(); }
