create table cicom_private.access_admins (
 account uuid primary key references auth.users(id) on delete cascade,
 digest bytea not null, access_since timestamptz not null
);
create table cicom_private.role_events (
 actor_id uuid not null, target_id uuid not null,
 promoted boolean not null, changed_at timestamptz not null default now()
);
alter table cicom_private.access_admins enable row level security;
alter table cicom_private.role_events enable row level security;
revoke all on cicom_private.access_admins,cicom_private.role_events from public,anon,authenticated;

create or replace function public.cicom_access_review(change_in jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 candidate uuid;
 address text;
 allowed boolean;
 result jsonb;
 people jsonb;
 is_owner boolean;
 role_change boolean;
 target_digest bytea;
 since_date timestamptz;
begin
 if cicom_private.sheet_password_access() is not true then return null; end if;
 select exists(
 select 1 from cicom_private.access_reviewer a join auth.users u on u.id=a.reviewer
 where a.reviewer=actor and a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8'))
 ) into is_owner;
 if not is_owner then
   perform 1 from cicom_private.access_admins r
   join auth.users u on u.id=r.account
   join cicom_private.authorized_emails a on a.digest=r.digest and a.valid_from=r.access_since and a.enabled
   where r.account=actor and r.digest=sha256(convert_to(lower(trim(u.email)),'UTF8'))
   for share of r;
   if not found then return null; end if;
 end if;
 if change_in is not null then
   if (change_in->>'decision') is null or change_in->>'decision' not in ('approve','deny','promote','demote') then return null; end if;
   role_change:=change_in->>'decision' in ('promote','demote');
   if role_change and not is_owner then return null; end if;
   allowed:=change_in->>'decision' in ('approve','promote');
   select u.id,lower(trim(u.email)) into candidate,address from auth.users u
   where u.id=(change_in->>'id')::uuid and u.id<>actor and u.email=change_in->>'email'
   and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
   and not exists(select 1 from public.cicom_memberships m where m.user_id=u.id and not m.active)
   for update;
   if candidate is null then return jsonb_build_object('conflict',true); end if;
   target_digest:=sha256(convert_to(address,'UTF8'));
   if role_change then
     select a.valid_from into since_date from cicom_private.authorized_emails a
     where a.digest=target_digest and a.enabled for share;
     if not found then return jsonb_build_object('conflict',true); end if;
     if allowed then
       insert into cicom_private.access_admins as adm(account,digest,access_since)
       values(candidate,target_digest,since_date)
       on conflict(account) do update set digest=excluded.digest,access_since=excluded.access_since
       where adm.digest<>excluded.digest or adm.access_since<>excluded.access_since;
     else
       delete from cicom_private.access_admins where account=candidate and digest=target_digest and access_since=since_date;
     end if;
     if not found then return jsonb_build_object('conflict',true); end if;
     insert into cicom_private.role_events(actor_id,target_id,promoted) values(actor,candidate,allowed);
   else
   insert into cicom_private.authorized_emails(digest,enabled)
   values(sha256(convert_to(address,'UTF8')),allowed) on conflict do nothing;
   if not found then return jsonb_build_object('conflict',true); end if;
   insert into cicom_private.access_decisions(target,digest,reviewer,approved)
   values(candidate,sha256(convert_to(address,'UTF8')),actor,allowed);
   end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'date',u.email_confirmed_at) order by u.email_confirmed_at),'[]'::jsonb) into result
 from auth.users u
 where u.email_confirmed_at is not null and u.email is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()) and u.id<>actor
 and not exists(select 1 from public.cicom_memberships m where m.user_id=u.id and not m.active)
 and not exists(select 1 from cicom_private.authorized_emails a where a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8')));
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',u.id,'email',u.email,'date',a.valid_from,
   'role',case when o.reviewer is not null then 'owner' when r.account is not null then 'admin' else 'user' end
 ) order by a.valid_from desc),'[]'::jsonb) into people
 from auth.users u
 join cicom_private.authorized_emails a on a.digest=sha256(convert_to(lower(trim(u.email)),'UTF8')) and a.enabled
 left join cicom_private.access_reviewer o on o.reviewer=u.id and o.digest=a.digest
 left join cicom_private.access_admins r on r.account=u.id and r.digest=a.digest and r.access_since=a.valid_from
 where u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from public.cicom_memberships m where m.user_id=u.id and not m.active);
 return jsonb_build_object('pending',result,'members',people,'owner',is_owner);
end $$;
revoke all on function public.cicom_access_review(jsonb) from public,anon;
grant execute on function public.cicom_access_review(jsonb) to authenticated;
