-- Step 7: leave changes need to reach the other phones as well.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leave'
  ) then
    alter publication supabase_realtime add table public.leave;
  end if;
end $$;
