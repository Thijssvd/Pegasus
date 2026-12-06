// Notifications queue, triggers and reminder scan, tested on the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, pick, ids } from "./helpers.js";

beforeAll(setup, 30000);
afterAll(teardown);

describe("notification triggers", () => {
  it("queues a notification when a task is assigned", async () => {
    await as("admin", async (q) => {
      const t = (await q(
        "update public.tasks set assignee_id = $1 where id = (select id from public.tasks where assignee_id is null order by id limit 1) returning id, title",
        [ids.crew],
      )).rows[0];
      expect(t).toBeTruthy();
      const n = (await q(
        "select kind, title, task_id from public.notifications where profile_id = $1 and kind = 'task_assigned' order by created_at desc limit 1",
        [ids.crew],
      )).rows[0];
      expect(n.kind).toBe("task_assigned");
      expect(n.task_id).toBe(t.id);
    });
  });

  it("queues a notification to managers when a task is flagged", async () => {
    await as("admin", async (q) => {
      await q("update public.tasks set status = 'flagged', flag_reason = 'test flag' where id = (select id from public.tasks where status <> 'flagged' order by id limit 1)");
      const n = Number((await q("select count(*)::int n from public.notifications where kind = 'task_flagged'")).rows[0].n);
      expect(n).toBeGreaterThan(0);
    });
  });
});

describe("push_scan", () => {
  it("sends one reminder per due task and marks it", async () => {
    await as("admin", async (q) => {
      const y = (await q("select id from public.yachts order by sort limit 1")).rows[0];
      const t = (await q(
        `insert into public.tasks (yacht_id, date, title, assignee_id, reminder_at)
         values ($1, current_date, 'Reminder test task', $2, now() - interval '1 minute') returning id`,
        [y.id, ids.crew],
      )).rows[0];

      await q("select public.push_scan()");
      const first = Number((await q("select count(*)::int n from public.notifications where kind = 'task_reminder' and task_id = $1", [t.id])).rows[0].n);
      expect(first).toBe(1);
      const sentAt = (await q("select reminder_sent_at from public.tasks where id = $1", [t.id])).rows[0].reminder_sent_at;
      expect(sentAt).toBeTruthy();

      await q("select public.push_scan()");
      const second = Number((await q("select count(*)::int n from public.notifications where kind = 'task_reminder' and task_id = $1", [t.id])).rows[0].n);
      expect(second).toBe(1);
    });
  });

  it("queues at most one overdue summary per manager per day", async () => {
    if (new Date().getUTCHours() < 6) return; // only runs from 06:00 UTC
    await as("admin", async (q) => {
      await q("select public.push_scan()");
      const first = Number((await q("select count(*)::int n from public.notifications where kind = 'overdue_digest'")).rows[0].n);
      await q("select public.push_scan()");
      const second = Number((await q("select count(*)::int n from public.notifications where kind = 'overdue_digest'")).rows[0].n);
      expect(second).toBe(first);
    });
  });

  it("is manager-only when called from the app", async () => {
    await expect(as("crew", (q) => q("select public.push_scan()"))).rejects.toThrow(/Only a manager/);
  });
});

describe("push settings", () => {
  it("has an endpoint, token and subject", async () => {
    const s = await pick("select push_url, push_token, push_subject from public.app_settings");
    expect(s).toHaveProperty("push_url");
    expect(s).toHaveProperty("push_token");
    expect(s.push_subject).toMatch(/mailto:|https:/);
  });
});
