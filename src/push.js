// Web Push: subscribe this device, save it for the signed-in user, and show a
// test notification. The private VAPID key never reaches the app.
import { currentUser, isLocalMode } from "./auth.js";
import { supabase } from "./supabase.js";
import { VAPID_PUBLIC_KEY } from "./constants.js";

export const PUSH_FLAG = "pegasus_push_enabled";

// VAPID public keys are base64url; PushManager wants bytes.
export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported() {
  return typeof window !== "undefined" && typeof navigator !== "undefined"
    && "serviceWorker" in navigator && "PushManager" in window
    && "Notification" in window && !!VAPID_PUBLIC_KEY;
}

export function pushPermission() {
  return typeof Notification !== "undefined" ? Notification.permission : "denied";
}

export function pushEnabledFlag() {
  try { return localStorage.getItem(PUSH_FLAG) === "1"; } catch (e) { return false; }
}

// "unsupported" | "blocked" | "on" | "off"
export async function pushStatus() {
  if (!pushSupported()) return "unsupported";
  if (pushPermission() === "denied") return "blocked";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub ? "on" : "off";
  } catch (e) { return "off"; }
}

async function saveSubscription(sub) {
  if (isLocalMode()) return;
  if (!currentUser()) throw new Error("Sign in before turning on notifications.");
  const json = sub.toJSON();
  const keys = json.keys || {};
  const { error } = await supabase.from("push_subscriptions").upsert({
    profile_id: currentUser().id,
    endpoint: json.endpoint,
    p256dh: keys.p256dh || "",
    auth_key: keys.auth || "",
    user_agent: String(navigator.userAgent || "").slice(0, 300),
  }, { onConflict: "endpoint" });
  if (error) throw error;
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("This device or browser does not support notifications.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked. Allow them in the browser settings and try again.");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });
  await saveSubscription(sub);
  try { localStorage.setItem(PUSH_FLAG, "1"); } catch (e) { /* ignore */ }
  return sub;
}

export async function disablePush() {
  let sub = null;
  try {
    const reg = await navigator.serviceWorker.ready;
    sub = await reg.pushManager.getSubscription();
  } catch (e) { /* ignore */ }
  if (sub && !isLocalMode()) {
    try { await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); } catch (e) { /* ignore */ }
  }
  if (sub) { try { await sub.unsubscribe(); } catch (e) { /* ignore */ } }
  try { localStorage.removeItem(PUSH_FLAG); } catch (e) { /* ignore */ }
}

export async function testPush() {
  if (!pushSupported()) throw new Error("This device does not support notifications.");
  if (pushPermission() === "denied") throw new Error("Notifications are blocked in the browser settings.");
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification("Pegasus notifications are on", {
    body: "This device is set up for task alerts.",
    icon: "./icons/icon-192.png",
    data: { url: "./#mytasks" },
  });
}
