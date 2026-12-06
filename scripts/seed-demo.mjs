// Demo fleet for the pegasus-demo Supabase project. Run with `npm run db:seed`.
// Wipes all app data (not logins), then loads 4 fictional yachts with crew,
// SOPs, trips, checklists, tasks, findings and work orders around today's date.
import { seed as legacySeed } from "../src/data/seed.js";

export const DEMO_USERS = [
  { key: "manager", email: "pegasus.manager@example.com", full_name: "Charlotte (Manager)", role: "manager", active: true, color: "#0e2233" },
  { key: "sophie", email: "pegasus.sophie@example.com", full_name: "Sophie", role: "crew", active: true, color: "#2a6f97" },
  { key: "mia", email: "pegasus.mia@example.com", full_name: "Mia", role: "crew", active: true, color: "#6a8d3a" },
  { key: "lena", email: "pegasus.lena@example.com", full_name: "Lena (Laundry)", role: "crew", active: true, color: "#9a5b8c" },
  { key: "office", email: "pegasus.office@example.com", full_name: "Shore Office", role: "viewer", active: true, color: "#777777" },
  { key: "inactive", email: "pegasus.inactive@example.com", full_name: "Former Stew", role: "crew", active: false, color: "#aaaaaa" },
];
// The owner's own login keeps its password and becomes a manager in the demo.
const OWNER_EMAIL = "thijs.v.dooren@gmail.com";

const iso = (d) => d.toISOString().slice(0, 10);
const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
const mondayOffset = () => { const d = new Date(); return -((d.getDay() + 6) % 7); };

async function authAdmin(path, method = "GET", body) {
  const url = process.env.SUPABASE_URL + "/auth/v1/admin/" + path;
  const key = process.env.SUPABASE_SECRET_KEY;
  const res = await fetch(url, { method, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`Auth admin ${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function ensureUsers(c) {
  const pw = process.env.DEMO_PASSWORD;
  if (!pw) throw new Error("DEMO_PASSWORD missing in .env.local");
  const list = (await authAdmin("users?per_page=200")).users;
  const ids = {};
  for (const u of DEMO_USERS) {
    const found = list.find((x) => x.email === u.email);
    const payload = { email: u.email, password: pw, email_confirm: true, user_metadata: { full_name: u.full_name }, app_metadata: { pegasus_role: u.role } };
    const user = found ? await authAdmin("users/" + found.id, "PUT", payload) : await authAdmin("users", "POST", payload);
    ids[u.key] = user.id;
    await c.query(
      `insert into public.profiles (id, full_name, role, active, color) values ($1,$2,$3,$4,$5)
       on conflict (id) do update set full_name = excluded.full_name, role = excluded.role, active = excluded.active, color = excluded.color`,
      [user.id, u.full_name, u.role, u.active, u.color]);
  }
  const owner = list.find((x) => x.email === OWNER_EMAIL);
  if (owner) {
    await c.query(
      `insert into public.profiles (id, full_name, role, active, color) values ($1,'Thijs','manager',true,'#b5652a')
       on conflict (id) do update set role = 'manager', active = true`, [owner.id]);
    ids.owner = owner.id;
  }
  return ids;
}

function makeInserter(c) {
  return async function ins(table, row) {
    const keys = Object.keys(row);
    const vals = keys.map((k) => (row[k] !== null && typeof row[k] === "object" && !Array.isArray(row[k])) || (Array.isArray(row[k]) && row[k].some((x) => x && typeof x === "object")) ? JSON.stringify(row[k]) : row[k]);
    const sql = `insert into public.${table} (${keys.join(",")}) values (${keys.map((_, i) => "$" + (i + 1)).join(",")}) returning id`;
    try { return (await c.query(sql, vals)).rows[0].id; }
    catch (e) { throw new Error(`insert into ${table} failed: ${e.message} — ${JSON.stringify(row).slice(0, 300)}`); }
  };
}

const ALL_STATUSES = ["off_season", "in_season_no_guests", "in_season_guests", "yard", "crossing"];
const WHEN_MAP = {
  always: ALL_STATUSES,
  in: ["in_season_no_guests", "in_season_guests"],
  guests: ["in_season_guests"],
  noguests: ["in_season_no_guests"],
  off: ["off_season"],
};
const SCOPE_MAP = { yacht: "yacht", guestCabin: "guest_cabin", crewCabin: "crew_cabin", cabin: "cabin" };

const FLEET = [
  { key: "aurora", name: "Aurora", short_code: "AUR", color: "#2a6f97", base_status: "in_season",
    areas: [["Main saloon", "guest"], ["Dining area", "guest"], ["Sky lounge", "guest"], ["Owner's suite", "guest", true, "King bed, ensuite, walk-in wardrobe"], ["VIP cabin", "guest", true, "Queen bed, ensuite"], ["Guest cabin port", "guest", true, "Twin beds, ensuite"], ["Guest cabin starboard", "guest", true, "Twin beds, ensuite"], ["Day head", "guest"], ["Galley", "crew"], ["Crew mess", "crew"], ["Crew cabin 1", "crew", true], ["Crew cabin 2", "crew", true], ["Laundry", "crew"], ["Wheelhouse", "common"]] },
  { key: "seabreeze", name: "Sea Breeze", short_code: "SBZ", color: "#6a8d3a", base_status: "in_season",
    areas: [["Main saloon", "guest"], ["Study", "guest"], ["Master cabin", "guest", true, "Double bed, ensuite"], ["Guest cabin forward", "guest", true, "Double + single, ensuite"], ["Guest cabin aft", "guest", true, "Twin beds, ensuite"], ["Day head", "guest"], ["Galley", "crew"], ["Crew cabin", "crew", true], ["Laundry", "crew"], ["Bridge", "common"]] },
  { key: "wanderer", name: "Wanderer", short_code: "WAN", color: "#9a5b8c", base_status: "in_season",
    areas: [["Saloon & dinette", "guest"], ["Master cabin", "guest", true, "Double bed, ensuite"], ["Guest cabin", "guest", true, "2 singles (convertible), ensuite"], ["Galley", "common"], ["Crew bunk", "crew", true], ["Cockpit", "common"]] },
  { key: "horizon", name: "Blue Horizon", short_code: "BLH", color: "#b5652a", base_status: "yard",
    areas: [["Main saloon", "guest"], ["Dining room", "guest"], ["Owner's cabin", "guest", true, "King bed, ensuite"], ["Guest cabin port", "guest", true, "Twin beds"], ["Guest cabin starboard", "guest", true, "Twin beds"], ["Galley", "crew"], ["Crew mess", "crew"], ["Crew cabin", "crew", true], ["Bridge", "common"]] },
];

const TEMPLATES = [
  { name: "Owner arrival", kind: "owner_arrival", items: ["All cabins made up to owner standard", "Owner's preferred pillows and bedding in place", "Toiletries and amenities restocked to owner preferences", "Fresh flowers in saloon and master cabin", "Wine, champagne and soft drinks chilled", "Glassware polished and set", "Lighting scenes and cabin temperature set", "Welcome card and towels placed", "Final walkthrough of all guest areas"] },
  { name: "Owner departure", kind: "owner_departure", items: ["Check all cabins for left items", "Strip beds and send linen to laundry", "Record consumables used", "Clean and secure all guest areas", "Report any damage or defects", "Switch boat to no-guests routines"] },
  { name: "Charter turnover", kind: "charter_turnover", items: ["Check cabins for guest belongings", "Strip all beds, towels and robes", "Deep clean heads and showers", "Vacuum and spot-clean carpets and upholstery", "Restock amenities and minibar", "Inventory check: glassware, china, silver", "Log damages for APA / deposit", "Make up cabins for next guests", "Final inspection by manager"] },
  { name: "Guest readiness", kind: "custom", items: ["Cabins set to standard", "Welcome amenities & toiletries placed", "Wine/champagne chilled, glassware set", "Fresh flowers arranged", "Lighting & cabin temperature set", "Final walkthrough & sign-off"] },
  { name: "Rental changeover", kind: "rental_changeover", items: ["Check-out inspection: damages and missing items", "Strip beds and towels; bag for laundry", "Clean heads, galley and saloon", "Empty fridge and bins", "Restock amenities, coffee and water", "Make beds with fresh linen", "Set welcome pack and house manual", "Photos of finished cabins", "Lock-up and key box check"] },
];

export async function seedDemo(c) {
  const ids = await ensureUsers(c);
  const M = ids.manager;
  const ins = makeInserter(c);

  await c.query("begin");
  try {
    await c.query(`truncate public.yachts, public.contacts, public.checklist_templates, public.leave,
                   public.push_subscriptions, public.audit_log restart identity cascade`);

    // Fleet and areas
    const Y = {}, A = {};
    for (const [i, y] of FLEET.entries()) {
      Y[y.key] = await ins("yachts", { name: y.name, short_code: y.short_code, color: y.color, base_status: y.base_status, sort: i });
      A[y.key] = {};
      for (const [j, [name, grp, isCabin, details]] of y.areas.entries()) {
        A[y.key][name] = await ins("areas", { yacht_id: Y[y.key], name, grp, is_cabin: !!isCabin, details: details || "", sort: j });
      }
    }

    // SOP library (the app's existing starter set), mapped onto the demo fleet
    const legacyYacht = { ytl: "aurora", journey: "seabreeze", alexa: "wanderer" };
    const monday = mondayOffset();
    const S = {};
    for (const s of legacySeed().sops) {
      const anchor = s.anchor == null ? null : Number(s.anchor);
      S[s.title] = await ins("sops", {
        yacht_id: s.yachtId === "all" ? null : Y[legacyYacht[s.yachtId]],
        title: s.title, category: s.category, freq: s.freq,
        anchor, days: [],
        starts_on: s.freq === "biweekly" ? day(monday + (anchor || 1) - 1) : s.freq === "once" ? day(7) : null,
        scope: SCOPE_MAP[s.scope || "yacht"], applies_in: WHEN_MAP[s.when || "always"],
        duration_min: s.dur || 30, steps: s.steps || [], materials: s.materials || "", safety: s.safety || "",
        requires_signoff: /deep clean/i.test(s.title),
      });
    }
    S.walk = await ins("sops", {
      title: "Daily walkthrough", category: "Other", freq: "daily", scope: "yacht",
      applies_in: ALL_STATUSES, duration_min: 20, due_time: "09:00",
      steps: ["Walk all interior spaces", "Check for leaks, damp and smells", "Check lights, AC and dehumidifiers", "Check hatches, doors and security", "Log any finding with a photo"],
    });

    // Shared contacts
    const C = {};
    for (const [k, row] of Object.entries({
      upholstery: { name: "Marco Bianchi", company: "Riviera Upholstery", kind: "contractor", phone: "+33 6 12 34 56 78", email: "marco@example.com", notes: "Sofas, cushions, headboards" },
      varnish: { name: "Jens Larsen", company: "Nordic Varnish & Wood", kind: "contractor", phone: "+31 6 1234 5678", email: "jens@example.com", notes: "Interior joinery repairs" },
      laundry: { name: "Port Laundry Service", company: "Port Laundry", kind: "supplier", phone: "+34 971 000 000", email: "orders@example.com", notes: "Linen collection Mon/Thu" },
      av: { name: "Sam Patel", company: "Yacht AV Solutions", kind: "contractor", phone: "+44 7700 900123", email: "sam@example.com", notes: "TV, audio, lighting control" },
    })) C[k] = await ins("contacts", row);

    // Checklist templates (shared)
    const T = {};
    for (const t of TEMPLATES) T[t.kind] = await ins("checklist_templates", { name: t.name, kind: t.kind, items: t.items });
    const runItemsFor = (name) => TEMPLATES.find((t) => t.name === name).items;
    const runItems = (kind, doneCount = 0, by = null) => TEMPLATES.find((t) => t.kind === kind).items.map((text, i) => ({
      text, done: i < doneCount, ok: i < doneCount ? true : null, note: "", done_by: i < doneCount ? by : null, done_at: i < doneCount ? new Date().toISOString() : null,
    }));

    // Trips
    const trips = {
      auroraCharter: await ins("trips", { yacht_id: Y.aurora, type: "charter", title: "Charter — Andersen party", starts_on: day(-2), ends_on: day(4), guests_count: 8, notes: "Two children (6 and 9). One guest nut allergy.", created_by: M }),
      seabreezeOwner: await ins("trips", { yacht_id: Y.seabreeze, type: "owner", title: "Owner week", starts_on: day(5), ends_on: day(12), guests_count: 4, notes: "Owner prefers feather pillows and still water at bedside.", created_by: M }),
      wandererStay1: await ins("trips", { yacht_id: Y.wanderer, type: "rental", title: "Booking — 2 guests", starts_on: day(-1), ends_on: day(2), guests_count: 2, created_by: M }),
      wandererStay2: await ins("trips", { yacht_id: Y.wanderer, type: "rental", title: "Booking — family of 4", starts_on: day(3), ends_on: day(6), guests_count: 4, created_by: M }),
    };

    // Checklist runs created from trips
    await ins("checklist_runs", { yacht_id: Y.seabreeze, trip_id: trips.seabreezeOwner, template_id: T.owner_arrival, kind: "owner_arrival", title: "Owner arrival — Sea Breeze", due_date: day(4), items: runItems("owner_arrival", 0) });
    await ins("checklist_runs", { yacht_id: Y.wanderer, trip_id: trips.wandererStay2, template_id: T.rental_changeover, kind: "rental_changeover", title: "Rental changeover — Wanderer", due_date: day(2), items: runItems("rental_changeover", 3, ids.lena) });
    await ins("checklist_runs", { yacht_id: Y.seabreeze, template_id: T.custom, kind: "custom", title: "Guest readiness — Sea Breeze", due_date: day(4), items: runItemsFor("Guest readiness").map((text, i) => ({ text, done: i < 2, ok: i < 2 ? true : null, note: "", done_by: i < 2 ? ids.mia : null, done_at: i < 2 ? new Date().toISOString() : null })) });
    await ins("checklist_runs", { yacht_id: Y.aurora, trip_id: trips.auroraCharter, template_id: T.charter_turnover, kind: "charter_turnover", title: "Charter turnover — Aurora", due_date: day(4), items: runItems("charter_turnover", 0) });

    // Tasks around today
    const steps = (title) => (legacySeed().sops.find((s) => s.title === title)?.steps || []).map((text) => ({ text, done: false }));
    const task = (row) => ins("tasks", { created_by: M, ...row });
    const tOverdue = await task({ yacht_id: Y.aurora, area_id: A.aurora["Day head"], sop_id: S["Heads Deep Clean"], source: "sop", date: day(-1), title: "Heads Deep Clean", category: "Heads", duration_min: 60, assignee_id: ids.sophie, steps: steps("Heads Deep Clean"), requires_signoff: true });
    await task({ yacht_id: Y.aurora, area_id: A.aurora["Owner's suite"], date: day(0), due_time: "19:00", priority: "high", title: "Evening turndown — all guest cabins", category: "Guest Areas", duration_min: 45, assignee_id: ids.mia, reminder_at: day(0) + "T16:45:00Z" });
    await task({ yacht_id: Y.aurora, sop_id: S.walk, source: "sop", date: day(0), due_time: "09:00", title: "Daily walkthrough", category: "Other", duration_min: 20, assignee_id: ids.sophie, status: "done", steps: steps("x").concat([{ text: "Walk all interior spaces", done: true }, { text: "Check for leaks, damp and smells", done: true }]) });
    const tFlag = await task({ yacht_id: Y.wanderer, area_id: A.wanderer["Master cabin"], date: day(0), title: "Restock amenities for next guests", category: "Guest Areas", duration_min: 20, assignee_id: ids.lena, status: "flagged", flag_reason: "No shampoo or conditioner left in the store — need an order." });
    await task({ yacht_id: Y.seabreeze, area_id: A.seabreeze["Master cabin"], sop_id: S["Guest Cabin Deep Clean"], source: "sop", date: day(0), title: "Guest Cabin Deep Clean", category: "Guest Areas", duration_min: 90, assignee_id: ids.mia, status: "done", requires_signoff: true, steps: steps("Guest Cabin Deep Clean").map((s) => ({ ...s, done: true })) });
    await task({ yacht_id: Y.horizon, area_id: A.horizon["Main saloon"], date: day(0), priority: "high", title: "Cover furniture and floors before sanding", category: "Protection", duration_min: 60, assignee_id: ids.sophie, status: "doing" });
    await task({ yacht_id: Y.seabreeze, date: day(1), title: "Order flowers for owner arrival", category: "Other", duration_min: 15, assignee_id: M });
    await task({ yacht_id: Y.wanderer, sop_id: S["Dehumidifier Empty & Clean"], source: "sop", date: day(1), title: "Dehumidifier Empty & Clean", category: "Protection", duration_min: 30, steps: steps("Dehumidifier Empty & Clean") });

    await ins("task_comments", { task_id: tFlag, author_id: ids.lena, body: "Checked both lockers, nothing left." });
    await ins("task_comments", { task_id: tFlag, author_id: M, body: "Ordered — delivery tomorrow morning. Use the travel sizes from Aurora for today." });
    await ins("task_comments", { task_id: tOverdue, author_id: ids.sophie, body: "Couldn't get in yesterday, guests were using it. Will do first thing." });

    // Findings and work orders
    const woVarnish = await ins("work_orders", { yacht_id: Y.horizon, area_id: A.horizon["Dining room"], contact_id: C.varnish, title: "Repair and re-varnish dining table edge", contractor: "Nordic Varnish & Wood", contact_info: "+31 6 1234 5678", scope: "Sand back water damage on table edge, 3 coats satin varnish. Check colour match before final coat.", start_date: day(-3), due_date: day(6), status: "in_progress", created_by: M });
    await ins("work_orders", { yacht_id: Y.aurora, area_id: A.aurora["Main saloon"], contact_id: C.upholstery, title: "Deep clean saloon sofas after charter", contractor: "Riviera Upholstery", contact_info: "marco@example.com", scope: "Steam clean all saloon seating; treat red-wine stain on port sofa.", due_date: day(5), status: "scheduled", created_by: M });
    await ins("findings", { yacht_id: Y.aurora, area_id: A.aurora["Guest cabin port"], type: "Leak", severity: "high", note: "Water under the shower tray, port guest cabin. Towels down, engineer informed.", reported_by: ids.sophie });
    const tStain = await task({ yacht_id: Y.wanderer, area_id: A.wanderer["Saloon & dinette"], source: "finding", date: day(0), title: "Remove coffee stain on dinette cushion", category: "Carpets & Upholstery", duration_min: 30, assignee_id: ids.lena });
    await ins("findings", { yacht_id: Y.wanderer, area_id: A.wanderer["Saloon & dinette"], type: "Stain", severity: "medium", note: "Coffee stain on dinette cushion after last guests.", status: "assigned", task_id: tStain, reported_by: ids.lena });
    await ins("findings", { yacht_id: Y.horizon, area_id: A.horizon["Dining room"], type: "Damage", severity: "medium", note: "Water ring and lifted varnish on dining table edge.", status: "work_order", work_order_id: woVarnish, reported_by: M });

    // Leave
    await ins("leave", { profile_id: ids.mia, starts_on: day(1), ends_on: day(1), kind: "day_off" });
    await ins("leave", { profile_id: ids.lena, starts_on: day(7), ends_on: day(14), kind: "leave", note: "Home leave" });

    await c.query("update public.app_settings set weekly_report_recipients = $1", [["pegasus.manager@example.com"]]);
    await c.query("truncate public.audit_log restart identity");
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  }

  // Plan the next two weeks from the seeded SOPs and trips (the nightly job does
  // this on a live project; this makes a freshly seeded demo complete at once).
  const planned = (await c.query("select public.generate_tasks(current_date, 14) n")).rows[0].n;
  console.log("Routine tasks planned for the next 14 days:", planned);
  const turnovers = (await c.query("select public.generate_turnovers(current_date, 14) n")).rows[0].n;
  console.log("Turnover checklists planned:", turnovers);

  const counts = (await c.query(`select
    (select count(*) from public.yachts) yachts, (select count(*) from public.areas) areas,
    (select count(*) from public.sops) sops, (select count(*) from public.trips) trips,
    (select count(*) from public.tasks) tasks, (select count(*) from public.checklist_runs) checklists,
    (select count(*) from public.findings) findings, (select count(*) from public.work_orders) work_orders,
    (select count(*) from public.profiles where active) active_users`)).rows[0];
  console.log("Demo fleet loaded:", counts);
  console.log("Demo logins (password = DEMO_PASSWORD in .env.local):");
  for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(8)} ${u.active ? "" : "(inactive) "}${u.email}`);
  return ids;
}