-- Authentication Migration
-- Run this in Supabase Dashboard → SQL Editor AFTER the initial migration

-- Add user_id to tournaments
alter table tournaments add column if not exists user_id uuid references auth.users(id);

-- Drop old permissive policies
drop policy if exists "Public access on tournaments" on tournaments;
drop policy if exists "Public access on groups" on groups;
drop policy if exists "Public access on matches" on matches;

-- Tournaments: anyone can read, only owner can insert/update/delete
create policy "Anyone can view tournaments"
  on tournaments for select using (true);

create policy "Authenticated users can create tournaments"
  on tournaments for insert
  with check (auth.uid() = user_id);

create policy "Owner can update tournaments"
  on tournaments for update
  using (auth.uid() = user_id);

create policy "Owner can delete tournaments"
  on tournaments for delete
  using (auth.uid() = user_id);

-- Groups: anyone can read, only tournament owner can modify
create policy "Anyone can view groups"
  on groups for select using (true);

create policy "Tournament owner can insert groups"
  on groups for insert
  with check (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Tournament owner can update groups"
  on groups for update
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Tournament owner can delete groups"
  on groups for delete
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

-- Matches: anyone can read, only tournament owner can modify
create policy "Anyone can view matches"
  on matches for select using (true);

create policy "Tournament owner can insert matches"
  on matches for insert
  with check (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Tournament owner can update matches"
  on matches for update
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Tournament owner can delete matches"
  on matches for delete
  using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );
