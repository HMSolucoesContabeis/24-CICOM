-- Production only. Do not copy existing users or invitation grants.
begin;
create table cicom_private.authorized_emails (
  digest bytea primary key,
  enabled boolean not null,
  valid_from timestamptz not null default now()
);
alter table cicom_private.authorized_emails enable row level security;
revoke all on cicom_private.authorized_emails from public, anon, authenticated;

create function cicom_private.set_email_access(address text, enabled_in boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
  address:=lower(trim(address));
  if address is null or length(address)>254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    then raise exception 'E-mail inválido'; end if;
  insert into cicom_private.authorized_emails as a(digest,enabled)
  values(sha256(convert_to(address,'UTF8')),enabled_in)
  on conflict(digest) do update set enabled=excluded.enabled,valid_from=now()
    where a.enabled is distinct from excluded.enabled;
end $$;
revoke all on function cicom_private.set_email_access(text,boolean) from public,anon,authenticated;

create or replace function cicom_private.sheet_password_access() returns boolean
language sql stable security definer set search_path='' as $$
 select cicom_private.from_gateway() and cicom_private.current_password_session()
 and exists(select 1 from auth.users u join cicom_private.authorized_emails a
   on a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8'))
   where u.id=auth.uid() and u.email_confirmed_at is not null and a.enabled
   and to_timestamp((auth.jwt()->>'iat')::bigint)>=a.valid_from)
 and not exists(select 1 from public.cicom_memberships where user_id=auth.uid()
 and (not active or to_timestamp((auth.jwt()->>'iat')::bigint)<valid_from))
$$;
create function public.cicom_authorized_session() returns boolean
language sql stable security invoker set search_path=''
return cicom_private.sheet_password_access();
revoke all on function public.cicom_authorized_session() from public,anon;
grant execute on function public.cicom_authorized_session() to authenticated;
drop function if exists public.cicom_accept_invitation(text);
drop function if exists cicom_private.accept_invitation(text);
drop function if exists cicom_private.issue_invitation(text);
drop function if exists public.cicom_invited_session();
commit;
