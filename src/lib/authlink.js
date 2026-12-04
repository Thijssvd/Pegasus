// Reads what an invite / password-reset link put in the address bar.
// Supabase redirects back with either tokens or an error in the URL hash, e.g.
//   #access_token=…&type=invite
//   #error=access_denied&error_code=otp_expired&error_description=…
export function parseAuthHash(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  if (!raw || raw.indexOf("=") < 0) return { type: null, error: null, hasTokens: false };
  const p = new URLSearchParams(raw);
  const type = p.get("type");
  const error = p.get("error_code") || p.get("error");
  return {
    type: type === "invite" || type === "recovery" || type === "magiclink" || type === "signup" ? type : null,
    error: error || null,
    errorDescription: error ? (p.get("error_description") || "").replace(/\+/g, " ") : null,
    hasTokens: p.has("access_token"),
  };
}

// Plain-English messages for the errors people actually hit.
export function authErrorMessage(err) {
  const m = String((err && (err.message || err.error_description || err.code)) || err || "").toLowerCase();
  if (!m) return "Something went wrong. Please try again.";
  if (m.includes("invalid login credentials")) return "Email or password is not correct.";
  if (m.includes("email not confirmed")) return "This account hasn't been set up yet. Open your invite link first, or ask your manager for a new one.";
  if (m.includes("otp_expired") || m.includes("expired") || m.includes("invalid or has expired")) return "This link has expired or was already used. Ask your manager for a new login link.";
  if (m.includes("password should be at least") || m.includes("weak password") || m.includes("weak_password")) return "Choose a password of at least 8 characters.";
  if (m.includes("same_password") || m.includes("should be different")) return "Choose a different password from your old one.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("failed to fetch") || m.includes("network")) return "No connection. Check your internet and try again.";
  return String((err && err.message) || err);
}

export function validatePassword(pw, confirm) {
  if (!pw || pw.length < 8) return "Choose a password of at least 8 characters.";
  if (pw.length > 72) return "That password is too long (72 characters maximum).";
  if (confirm !== undefined && pw !== confirm) return "The two passwords don't match.";
  return null;
}

export const ROLE_LABELS = { manager: "Manager", crew: "Crew", viewer: "Viewer (read-only)" };

// Status line for the Users & access list.
export function userStatus(u, now = new Date()) {
  if (!u.active) return { key: "inactive", label: "Deactivated" };
  if (!u.joined) return { key: "invited", label: "Invited — hasn't set a password yet" };
  if (!u.last_sign_in_at) return { key: "active", label: "Active" };
  const d = new Date(u.last_sign_in_at);
  const days = Math.floor((now - d) / 864e5);
  const when = days <= 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? days + " days ago" : d.toLocaleDateString("en-GB");
  return { key: "active", label: "Active · last sign-in " + when };
}

// Message the manager sends with an invite or login link.
export function shareMessage(kind, name, link) {
  const first = String(name || "").split(" ")[0] || "there";
  return kind === "invite"
    ? `Hi ${first}, you've been invited to Pegasus Interior Ops. Open this link on your phone to set your password (valid for 24 hours): ${link}`
    : `Hi ${first}, here is your Pegasus login link. Open it to set a new password (valid for 24 hours): ${link}`;
}