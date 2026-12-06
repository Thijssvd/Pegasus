export const KEY = "pegasus_interior_ops_v1";

export const SUPA_URL = "https://dcqcmbxdygmzptacfdlu.supabase.co";

export const SUPA_KEY = "sb_publishable_fHBBFAilguO7zJOLuVGkSg_u6aSNNBk";

export const AUTH_KEY = "pegasus_supabase_session";

export const DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

export const CATS = ["Guest Areas","Crew Cabins","Heads","Galley","Laundry & Linen","Wood & Leather","Carpets & Upholstery","Silver & China","Inventory","Protection","Other"];

export const YCOLORS = ["#2a6f97","#6a8d3a","#9a5b8c","#b5652a"];

// The AI assistant is hidden until the basics are solid (docs/REQUIREMENTS.md §10).
export const AI_ENABLED = false;

// Web Push public key (VAPID). Safe to be public; the private half lives only in
// Supabase function secrets (see scripts/generate-vapid.mjs).
export const VAPID_PUBLIC_KEY = "BN9shHijH17ymC4uDL_VZ2-AlOiR6kSM8gDijSQcJUZk0nSKoFfYyeraggP__6T9p_G9UJ32FojF6Wc6yAU70wI";
