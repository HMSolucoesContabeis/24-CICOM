create table cicom_private.curation_events (
  item text not null check(item ~ '^[0-9a-f]{64}$'),
  fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
  revision integer not null check(revision>0),
  decision text not null check(decision in ('Confirmada','Descartada','Resolvida','A avaliar')),
  actor uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(item, revision)
);
alter table cicom_private.curation_events enable row level security;
revoke all on cicom_private.curation_events from public,anon,authenticated;

create function cicom_private.curation(keys_in text[], change_in jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k text; previous cicom_private.curation_events%rowtype; action text; sig text; current_state text;
begin
  if cicom_private.sheet_password_access() is not true then raise insufficient_privilege; end if;
  if change_in is not null then
    k:=change_in->>'id'; sig:=change_in->>'signature'; action:=change_in->>'decision';
    if (k=any(keys_in)) is not true or action is null or sig is null then raise invalid_parameter_value; end if;
    perform pg_advisory_xact_lock(hashtextextended(k,0));
    select * into previous from cicom_private.curation_events where item=k order by revision desc limit 1;
    if (change_in->>'revision')::integer is distinct from coalesce(previous.revision,0) then
      return '{"conflict":true}'::jsonb;
    end if;
    current_state:=case when previous.fingerprint=sig then previous.decision else 'A avaliar' end;
    if not ((current_state='A avaliar' and action in ('Confirmada','Descartada','Resolvida'))
      or (current_state='Confirmada' and action in ('Descartada','Resolvida'))
      or (current_state in ('Descartada','Resolvida') and action='A avaliar'))
      then return '{"conflict":true}'::jsonb; end if;
    insert into cicom_private.curation_events(item,fingerprint,revision,decision,actor)
      values (k,sig,coalesce(previous.revision,0)+1,action,auth.uid());
  end if;
  return jsonb_build_object('events',coalesce((select jsonb_agg(jsonb_build_object(
    'id',item,'signature',fingerprint,'revision',revision,'status',decision,'date',recorded_at,
    'user',case when actor=auth.uid() then 'Você' else 'Equipe · '||left(md5(actor::text),8) end
  ) order by revision desc) from cicom_private.curation_events where item=any(keys_in)),'[]'::jsonb));
end $$;
revoke all on function cicom_private.curation(text[],jsonb) from public,anon;
grant execute on function cicom_private.curation(text[],jsonb) to authenticated;
create function public.cicom_curation(keys_in text[],change_in jsonb) returns jsonb
language sql security invoker set search_path='' return cicom_private.curation(keys_in,change_in);
revoke all on function public.cicom_curation(text[],jsonb) from public,anon;
grant execute on function public.cicom_curation(text[],jsonb) to authenticated;
