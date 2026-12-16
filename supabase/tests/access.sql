begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.cicom_memberships(user_id,profile,active,valid_from)
select id,'consulta',true,now()-interval '1 minute' from auth.users where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002');
set local role authenticated;
do $$
declare claims jsonb := jsonb_build_object('sub','00000000-0000-4000-8000-000000000001','iat',floor(extract(epoch from now())));
begin
perform set_config('request.jwt.claims',(claims || '{"aal":"aal1"}')::text,true);
if exists(select user_id from public.cicom_memberships) then raise exception 'aal1'; end if;
perform set_config('request.jwt.claims',(claims || '{"aal":"aal2"}')::text,true);
if (select count(user_id) from public.cicom_memberships) <> 1 then raise exception 'isolation'; end if;
if has_table_privilege('anon','public.cicom_memberships','select') or has_table_privilege('authenticated','public.cicom_memberships','insert,update,delete') then raise exception 'grants'; end if;
end $$;
reset role;
update public.cicom_memberships set active=false where user_id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin if exists(select user_id from public.cicom_memberships) then raise exception 'suspension'; end if; end $$;
rollback;
