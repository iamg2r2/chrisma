-- Chrisma secret circular assignment foundation
-- Operator-level secrecy: assignment rows are never exposed to client roles.
create schema if not exists private;

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  display_name text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.participants enable row level security;
revoke all on public.participants from anon, authenticated;
grant select on public.participants to authenticated;
drop policy if exists "participants readable by authenticated" on public.participants;
create policy "active participant names visible to signed-in users"
  on public.participants for select to authenticated
  using (is_active = true);

create table if not exists private.operator_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists private.assignments (
  picker_user_id uuid primary key references auth.users(id) on delete cascade,
  target_participant_id uuid not null unique references public.participants(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists private.assignment_state (
  singleton boolean primary key default true check (singleton),
  phase text not null default 'not_started'
    check (phase in ('not_started','in_progress','completed')),
  anchor_participant_id uuid references public.participants(id),
  current_picker_user_id uuid references auth.users(id),
  participant_count integer not null default 0 check (participant_count >= 0),
  selection_count integer not null default 0 check (selection_count >= 0),
  updated_at timestamptz not null default now(),
  check (selection_count <= participant_count)
);

insert into private.assignment_state(singleton)
values (true)
on conflict (singleton) do nothing;

revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
grant usage on schema private to service_role;
grant all on all tables in schema private to service_role;

create or replace function public.chrisma_start_assignments()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_count integer;
  v_anchor public.participants%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from private.operator_users o where o.user_id = auth.uid()
  ) then
    raise exception 'not authorized';
  end if;

  select count(*) into v_count
  from public.participants p
  where p.is_active and p.auth_user_id is not null;

  if v_count < 2 then
    raise exception 'at least two linked active participants are required';
  end if;

  if exists (select 1 from private.assignments) then
    raise exception 'assignments already exist; reset must be handled separately';
  end if;

  select * into v_anchor
  from public.participants p
  where p.is_active and p.auth_user_id is not null
  order by random()
  limit 1;

  update private.assignment_state
  set phase = 'in_progress',
      anchor_participant_id = v_anchor.id,
      current_picker_user_id = v_anchor.auth_user_id,
      participant_count = v_count,
      selection_count = 0,
      updated_at = now()
  where singleton = true;

  return jsonb_build_object('started', true, 'participant_count', v_count);
end;
$$;

create or replace function public.chrisma_assignment_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_participant public.participants%rowtype;
  v_state private.assignment_state%rowtype;
  v_target_name text;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;

  select * into v_participant
  from public.participants
  where auth_user_id = auth.uid() and is_active;

  if not found then raise exception 'participant not registered'; end if;

  select * into v_state from private.assignment_state where singleton = true;

  select p.display_name into v_target_name
  from private.assignments a
  join public.participants p on p.id = a.target_participant_id
  where a.picker_user_id = auth.uid();

  return jsonb_build_object(
    'phase', v_state.phase,
    'has_selected', v_target_name is not null,
    'assigned_person', v_target_name,
    'is_my_turn', v_state.phase = 'in_progress'
      and v_state.current_picker_user_id = auth.uid()
  );
end;
$$;

create or replace function public.chrisma_assignment_candidates()
returns table(participant_id uuid, display_name text)
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_state private.assignment_state%rowtype;
  v_self public.participants%rowtype;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;

  select * into v_self from public.participants
  where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'participant not registered'; end if;

  select * into v_state from private.assignment_state where singleton = true for update;
  if v_state.phase <> 'in_progress'
     or v_state.current_picker_user_id <> auth.uid() then
    raise exception 'it is not your turn to choose';
  end if;

  return query
  select p.id, p.display_name
  from public.participants p
  where p.is_active
    and p.auth_user_id is not null
    and p.id <> v_self.id
    and not exists (
      select 1 from private.assignments a
      where a.target_participant_id = p.id
    )
    and (
      p.id <> v_state.anchor_participant_id
      or v_state.selection_count = v_state.participant_count - 1
    )
  order by p.display_name;
end;
$$;

create or replace function public.chrisma_choose_person(p_target_participant_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_state private.assignment_state%rowtype;
  v_self public.participants%rowtype;
  v_target public.participants%rowtype;
  v_new_count integer;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;

  select * into v_self from public.participants
  where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'participant not registered'; end if;

  select * into v_state
  from private.assignment_state
  where singleton = true
  for update;

  if v_state.phase <> 'in_progress'
     or v_state.current_picker_user_id <> auth.uid() then
    raise exception 'it is not your turn to choose';
  end if;

  select * into v_target from public.participants
  where id = p_target_participant_id
    and is_active
    and auth_user_id is not null;

  if not found or v_target.id = v_self.id then
    raise exception 'invalid selection';
  end if;

  if exists (
    select 1 from private.assignments
    where target_participant_id = v_target.id
  ) then
    raise exception 'that person has already been selected';
  end if;

  if v_target.id = v_state.anchor_participant_id
     and v_state.selection_count <> v_state.participant_count - 1 then
    raise exception 'the circle cannot close until everyone has selected';
  end if;

  if v_target.id <> v_state.anchor_participant_id
     and v_state.selection_count >= v_state.participant_count - 1 then
    raise exception 'only the starting participant can close the circle';
  end if;

  insert into private.assignments(picker_user_id, target_participant_id)
  values (auth.uid(), v_target.id);

  v_new_count := v_state.selection_count + 1;

  if v_new_count = v_state.participant_count then
    update private.assignment_state
    set phase = 'completed',
        current_picker_user_id = null,
        selection_count = v_new_count,
        updated_at = now()
    where singleton = true;
  else
    update private.assignment_state
    set current_picker_user_id = v_target.auth_user_id,
        selection_count = v_new_count,
        updated_at = now()
    where singleton = true;
  end if;

  return jsonb_build_object(
    'selected', true,
    'next_turn_started', v_new_count < v_state.participant_count,
    'circle_completed', v_new_count = v_state.participant_count
  );
end;
$$;

revoke all on function public.chrisma_start_assignments() from public, anon, authenticated;
revoke all on function public.chrisma_assignment_status() from public, anon, authenticated;
revoke all on function public.chrisma_assignment_candidates() from public, anon, authenticated;
revoke all on function public.chrisma_choose_person(uuid) from public, anon, authenticated;

grant execute on function public.chrisma_start_assignments() to authenticated;
grant execute on function public.chrisma_assignment_status() to authenticated;
grant execute on function public.chrisma_assignment_candidates() to authenticated;
grant execute on function public.chrisma_choose_person(uuid) to authenticated;

comment on schema private is 'Chrisma private data; never expose through the Supabase Data API.';
comment on table private.assignments is 'Secret assignment edges. No client or operator table access.';
comment on table private.operator_users is 'Allowlist for restricted operator actions; does not grant assignment read access.';
