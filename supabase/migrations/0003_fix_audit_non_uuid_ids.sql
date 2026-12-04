-- Fix: the audit trigger failed on tables whose id is not a uuid (app_settings).
create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  rid text := coalesce(n->>'id', o->>'id');
  diff jsonb := '{}';
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> 'updated_at' and (o->k) is distinct from (n->k) then
        diff := diff || jsonb_build_object(k, jsonb_build_array(o->k, n->k));
      end if;
    end loop;
    if diff = '{}' then return null; end if;
  elsif tg_op = 'INSERT' then diff := n;
  else diff := o;
  end if;
  insert into public.audit_log (table_name, row_id, action, actor, changes)
  values (tg_table_name,
          case when rid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then rid::uuid end,
          lower(tg_op), auth.uid(), diff);
  return null;
end $$;