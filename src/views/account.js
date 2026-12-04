// "Your account" and (for managers) "Users & access" sections of Crew & Settings.
import { currentProfile, currentUser, isLocalMode, isManager, roleLabel } from "../auth.js";
import { ROLE_LABELS, shareMessage, userStatus } from "../lib/authlink.js";
import { esc } from "../lib/util.js";
import { showSheet } from "../ui/modals.js";
import { loadUsers, usersState } from "../users.js";

const X = '<button data-action="closeModal" aria-label="Close">×</button>';

export function accountSection() {
  if (isLocalMode()) {
    return '<div class="sectitle" id="account">Your account</div><div class="list" style="margin-bottom:20px"><div class="lrow"><div class="grow"><div class="nm">Local demo mode</div><div class="rl">Not signed in. Development only; nothing is shared.</div></div><button class="mini" data-action="authSignOut">Leave demo mode</button></div></div>';
  }
  const p = currentProfile(); const u = currentUser();
  if (!p || !u) return "";
  let h = '<div class="sectitle" id="account">Your account</div><div class="list" style="margin-bottom:20px">';
  h += '<div class="lrow"><div class="grow"><div class="nm">' + esc(p.full_name || u.email) + ' <span class="tag">' + esc(roleLabel(p.role)) + '</span></div><div class="rl">' + esc(u.email) + "</div></div>";
  h += '<button class="mini" data-action="editMyName">Edit name</button></div>';
  h += '<div class="lrow"><div class="grow"><div class="nm">Password</div><div class="rl">Change the password you use to sign in</div></div><button class="mini" data-action="changePassword">Change</button></div>';
  h += '<div class="lrow"><div class="grow"><div class="nm">Sign out</div><div class="rl">Sign out on this device</div></div><button class="mini" data-action="authSignOut">Sign out</button></div>';
  h += "</div>";
  return h;
}

export function usersSection() {
  if (!isManager()) return "";
  if (!usersState.list && !usersState.error) loadUsers();
  const me = currentUser() && currentUser().id;
  let h = '<div class="sectitle">Users &amp; access</div><div class="list" style="margin-bottom:8px">';
  if (usersState.error) {
    h += '<div class="lrow"><div class="grow"><div class="nm">Couldn\'t load users</div><div class="rl">' + esc(usersState.error) + '</div></div><button class="mini" data-action="reloadUsers">Retry</button></div>';
  } else if (!usersState.list) {
    h += '<div class="lrow"><div class="grow"><div class="rl">Loading users…</div></div></div>';
  } else {
    for (const x of usersState.list) {
      const st = userStatus(x);
      const self = x.id === me;
      h += '<div class="lrow userrow ' + st.key + '"><span class="swatch st-' + st.key + '"></span><div class="grow"><div class="nm">' + esc(x.full_name || x.email) + (self ? ' <span class="tag">You</span>' : "") + '</div><div class="rl">' + esc(x.email) + " · " + esc(st.label) + "</div></div>";
      if (self) {
        h += '<span class="rolelbl">' + esc(roleLabel(x.role)) + "</span>";
      } else {
        h += '<select data-action="setUserRole" data-id="' + x.id + '" aria-label="Role for ' + esc(x.full_name) + '"' + (x.active ? "" : " disabled") + ">";
        for (const r of Object.keys(ROLE_LABELS)) h += '<option value="' + r + '"' + (x.role === r ? " selected" : "") + ">" + esc(ROLE_LABELS[r]) + "</option>";
        h += "</select>";
        if (x.active) h += '<button class="mini" data-action="userLink" data-id="' + x.id + '" data-name="' + esc(x.full_name) + '" data-email="' + esc(x.email) + '" data-joined="' + (x.joined ? "1" : "0") + '">' + (x.joined ? "Login link" : "Invite link") + "</button>";
        h += '<button class="mini' + (x.active ? " dangertext" : "") + '" data-action="userToggleActive" data-id="' + x.id + '" data-name="' + esc(x.full_name) + '" data-active="' + (x.active ? "1" : "0") + '">' + (x.active ? "Deactivate" : "Activate") + "</button>";
      }
      h += "</div>";
    }
  }
  h += '<div class="lrow"><div class="grow"><div class="rl">Invite someone by email. You\'ll get a link to send them by WhatsApp or email.</div></div><button class="mini" data-action="inviteUser">+ Invite person</button></div>';
  h += "</div>";
  h += '<p class="hint" style="margin:0 0 20px">Manager: full control. Crew: do and create tasks, log findings, comment; no sign-off or setup changes. Viewer: read-only (shore or owner\'s office). Deactivated people can\'t see anything.</p>';
  return h;
}

export function openInviteModal() {
  let b = '<div class="sheet-hd"><h3>Invite person</h3>' + X + "</div><div class=\"sheet-bd\">";
  b += '<div class="field"><label for="iv_name">Name</label><input id="iv_name" autocomplete="off" placeholder="e.g. Sophie Martin"></div>';
  b += '<div class="field"><label for="iv_email">Email</label><input id="iv_email" type="email" inputmode="email" autocomplete="off" placeholder="sophie@example.com"></div>';
  b += '<div class="field"><label for="iv_role">Role</label><select id="iv_role">';
  for (const r of Object.keys(ROLE_LABELS)) b += '<option value="' + r + '"' + (r === "crew" ? " selected" : "") + ">" + esc(ROLE_LABELS[r]) + "</option>";
  b += "</select></div>";
  b += '<div id="ivMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="doInviteUser">Create invite</button></div>';
  showSheet(b, "#iv_name");
}

export function showLinkModal(kind, name, email, link) {
  const msg = shareMessage(kind, name, link);
  const subject = kind === "invite" ? "Your invitation to Pegasus Interior Ops" : "Your Pegasus login link";
  let b = '<div class="sheet-hd"><h3>' + (kind === "invite" ? "Invite created" : "Login link created") + "</h3>" + X + '</div><div class="sheet-bd">';
  b += '<p class="hint" style="margin-top:0">Send this to <b>' + esc(name || email) + "</b>. The link works once and is valid for 24 hours. " + (kind === "invite" ? "They choose their own password when they open it." : "They choose a new password when they open it.") + "</p>";
  b += '<div class="field"><label for="lk_msg">Message</label><textarea id="lk_msg" readonly>' + esc(msg) + "</textarea></div>";
  b += '<div id="lkMsg" class="authmsg info" role="status"></div></div>';
  b += '<div class="sheet-ft">';
  b += '<button class="btn lite" data-action="copyLinkMsg">Copy</button>';
  b += '<a class="btn lite" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(msg) + '">WhatsApp</a>';
  b += '<a class="btn lite" href="mailto:' + encodeURIComponent(email || "") + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(msg) + '">Email</a>';
  b += '<button class="btn brass" data-action="closeModal">Done</button></div>';
  showSheet(b);
}

export function openChangePasswordModal() {
  let b = '<div class="sheet-hd"><h3>Change password</h3>' + X + '</div><div class="sheet-bd">';
  b += '<input type="email" autocomplete="username" value="' + esc((currentUser() || {}).email || "") + '" hidden>';
  b += '<div class="field"><label for="cp_new">New password</label><input id="cp_new" type="password" autocomplete="new-password" placeholder="At least 8 characters"></div>';
  b += '<div class="field"><label for="cp_new2">Repeat password</label><input id="cp_new2" type="password" autocomplete="new-password"></div>';
  b += '<div id="cpMsg" class="authmsg error" role="alert"></div></div>';
  b += '<div class="sheet-ft"><button class="btn lite" data-action="closeModal">Cancel</button><button class="btn brass" data-action="doChangePassword">Save password</button></div>';
  showSheet(b, "#cp_new");
}