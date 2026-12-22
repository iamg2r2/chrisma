create or replace function public.chrisma_is_operator(p_actor_user_id uuid)
returns boolean language sql security definer
set search_path = pg_catalog, private
as $$ select exists(select 1 from private.operator_users where user_id=p_actor_user_id); $$;
revoke all on function public.chrisma_is_operator(uuid) from public,anon,authenticated;
grant execute on function public.chrisma_is_operator(uuid) to service_role;