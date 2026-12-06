#!/usr/bin/env node
// Loads the real fleet into the live database: YTL Princess, The Journey, Alexa
// and Moonraker, with the actual area lists and the starter SOP library.
//
// Run with:  node scripts/db.mjs fleet --yes [--remove-demo-users]
//
// WARNING: this wipes all app data (yachts, areas, SOPs, trips, tasks, findings,
// work orders, checklists, contacts, leave). Logins/profile rows are kept unless
// --remove-demo-users is passed. Secrets stay in .env.local.
import { seed as legacySeed } from "../src/data/seed.js";
import { DEMO_USERS } from "./seed-demo.mjs";

// Real fleet. Area lists for the first three come from the app's original data
// (src/data/seed.js, the same lists used in the old single-file app).
// Moonraker has no areas yet: the owner supplies those before go-live.
export const FLEET = [
  { key: "ytl", name: "YTL Princess", short_code: "YTL", color: "#2a6f97", areas: true },
  { key: "journey", name: "The Journey", short_code: "JRN", color: "#6a8d3a", areas: true },
  { key: "alexa", name: "Alexa", short_code: "ALX", color: "#9a5b8c", areas: true },
  { key: "moonraker", name: "Moonraker", short_code: "MRK", color: "#b5652a", areas: false },
];

const GROUP = { Guest: "guest", Crew: "crew", Common: "common" };
const SCOPE = { yacht: "yacht", guestCabin: "guest_cabin", crewCabin: "crew_cabin", cabin: "cabin" };
const ALL_STATUSES = ["off_season", "in_season_no_guests", "in_season_guests", "yard", "crossing"];
const WHEN_MAP = {
  always: ALL_STATUSES,
  in: ["in_season_no_guests", "in_season_guests"],
  guests: ["in_season_guests"],
  noguests: ["in_season_no_guests"],
  off: ["off_season"],
};

const iso = (d) => d.toISOString().slice(0, 10);
const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
const mondayOffset = () => { const d = new Date(); return -((d.getDay() + 6) % 7); };

// Cabins are the areas with a bed; same rule the old app used.
const isCabin = (name) => /cabin|suite/i.test(name);

function makeInserter(c) {
  return async function ins(table, row) {
    const keys = Object.keys(row);
    const vals = keys.map((k) => (row[k] !== null && typeof row[k] === "object" && !Array.isArray(row[k])) || (Array.isArray(row[k]) && row[k].some((x) => x && typeof x === "object")) ? JSON.stringify(row[k]) : row[k]);
    const sql = `insert into public.${table} (${keys.join(",")}) values (${keys.map((_, i) => "$" + (i + 1)).join(",")}) returning id`;
    try { return (await c.query(sql, vals)).rows[0].id; }
    catch (e) { throw new Error(`insert into ${table} failed: ${e.message} - ${JSON.stringify(row).slice(0, 300)}`); }
  };
}

async function removeDemoAccounts() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY missing in .env.local");
  const url = process.env.SUPABASE_URL + "/auth/v1/admin/";
  const headers = { apikey: key, Authorization: "Bearer " + key };
  const wanted = new Set(DEMO_USERS.map((u) => u.email));
  const list = await (await fetch(url + "users?per_page=200", { headers })).json();
  let removed = 0;
  for (const u of list.users || []) {
    if (!wanted.has(u.email)) continue;
    const res = await fetch(url + "users/" + u.id, { method: "DELETE", headers });
    if (!res.ok) throw new Error(`Could not delete ${u.email}: ${res.status} ${await res.text()}`);
    console.log("  deleted login", u.email);
    removed++;
  }
  console.log("Demo logins removed:", removed);
}

export async function seedFleet(c, { removeDemoUsers = false, planDays = 14, dryRun = false } = {}) {
  const ins = makeInserter(c);
  const source = legacySeed();

  await c.query("begin");
  try {
    await c.query(`truncate public.yachts, public.contacts, public.checklist_templates, public.leave,
                   public.push_subscriptions, public.audit_log restart identity cascade`);

    // Fleet + areas
    const Y = {}, A = {};
    for (const [i, y] of FLEET.entries()) {
      Y[y.key] = await ins("yachts", { name: y.name, short_code: y.short_code, color: y.color, base_status: "in_season", sort: i });
      A[y.key] = {};
      if (!y.areas) continue;
      const rows = source.areas.filter((a) => a.yachtId === y.key);
      for (const [j, a] of rows.entries()) {
        A[y.key][a.name] = await ins("areas", {
          yacht_id: Y[y.key], name: a.name, grp: GROUP[a.group] || "common",
          is_cabin: isCabin(a.name), details: a.spec || "", sort: j,
        });
      }
    }

    // Starter SOP library, mapped onto the real yachts.
    const monday = mondayOffset();
    let sopCount = 0;
    for (const s of source.sops) {
      const anchor = s.anchor == null ? null : Number(s.anchor);
      await ins("sops", {
        yacht_id: s.yachtId === "all" ? null : Y[s.yachtId],
        title: s.title, category: s.category, freq: s.freq,
        anchor, days: [],
        starts_on: s.freq === "biweekly" ? day(monday + (anchor || 1) - 1) : s.freq === "once" ? day(7) : null,
        due_time: s.title === "Daily walkthrough" ? "09:00" : null,
        scope: SCOPE[s.scope || "yacht"], applies_in: WHEN_MAP[s.when || "always"],
        duration_min: s.dur || 30, steps: s.steps || [], materials: s.materials || "", safety: s.safety || "",
        requires_signoff: /deep clean/i.test(s.title),
      });
      sopCount++;
    }

    // Generic checklist templates (owner arrival/departure, charter, rental, readiness).
    const TEMPLATES = [
      ...source.templates,
      { name: "Guest readiness", kind: "custom", items: ["Cabins set to standard", "Welcome amenities & toiletries placed", "Wine/champagne chilled, glassware set", "Fresh flowers arranged", "Lighting & cabin temperature set", "Final walkthrough & sign-off"] },
    ];
    for (const t of TEMPLATES) await ins("checklist_templates", { name: t.name, kind: t.kind, items: t.items });

    // Weekly report now goes to the owner, not the demo manager address.
    await c.query("update public.app_settings set weekly_report_recipients = $1", [["thijs.v.dooren@gmail.com"]]);

    const counts = (await c.query(`select
      (select count(*) from public.yachts) yachts, (select count(*) from public.areas) areas,
      (select count(*) from public.sops) sops, (select count(*) from public.tasks) tasks,
      (select count(*) from public.checklist_templates) templates,
      (select count(*) from public.profiles where active) active_users`)).rows[0];

    if (dryRun) {
      for (const y of FLEET) {
        const rows = (await c.query(`select a.name, a.grp, a.is_cabin from public.areas a join public.yachts y on y.id = a.yacht_id where y.name = $1 order by a.sort`, [y.name])).rows;
        console.log(`  ${y.name}: ${rows.length} areas` + (rows.length ? " -> " + rows.map((r) => r.name + ` [${r.grp}${r.is_cabin ? ", cabin" : ""}]`).join(", ") : " (none yet)"));
      }
      await c.query("rollback");
      console.log(`Dry run (rolled back): ${counts.yachts} yachts, ${counts.areas} areas, ${counts.sops} SOPs, ${counts.templates} templates.`);
      return counts;
    }

    await c.query("commit");
    console.log(`Seeded ${FLEET.length} yachts, ${Object.values(A).reduce((n, o) => n + Object.keys(o).length, 0)} areas, ${sopCount} SOPs.`);
  } catch (e) {
    await c.query("rollback");
    throw e;
  }

  const planned = (await c.query("select public.generate_tasks(current_date, $1) n", [planDays])).rows[0].n;
  console.log(`Routine tasks planned for the next ${planDays} days:`, planned);

  const counts = (await c.query(`select
    (select count(*) from public.yachts) yachts, (select count(*) from public.areas) areas,
    (select count(*) from public.sops) sops, (select count(*) from public.tasks) tasks,
    (select count(*) from public.checklist_templates) templates,
    (select count(*) from public.profiles where active) active_users`)).rows[0];
  console.log("Fleet loaded:", counts);

  if (removeDemoUsers) await removeDemoAccounts();
  return counts;
}
