create or replace function public.chrisma_validate_invite(p_code_hash text)
returns boolean
language sql
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.participants
    where invite_code_hash=lower(p_code_hash)
      and invite_claimed_at is null
      and auth_user_id is null
      and is_active
      and (invite_expires_at is null or invite_expires_at>now())
  );
$$;
revoke all on function public.chrisma_validate_invite(text) from public,anon,authenticated;
grant execute on function public.chrisma_validate_invite(text) to service_role;