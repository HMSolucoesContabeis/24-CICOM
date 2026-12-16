drop function cicom_private.set_membership(uuid,text,boolean);
alter table public.cicom_memberships drop column profile;

create function cicom_private.set_access(target uuid, enabled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare previous boolean;
begin
  perform 1 from auth.users where id=target and deleted_at is null
    and email_confirmed_at is not null and not is_anonymous for update;
  if not found then raise exception 'Conta confirmada obrigatória'; end if;
  select active into previous from public.cicom_memberships where user_id=target for update;
  if previous=enabled then return; end if;
  insert into public.cicom_memberships(user_id,active) values(target,enabled)
    on conflict(user_id) do update set active=excluded.active;
  insert into cicom_private.access_history(subject,old_active,new_active,new_profile)
    values(target,previous,enabled,'frota');
end $$;
revoke all on function cicom_private.set_access(uuid,boolean) from public, anon, authenticated;

create function cicom_private.current_password_session()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid()
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
      and (s.not_after is null or s.not_after>now())
      and s.created_at>now()-interval '12 hours'
      and auth.jwt()->'amr' @> '[{"method":"password"}]'::jsonb
  )
$$;
revoke all on function cicom_private.current_password_session() from public,anon;
grant execute on function cicom_private.current_password_session() to authenticated;

alter policy own_active_membership on public.cicom_memberships using (
  active and user_id=(select auth.uid())
  and (select cicom_private.current_password_session())
  and to_timestamp((select (auth.jwt()->>'iat')::bigint)) >= valid_from
);
