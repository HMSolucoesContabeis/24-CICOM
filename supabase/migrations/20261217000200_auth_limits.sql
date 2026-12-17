-- Only the application gateway can increment counters. Never store IP or email.
create table cicom_private.auth_limits (
  bucket text primary key check (bucket ~ '^[0-9a-f]{64}$'),
  until_at timestamptz not null,
  hits integer not null check(hits > 0)
);
alter table cicom_private.auth_limits enable row level security;
revoke all on cicom_private.auth_limits from public,anon,authenticated;
create index auth_limits_expiry on cicom_private.auth_limits(until_at);

create function cicom_private.consume_attempt(k text, maximum integer, span_seconds integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  insert into cicom_private.auth_limits as a(bucket,until_at,hits)
    values (k,now()+make_interval(secs=>span_seconds),1)
    on conflict(bucket) do update set
      hits=case when a.until_at<=now() then 1 else least(a.hits+1,maximum+1) end,
      until_at=case when a.until_at<=now() then excluded.until_at else a.until_at end
    returning hits into n;
  return n<=maximum;
end $$;
revoke all on function cicom_private.consume_attempt(text,integer,integer) from public,anon,authenticated;

create function cicom_private.check_attempt(origin_key text, account_key text, operation text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not cicom_private.from_gateway() or origin_key is null or account_key is null
    or operation is null or operation not in ('/login','/reset','/recover','/register')
    then return false; end if;
  if not cicom_private.consume_attempt(origin_key,60,60) then return false; end if;
  delete from cicom_private.auth_limits where until_at <= now()-interval '1 hour';
  return cicom_private.consume_attempt(account_key,
    case when operation in ('/recover','/register') then 3 else 12 end,300);
end $$;
revoke all on function cicom_private.check_attempt(text,text,text) from public,authenticated;
grant execute on function cicom_private.check_attempt(text,text,text) to anon;
create function public.cicom_auth_limit(origin_key text,account_key text,operation text)
returns boolean language sql security invoker set search_path=''
return cicom_private.check_attempt(origin_key,account_key,operation);
revoke all on function public.cicom_auth_limit(text,text,text) from public,authenticated;
grant execute on function public.cicom_auth_limit(text,text,text) to anon;
