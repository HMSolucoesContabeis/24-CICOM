begin;
insert into auth.users(id,email_confirmed_at,is_anonymous)
select id,now(),false from unnest(array['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002']::uuid[]) id;
select cicom_private.set_access(id,true) from auth.users where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
insert into auth.sessions(id,user_id,created_at) values('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',now());
set local role authenticated;
do $$
declare claims jsonb:=jsonb_build_object('sub','00000000-0000-4000-8000-000000000001','session_id','00000000-0000-4000-8000-000000000003','iat',ceil(extract(epoch from now())));
begin
perform set_config('request.jwt.claims',claims::text,true);
if exists(select user_id from public.cicom_memberships) then raise exception 'Missing password'; end if;
perform set_config('request.jwt.claims',(claims||'{"amr":[{"method":"password"}]}')::text,true);
if (select count(user_id) from public.cicom_memberships)<>1 then raise exception 'Isolation'; end if;
if has_schema_privilege('authenticated','cicom_private','usage') then raise exception 'Privilege'; end if;
end $$;
reset role;
update cicom_private.gateway set digest=sha256(convert_to('test-gate','UTF8'));
set local role authenticated;
do $$
declare data jsonb:='{"vehicles":[],"checks":[],"faults":[],"log":[]}';
begin
  begin
    insert into public.cicom_fleet_hml(payload) values(data);
    raise exception 'Unguarded write';
  exception when insufficient_privilege then null; end;
  perform set_config('request.headers','{"x-cicom-gate":"test-gate"}',true);
  insert into public.cicom_fleet_hml(payload) values(data);
  update public.cicom_fleet_hml set payload=data where revision=1;
  if not found then raise exception 'Update rejected'; end if;
  update public.cicom_fleet_hml set payload=data where revision=1;
  if found then raise exception 'Stale write'; end if;
  perform set_config('request.headers','{}',true);
  if exists(select 1 from public.cicom_fleet_hml) then raise exception 'Direct read'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from cicom_private.fleet_events)<>2 then raise exception 'Audit'; end if;
end $$;
rollback;
