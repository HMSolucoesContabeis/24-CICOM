create table public.cicom_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unit text not null default '24-CICOM' check (unit = '24-CICOM'),
  profile text not null check (profile in ('consulta','operador','administrador')),
  active boolean not null default false,
  valid_from timestamptz not null default now()
);
alter table public.cicom_memberships enable row level security;
revoke all on public.cicom_memberships from public, anon, authenticated;
grant select (user_id, unit, profile) on public.cicom_memberships to authenticated;

create policy own_active_membership on public.cicom_memberships
for select to authenticated using (
  active and user_id = (select auth.uid())
  and (select auth.jwt()->>'aal') = 'aal2'
  and to_timestamp((select (auth.jwt()->>'iat')::bigint)) >= valid_from
);

create function public.cicom_invalidate_access() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.valid_from := clock_timestamp();
  return new;
end;
$$;
revoke execute on function public.cicom_invalidate_access() from public, anon, authenticated;
create trigger invalidate_access before update on public.cicom_memberships
for each row execute function public.cicom_invalidate_access();
