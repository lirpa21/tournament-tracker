-- Collaborator Permissions Migration
-- Run this in Supabase Dashboard → SQL Editor

-- 1. Create collaborators table
create table if not exists tournament_collaborators (
  id uuid default gen_random_uuid() primary key,
  tournament_id uuid references tournaments(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  user_email text not null,
  role text default 'editor' check (role in ('editor')),
  created_at timestamptz default now(),
  unique(tournament_id, user_id)
);

create index if not exists idx_collaborators_tournament on tournament_collaborators(tournament_id);
create index if not exists idx_collaborators_user on tournament_collaborators(user_id);

-- 2. Enable RLS
alter table tournament_collaborators enable row level security;

-- 3. Collaborator table policies
-- Anyone can view collaborators (needed to check permissions on client)
create policy "Anyone can view collaborators"
  on tournament_collaborators for select using (true);

-- Only tournament owner can add collaborators
create policy "Owner can add collaborators"
  on tournament_collaborators for insert
  with check (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

-- Only tournament owner can remove collaborators
create policy "Owner can remove collaborators"
  on tournament_collaborators for delete
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

-- 4. Update match policies to allow collaborators to update
-- Drop old match update policy
drop policy if exists "Tournament owner can update matches" on matches;

-- New: owner OR collaborator can update matches
create policy "Owner or collaborator can update matches"
  on matches for update
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
    OR
    exists (select 1 from tournament_collaborators where tournament_id = matches.tournament_id and user_id = auth.uid())
  );

-- 5. Update group policies to allow collaborators to update (for renaming teams)
drop policy if exists "Tournament owner can update groups" on groups;

create policy "Owner or collaborator can update groups"
  on groups for update
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
    OR
    exists (select 1 from tournament_collaborators where tournament_id = groups.tournament_id and user_id = auth.uid())
  );

-- 6. Update category policies to allow collaborators to update (for champion)
drop policy if exists "Tournament owner can update categories" on categories;

create policy "Owner or collaborator can update categories"
  on categories for update
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
    OR
    exists (select 1 from tournament_collaborators where tournament_id = categories.tournament_id and user_id = auth.uid())
  );

-- 7. RPC function to find user by email (client can't query auth.users directly)
create or replace function find_user_by_email(target_email text)
returns table(id uuid, email text) as $$
begin
  return query
    select au.id, au.email::text
    from auth.users au
    where lower(au.email) = lower(target_email)
    limit 1;
end;
$$ language plpgsql security definer;

-- Grant execute to authenticated users only
revoke all on function find_user_by_email(text) from public;
grant execute on function find_user_by_email(text) to authenticated;

