// Click/change handlers for sign-in, "Your account" and "Users & access".
import { currentProfile, currentUser, doForgot, doLocal, doRetry, doSignOut, setProfileName } from "./auth.js";
import { authErrorMessage, validatePassword } from "./lib/authlink.js";
import { render } from "./render.js";
import { ui } from "./store.js";
import { supabase } from "./supabase.js";
import { closeModal, openConfirmModal, openInputModal } from "./ui/modals.js";
import { inviteUser, loadUsers, loginLink, setMyName, setUserActive, setUserRole } from "./users.js";
import { openChangePasswordModal, openInviteModal, showLinkModal } from "./views/account.js";

const msg = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text || ""; };
const setBusy = (el, on, label) => { if (!el) return; if (on) { el.dataset.label = el.textContent; el.textContent = label || "Working…"; el.disabled = true; } else { el.textContent = el.dataset.label || el.textContent; el.disabled = false; } };

export function updateUserChip() {
  const el = document.getElementById("userChip"); if (!el) return;
  const p = currentProfile();
  if (p) {
    const name = p.full_name || (currentUser() || {}).email || "Account";
    el.textContent = name;
    el.dataset.initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "P";
    el.title = name;
    el.setAttribute("aria-label", "Your account — " + name);
    el.classList.remove("hidden");
  }
  else el.classList.add("hidden");
}

export function handleAccountClick(a, el) {
  switch (a) {
    case "authForgot": doForgot(); return true;
    case "authLocal": doLocal(); return true;
    case "authRetry": doRetry(); return true;
    case "authSignOut": doSignOut(); return true;
    case "openAccount":
      ui.tab = "settings"; render();
      setTimeout(() => { const s = document.getElementById("account"); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30);
      return true;
    case "reloadUsers": loadUsers(true); return true;

    case "editMyName": {
      const p = currentProfile(); if (!p) return true;
      openInputModal({ title: "Your name", label: "Name shown to the team", value: p.full_name || "", action: "doEditMyName" });
      return true;
    }
    case "doEditMyName": {
      const v = document.getElementById("im_value").value.trim();
      if (!v) return true;
      setBusy(el, true, "Saving…");
      setMyName(currentUser().id, v)
        .then(() => { setProfileName(v); updateUserChip(); closeModal(); render(); })
        .catch((e) => { setBusy(el, false); alert(e.message); });
      return true;
    }

    case "changePassword": openChangePasswordModal(); return true;
    case "doChangePassword": {
      const pw = document.getElementById("cp_new").value, pw2 = document.getElementById("cp_new2").value;
      const problem = validatePassword(pw, pw2);
      if (problem) { msg("cpMsg", problem); return true; }
      setBusy(el, true, "Saving…");
      supabase.auth.updateUser({ password: pw }).then(({ error }) => {
        if (error) { setBusy(el, false); msg("cpMsg", authErrorMessage(error)); return; }
        closeModal(); alert("Password changed.");
      });
      return true;
    }

    case "inviteUser": openInviteModal(); return true;
    case "doInviteUser": {
      const full_name = document.getElementById("iv_name").value.trim();
      const email = document.getElementById("iv_email").value.trim();
      const role = document.getElementById("iv_role").value;
      if (!full_name) { msg("ivMsg", "Enter a name."); return true; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg("ivMsg", "Enter a valid email address."); return true; }
      setBusy(el, true, "Creating…");
      inviteUser({ full_name, email, role })
        .then((r) => showLinkModal("invite", full_name, email, r.link))
        .catch((e) => { setBusy(el, false); msg("ivMsg", e.message); });
      return true;
    }
    case "userLink": {
      const { id, name, email, joined } = el.dataset;
      setBusy(el, true, "Creating…");
      loginLink(id)
        .then((r) => { setBusy(el, false); showLinkModal(joined === "1" ? "login" : "invite", name, email, r.link); })
        .catch((e) => { setBusy(el, false); alert(e.message); });
      return true;
    }
    case "copyLinkMsg": {
      const t = document.getElementById("lk_msg");
      const done = () => msg("lkMsg", "Copied. Paste it into WhatsApp or an email.");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, () => { t.select(); document.execCommand("copy"); done(); });
      else { t.select(); document.execCommand("copy"); done(); }
      return true;
    }
    case "userToggleActive": {
      const { id, name, active } = el.dataset;
      if (active === "1") {
        openConfirmModal({ title: "Deactivate " + name, message: name + " will no longer be able to see or change anything in Pegasus. Their past work stays in the history. You can activate them again later.", action: "doUserDeactivate", data: { id }, danger: true, confirmLabel: "Deactivate" });
      } else {
        setUserActive(id, true).catch((e) => alert(e.message));
      }
      return true;
    }
    case "doUserDeactivate":
      setBusy(el, true, "Deactivating…");
      setUserActive(el.dataset.id, false).then(closeModal).catch((e) => { setBusy(el, false); closeModal(); alert(e.message); });
      return true;
  }
  return false;
}

export function handleAccountChange(a, el) {
  if (a !== "setUserRole") return false;
  el.disabled = true;
  setUserRole(el.dataset.id, el.value).catch((e) => { alert(e.message); loadUsers(true); });
  return true;
}