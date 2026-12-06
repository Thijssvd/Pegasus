// Sign-in, invite/reset links, and the screens shown before the app opens.
// Everyone must sign in; new people join through an invite link from the manager.
import { supabase, linkInfo } from "./supabase.js";
import { authErrorMessage, validatePassword, ROLE_LABELS } from "./lib/authlink.js";
import { esc } from "./lib/util.js";

let session = null;
let profile = null;
let hooks = { onSignedIn() {}, onSignedOut() {}, onLocal() {} };

// Local demo mode without an account exists only in development builds (npm run dev, tests).
export const LOCAL_KEY = "pegasus_dev_local";
export const localModeAllowed = () => !!import.meta.env.DEV;
export const isLocalMode = () => localModeAllowed() && localStorage.getItem(LOCAL_KEY) === "1";

export const currentUser = () => (session && session.user) || null;
export const currentProfile = () => profile;
export const isManager = () => !!(profile && profile.active && profile.role === "manager");
export function setProfileName(name) { if (profile) profile.full_name = name; }

const gate = () => document.getElementById("authGate");
const card = () => document.getElementById("authCard");
function showGate(html, focusSel) {
  card().innerHTML = '<div class="brand auth-brand"><span class="brand-mark" aria-hidden="true">P</span><span class="brand-text">Pegasus<small>Interior Ops</small></span></div>' + html;
  gate().classList.remove("hidden");
  document.body.classList.add("gated");
  if (focusSel) setTimeout(() => { const el = document.querySelector(focusSel); if (el) el.focus(); }, 50);
}
function hideGate() { gate().classList.add("hidden"); document.body.classList.remove("gated"); }
function setMsg(text, kind) {
  const el = document.getElementById("authMsg");
  if (el) { el.textContent = text || ""; el.className = "authmsg" + (kind ? " " + kind : ""); }
}
function busy(on) { card().querySelectorAll("button,input").forEach((b) => { b.disabled = !!on; }); }
function cleanUrl() { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ } }

export function showSignIn(message, kind) {
  let h = "<h3>Sign in</h3>";
  h += '<p class="authsub">Use the email address your manager invited.</p>';
  h += '<form id="authForm" data-form="signin" novalidate>';
  h += '<div class="field"><label for="authEmail">Email</label><input id="authEmail" type="email" autocomplete="username" inputmode="email" placeholder="you@example.com" required></div>';
  h += '<div class="field"><label for="authPass">Password</label><input id="authPass" type="password" autocomplete="current-password" placeholder="Password" required></div>';
  h += '<div id="authMsg" class="authmsg" role="alert"></div>';
  h += '<div class="authbtns"><button class="btn brass" type="submit">Sign in</button>';
  h += '<button class="linkbtn" type="button" data-action="authForgot">Forgot password?</button></div>';
  if (localModeAllowed()) h += '<div class="authbtns"><button class="btn lite" type="button" data-action="authLocal">Continue without account (development only)</button></div>';
  h += "</form>";
  showGate(h, "#authEmail");
  if (message) setMsg(message, kind);
}

function showSetPassword(kind) {
  const invite = kind === "invite";
  let h = "<h3>" + (invite ? "Welcome aboard" : "Set a new password") + "</h3>";
  h += '<p class="authsub">' + (invite ? "Choose a password to finish setting up your account." : "Choose a new password for " + esc((currentUser() || {}).email || "your account") + ".") + "</p>";
  h += '<form id="authForm" data-form="setpw" data-kind="' + (invite ? "invite" : "recovery") + '" novalidate>';
  if (invite) h += '<div class="field"><label for="authName">Your name</label><input id="authName" autocomplete="name" value="' + esc((profile && profile.full_name) || "") + '" placeholder="e.g. Sophie"></div>';
  h += '<input type="email" autocomplete="username" value="' + esc((currentUser() || {}).email || "") + '" hidden>';
  h += '<div class="field"><label for="authNewPass">New password</label><input id="authNewPass" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>';
  h += '<div class="field"><label for="authNewPass2">Repeat password</label><input id="authNewPass2" type="password" autocomplete="new-password"></div>';
  h += '<div id="authMsg" class="authmsg" role="alert"></div>';
  h += '<div class="authbtns"><button class="btn brass" type="submit">' + (invite ? "Save and open Pegasus" : "Save password") + "</button></div></form>";
  showGate(h, invite ? "#authName" : "#authNewPass");
}

function showInactive() {
  let h = "<h3>Account not active</h3>";
  h += '<p class="authsub">You are signed in as <b>' + esc((currentUser() || {}).email || "") + "</b>, but this account hasn't been activated, or it was switched off. Ask your manager to activate it.</p>";
  h += '<div class="authbtns"><button class="btn brass" data-action="authRetry">Try again</button><button class="btn lite" data-action="authSignOut">Sign out</button></div>';
  showGate(h);
}

function showLoadError(err) {
  let h = "<h3>Can't reach Pegasus</h3>";
  h += '<p class="authsub">' + esc(authErrorMessage(err)) + "</p>";
  h += '<div class="authbtns"><button class="btn brass" data-action="authRetry">Try again</button><button class="btn lite" data-action="authSignOut">Sign out</button></div>';
  showGate(h);
}

async function loadProfile() {
  const uid = currentUser() && currentUser().id;
  if (!uid) return null;
  const { data, error } = await supabase.from("profiles").select("id, full_name, email, role, active").eq("id", uid).maybeSingle();
  if (error) throw error;
  return data;
}

async function enter() {
  try { profile = await loadProfile(); }
  catch (e) { showLoadError(e); return; }
  if (!profile || !profile.active) { showInactive(); return; }
  hideGate();
  hooks.onSignedIn(profile);
}

export async function startAuth(h) {
  hooks = { ...hooks, ...h };
  gate().addEventListener("submit", onSubmit);
  supabase.auth.onAuthStateChange((event, s) => {
    if (event === "SIGNED_OUT") {
      const had = !!session;
      session = null; profile = null;
      if (had) { hooks.onSignedOut(); showSignIn("You have been signed out."); }
    } else if (s) {
      session = s;
    }
  });

  let data;
  try { ({ data } = await supabase.auth.getSession()); }
  catch (e) { showLoadError(e); return; }
  session = data.session;

  if (linkInfo.error && !session) { cleanUrl(); showSignIn(authErrorMessage(linkInfo.error), "error"); return; }
  if (!session) {
    if (isLocalMode()) { hideGate(); hooks.onLocal(); return; }
    showSignIn();
    return;
  }
  if (linkInfo.type === "invite" || linkInfo.type === "recovery") {
    cleanUrl();
    try { profile = await loadProfile(); } catch (e) { /* name field just stays empty */ }
    showSetPassword(linkInfo.type);
    return;
  }
  await enter();
}

async function onSubmit(e) {
  const form = e.target.closest("#authForm");
  if (!form) return;
  e.preventDefault();
  if (form.dataset.form === "signin") await doSignIn();
  else if (form.dataset.form === "setpw") await doSetPassword(form.dataset.kind);
}

export async function doSignIn() {
  const email = (document.getElementById("authEmail").value || "").trim();
  const password = document.getElementById("authPass").value || "";
  if (!email || !password) { setMsg("Enter your email and password.", "error"); return; }
  busy(true); setMsg("Signing in…");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  busy(false);
  if (error) { setMsg(authErrorMessage(error), "error"); return; }
  session = data.session;
  localStorage.removeItem(LOCAL_KEY);
  await enter();
}

export async function doSetPassword(kind) {
  const pw = document.getElementById("authNewPass").value;
  const pw2 = document.getElementById("authNewPass2").value;
  const nameEl = document.getElementById("authName");
  const name = nameEl ? nameEl.value.trim() : "";
  const problem = validatePassword(pw, pw2) || (nameEl && !name ? "Enter your name." : null);
  if (problem) { setMsg(problem, "error"); return; }
  busy(true); setMsg("Saving…");
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) { busy(false); setMsg(authErrorMessage(error), "error"); return; }
  if (kind === "invite" && name) {
    await supabase.from("profiles").update({ full_name: name }).eq("id", currentUser().id);
  }
  busy(false);
  await enter();
}

export function doForgot() {
  setMsg("Ask your manager to send you a new login link (Crew & Settings → Users & access). Open it to choose a new password.", "info");
}

export async function doSignOut() {
  const wasLocal = isLocalMode();
  try { await hooks.beforeSignOut?.(); } catch (e) { /* still sign out */ }
  localStorage.removeItem(LOCAL_KEY);
  const had = !!session;
  session = null; profile = null;           // set first so the SIGNED_OUT event does not repeat this
  try { await supabase.auth.signOut({ scope: "local" }); } catch (e) { /* local session is cleared anyway */ }
  if (had || wasLocal) hooks.onSignedOut();
  showSignIn(wasLocal ? "" : "You have been signed out.");
}

export function doLocal() {
  if (!localModeAllowed()) return;
  localStorage.setItem(LOCAL_KEY, "1");
  hideGate();
  hooks.onLocal();
}

export async function doRetry() {
  const { data } = await supabase.auth.getSession();
  session = data.session;
  if (!session) { showSignIn(); return; }
  await enter();
}

export function roleLabel(role) { return ROLE_LABELS[role] || role; }