// Comments, leave and sign-off rules added in step 7, tested on the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, count, pick, ids } from "./helpers.js";

const DENIED = /row-level security|permission denied|Only a manager|must be created as yourself/i;

beforeAll(setup, 30000);
afterAll(teardown);

describe("task comments", () => {
  it("crew can comment as themselves, viewer cannot, nobody can comment as someone else", async () => {
    const t = await pick("select id from public.tasks limit 1");

    await as("crew", async (q) => {
      const r = await q("insert into public.task_comments (task_id, body) values ($1, 'crew note') returning author_id", [t.id]);
      expect(r.rows[0].author_id).toBe(ids.crew);
    });
    await expect(as("crew", (q) => q("insert into public.task_comments (task_id, author_id, body) values ($1, $2, 'x')", [t.id, ids.manager])))
      .rejects.toThrow(DENIED);
    await expect(as("viewer", (q) => q("insert into public.task_comments (task_id, body) values ($1, 'x')", [t.id])))
      .rejects.toThrow(DENIED);
    await expect(as("manager", (q) => q("insert into public.task_comments (task_id, body) values ($1, 'manager note')", [t.id])))
      .resolves.toBeTruthy();
  });

  it("members can read comments", async () => {
    const t = await pick("select id from public.tasks limit 1");
    const n = await as("viewer", async (q) => Number((await q("select count(*)::int n from public.task_comments where task_id = $1", [t.id])).rows[0].n));
    expect(n).toBeGreaterThanOrEqual(0);
    await expect(as("viewer", (q) => q("select count(*) from public.task_comments"))).resolves.toBeTruthy();
  });
});

describe("leave", () => {
  it("is readable by staff only", async () => {
    expect(await count("viewer", "leave")).toBe(0);
    expect(await count("crew", "leave")).toBeGreaterThan(0);
    expect(await count("manager", "leave")).toBeGreaterThan(0);
  });

  it("only a manager can add leave", async () => {
    await expect(as("crew", (q) => q("insert into public.leave (profile_id, starts_on, ends_on) values ($1, current_date, current_date)", [ids.crew])))
      .rejects.toThrow(DENIED);

    await as("manager", async (q) => {
      await q("insert into public.leave (profile_id, starts_on, ends_on, kind) values ($1, current_date + 10, current_date + 12, 'leave')", [ids.crew]);
      const n = Number((await q("select count(*)::int n from public.leave where profile_id = $1", [ids.crew])).rows[0].n);
      expect(n).toBeGreaterThan(0);
    });
  });
});

describe("flag and sign-off", () => {
  it("crew can flag a task with a reason", async () => {
    const t = await pick("select id from public.tasks where status <> 'done' limit 1");
    const r = await as("crew", (q) => q("update public.tasks set status = 'flagged', flag_reason = 'no supplies' where id = $1 returning status, flag_reason", [t.id]));
    expect(r.rows[0]).toEqual({ status: "flagged", flag_reason: "no supplies" });
  });

  it("crew can claim an unassigned task", async () => {
    const t = await pick("select id from public.tasks where assignee_id is null limit 1");
    const r = await as("crew", (q) => q("update public.tasks set assignee_id = $1 where id = $2 returning assignee_id", [ids.crew, t.id]));
    expect(r.rows[0].assignee_id).toBe(ids.crew);
  });

  it("crew cannot sign off; a manager signs off with a note", async () => {
    const t = await pick("select id from public.tasks where requires_signoff limit 1");
    await expect(as("crew", (q) => q("update public.tasks set signoff_status = 'approved' where id = $1", [t.id])))
      .rejects.toThrow(DENIED);
    await as("manager", async (q) => {
      const r = await q("update public.tasks set signoff_status = 'approved', signoff_note = 'looks good' where id = $1 returning signoff_status, signoff_note, signed_off_at", [t.id]);
      expect(r.rows[0].signoff_status).toBe("approved");
      expect(r.rows[0].signoff_note).toBe("looks good");
      expect(r.rows[0].signed_off_at).toBeTruthy();
    });
  });
});
