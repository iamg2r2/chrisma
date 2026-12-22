-- Chrisma invitation-only participant registration.
create extension if not exists pgcrypto with schema extensions;

alter table public.participants
  add column if not exists invite_code_hash text unique,
  add column if not exists invite_expires_at timestamptz,
  add column if not exists invite_claimed_at timestamptz;

create or replace function public.chrisma_create_invited_participants(
  p_actor_user_id uuid,
  p_invites jsonb
) returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare v_item jsonb; v_count integer := 0;
begin
  if p_actor_user_id is null or not exists (
    select 1 from private.operator_users where user_id=p_actor_user_id
  ) then raise exception 'not authorized'; end if;
  if jsonb_typeof(p_invites) <> 'array' or jsonb_array_length(p_invites)=0
    then raise exception 'invite list is empty'; end if;
  if jsonb_array_length(p_invites)>100 then raise exception 'maximum 100 invites per batch'; end if;
  for v_item in select value from jsonb_array_elements(p_invites)
  loop
    if length(trim(v_item->>'display_name')) not between 1 and 100
      or length(v_item->>'code_hash') <> 64
      then raise exception 'invalid invite entry'; end if;
    insert into public.participants(display_name, invite_code_hash, invite_expires_at)
      values(trim(v_item->>'display_name'), lower(v_item->>'code_hash'), now()+interval '30 days');
    v_count:=v_count+1;
  end loop;
  return v_count;
end; $$;

create or replace function public.chrisma_claim_invite(
  p_code_hash text,
  p_auth_user_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare v_participant public.participants%rowtype;
begin
  if p_auth_user_id is null or length(p_code_hash)<>64 then raise exception 'invalid invitation'; end if;
  select * into v_participant from public.participants
   where invite_code_hash=lower(p_code_hash)
     and invite_claimed_at is null
     and auth_user_id is null
     and is_active
     and (invite_expires_at is null or invite_expires_at>now())
   for update;
  if not found then raise exception 'invitation is invalid, expired, or already used'; end if;
  update public.participants set auth_user_id=p_auth_user_id,
    invite_claimed_at=now(), invite_code_hash=null
   where id=v_participant.id;
  return jsonb_build_object('registered',true,'display_name',v_participant.display_name);
end; $$;

revoke all on function public.chrisma_create_invited_participants(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.chrisma_claim_invite(text,uuid) from public,anon,authenticated;
grant execute on function public.chrisma_create_invited_participants(uuid,jsonb) to service_role;
grant execute on function public.chrisma_claim_invite(text,uuid) to service_role;

comment on column public.participants.invite_code_hash is 'SHA-256 hash of a single-use registration invitation; plaintext is never stored.';
