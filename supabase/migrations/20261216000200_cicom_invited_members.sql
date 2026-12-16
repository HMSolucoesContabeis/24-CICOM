create schema if not exists cicom_private;
revoke all on schema cicom_private from public, anon, authenticated;

create table cicom_private.access_history (
  event_id bigint generated always as identity primary key,
  occurred_at timestamptz not null default clock_timestamp(),
  actor name not null default current_user,
  subject uuid not null,
  old_profile text,
  old_active boolean,
  new_profile text not null,
  new_active boolean not null
);
alter table cicom_private.access_history enable row level security;
revoke all on cicom_private.access_history from public, anon, authenticated;

-- Restricted to the database operator until the administrative UI is available.
create function cicom_private.set_membership(target uuid, requested_profile text, enabled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare previous public.cicom_memberships%rowtype;
begin
  perform 1 from auth.users where id = target and invited_at is not null
    and deleted_at is null and not is_anonymous for update;
  if not found then raise exception 'Conta convidada obrigatória'; end if;
  select * into previous from public.cicom_memberships where user_id = target for update;
  if found and previous.profile = requested_profile and previous.active = enabled then return; end if;
  insert into public.cicom_memberships(user_id,profile,active)
  values(target,requested_profile,enabled)
  on conflict (user_id) do update set profile = excluded.profile, active = excluded.active;
  insert into cicom_private.access_history(subject,old_profile,old_active,new_profile,new_active)
    values(target,previous.profile,previous.active,requested_profile,enabled);
end;
$$;
revoke all on function cicom_private.set_membership(uuid,text,boolean) from public, anon, authenticated;
