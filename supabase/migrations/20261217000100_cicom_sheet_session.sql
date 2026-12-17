-- Read-only Sheets preview. No grants on fleet data. Preserve explicit suspensions and session revocation.
create function cicom_private.sheet_password_access() returns boolean
language sql stable security definer set search_path='' as $$
  select cicom_private.from_gateway()
    and cicom_private.current_password_session()
    and not exists (
      select 1 from public.cicom_memberships
      where user_id=auth.uid() and
        (not active or to_timestamp((auth.jwt()->>'iat')::bigint)<valid_from)
    )
$$;
revoke all on function cicom_private.sheet_password_access() from public,anon;
grant execute on function cicom_private.sheet_password_access() to authenticated;

create function public.cicom_sheet_session() returns boolean
language sql stable security invoker set search_path=''
return cicom_private.sheet_password_access();
revoke all on function public.cicom_sheet_session() from public,anon;
grant execute on function public.cicom_sheet_session() to authenticated;
