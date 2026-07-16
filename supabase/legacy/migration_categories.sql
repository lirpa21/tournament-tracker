-- Tournament Categories Migration
-- Run this in Supabase Dashboard → SQL Editor

-- 1. Create categories table
create table if not exists categories (
  id uuid default gen_random_uuid() primary key,
  tournament_id uuid references tournaments(id) on delete cascade not null,
  name text not null,
  num_groups int not null,
  teams_per_group int not null,
  has_third_place boolean default false,
  champion text,
  sort_order int not null default 0,
  created_at timestamptz default now()
);

-- 2. Add category_id to groups
alter table groups add column if not exists category_id uuid references categories(id) on delete cascade;

-- 3. Add category_id to matches
alter table matches add column if not exists category_id uuid references categories(id) on delete cascade;

-- 4. Create indexes
create index if not exists idx_categories_tournament on categories(tournament_id);
create index if not exists idx_groups_category on groups(category_id);
create index if not exists idx_matches_category on matches(category_id);

-- 5. Enable RLS on categories
alter table categories enable row level security;

-- 6. RLS policies for categories (same as other tables)
-- Drop if exists to avoid conflicts
drop policy if exists "Anyone can view categories" on categories;
drop policy if exists "Owner can insert categories" on categories;
drop policy if exists "Owner can update categories" on categories;
drop policy if exists "Owner can delete categories" on categories;

create policy "Anyone can view categories" on categories
  for select using (true);

create policy "Owner can insert categories" on categories
  for insert with check (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Owner can update categories" on categories
  for update using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

create policy "Owner can delete categories" on categories
  for delete using (
    exists (select 1 from tournaments where id = tournament_id and user_id = auth.uid())
  );

-- 7. Migrate existing data: create a default category for each tournament
-- that already has groups
insert into categories (tournament_id, name, num_groups, teams_per_group, has_third_place, champion, sort_order)
select
  t.id,
  'Mặc định',
  t.num_groups,
  t.teams_per_group,
  t.has_third_place,
  t.champion,
  0
from tournaments t
where not exists (select 1 from categories c where c.tournament_id = t.id);

-- 8. Link existing groups to their default category
update groups g
set category_id = (
  select c.id from categories c where c.tournament_id = g.tournament_id limit 1
)
where g.category_id is null;

-- 9. Link existing matches to their default category
update matches m
set category_id = (
  select c.id from categories c where c.tournament_id = m.tournament_id limit 1
)
where m.category_id is null;
