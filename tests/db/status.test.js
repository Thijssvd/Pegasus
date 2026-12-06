// The per-date operational status function, tested against the demo project.
// Every check runs in a transaction that is rolled back.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setup, teardown, as, pick } from "./helpers.js";

beforeAll(setup, 30000);
afterAll(teardown);

const DATE = "current_date + 365"; // far enough away that the demo trips never cover it
const statusOn = (who, yachtId, dateSql) => as(who, async (q) => {
  const r = await q(`select public.yacht_status_on($1, ${dateSql}) s`, [yachtId]);
  return r.rows[0].s;
});

describe("yacht_status_on", () => {
  it("uses the base status and the manual guests switch outside trips", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");

    const off = await as("manager", async (q) => {
      await q("delete from public.trips where yacht_id = $1", [y.id]);
      await q("update public.yachts set base_status = 'off_season', guests_aboard = false where id = $1", [y.id]);
      return (await q(`select public.yacht_status_on($1, ${DATE}) s`, [y.id])).rows[0].s;
    });
    expect(off).toBe("off_season");

    const noGuests = await as("manager", async (q) => {
      await q("update public.yachts set base_status = 'in_season', guests_aboard = false where id = $1", [y.id]);
      return (await q(`select public.yacht_status_on($1, ${DATE}) s`, [y.id])).rows[0].s;
    });
    expect(noGuests).toBe("in_season_no_guests");

    const guests = await as("manager", async (q) => {
      await q("update public.yachts set guests_aboard = true where id = $1", [y.id]);
      return (await q(`select public.yacht_status_on($1, ${DATE}) s`, [y.id])).rows[0].s;
    });
    expect(guests).toBe("in_season_guests");

    const yard = await as("manager", async (q) => {
      await q("update public.yachts set base_status = 'yard', guests_aboard = true where id = $1", [y.id]);
      return (await q(`select public.yacht_status_on($1, ${DATE}) s`, [y.id])).rows[0].s;
    });
    expect(yard).toBe("yard");
  });

  it("lets a trip win over the base status", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    const got = await as("manager", async (q) => {
      await q("delete from public.trips where yacht_id = $1", [y.id]);
      await q("update public.yachts set base_status = 'yard', guests_aboard = false where id = $1", [y.id]);
      await q("insert into public.trips (yacht_id, type, starts_on, ends_on) values ($1, 'day', current_date, current_date)", [y.id]);
      const today = (await q(`select public.yacht_status_on($1, current_date) s`, [y.id])).rows[0].s;
      const tomorrow = (await q(`select public.yacht_status_on($1, current_date + 1) s`, [y.id])).rows[0].s;
      return { today, tomorrow };
    });
    expect(got.today).toBe("in_season_guests");
    expect(got.tomorrow).toBe("yard");
  });

  it("is callable by crew (read-only) and returns nothing for an unknown yacht", async () => {
    const y = await pick("select id from public.yachts order by sort limit 1");
    await expect(statusOn("crew", y.id, DATE)).resolves.toBeTruthy();
    const missing = await statusOn("crew", "00000000-0000-0000-0000-000000000000", DATE);
    expect(missing).toBe(null);
  });
});
