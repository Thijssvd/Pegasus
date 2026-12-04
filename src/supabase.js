import { createClient } from "@supabase/supabase-js";
import { SUPA_KEY, SUPA_URL } from "./constants.js";
import { parseAuthHash } from "./lib/authlink.js";

// Read invite / reset-link details BEFORE the client consumes the URL hash.
export const linkInfo = typeof location !== "undefined" ? parseAuthHash(location.hash) : parseAuthHash("");

export const supabase = createClient(SUPA_URL, SUPA_KEY, {
  auth: {
    flowType: "implicit",          // admin-generated invite/recovery links return tokens in the hash
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
    storageKey: "pegasus_auth_v2",
  },
});