-- Admin Dashboard Migration
-- Run this in Supabase Dashboard → SQL Editor

-- 1. Admin users table
create table if not exists admin_users (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null unique,
  created_at timestamptz default now()
);

alter table admin_users enable row level security;

-- Only admin can read admin_users
create policy "Admin can view admin_users"
  on admin_users for select
  using (auth.uid() in (select user_id from admin_users));

-- 2. Seed initial admin (dodat7227@gmail.com)
insert into admin_users (user_id)
select id from auth.users where email = 'dodat7227@gmail.com'
on conflict (user_id) do nothing;

-- 3. RPC: Check if user is admin
create or replace function is_admin(check_user_id uuid)
returns boolean
language sql
security definer
as $$
  select exists (select 1 from admin_users where user_id = check_user_id);
$$;

-- 4. RPC: Get admin stats
create or replace function admin_get_stats()
returns json
language plpgsql
security definer
as $$
declare
  result json;
begin
  -- Check admin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  select json_build_object(
    'total_users', (select count(*) from auth.users),
    'total_tournaments', (select count(*) from tournaments),
    'active_tournaments', (select count(*) from tournaments where champion is null),
    'completed_tournaments', (select count(*) from tournaments where champion is not null),
    'total_matches', (select count(*) from matches),
    'played_matches', (select count(*) from matches where played = true),
    'recent_signups_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'recent_tournaments_7d', (select count(*) from tournaments where created_at > now() - interval '7 days')
  ) into result;

  return result;
end;
$$;

-- 5. RPC: Get users list with tournament count
create or replace function admin_get_users(
  search_query text default '',
  page_num int default 1,
  page_size int default 20
)
returns json
language plpgsql
security definer
as $$
declare
  result json;
  offset_val int;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  offset_val := (page_num - 1) * page_size;

  select json_build_object(
    'users', (
      select coalesce(json_agg(row_to_json(u)), '[]'::json)
      from (
        select
          au.id,
          au.email,
          au.created_at,
          au.last_sign_in_at,
          au.banned_until,
          (select count(*) from tournaments t where t.user_id = au.id) as tournament_count,
          exists (select 1 from admin_users adm where adm.user_id = au.id) as is_admin
        from auth.users au
        where (search_query = '' or au.email ilike '%' || search_query || '%')
        order by au.created_at desc
        limit page_size offset offset_val
      ) u
    ),
    'total', (
      select count(*) from auth.users
      where (search_query = '' or email ilike '%' || search_query || '%')
    )
  ) into result;

  return result;
end;
$$;

-- 6. RPC: Get all tournaments with owner info
create or replace function admin_get_tournaments(
  search_query text default '',
  page_num int default 1,
  page_size int default 20
)
returns json
language plpgsql
security definer
as $$
declare
  result json;
  offset_val int;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  offset_val := (page_num - 1) * page_size;

  select json_build_object(
    'tournaments', (
      select coalesce(json_agg(row_to_json(t)), '[]'::json)
      from (
        select
          tr.id,
          tr.name,
          tr.num_groups,
          tr.teams_per_group,
          tr.champion,
          tr.created_at,
          tr.user_id,
          (select email from auth.users where id = tr.user_id) as owner_email,
          (select count(*) from matches m where m.tournament_id = tr.id) as match_count,
          (select count(*) from matches m where m.tournament_id = tr.id and m.played = true) as played_count
        from tournaments tr
        where (search_query = '' or tr.name ilike '%' || search_query || '%')
        order by tr.created_at desc
        limit page_size offset offset_val
      ) t
    ),
    'total', (
      select count(*) from tournaments
      where (search_query = '' or name ilike '%' || search_query || '%')
    )
  ) into result;

  return result;
end;
$$;

-- 7. RPC: Admin delete tournament (bypass RLS)
create or replace function admin_delete_tournament(tournament_id uuid)
returns void
language plpgsql
security definer
as $$
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  delete from tournaments where id = tournament_id;
end;
$$;

-- 8. RPC: Admin ban/unban user
create or replace function admin_ban_user(target_user_id uuid, ban boolean default true)
returns void
language plpgsql
security definer
as $$
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  -- Cannot ban yourself
  if target_user_id = auth.uid() then
    raise exception 'Cannot ban yourself';
  end if;

  -- Cannot ban other admins
  if exists (select 1 from admin_users where user_id = target_user_id) then
    raise exception 'Cannot ban an admin';
  end if;

  if ban then
    update auth.users set banned_until = '2099-12-31'::timestamptz where id = target_user_id;
  else
    update auth.users set banned_until = null where id = target_user_id;
  end if;
end;
$$;

-- 9. RPC: Admin delete user and their data
create or replace function admin_delete_user(target_user_id uuid)
returns void
language plpgsql
security definer
as $$
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Cannot delete yourself';
  end if;

  if exists (select 1 from admin_users where user_id = target_user_id) then
    raise exception 'Cannot delete an admin';
  end if;

  -- Delete user's tournaments (cascades to groups, matches)
  delete from tournaments where user_id = target_user_id;

  -- Delete collaborator entries
  delete from tournament_collaborators where user_id = target_user_id;

  -- Delete auth user
  delete from auth.users where id = target_user_id;
end;
$$;
