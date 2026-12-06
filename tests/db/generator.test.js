// The server-side task generator and its date rules, tested on the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as } from "./helpers.js";

beforeAll(setup, 30000);
afterAll(teardown);

const ALL = "'{off_season,in_season_no_guests,in_season_guests,yard,crossing}'::public.op_status[]";

async function makeYacht(q, over = {}) {
  const r = await q(
    "insert into public.yachts (name, base_status, guests_aboard, sort) values ($1, $2, $3, 90) returning id",
    [over.name || "Test Yacht", over.base_status || "in_season", over.guests_aboard ?? false],
  );
  return r.rows[0].id;
}
async function makeSop(q, yachtId, over = {}) {
  const r = await q(
    `insert into public.sops (yacht_id, title, freq, anchor, starts_on, scope, applies_in, steps)
     values ($1, $2, $3, $4, $5, $6, ${over.applies_in || ALL}, $7) returning id`,
    [yachtId, over.title || "Test routine", over.freq || "daily", over.anchor ?? null,
      over.starts_on ?? null, over.scope || "yacht", over.steps || ["Step one", "Step two"]],
  );
  return r.rows[0].id;
}

describe("generate_tasks", () => {
  it("creates one task per cabin and never duplicates", async () => {
    const out = await as("manager", async (q) => {
      const y = await makeYacht(q);
      await q("insert into public.areas (yacht_id, name, grp, is_cabin) values ($1, 'Test cabin 1', 'guest', true)", [y]);
      await q("insert into public.areas (yacht_id, name, grp, is_cabin) values ($1, 'Test cabin 2', 'guest', true)", [y]);
      const s = await makeSop(q, y, { scope: "guest_cabin", title: "Test cabin routine" });

      const count = async () => Number((await q("select count(*)::int n from public.tasks where sop_id = $1", [s])).rows[0].n);
      expect(await count()).toBe(0);

      await q("select public.generate_tasks(current_date, 1)");
      expect(await count()).toBe(2);
      const titles = (await q("select title from public.tasks where sop_id = $1 order by title", [s])).rows.map((r) => r.title);
      expect(titles).toEqual(["Test cabin routine — Test cabin 1", "Test cabin routine — Test cabin 2"]);

      await q("select public.generate_tasks(current_date, 1)");
      expect(await count()).toBe(2); // second run is a no-op

      // A task somebody has touched is never overwritten.
      const id = (await q("select id from public.tasks where sop_id = $1 limit 1", [s])).rows[0].id;
      await q("update public.tasks set note = 'keep me', status = 'doing' where id = $1", [id]);
      await q("select public.generate_tasks(current_date, 1)");
      const after = (await q("select note, status from public.tasks where id = $1", [id])).rows[0];
      expect(after).toEqual({ note: "keep me", status: "doing" });
      return true;
    });
    expect(out).toBe(true);
  });

  it("follows the operational status on the date", async () => {
    await as("manager", async (q) => {
      const y = await makeYacht(q, { base_status: "yard" });
      const s = await makeSop(q, y, { applies_in: "'{in_season_guests}'::public.op_status[]" });
      const count = async () => Number((await q("select count(*)::int n from public.tasks where sop_id = $1", [s])).rows[0].n);

      await q("select public.generate_tasks(current_date, 1)");
      expect(await count()).toBe(0);   // yard: no guest routines

      await q("insert into public.trips (yacht_id, type, starts_on, ends_on) values ($1, 'day', current_date, current_date)", [y]);
      await q("select public.generate_tasks(current_date, 1)");
      expect(await count()).toBe(1);   // a trip means guests aboard, so it runs
    });
  });

  it("is manager-only when called from the app", async () => {
    await expect(as("crew", (q) => q("select public.generate_tasks(current_date, 1)")))
      .rejects.toThrow(/Only a manager/);
  });
});

describe("nightly schedule", () => {
  it("is scheduled when pg_cron is available", async () => {
    const job = await as("admin", async (q) => {
      const ext = Number((await q("select count(*)::int n from pg_extension where extname = 'pg_cron'")).rows[0].n);
      if (!ext) return null;
      return (await q("select schedule from cron.job where jobname = 'pegasus-generate-tasks'")).rows[0] || null;
    });
    if (job) expect(job.schedule).toBe("0 2 * * *");
  });
});

describe("sop_due_on", () => {  it("handles weekly, monthly and biweekly schedules", async () => {
    await as("manager", async (q) => {
      const y = await makeYacht(q);
      const weekly = await makeSop(q, y, { freq: "weekly", anchor: 3 });
      const monthly = await makeSop(q, y, { freq: "monthly", anchor: 10 });
      const biweekly = await makeSop(q, y, { freq: "biweekly", anchor: 3, starts_on: "2026-01-07" });

      const due = async (id, date) => (await q("select public.sop_due_on(s.*, $2::date) d from public.sops s where s.id = $1", [id, date])).rows[0].d;
      // 2026-12-09 is a Wednesday (weekday 3)
      expect(await due(weekly, "2026-12-09")).toBe(true);
      expect(await due(weekly, "2026-12-10")).toBe(false);
      expect(await due(monthly, "2026-12-10")).toBe(true);
      expect(await due(monthly, "2026-12-11")).toBe(false);
      // 2026-01-07 is a Wednesday and the start week; two weeks later it is due again.
      expect(await due(biweekly, "2026-12-09")).toBe(true);
      expect(await due(biweekly, "2026-12-16")).toBe(false);
      expect(await due(biweekly, "2026-12-23")).toBe(true);
    });
  });
});
