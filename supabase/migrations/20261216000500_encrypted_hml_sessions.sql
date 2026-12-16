create table public.cicom_sessions_hml (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  subject uuid not null,
  sealed text not null check(length(sealed) between 40 and 32768),
  expires_at timestamptz not null,
  idle_at timestamptz not null
);
create index cicom_sessions_subject on public.cicom_sessions_hml(subject);
create index cicom_sessions_idle on public.cicom_sessions_hml(idle_at);
alter table public.cicom_sessions_hml enable row level security;
revoke all on public.cicom_sessions_hml from public, anon, authenticated;
grant select, insert, delete, update(sealed,idle_at) on public.cicom_sessions_hml to anon;
grant execute on function cicom_private.from_gateway() to anon;
create policy session_backend on public.cicom_sessions_hml for all to anon
using ((select cicom_private.from_gateway()))
with check ((select cicom_private.from_gateway()) and expires_at <= now()+interval '12 hours 1 minute'
and idle_at <= now()+interval '16 minutes');
create function cicom_private.purge_sessions() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
  delete from public.cicom_sessions_hml where idle_at < now() or expires_at < now();
  return null;
end $$;
revoke all on function cicom_private.purge_sessions() from public,anon,authenticated;
create trigger purge_sessions after insert on public.cicom_sessions_hml
for each statement execute function cicom_private.purge_sessions();
