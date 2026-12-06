// Turnover checklists generated from trips, tested on the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, pick, ids } from "./helpers.js";

const DENIED = /row-level security|permission denied|Only a manager|must be created as yourself/i;

beforeAll(setup, 30000);
afterAll(teardown);

async function makeTrip(q, yachtId, type, startOffset, endOffset) {
  return (await q(
    "insert into public.trips (yacht_id, type, title, starts_on, ends_on) values ($1, $2, 'Test trip', current_date + $3::int, current_date + $4::int) returning id",
    [yachtId, type, startOffset, endOffset],
  )).rows[0].id;
}
const runsFor = async (q, tripId) => (await q(
  `select r.kind, r.due_date::text due, t.starts_on::text starts, t.ends_on::text ends
   from public.checklist_runs r join public.trips t on t.id = r.trip_id
   where r.trip_id = $1 order by r.kind`, [tripId])).rows;

describe("generate_turnovers", () => {
  it("creates owner arrival and departure, once", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    await as("manager", async (q) => {
      const tripId = await makeTrip(q, y.id, "owner", 2, 5);
      await q("select public.generate_turnovers(current_date, 14)");
      const runs = await runsFor(q, tripId);
      expect(runs.map((r) => r.kind)).toEqual(["owner_arrival", "owner_departure"]);
      expect(runs[0].due).toBe(runs[0].starts);
      expect(runs[1].due).toBe(runs[1].ends);

      await q("select public.generate_turnovers(current_date, 14)");
      expect(await runsFor(q, tripId)).toHaveLength(2);
    });
  });

  it("creates the right checklist for charter, rental and day trips", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    await as("manager", async (q) => {
      const charter = await makeTrip(q, y.id, "charter", 2, 4);
      const rental = await makeTrip(q, y.id, "rental", 2, 4);
      const day = await makeTrip(q, y.id, "day", 2, 2);
      await q("select public.generate_turnovers(current_date, 14)");
      expect((await runsFor(q, charter)).map((r) => r.kind)).toEqual(["charter_turnover"]);
      expect((await runsFor(q, rental)).map((r) => r.kind)).toEqual(["rental_changeover"]);
      expect(await runsFor(q, day)).toHaveLength(0);
    });
  });

  it("prefers a per-boat template", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    await as("manager", async (q) => {
      await q(
        "insert into public.checklist_templates (name, kind, yacht_id, items) values ('Boat owner arrival', 'owner_arrival', $1, array['Boat specific item'])",
        [y.id],
      );
      const tripId = await makeTrip(q, y.id, "owner", 2, 5);
      await q("select public.generate_turnovers(current_date, 14)");
      const arrival = (await q("select items from public.checklist_runs where trip_id = $1 and kind = 'owner_arrival'", [tripId])).rows[0];
      expect(arrival.items[0].text).toBe("Boat specific item");
    });
  });

  it("is manager-only and accepts crew ticking but not sign-off", async () => {
    await expect(as("crew", (q) => q("select public.generate_turnovers(current_date, 14)")))
      .rejects.toThrow(/Only a manager/);

    const run = await pick("select id, items from public.checklist_runs where signed_off_at is null limit 1");
    const items = run.items.map((it) => ({ ...it, done: true, done_by: ids.crew }));
    const ticked = await as("crew", (q) => q("update public.checklist_runs set items = $2::jsonb where id = $1 returning id", [run.id, JSON.stringify(items)]));
    expect(ticked.rowCount).toBe(1);
    await expect(as("crew", (q) => q("update public.checklist_runs set signed_off_by = $1, signed_off_at = now() where id = $2", [ids.crew, run.id])))
      .rejects.toThrow(DENIED);

    await as("manager", async (q) => {
      const r = await q("update public.checklist_runs set signed_off_by = $1, signed_off_at = now() where id = $2 returning signed_off_at", [ids.manager, run.id]);
      expect(r.rows[0].signed_off_at).toBeTruthy();
    });
  });
});
