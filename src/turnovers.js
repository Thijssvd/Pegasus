// Local-development turnover generation: the server does this in the cloud
// (public.generate_turnovers), so the demo works without one.
import { newId } from "./lib/ids.js";
import { addDays, parseYmd, ymd } from "./lib/util.js";
import { state, yachtById } from "./store.js";
import { pickTemplate, turnoverKindsForTrip, turnoverKindLabel } from "./lib/checklists.js";

const shift = (ds, n) => ymd(addDays(parseYmd(ds), n));

export function generateTurnoversLocal(todayDs = ymd(new Date()), days = 14) {
  state.checklists = state.checklists || [];
  state.templates = state.templates || [];
  let made = 0;

  for (const trip of state.trips || []) {
    for (const kind of turnoverKindsForTrip(trip.type)) {
      if (state.checklists.some((c) => c.tripId === trip.id && c.kind === kind)) continue;

      let due;
      if (kind === "owner_departure") {
        due = trip.endsOn;
        if (due < todayDs || due > shift(todayDs, days)) continue;
      } else {
        due = trip.startsOn;
        const eligible = (due >= todayDs && due <= shift(todayDs, 2))
          || (due < todayDs && trip.endsOn >= todayDs);
        if (!eligible) continue;
      }

      const tpl = pickTemplate(state.templates, kind, trip.yachtId);
      if (!tpl) continue;
      const y = yachtById(trip.yachtId);
      state.checklists.push({
        id: newId(), yachtId: trip.yachtId, tripId: trip.id, templateId: tpl.id, kind,
        title: turnoverKindLabel(kind) + (y ? " — " + y.name : ""),
        dueDate: due,
        items: (tpl.items || []).map((text) => ({ text, done: false, ok: null, note: "", doneBy: null, doneAt: null })),
        signedOffBy: null, signedOffAt: null,
      });
      made++;
    }
  }
  return made;
}
