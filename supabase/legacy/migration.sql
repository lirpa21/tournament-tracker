-- Tournament Tracker — Supabase Migration
-- Run this in Supabase Dashboard → SQL Editor

-- Tournaments table
create table if not exists tournaments (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  num_groups int not null,
  teams_per_group int not null,
  has_third_place boolean default false,
  champion text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Groups table
create table if not exists groups (
  id uuid default gen_random_uuid() primary key,
  tournament_id uuid references tournaments(id) on delete cascade not null,
  name text not null,
  teams text[] not null,
  sort_order int not null
);

-- Matches table (group + knockout + thirdplace)
create table if not exists matches (
  id uuid default gen_random_uuid() primary key,
  tournament_id uuid references tournaments(id) on delete cascade not null,
  group_id uuid references groups(id) on delete cascade,
  type text not null check (type in ('group','knockout','thirdplace')),
  round_index int,
  match_index int not null,
  round_name text,
  team1 text,
  team2 text,
  score1 int,
  score2 int,
  penalty1 int,
  penalty2 int,
  played boolean default false,
  winner text
);

-- Indexes for fast queries
create index if not exists idx_groups_tournament on groups(tournament_id);
create index if not exists idx_matches_tournament on matches(tournament_id);
create index if not exists idx_matches_group on matches(group_id);
create index if not exists idx_matches_type on matches(type);

-- Enable RLS (Row Level Security) - public access for now
alter table tournaments enable row level security;
alter table groups enable row level security;
alter table matches enable row level security;

-- Public read/write policies (no auth for MVP)
create policy "Public access on tournaments" on tournaments for all using (true) with check (true);
create policy "Public access on groups" on groups for all using (true) with check (true);
create policy "Public access on matches" on matches for all using (true) with check (true);

-- Auto-update updated_at on tournaments
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger tournaments_updated_at
  before update on tournaments
  for each row execute function update_updated_at();
