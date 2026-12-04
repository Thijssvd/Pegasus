// Users & access (manager only): list, invite, role, activate/deactivate, login links.
import { supabase } from "./supabase.js";
import { authErrorMessage } from "./lib/authlink.js";

export const usersState = { list: null, loading: false, error: null };
let onChange = () => {};
export function onUsersChange(fn) { onChange = fn; }

export async function loadUsers(force) {
  if (usersState.loading) return;
  if (!force && (usersState.list || usersState.error)) return;
  usersState.loading = true;
  const { data, error } = await supabase.rpc("admin_list_users");
  usersState.loading = false;
  if (error) { usersState.error = authErrorMessage(error); }
  else { usersState.list = data || []; usersState.error = null; }
  onChange();
}

export function resetUsers() { usersState.list = null; usersState.error = null; usersState.loading = false; }

async function callAdmin(body) {
  const redirect_to = location.origin + location.pathname;
  const { data, error } = await supabase.functions.invoke("admin-users", { body: { ...body, redirect_to } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* keep generic */ }
    throw new Error(msg);
  }
  if (!data || !data.ok) throw new Error((data && data.error) || "Something went wrong");
  return data;
}

export async function inviteUser({ email, full_name, role }) {
  const r = await callAdmin({ action: "invite", email, full_name, role });
  await loadUsers(true);
  return r;
}

export const loginLink = (user_id) => callAdmin({ action: "link", user_id });

async function updateProfile(id, patch) {
  const { error } = await supabase.from("profiles").update(patch).eq("id", id);
  if (error) throw new Error(authErrorMessage(error));
  await loadUsers(true);
}
export const setUserRole = (id, role) => updateProfile(id, { role });
export const setUserActive = (id, active) => updateProfile(id, { active });
export async function setMyName(id, full_name) {
  const { error } = await supabase.from("profiles").update({ full_name }).eq("id", id);
  if (error) throw new Error(authErrorMessage(error));
  if (usersState.list) await loadUsers(true);
}