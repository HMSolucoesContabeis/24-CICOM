#!/usr/bin/env bash
set -euo pipefail
name=cicom-curation-$$
trap 'docker stop -t 1 "$name" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --network none --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine >/dev/null
for i in {1..30};do
 if docker exec "$name" pg_isready -U postgres -h 127.0.0.1 >/dev/null;then break;fi
 sleep 1
done
sql(){ docker exec -i "$name" psql -q -X -v ON_ERROR_STOP=1 -U postgres; }
sql <<'SQL'
create role anon;create role authenticated;
create schema auth;create schema cicom_private;
create function auth.uid() returns uuid language sql as $$select gen_random_uuid()$$;
create function cicom_private.sheet_password_access() returns boolean language sql as $$select current_setting('test.access')='yes'$$;
SQL
sql <supabase/migrations/20261217000300_curation.sql
sql <<'SQL'
set role authenticated;
do $$
declare k text:=repeat('a',64); x jsonb:=jsonb_build_object('id',k,'signature',k,'revision',0,'decision','Confirmada'); r jsonb;
begin
 perform set_config('test.access','no',true);
 begin
 perform public.cicom_curation(array[k],null);
 raise exception 'unauthorized';
 exception when insufficient_privilege then null; end;
 perform set_config('test.access','yes',true);
 r:=public.cicom_curation(array[k],x);
 assert r#>>'{events,0,status}'='Confirmada';
 assert public.cicom_curation(array[k],x)->>'conflict'='true';
 x:=x||'{"revision":1,"decision":"Resolvida"}';
 r:=public.cicom_curation(array[k],x);
 assert jsonb_array_length(r->'events')=2;
 assert public.cicom_curation(array[k],x||'{"revision":2,"decision":"A avaliar"}')#>>'{events,0,status}'='A avaliar';
end $$;
SQL
