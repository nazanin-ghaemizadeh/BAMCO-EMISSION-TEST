-- Shared, opt-in field defaults, separate from test records and measured results.
create table public.emission_vehicle_defaults (
 id text primary key check (length(id) between 1 and 120),
 model text not null check (length(btrim(model)) between 1 and 120),
 cells jsonb not null default '{}'::jsonb check (
  jsonb_typeof(cells)='object' and octet_length(cells::text)<=100000
  and not (cells ?| array['C5','C6','C15','C90','C111'])
 ),
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 created_by uuid not null references auth.users(id),
 updated_by uuid not null references auth.users(id),
 constraint emission_defaults_model_key check (id=lower(btrim(regexp_replace(normalize(btrim(model),NFKC),'[[:space:]‌_-]+',' ','g'))))
);
alter table public.emission_vehicle_defaults enable row level security;
revoke all on public.emission_vehicle_defaults from public,anon,authenticated;
grant select,insert,update on public.emission_vehicle_defaults to authenticated;
create policy emission_defaults_read on public.emission_vehicle_defaults for select to authenticated
 using ((select public.can_access_feature('emissionTests','view')));
create policy emission_defaults_create on public.emission_vehicle_defaults for insert to authenticated
 with check ((select public.can_access_feature('emissionTests','edit')) and created_by=(select auth.uid()) and updated_by=(select auth.uid()));
create policy emission_defaults_edit on public.emission_vehicle_defaults for update to authenticated
 using ((select public.can_access_feature('emissionTests','edit')))
 with check ((select public.can_access_feature('emissionTests','edit')) and updated_by=(select auth.uid()));
create function private.emission_defaults_stamp() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if NEW.id<>OLD.id then raise exception 'Vehicle key is immutable'; end if;
  NEW.created_by:=OLD.created_by; NEW.created_at:=OLD.created_at; NEW.revision:=OLD.revision+1;
 else
  NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp(); NEW.revision:=1;
 end if;
 NEW.updated_by:=auth.uid(); NEW.updated_at:=clock_timestamp(); return NEW;
end $$;
revoke all on function private.emission_defaults_stamp() from public,anon,authenticated;
create trigger emission_defaults_stamp before insert or update on public.emission_vehicle_defaults
 for each row execute function private.emission_defaults_stamp();
