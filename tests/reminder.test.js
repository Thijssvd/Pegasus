import { describe, it, expect } from "vitest";
import { taskFromDb, taskToDb } from "../src/lib/mappers.js";

const row = {
  id: "t1", yacht_id: "y1", date: "2026-12-07", title: "Reminder test",
  reminder_at: "2026-12-07T09:30:00Z", reminder_sent_at: null,
};

describe("task reminders", () => {
  it("maps reminder fields from and to the database", () => {
    const t = taskFromDb(row);
    expect(t.reminderAt).toBe("2026-12-07T09:30:00Z");
    expect(t.reminderSentAt).toBe(null);

    const out = taskToDb(t);
    expect(out.reminder_at).toBe("2026-12-07T09:30:00.000Z");
    expect(out.reminder_sent_at).toBe(null);
  });

  it("clears the sent marker when a reminder exists", () => {
    const t = taskFromDb({ ...row, reminder_sent_at: "2026-12-07T09:31:00Z" });
    expect(t.reminderSentAt).toBe("2026-12-07T09:31:00Z");
    expect(taskToDb(t).reminder_sent_at).toBe("2026-12-07T09:31:00.000Z");
  });
});
