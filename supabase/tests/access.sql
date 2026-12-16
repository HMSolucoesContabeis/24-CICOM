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
select cicom_private.set_access('00000000-0000-4000-8000-000000000001',false);
set local role authenticated;
do $$ begin if exists(select user_id from public.cicom_memberships) then raise exception 'Suspension'; end if; end $$;
rollback;
