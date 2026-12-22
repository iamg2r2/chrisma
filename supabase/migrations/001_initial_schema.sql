-- Chrisma initial schema. Starter only; review before applying.
create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  display_name text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.dare_submissions (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references public.participants(id) on delete cascade,
  message text not null check (char_length(message) between 5 and 240),
  status text not null default 'pending' check (status in ('pending','published','rejected')),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create table if not exists public.dare_inbox (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(message) between 5 and 240),
  source text not null default 'anonymous',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.participants enable row level security;
alter table public.dare_submissions enable row level security;
alter table public.dare_inbox enable row level security;
create policy "participants readable by authenticated" on public.participants for select to authenticated using (true);
create policy "sender can submit own dare" on public.dare_submissions for insert to authenticated with check (sender_user_id = (select auth.uid()));
create policy "sender can read own submissions" on public.dare_submissions for select to authenticated using (sender_user_id = (select auth.uid()));
create policy "read own inbox" on public.dare_inbox for select to authenticated using (recipient_user_id = (select auth.uid()));
create policy "complete own inbox dare" on public.dare_inbox for update to authenticated using (recipient_user_id = (select auth.uid())) with check (recipient_user_id = (select auth.uid()));
-- No client-side policy for publishing or secret assignment; implement trusted server functions first.