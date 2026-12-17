#!/usr/bin/env bash
set -euo pipefail
umask 077
dir=$(mktemp -d)
name="cicom-check-$$"
cleanup(){
 docker stop -t 1 "$name" >/dev/null 2>&1 || true
 rm -f "$dir/key" "$dir/test.enc"
 rmdir "$dir"
}
trap cleanup EXIT
export CICOM_BACKUP_KEY_FILE="$dir/key"
openssl rand 32 > "$dir/key"
docker run --rm -d --network none --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16-alpine >/dev/null
for i in {1..30};do
 if docker exec "$name" pg_isready -U postgres -h 127.0.0.1 >/dev/null;then break;fi
 sleep 1
done
sql(){ docker exec -i "$name" psql -q -X -v ON_ERROR_STOP=1 -U postgres "$@"; }
sql <<'SQL'
create role anon;
create role authenticated;
create schema auth;
create schema cicom_private;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table public.cicom_memberships(user_id uuid,active boolean,valid_from timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
create function cicom_private.current_password_session() returns boolean language sql as $$select true$$;
create function cicom_private.from_gateway() returns boolean language sql as $$select true$$;
SQL
sql <ops/invites.sql
sql <<'SQL'
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); t text;
begin
insert into auth.users values (a,'test.a@gmail.com',now()),(b,'test.b@gmail.com',now());
t:=cicom_private.issue_invitation('test.a@gmail.com');
perform set_config('test.uid',b::text,true);
assert not cicom_private.accept_invitation(t);
perform set_config('test.uid',a::text,true);
assert not cicom_private.sheet_password_access();
assert cicom_private.accept_invitation(t);
assert not cicom_private.accept_invitation(t);
assert cicom_private.sheet_password_access();
update cicom_private.invitations set revoked_at=now();
assert not cicom_private.sheet_password_access();
t:=cicom_private.issue_invitation('test.a@gmail.com');
update cicom_private.invitations set expires_at=now()-interval '1 second';
assert not cicom_private.accept_invitation(t);
end $$;
create database restored;
SQL
docker exec "$name" pg_dump -U postgres -Fc --no-owner postgres | node scripts/backup.js seal "$dir/test.enc"
node scripts/backup.js open "$dir/test.enc" | docker exec -i "$name" pg_restore -U postgres --exit-on-error -d restored
test "$(sql -d restored -Atc 'select count(*) from auth.users')" = 2
test "$(sql -d restored -Atc 'select count(*) from cicom_private.invitations')" = 1
echo "Convites e restauração validados no banco descartável."
