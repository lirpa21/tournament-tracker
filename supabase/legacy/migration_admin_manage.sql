-- Admin Management - Add/Remove admin
-- Run this in Supabase Dashboard → SQL Editor

-- RPC: Promote user to admin
create or replace function admin_promote_user(target_user_id uuid)
returns void
language plpgsql
security definer
as $$
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  insert into admin_users (user_id) values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;

-- RPC: Demote user from admin
create or replace function admin_demote_user(target_user_id uuid)
returns void
language plpgsql
security definer
as $$
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'Not authorized';
  end if;

  -- Cannot demote yourself
  if target_user_id = auth.uid() then
    raise exception 'Cannot demote yourself';
  end if;

  delete from admin_users where user_id = target_user_id;
end;
$$;
