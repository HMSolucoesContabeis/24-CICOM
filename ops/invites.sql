-- Production only. Install in a separate database before permitting traffic.
begin;
create table cicom_private.invitations (
  email_digest bytea primary key,
  proof bytea unique,
  expires_at timestamptz not null,
  accepted_by uuid unique references auth.users(id) on delete cascade,
  accepted_at timestamptz,
  revoked_at timestamptz
);
alter table cicom_private.invitations enable row level security;
revoke all on cicom_private.invitations from public,anon,authenticated;

create function cicom_private.issue_invitation(address text) returns text
language plpgsql security invoker set search_path='' as $$
declare secret text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  address:=lower(trim(address));
  if address is null or address !~ '^[a-z0-9.]+@gmail[.]com$' then raise exception 'Gmail inválido'; end if;
  insert into cicom_private.invitations as i(email_digest,proof,expires_at)
    values (sha256(convert_to(address,'UTF8')),sha256(convert_to(secret,'UTF8')),now()+interval '24 hours')
    on conflict(email_digest) do update set proof=excluded.proof,expires_at=excluded.expires_at,
    accepted_by=null,accepted_at=null,revoked_at=null
    where i.accepted_at is null or i.revoked_at is not null;
  if not found then raise exception 'Acesso já ativo'; end if;
  return secret;
end $$;
revoke all on function cicom_private.issue_invitation(text) from public,anon,authenticated;

create function cicom_private.accept_invitation(secret text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not cicom_private.from_gateway() or not cicom_private.current_password_session()
    or secret is null or secret !~ '^[a-f0-9]{64}$' then return false; end if;
 update cicom_private.invitations i set accepted_by=auth.uid(),accepted_at=now(),proof=null
 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 and i.proof=sha256(convert_to(secret,'UTF8')) and i.revoked_at is null and i.accepted_at is null
 and i.expires_at>now() and i.email_digest=sha256(convert_to(lower(trim(u.email)),'UTF8'));
 return found;
end $$;
revoke all on function cicom_private.accept_invitation(text) from public,anon;
grant execute on function cicom_private.accept_invitation(text) to authenticated;
create function public.cicom_accept_invitation(secret text) returns boolean
language sql security invoker set search_path='' return cicom_private.accept_invitation(secret);
revoke all on function public.cicom_accept_invitation(text) from public,anon;
grant execute on function public.cicom_accept_invitation(text) to authenticated;

create or replace function cicom_private.sheet_password_access() returns boolean
language sql stable security definer set search_path='' as $$
 select cicom_private.from_gateway() and cicom_private.current_password_session()
 and exists(select 1 from cicom_private.invitations i join auth.users u on u.id=i.accepted_by
 where u.id=auth.uid() and i.revoked_at is null and i.accepted_at is not null
 and i.email_digest=sha256(convert_to(lower(trim(u.email)),'UTF8')))
 and not exists(select 1 from public.cicom_memberships where user_id=auth.uid()
 and (not active or to_timestamp((auth.jwt()->>'iat')::bigint)<valid_from))
$$;
-- The institutional server must fail closed if only staging migrations exist.
create function public.cicom_invited_session() returns boolean
language sql stable security invoker set search_path=''
return cicom_private.sheet_password_access();
revoke all on function public.cicom_invited_session() from public,anon;
grant execute on function public.cicom_invited_session() to authenticated;
commit;
