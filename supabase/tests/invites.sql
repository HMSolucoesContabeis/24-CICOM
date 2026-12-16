begin;
do $$
declare target_id uuid := gen_random_uuid();
begin
  insert into auth.users(id,is_anonymous) values(target_id,false);
  begin
    perform cicom_private.set_membership(target_id,'administrador',true);
    raise exception 'Cadastro direto aceito';
  exception when raise_exception then
    if sqlerrm <> 'Conta convidada obrigatória' then raise; end if;
  end;
  update auth.users set invited_at=now() where id=target_id;
  perform cicom_private.set_membership(target_id,'consulta',true);
  perform cicom_private.set_membership(target_id,'operador',true);
  perform cicom_private.set_membership(target_id,'operador',false);
  if (select count(*) from cicom_private.access_history where subject=target_id) <> 3
    or not exists(select 1 from public.cicom_memberships where user_id=target_id and not active and profile='operador')
    or has_function_privilege('authenticated','cicom_private.set_membership(uuid,text,boolean)','execute')
    then raise exception 'Falha na gestão'; end if;
end $$;
rollback;
