create table cicom_private.access_reviewer (
 singleton boolean primary key default true check(singleton),
 reviewer uuid not null unique references auth.users(id) on delete cascade,
 digest bytea not null
);
create table cicom_private.access_decisions (
 target uuid not null, digest bytea not null, reviewer uuid not null,
 approved boolean not null, decided_at timestamptz not null default now(),
 primary key(target,digest)
);
alter table cicom_private.access_reviewer enable row level security;
alter table cicom_private.access_decisions enable row level security;
revoke all on cicom_private.access_reviewer,cicom_private.access_decisions from public,anon,authenticated;

create function public.cicom_access_review(change_in jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 candidate uuid;
 address text;
 allowed boolean;
 result jsonb;
begin
 if cicom_private.sheet_password_access() is not true or not exists(
 select 1 from cicom_private.access_reviewer a join auth.users u on u.id=a.reviewer
 where a.reviewer=actor and a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8'))
 ) then return null; end if;
 if change_in is not null then
   if (change_in->>'decision') is null or change_in->>'decision' not in ('approve','deny') then return null; end if;
   allowed:=change_in->>'decision'='approve';
   select u.id,lower(trim(u.email)) into candidate,address from auth.users u
   where u.id=(change_in->>'id')::uuid and u.id<>actor and u.email=change_in->>'email'
   and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
   and not exists(select 1 from public.cicom_memberships m where m.user_id=u.id and not m.active)
   for update;
   if candidate is null then return jsonb_build_object('conflict',true); end if;
   insert into cicom_private.authorized_emails(digest,enabled)
   values(sha256(convert_to(address,'UTF8')),allowed) on conflict do nothing;
   if not found then return jsonb_build_object('conflict',true); end if;
   insert into cicom_private.access_decisions(target,digest,reviewer,approved)
   values(candidate,sha256(convert_to(address,'UTF8')),actor,allowed);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'date',u.email_confirmed_at) order by u.email_confirmed_at),'[]'::jsonb) into result
 from auth.users u
 where u.email_confirmed_at is not null and u.email is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()) and u.id<>actor
 and not exists(select 1 from public.cicom_memberships m where m.user_id=u.id and not m.active)
 and not exists(select 1 from cicom_private.authorized_emails a where a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8')));
 return jsonb_build_object('pending',result);
end $$;
revoke all on function public.cicom_access_review(jsonb) from public,anon;
grant execute on function public.cicom_access_review(jsonb) to authenticated;
