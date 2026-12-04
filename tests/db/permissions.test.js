// Database security rules (RLS) and integrity triggers, tested against the demo project.
// Run with `npm run test:db` (needs .env.local). Everything is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, count, pick, ids } from "./helpers.js";

const DENIED = /row-level security|permission denied|Only a manager|must be created as yourself/i;

beforeAll(setup, 30000);
afterAll(teardown);

describe("not signed in (anon)", () => {
  it.each(["yachts", "tasks", "profiles", "sops", "trips", "findings", "contacts"])("cannot read %s", async (t) => {
    await expect(count("anon", t)).rejects.toThrow(/permission denied/);
  });
  it("cannot create a task", async () => {
    const y = await pick("select id from public.yachts limit 1");
    await expect(as("anon", (q) => q("insert into public.tasks (yacht_id, date, title) values ($1, current_date, 'x')", [y.id]))).rejects.toThrow(/permission denied/);
  });
});

describe("inactive user", () => {
  it("sees no fleet data", async () => {
    expect(await count("inactive", "yachts")).toBe(0);
    expect(await count("inactive", "tasks")).toBe(0);
  });
  it("sees only their own profile", async () => {
    const rows = await as("inactive", async (q) => (await q("select id from public.profiles")).rows);
    expect(rows.map((r) => r.id)).toEqual([ids.inactive]);
  });
  it("cannot activate themselves", async () => {
    await expect(as("inactive", (q) => q("update public.profiles set active = true where id = $1", [ids.inactive]))).rejects.toThrow(DENIED);
  });
});

describe("viewer (shore office)", () => {
  it("reads the fleet, trips, tasks, findings and checklists", async () => {
    expect(await count("viewer", "yachts")).toBe(4);
    expect(await count("viewer", "trips")).toBeGreaterThan(0);
    expect(await count("viewer", "tasks")).toBeGreaterThan(0);
    expect(await count("viewer", "findings")).toBeGreaterThan(0);
    expect(await count("viewer", "checklist_runs")).toBeGreaterThan(0);
  });
  it("cannot see contacts, leave or the audit log", async () => {
    expect(await count("viewer", "contacts")).toBe(0);
    expect(await count("viewer", "leave")).toBe(0);
    expect(await count("viewer", "audit_log")).toBe(0);
  });
  it("cannot change a task", async () => {
    const t = await pick("select id from public.tasks limit 1");
    const r = await as("viewer", (q) => q("update public.tasks set status = 'done' where id = $1", [t.id]));
    expect(r.rowCount).toBe(0);
  });
  it("cannot create a task or log a finding", async () => {
    const y = await pick("select id from public.yachts limit 1");
    await expect(as("viewer", (q) => q("insert into public.tasks (yacht_id, date, title) values ($1, current_date, 'x')", [y.id]))).rejects.toThrow(DENIED);
    await expect(as("viewer", (q) => q("insert into public.findings (yacht_id, note) values ($1, 'x')", [y.id]))).rejects.toThrow(DENIED);
  });
  it("cannot comment", async () => {
    const t = await pick("select id from public.tasks limit 1");
    await expect(as("viewer", (q) => q("insert into public.task_comments (task_id, body) values ($1, 'hi')", [t.id]))).rejects.toThrow(DENIED);
  });
});

describe("crew (stew)", () => {
  it("sees all boats and colleagues", async () => {
    expect(await count("crew", "yachts")).toBe(4);
    expect(await count("crew", "profiles")).toBeGreaterThanOrEqual(5);
    expect(await count("crew", "contacts")).toBeGreaterThan(0);
    expect(await count("crew", "leave")).toBeGreaterThan(0);
  });
  it("cannot edit yachts, SOPs, trips, templates, contacts or settings", async () => {
    for (const t of ["yachts", "sops", "trips", "checklist_templates", "contacts"]) {
      const r = await as("crew", (q) => q(`update public.${t} set updated_at = now()`));
      expect(r.rowCount, t).toBe(0);
    }
    const s = await as("crew", (q) => q("update public.app_settings set timezone = 'UTC'"));
    expect(s.rowCount).toBe(0);
  });
  it("cannot delete tasks", async () => {
    const r = await as("crew", (q) => q("delete from public.tasks"));
    expect(r.rowCount).toBe(0);
  });
  it("can create a task as themselves, assigned to someone else", async () => {
    const y = await pick("select id from public.yachts limit 1");
    const row = await as("crew", async (q) => (await q("insert into public.tasks (yacht_id, date, title, assignee_id) values ($1, current_date, 'Polish brass', $2) returning created_by, assignee_id", [y.id, ids.crew2])).rows[0]);
    expect(row.created_by).toBe(ids.crew);
    expect(row.assignee_id).toBe(ids.crew2);
  });
  it("cannot create a task pretending to be someone else", async () => {
    const y = await pick("select id from public.yachts limit 1");
    await expect(as("crew", (q) => q("insert into public.tasks (yacht_id, date, title, created_by) values ($1, current_date, 'x', $2)", [y.id, ids.manager]))).rejects.toThrow(DENIED);
  });
  it("completing a sign-off task puts it in the manager's queue", async () => {
    const t = await pick("select id from public.tasks where requires_signoff and status <> 'done' limit 1");
    const row = await as("crew", async (q) => (await q("update public.tasks set status = 'done' where id = $1 returning status, signoff_status, completed_by, completed_at", [t.id])).rows[0]);
    expect(row.signoff_status).toBe("pending");
    expect(row.completed_by).toBe(ids.crew);
    expect(row.completed_at).not.toBeNull();
  });
  it("cannot approve a sign-off", async () => {
    const t = await pick("select id from public.tasks where signoff_status = 'pending' limit 1");
    await expect(as("crew", (q) => q("update public.tasks set signoff_status = 'approved' where id = $1", [t.id]))).rejects.toThrow(DENIED);
  });
  it("cannot move a task to another yacht", async () => {
    const t = await pick("select t.id, (select id from public.yachts y where y.id <> t.yacht_id limit 1) other from public.tasks t where area_id is null limit 1");
    await expect(as("crew", (q) => q("update public.tasks set yacht_id = $2 where id = $1", [t.id, t.other]))).rejects.toThrow(DENIED);
  });
  it("can flag a problem and tick steps", async () => {
    const t = await pick("select id from public.tasks where status = 'todo' limit 1");
    const row = await as("crew", async (q) => (await q(`update public.tasks set status = 'flagged', flag_reason = 'No product', steps = '[{"text":"a","done":true}]' where id = $1 returning status`, [t.id])).rows[0]);
    expect(row.status).toBe("flagged");
  });
  it("can comment as themselves only", async () => {
    const t = await pick("select id from public.tasks limit 1");
    const row = await as("crew", async (q) => (await q("insert into public.task_comments (task_id, body) values ($1, 'On it') returning author_id", [t.id])).rows[0]);
    expect(row.author_id).toBe(ids.crew);
    await expect(as("crew", (q) => q("insert into public.task_comments (task_id, body, author_id) values ($1, 'x', $2)", [t.id, ids.manager]))).rejects.toThrow(DENIED);
  });
  it("can log a finding, but not resolve one", async () => {
    const y = await pick("select id from public.yachts limit 1");
    const row = await as("crew", async (q) => (await q("insert into public.findings (yacht_id, type, note) values ($1, 'Leak', 'Drip under sink') returning reported_by, status", [y.id])).rows[0]);
    expect(row).toEqual({ reported_by: ids.crew, status: "open" });
    const r = await as("crew", (q) => q("update public.findings set status = 'resolved'"));
    expect(r.rowCount).toBe(0);
  });
  it("can tick checklist items but not sign the checklist off", async () => {
    const c = await pick("select id from public.checklist_runs limit 1");
    const r = await as("crew", (q) => q(`update public.checklist_runs set items = '[{"text":"x","done":true}]' where id = $1`, [c.id]));
    expect(r.rowCount).toBe(1);
    await expect(as("crew", (q) => q("update public.checklist_runs set signed_off_at = now(), signed_off_by = $2 where id = $1", [c.id, ids.crew]))).rejects.toThrow(DENIED);
  });
  it("can rename themselves but not change their role", async () => {
    const r = await as("crew", (q) => q("update public.profiles set full_name = 'Sophie B' where id = $1", [ids.crew]));
    expect(r.rowCount).toBe(1);
    await expect(as("crew", (q) => q("update public.profiles set role = 'manager' where id = $1", [ids.crew]))).rejects.toThrow(DENIED);
    const other = await as("crew", (q) => q("update public.profiles set full_name = 'x' where id = $1", [ids.crew2]));
    expect(other.rowCount).toBe(0);
  });
  it("cannot write leave or read the audit log", async () => {
    await expect(as("crew", (q) => q("insert into public.leave (profile_id, starts_on, ends_on) values ($1, current_date, current_date)", [ids.crew]))).rejects.toThrow(DENIED);
    expect(await count("crew", "audit_log")).toBe(0);
  });
  it("only sees their own push subscriptions", async () => {
    const n = await as("admin", async (q) => {
      await q("insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth_key) values ($1, 'https://push.test/mgr', 'k', 'a')", [ids.manager]);
      await q("set local role authenticated");
      await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids.crew, role: "authenticated" })]);
      return Number((await q("select count(*) from public.push_subscriptions")).rows[0].count);
    });
    expect(n).toBe(0);
  });
});

describe("manager", () => {
  it("approves a sign-off and it is stamped", async () => {
    const t = await pick("select id from public.tasks where signoff_status = 'pending' limit 1");
    const row = await as("manager", async (q) => (await q("update public.tasks set signoff_status = 'approved' where id = $1 returning signed_off_by, signed_off_at", [t.id])).rows[0]);
    expect(row.signed_off_by).toBe(ids.manager);
    expect(row.signed_off_at).not.toBeNull();
  });
  it("can change a crew member's role and edit fleet setup", async () => {
    const r = await as("manager", (q) => q("update public.profiles set role = 'viewer' where id = $1", [ids.crew2]));
    expect(r.rowCount).toBe(1);
    const y = await as("manager", (q) => q("update public.yachts set base_status = 'crossing' where name = 'Aurora'"));
    expect(y.rowCount).toBe(1);
  });
  it("changes are recorded in the audit log with who did it", async () => {
    const entry = await as("manager", async (q) => {
      await q("update public.yachts set base_status = 'off_season' where name = 'Wanderer'");
      return (await q("select actor, action, changes from public.audit_log where table_name = 'yachts' order by id desc limit 1")).rows[0];
    });
    expect(entry.actor).toBe(ids.manager);
    expect(entry.action).toBe("update");
    expect(entry.changes.base_status).toEqual(["in_season", "off_season"]);
  });
});

describe("data integrity", () => {
  it("a task cannot point at an area on a different yacht", async () => {
    const r = await pick("select a.id area, (select id from public.yachts y where y.id <> a.yacht_id limit 1) other from public.areas a limit 1");
    await expect(as("manager", (q) => q("insert into public.tasks (yacht_id, area_id, date, title) values ($1, $2, current_date, 'x')", [r.other, r.area]))).rejects.toThrow(/does not belong to this yacht/);
  });
  it("the task generator cannot create the same SOP task twice for a day", async () => {
    const t = await pick("select sop_id, yacht_id, area_id, date, title from public.tasks where sop_id is not null limit 1");
    await expect(as("admin", (q) => q("insert into public.tasks (sop_id, yacht_id, area_id, date, title) values ($1,$2,$3,$4,$5)", [t.sop_id, t.yacht_id, t.area_id, t.date, t.title]))).rejects.toThrow(/duplicate key/);
  });
  it("trips cannot end before they start", async () => {
    const y = await pick("select id from public.yachts limit 1");
    await expect(as("manager", (q) => q("insert into public.trips (yacht_id, type, starts_on, ends_on) values ($1, 'owner', current_date, current_date - 1)", [y.id]))).rejects.toThrow(/check constraint/);
  });
  it("photo storage bucket is private", async () => {
    const b = await pick("select public from storage.buckets where id = 'photos'");
    expect(b.public).toBe(false);
  });
});
describe("users & access", () => {
  it("only a manager can list users with login status", async () => {
    const rows = await as("manager", async (q) => (await q("select * from public.admin_list_users()")).rows);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    expect(rows.find((r) => r.id === ids.crew)).toMatchObject({ role: "crew", active: true, joined: true });
    for (const who of ["crew", "viewer", "inactive"]) {
      await expect(as(who, (q) => q("select * from public.admin_list_users()"))).rejects.toThrow(/Only a manager/);
    }
    await expect(as("anon", (q) => q("select * from public.admin_list_users()"))).rejects.toThrow(/permission denied/);
  });
  it("profiles carry the login email", async () => {
    const r = await pick("select email from public.profiles where id = $1", [ids.crew]);
    expect(r.email).toBe("pegasus.sophie@example.com");
  });
  it("crew cannot change their email on the profile", async () => {
    await expect(as("crew", (q) => q("update public.profiles set email = 'x@example.com' where id = $1", [ids.crew]))).rejects.toThrow(DENIED);
  });
  it("the last active manager cannot be demoted, deactivated or deleted", async () => {
    await expect(as("admin", async (q) => {
      await q("update public.profiles set active = false where role = 'manager' and id <> $1", [ids.manager]);
      await q("update public.profiles set role = 'crew' where id = $1", [ids.manager]);
    })).rejects.toThrow(/at least one active manager/);
    await expect(as("admin", async (q) => {
      await q("update public.profiles set active = false where role = 'manager' and id <> $1", [ids.manager]);
      await q("update public.profiles set active = false where id = $1", [ids.manager]);
    })).rejects.toThrow(/at least one active manager/);
    await expect(as("admin", async (q) => {
      await q("update public.profiles set active = false where role = 'manager' and id <> $1", [ids.manager]);
      await q("delete from public.profiles where id = $1", [ids.manager]);
    })).rejects.toThrow(/at least one active manager/);
  });
  it("a manager can deactivate another person, who then sees nothing", async () => {
    const n = await as("admin", async (q) => {
      await q("update public.profiles set active = false where id = $1", [ids.crew]);
      await q("set local role authenticated");
      await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids.crew, role: "authenticated" })]);
      return Number((await q("select count(*) from public.tasks")).rows[0].count);
    });
    expect(n).toBe(0);
  });
});