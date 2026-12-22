create or replace function public.chrisma_bootstrap_first_operator(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, auth, private
as $$
declare v_email text;
begin
  if exists(select 1 from private.operator_users) then
    raise exception 'initial operator already configured';
  end if;
  select lower(email) into v_email from auth.users where id=p_user_id;
  if v_email is distinct from 'georgegrroy@gmail.com' then
    raise exception 'email is not authorized for initial operator setup';
  end if;
  insert into private.operator_users(user_id) values(p_user_id)
    on conflict(user_id) do nothing;
  return true;
end; $$;
revoke all on function public.chrisma_bootstrap_first_operator(uuid) from public,anon,authenticated;
grant execute on function public.chrisma_bootstrap_first_operator(uuid) to service_role;