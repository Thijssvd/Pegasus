# Pegasus — Requirements

_Status: **CONFIRMED by owner, 2026-12-04** (Phase 1)._

## 1. Context and goal
- **User:** fleet interior manager who runs the interior of all yachts.
- **Fleet:** 4 real yachts: **YTL Princess, The Journey, Alexa, Moonraker**.
- **Crew work across all 4 boats.** Crew are not tied to one vessel, and I assign work across the fleet.
- **Use:** mixed owner use and charter. **Alexa** is rented on Airbnb/booking.com this winter, with day trips planned for next year.
- **No real data in the app yet.** We start fresh, with no data migration.
- **Primary focus:** delegating work, SOPs and checklists. Inventory and laundry come later.
- **Problems with how it's done today:** instructions get lost in WhatsApp chats, there's no overview of what's done on which boat, paper and Excel checklists get lost and keep no history, I repeat the same standards to every new crew member, and I have nothing to show owners as proof of work.
- **Deal-breakers:** too many taps, slow or unreliable, hard to set up, ugly or confusing.

## 2. Users, roles and permissions
| Role | Who | Can do |
|---|---|---|
| **Manager** | Me | Everything, on all boats: plan, assign, edit SOPs/checklists, sign off, manage users and settings. |
| **Crew** | Stews / housekeeping / laundry | See tasks on any boat; complete tasks and tick off steps; comment; flag problems; log findings; **create tasks** (for themselves or others); **claim unassigned tasks**. Cannot edit SOPs, schedules, settings or users. |
| **Viewer** | Shore office / owner's office | **Read-only dashboard**: status of all boats, readiness, open defects. No guest personal data. No editing. |
| _(Chief stew — future)_ | None today | Possible later role (manager rights for one boat). Not built now. |

- Captains, deckhands and contractors do not need logins.
- **Sign-off** applies only to selected tasks and checklists (turnovers, deep cleans, readiness), and only the manager signs off.
- **Photo proof is not required.** Photos are for defects and setup references.

## 3. Fleet vs vessel
- **Shared fleet-wide:** SOP library (with optional per-boat versions), checklist templates, suppliers and contractors, inventory item catalogue, guest/owner profiles.
- **Per boat:** areas/cabins, tasks, trips, findings/defects, work orders, stock counts, status.
- Switching boats: an "All boats" view plus one view per boat (as now).

## 4. Daily operations (priority)
- SOPs generate tasks automatically, per boat or per cabin, depending on frequency and **boat status**.
- **The manager assigns individual tasks** to people on any boat. Crew can also create tasks.
- **Crew can claim an unassigned task** from My tasks; the claim records who took it and the manager can reassign.
- Inside a task: **tick off the SOP steps**, **priority and due time**, **comments** between manager and crew, **"flag a problem"** (sends the task back to the manager with a reason). Time spent is recorded.
- **Missed tasks stay on their planned date and show as overdue** until done, skipped with a reason, or carried to today (a copy, so the original date stays in the record).
- **Reminders** can be set on time-sensitive tasks.
- Findings (defects) can be **assigned to crew as tasks** or turned into **contractor work orders** (as now).
- The morning/afternoon **Watch rounds are replaced** by a normal **daily walkthrough routine per boat** (checks for leaks, lights and security) with a quick "log finding" button.

## 5. Boat status, trips and turnovers
- Statuses: **Off-season · In season, no guests · In season, guests aboard · Yard/refit · Crossing/delivery.** The status decides which routines run.
- **Status on a date** is derived: a trip covering that date means "guests aboard"; otherwise the boat's base status and the manual "guests aboard" switch apply. Overlapping trips are allowed (same-day changeovers) and the app warns.
- **A trip calendar per boat** (owner trip, charter, rental stay, later day trips) **drives the status** and creates turnover checklists automatically.
- Rental stays are entered by hand; no Airbnb/booking.com import.
- Turnover checklists: **Owner arrival · Owner departure · Charter turnover · Rental changeover**. Templates are shared and adjustable per boat. The manager signs them off.

## 6. Guests and owners
Profiles are shared across the fleet and visible only to the manager and crew. They hold:
- allergies and dietary needs (shown prominently on trips and turnovers)
- drink and food preferences
- cabin and setup preferences
- occasions and notes
- children and pets

This is sensitive personal data (GDPR): access is limited, nothing is sent to AI services, and a profile can be deleted on request.

## 7. Crew
- **Leave and days off** per person. The app warns when assigning work to someone who is off.
- No shift rota or rotation handovers needed.

## 8. Reporting
- **Weekly fleet summary** (done / overdue / flagged per boat and per person).
- **Turnover/readiness record** per trip (what was signed off, by whom, when). This is the proof for owners.
- **Open defects and work orders** per boat.
- Formats: **on screen, print/save as PDF, automatic weekly email** (the report in the email plus an "open in app" link; attachments later).

## 9. Notifications
- **Phone push notifications** (installed app; on iPhone it must be added to the home screen).
- Crew: **new task assigned to me**, **reminders** for time-sensitive tasks.
- Manager: **task flagged / problem**, **overdue tasks**, **daily digest** (email).
- **Email is deferred** until a verified sending domain exists (owner decision 2026-12-06). **Push is built first**; the daily digest and weekly email follow when email is available. Links are shared manually until then.

## 10. Later (not in the first version)
- **Inventory and provisioning:** cleaning supplies, amenities, linen and towels, beverages and wine, food, paper and consumables. Count plus minimum level per boat, with an automatic shopping list. Buying happens through supplier orders and local shop runs. Spend per boat per month. No barcode scanning.
- **Laundry** module.
- **Asset register / warranties.**
- **AI assistant:** hidden for now and brought back later with one shared key managed by the manager.
- **Chief stew role.**
- Day-trip workflow for Alexa.

## 11. Technical constraints
- Devices: **crew's own phones (mixed iPhone/Android)**; laptops for the manager.
- Users can be assumed to be **online**. Basic offline tolerance is nice to have but not required.
- **English only.**
- Hosting: **Netlify + Supabase** (EU region). Free tier while building; **Supabase Pro (~$25/month, daily backups) from the day real crew use it.**

## 12. Minimum for first real use (MVP)
The crew get the app only when all of these work:
1. **Logins and roles** (manager / crew / viewer)
2. **SOPs → tasks → assign → done**, with steps, comments, flags and overdue
3. **Trip calendar and turnover checklists** with sign-off
4. **Findings/defects**: log, assign to crew, work orders
5. **Notifications — push**: task assigned, task flagged, reminders, overdue. **Email** (digest, weekly report, reminders) follows as soon as a verified sending domain exists — accepted deferral.
6. **Reports**: weekly fleet summary and turnover record, on screen and as PDF. The weekly email follows with email.

Guest profiles follow right after the MVP (they're useful but not blocking).

## Resolved questions
Recorded 2026-12-06 after the roadmap review (full detail in `docs/ROADMAP.md` §5).
- Q1 Hosting: Supabase (Pro at go-live) + Netlify.
- Q2 Watch rounds: replaced by a daily walkthrough task.
- Q3 Weekly report: owner, Monday 07:00, in-app + email.
- Q4 Timezone: Europe/Amsterdam for everyone.
- Q5 Daily digest: 07:00.
- Q6 Email format: report in the email + "open in app / save as PDF" link; attachments later.
- Q7 Starter content: seed sensible SOPs and turnover items; the owner edits them in the app.
- Q8 Name and look: keep "Pegasus" and the navy/brass style.
- Q9 Overdue: the planned date never changes; overdue is shown in its own section; "carry to today" copies.
- Q10 Overlapping trips: allowed for same-day changeovers; the app warns.
- Q11 Retention: completed tasks and signed-off checklists are kept; soft-delete only.
- Q12 Notifications: email first, push next, both before go-live.
- Q13 Turnovers: arrival checklist 2 days before the start date (due on the start date); departure/changeover due on the end date.
- Q14 Reminders: only when the manager sets one.
- Q15 URL: Netlify subdomain during the build; custom domain optional before go-live.
- Q16 Offline: online-first with a cached shell and an offline banner; no offline writes.
- Q17 Email sending: deferred until a verified domain exists; push goes first.
- Q18 App URL: stay on the Netlify subdomain; a custom domain is optional later.
- Q19 Crew claiming: any crew may claim an unassigned task; the manager can reassign.
- Q20 Sign-off: per SOP, default on for turnovers, deep cleans and guest readiness.
- Q21 Report recipients: the owner + an external office email (address to come).
- Q22 Fleet data: reuse the real area lists for YTL Princess, The Journey and Alexa; Moonraker areas to come before go-live.
- Q23 Deployment: push/deploy after step 9.
- Q24 Push notifications: built in step 10b — per-device Enable/Test in Settings, task assigned/flagged, reminders from the task editor, and one daily overdue summary per manager. iPhone requires the app on the Home Screen. Email stays deferred by Q17.

**Still open:** external office email address; Moonraker areas; a verified email domain (when available); optional custom domain.