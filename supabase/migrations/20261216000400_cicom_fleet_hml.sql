create table cicom_private.gateway (
  id boolean primary key check(id),
  digest bytea not null
);
alter table cicom_private.gateway enable row level security;
revoke all on cicom_private.gateway from public,anon,authenticated;

create function cicom_private.from_gateway() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from cicom_private.gateway
    where digest=sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-cicom-gate','UTF8')))
$$;
revoke all on function cicom_private.from_gateway() from public,anon;
grant execute on function cicom_private.from_gateway() to authenticated;

create table public.cicom_fleet_hml (
  unit text primary key default '24-CICOM' check(unit='24-CICOM'),
  revision bigint not null default 1 check(revision>0),
  payload jsonb not null check (
    payload ?& array['vehicles','checks','faults','log']
    and jsonb_typeof(payload->'vehicles')='array'
    and jsonb_typeof(payload->'checks')='array'
    and jsonb_typeof(payload->'faults')='array'
    and jsonb_typeof(payload->'log')='array'
  )
);
alter table public.cicom_fleet_hml enable row level security;
revoke all on public.cicom_fleet_hml from public,anon,authenticated;
grant select,insert(payload),update(payload) on public.cicom_fleet_hml to authenticated;
create policy fleet_access on public.cicom_fleet_hml for all to authenticated
using ((select cicom_private.from_gateway()) and exists(
 select m.user_id from public.cicom_memberships m where m.unit=cicom_fleet_hml.unit
));

create table cicom_private.fleet_events (
  revision bigint primary key,
  actor uuid not null,
  saved_at timestamptz not null default clock_timestamp(),
  fingerprint bytea not null
);
alter table cicom_private.fleet_events enable row level security;
revoke all on cicom_private.fleet_events from public,anon,authenticated;
create function cicom_private.record_fleet_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' then new.revision:=old.revision+1; end if;
  insert into cicom_private.fleet_events(revision,actor,fingerprint)
    values(new.revision,auth.uid(),sha256(convert_to(new.payload::text,'UTF8')));
  return new;
end $$;
revoke all on function cicom_private.record_fleet_change() from public,anon,authenticated;
create trigger record_fleet_change before insert or update on public.cicom_fleet_hml
for each row execute function cicom_private.record_fleet_change();
