// Findings → crew task and finding photos, tested on the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, pick, ids } from "./helpers.js";

const DENIED = /row-level security|permission denied|Only a manager|must be created as yourself/i;

beforeAll(setup, 30000);
afterAll(teardown);

describe("assigning a finding to crew", () => {
  it("lets a manager link the finding to a task; crew cannot change a finding", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    const f = await pick("select id from public.findings limit 1");

    const denied = await as("crew", (q) => q("update public.findings set status = 'assigned' where id = $1 returning id", [f.id]));
    expect(denied.rowCount).toBe(0);

    await as("manager", async (q) => {
      const t = (await q("insert into public.tasks (yacht_id, date, title, source) values ($1, current_date, 'Fix the leak', 'finding') returning id", [y.id])).rows[0];
      const r = await q("update public.findings set status = 'assigned', task_id = $2 where id = $1 returning status, task_id", [f.id, t.id]);
      expect(r.rows[0].status).toBe("assigned");
      expect(r.rows[0].task_id).toBe(t.id);
    });
  });
});

describe("finding photos", () => {
  it("staff can attach a photo to a finding, viewer cannot", async () => {
    const f = await pick("select id from public.findings order by created_at limit 1");
    const path = "fleet/test-finding-" + Date.now() + ".jpg";

    const row = await as("crew", async (q) => (await q(
      "insert into public.photos (storage_path, kind, finding_id) values ($1, 'evidence', $2) returning uploaded_by, finding_id",
      [path, f.id],
    )).rows[0]);
    expect(row.finding_id).toBe(f.id);
    expect(row.uploaded_by).toBe(ids.crew);

    await expect(as("viewer", (q) => q("insert into public.photos (storage_path, finding_id) values ($1, $2)", [path + "-v", f.id])))
      .rejects.toThrow(DENIED);
  });

  it("a photo belongs to exactly one record", async () => {
    const f = await pick("select id from public.findings limit 1");
    const a = await pick("select id from public.areas limit 1");
    await expect(as("manager", (q) => q(
      "insert into public.photos (storage_path, finding_id, area_id) values ($1, $2, $3)",
      ["fleet/both.jpg", f.id, a.id],
    ))).rejects.toThrow(/check constraint/i);
  });
});
