-- Step 8: the daily walkthrough replaces the old morning/afternoon watch rounds.
-- One shared SOP, one task per boat per day, with a "log any finding" step.
insert into public.sops (yacht_id, area_id, title, category, freq, due_time, scope, applies_in,
                         duration_min, steps, materials, safety, requires_signoff, active)
select null, null, 'Daily walkthrough', 'Other', 'daily', '09:00', 'yacht',
       '{off_season,in_season_no_guests,in_season_guests,yard,crossing}'::public.op_status[],
       20,
       array['Walk all interior spaces','Check for leaks, damp and smells','Check lights, AC and dehumidifiers','Check hatches, doors and security','Log any finding with a photo'],
       '', '', false, true
where not exists (select 1 from public.sops where title = 'Daily walkthrough' and active);
