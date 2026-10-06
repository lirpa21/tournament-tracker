-- ============================================================
-- Tournament Tracker — Full Database Schema
-- Consolidated from 16 migration files
-- Last updated: 2026-07-16
--
-- This file represents the COMPLETE current schema.
-- Use this for fresh database setup or reference.
-- For incremental changes, add new versioned files:
--   supabase/migrations/NNNN_description.sql
-- ============================================================


-- ════════════════════════════════════════
-- 1. TABLES
-- ════════════════════════════════════════

-- Profiles (auto-created on signup via trigger)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Admin users
CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id)
);

-- Tournaments
CREATE TABLE IF NOT EXISTS tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  num_groups INT NOT NULL DEFAULT 1,
  teams_per_group INT NOT NULL DEFAULT 4,
  has_third_place BOOLEAN NOT NULL DEFAULT false,
  champion TEXT,
  user_id UUID REFERENCES auth.users(id),
  start_date DATE,
  location TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Categories (multiple per tournament)
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'group_knockout',  -- group_knockout | knockout_only | league_only
  num_groups INT NOT NULL DEFAULT 1,
  teams_per_group INT NOT NULL DEFAULT 4,
  has_third_place BOOLEAN NOT NULL DEFAULT false,
  sport_type TEXT NOT NULL DEFAULT 'football',     -- football | racket
  best_of INT NOT NULL DEFAULT 1,                  -- 1, 3, or 5
  knockout_best_of JSONB,                          -- e.g. {"Tứ Kết":1,"Bán Kết":3,"Chung Kết":5}
  knockout_teams INT,                              -- for 5/6/7 groups
  champion TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  eliminated_third_group INT,                      -- groupIdx of eliminated 3rd-place (3-group tie)
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Groups
CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  teams TEXT[] NOT NULL DEFAULT '{}',
  sort_order INT NOT NULL DEFAULT 0,
  rank_override TEXT[],                            -- manual rank for tie-resolved groups
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Matches
CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'group',              -- group | knockout | thirdplace
  round_index INT,
  match_index INT NOT NULL DEFAULT 0,
  round_name TEXT,
  team1 TEXT,
  team2 TEXT,
  score1 INT,
  score2 INT,
  penalty1 INT,
  penalty2 INT,
  sets JSONB,                                      -- racket: [[11,9],[8,11],[11,7]]
  best_of INT,                                     -- per-match BO override
  played BOOLEAN NOT NULL DEFAULT false,
  winner TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Collaborators
CREATE TABLE IF NOT EXISTS tournament_collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  role TEXT DEFAULT 'editor' CHECK (role IN ('editor')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(tournament_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_collaborators_tournament ON tournament_collaborators(tournament_id);
CREATE INDEX IF NOT EXISTS idx_collaborators_user ON tournament_collaborators(user_id);


-- ════════════════════════════════════════
-- 2. ROW LEVEL SECURITY
-- ════════════════════════════════════════

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tournament_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

-- Helper: check if user is collaborator
CREATE OR REPLACE FUNCTION is_collaborator(t_id UUID, u_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM tournament_collaborators WHERE tournament_id = t_id AND user_id = u_id
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Helper: check if user is admin (param name matches client: check_user_id)
CREATE OR REPLACE FUNCTION is_admin(check_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_users WHERE user_id = check_user_id
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Tournaments: public read, owner/collaborator/admin write
CREATE POLICY "Anyone can read tournaments" ON tournaments FOR SELECT USING (true);
CREATE POLICY "Owner can insert tournaments" ON tournaments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner/collab can update tournaments" ON tournaments FOR UPDATE USING (
  auth.uid() = user_id OR is_collaborator(id, auth.uid()) OR is_admin(auth.uid())
);
CREATE POLICY "Owner can delete tournaments" ON tournaments FOR DELETE USING (auth.uid() = user_id OR is_admin(auth.uid()));

-- Categories: public read, owner/collaborator write
CREATE POLICY "Anyone can read categories" ON categories FOR SELECT USING (true);
CREATE POLICY "Owner can insert categories" ON categories FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner/collab can update categories" ON categories FOR UPDATE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND (user_id = auth.uid() OR is_collaborator(id, auth.uid())))
);
CREATE POLICY "Owner can delete categories" ON categories FOR DELETE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);

-- Groups: public read, owner/collaborator write
CREATE POLICY "Anyone can read groups" ON groups FOR SELECT USING (true);
CREATE POLICY "Owner can insert groups" ON groups FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner/collab can update groups" ON groups FOR UPDATE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND (user_id = auth.uid() OR is_collaborator(id, auth.uid())))
);
CREATE POLICY "Owner can delete groups" ON groups FOR DELETE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);

-- Matches: public read, owner/collaborator write
CREATE POLICY "Anyone can read matches" ON matches FOR SELECT USING (true);
CREATE POLICY "Owner can insert matches" ON matches FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner/collab can update matches" ON matches FOR UPDATE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND (user_id = auth.uid() OR is_collaborator(id, auth.uid())))
);
CREATE POLICY "Owner can delete matches" ON matches FOR DELETE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND (user_id = auth.uid() OR is_collaborator(id, auth.uid())))
);

-- Profiles: user can read own, admin can read all
CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = id OR is_admin(auth.uid()));
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

-- Collaborators: anyone can view, owner manages
CREATE POLICY "Owner or self can view collaborators" ON tournament_collaborators FOR SELECT USING (
  user_id = auth.uid() OR EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner can add collaborators" ON tournament_collaborators FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner can remove collaborators" ON tournament_collaborators FOR DELETE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);

-- Admin users: admin can read
CREATE POLICY "Users can view own admin row" ON admin_users FOR SELECT USING (user_id = auth.uid());


-- ════════════════════════════════════════
-- 3. TRIGGERS
-- ════════════════════════════════════════

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, email) VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();


-- ════════════════════════════════════════
-- 4. ADMIN & UTILITY RPC FUNCTIONS
-- ════════════════════════════════════════

-- Find user by email (for adding collaborators) — logged-in tournament owners only
CREATE OR REPLACE FUNCTION find_user_by_email(target_email TEXT)
RETURNS TABLE(id UUID, email TEXT) AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tournaments WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT au.id, au.email::TEXT FROM auth.users au
  WHERE lower(au.email) = lower(target_email) LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION find_user_by_email(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION find_user_by_email(TEXT) FROM anon;

-- Admin: get dashboard stats
CREATE OR REPLACE FUNCTION admin_get_stats()
RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result JSON;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  SELECT json_build_object(
    'total_users', (SELECT count(*) FROM auth.users),
    'total_tournaments', (SELECT count(*) FROM tournaments),
    'active_tournaments', (SELECT count(*) FROM tournaments WHERE champion IS NULL),
    'completed_tournaments', (SELECT count(*) FROM tournaments WHERE champion IS NOT NULL),
    'total_matches', (SELECT count(*) FROM matches),
    'played_matches', (SELECT count(*) FROM matches WHERE played = true),
    'recent_signups_7d', (SELECT count(*) FROM auth.users WHERE created_at > now() - interval '7 days'),
    'recent_tournaments_7d', (SELECT count(*) FROM tournaments WHERE created_at > now() - interval '7 days')
  ) INTO result;
  RETURN result;
END;
$$;

-- Admin: get users list (paginated)
CREATE OR REPLACE FUNCTION admin_get_users(
  search_query TEXT DEFAULT '', page_num INT DEFAULT 1, page_size INT DEFAULT 20
) RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result JSON; offset_val INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  offset_val := (page_num - 1) * page_size;
  SELECT json_build_object(
    'users', (SELECT coalesce(json_agg(row_to_json(u)), '[]'::json) FROM (
      SELECT au.id, au.email, au.created_at, au.last_sign_in_at, au.banned_until,
        (SELECT count(*) FROM tournaments t WHERE t.user_id = au.id) AS tournament_count,
        EXISTS (SELECT 1 FROM admin_users adm WHERE adm.user_id = au.id) AS is_admin
      FROM auth.users au
      WHERE (search_query = '' OR au.email ILIKE '%' || search_query || '%')
      ORDER BY au.created_at DESC LIMIT page_size OFFSET offset_val
    ) u),
    'total', (SELECT count(*) FROM auth.users WHERE (search_query = '' OR email ILIKE '%' || search_query || '%'))
  ) INTO result;
  RETURN result;
END;
$$;

-- Admin: get tournaments (paginated)
CREATE OR REPLACE FUNCTION admin_get_tournaments(
  search_query TEXT DEFAULT '', page_num INT DEFAULT 1, page_size INT DEFAULT 20
) RETURNS JSON LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE result JSON; offset_val INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  offset_val := (page_num - 1) * page_size;
  SELECT json_build_object(
    'tournaments', (SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (
      SELECT tr.id, tr.name, tr.num_groups, tr.teams_per_group, tr.champion, tr.created_at, tr.user_id,
        (SELECT email FROM auth.users WHERE id = tr.user_id) AS owner_email,
        (SELECT count(*) FROM matches m WHERE m.tournament_id = tr.id) AS match_count,
        (SELECT count(*) FROM matches m WHERE m.tournament_id = tr.id AND m.played = true) AS played_count
      FROM tournaments tr
      WHERE (search_query = '' OR tr.name ILIKE '%' || search_query || '%')
      ORDER BY tr.created_at DESC LIMIT page_size OFFSET offset_val
    ) t),
    'total', (SELECT count(*) FROM tournaments WHERE (search_query = '' OR name ILIKE '%' || search_query || '%'))
  ) INTO result;
  RETURN result;
END;
$$;

-- Admin: delete tournament
CREATE OR REPLACE FUNCTION admin_delete_tournament(tournament_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  DELETE FROM tournaments WHERE id = tournament_id;
END;
$$;

-- Admin: ban/unban user
CREATE OR REPLACE FUNCTION admin_ban_user(target_user_id UUID, ban BOOLEAN DEFAULT true)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF target_user_id = auth.uid() THEN RAISE EXCEPTION 'Cannot ban yourself'; END IF;
  IF EXISTS (SELECT 1 FROM admin_users WHERE user_id = target_user_id) THEN RAISE EXCEPTION 'Cannot ban an admin'; END IF;
  IF ban THEN UPDATE auth.users SET banned_until = '2099-12-31'::timestamptz WHERE id = target_user_id;
  ELSE UPDATE auth.users SET banned_until = NULL WHERE id = target_user_id; END IF;
END;
$$;

-- Admin: delete user and data
CREATE OR REPLACE FUNCTION admin_delete_user(target_user_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF target_user_id = auth.uid() THEN RAISE EXCEPTION 'Cannot delete yourself'; END IF;
  IF EXISTS (SELECT 1 FROM admin_users WHERE user_id = target_user_id) THEN RAISE EXCEPTION 'Cannot delete an admin'; END IF;
  DELETE FROM tournaments WHERE user_id = target_user_id;
  DELETE FROM tournament_collaborators WHERE user_id = target_user_id;
  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$;

-- Admin: promote to admin
CREATE OR REPLACE FUNCTION admin_promote_user(target_user_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO admin_users (user_id) VALUES (target_user_id) ON CONFLICT (user_id) DO NOTHING;
END;
$$;

-- Admin: demote from admin
CREATE OR REPLACE FUNCTION admin_demote_user(target_user_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF target_user_id = auth.uid() THEN RAISE EXCEPTION 'Cannot demote yourself'; END IF;
  DELETE FROM admin_users WHERE user_id = target_user_id;
END;
$$;


-- ════════════════════════════════════════
-- 5. KNOCKOUT RPC FUNCTIONS (transactional)
-- ════════════════════════════════════════

-- Helper: check if current user can edit a tournament
CREATE OR REPLACE FUNCTION can_edit_tournament(t_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM tournaments WHERE id = t_id AND user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM tournament_collaborators WHERE tournament_id = t_id AND user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM admin_users WHERE user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Advance knockout winner to next round (transactional, scoped to tournament)
CREATE OR REPLACE FUNCTION rpc_advance_knockout_winner(
  p_tournament_id UUID, p_category_id UUID,
  p_round_index INT, p_match_index INT,
  p_winner TEXT, p_loser TEXT
) RETURNS VOID AS $$
DECLARE
  v_src RECORD;
  v_winner TEXT;
  v_loser TEXT;
  v_next_round INT := p_round_index + 1;
  v_next_match INT := p_match_index / 2;
  v_slot TEXT;
  v_next_id UUID;
  v_current_count INT;
  v_next_count INT;
  v_tp_id UUID;
  v_tp_slot TEXT;
  v_all_cats_done BOOLEAN;
  v_champions TEXT[];
  v_tournament_champion TEXT;
BEGIN
  -- AUTH: caller must be owner, collaborator, or admin of this tournament
  IF NOT can_edit_tournament(p_tournament_id) THEN
    RAISE EXCEPTION 'Permission denied: not owner, collaborator, or admin';
  END IF;

  -- SCOPE: category must belong to this tournament
  IF NOT EXISTS (SELECT 1 FROM categories WHERE id = p_category_id AND tournament_id = p_tournament_id) THEN
    RAISE EXCEPTION 'Category does not belong to this tournament';
  END IF;

  -- VALIDATE: the source match must exist, be played, and have this winner
  SELECT * INTO v_src FROM matches
  WHERE tournament_id = p_tournament_id AND category_id = p_category_id
    AND type = 'knockout' AND round_index = p_round_index AND match_index = p_match_index
  LIMIT 1;
  IF v_src.id IS NULL THEN
    RAISE EXCEPTION 'Source match not found';
  END IF;
  IF NOT v_src.played OR v_src.winner IS NULL OR v_src.winner IS DISTINCT FROM p_winner THEN
    RAISE EXCEPTION 'Winner does not match the saved result';
  END IF;
  -- Use values from the database, not from parameters
  v_winner := v_src.winner;
  IF v_src.winner = v_src.team1 THEN v_loser := v_src.team2; ELSE v_loser := v_src.team1; END IF;

  IF p_match_index % 2 = 0 THEN v_slot := 'team1'; ELSE v_slot := 'team2'; END IF;

  SELECT id INTO v_next_id FROM matches
  WHERE tournament_id = p_tournament_id AND category_id = p_category_id AND type = 'knockout'
    AND round_index = v_next_round AND match_index = v_next_match LIMIT 1;

  IF v_next_id IS NOT NULL THEN
    IF v_slot = 'team1' THEN UPDATE matches SET team1 = v_winner WHERE id = v_next_id AND tournament_id = p_tournament_id;
    ELSE UPDATE matches SET team2 = v_winner WHERE id = v_next_id AND tournament_id = p_tournament_id; END IF;
  END IF;

  -- Semifinal → fill loser into 3rd-place
  SELECT COUNT(*) INTO v_current_count FROM matches
  WHERE tournament_id = p_tournament_id AND category_id = p_category_id AND type = 'knockout' AND round_index = p_round_index;
  SELECT COUNT(*) INTO v_next_count FROM matches
  WHERE tournament_id = p_tournament_id AND category_id = p_category_id AND type = 'knockout' AND round_index = v_next_round;

  IF v_next_count = 1 AND v_current_count = 2 THEN
    SELECT id INTO v_tp_id FROM matches
    WHERE tournament_id = p_tournament_id AND category_id = p_category_id AND type = 'thirdplace' LIMIT 1;
    IF v_tp_id IS NOT NULL THEN
      IF p_match_index = 0 THEN v_tp_slot := 'team1'; ELSE v_tp_slot := 'team2'; END IF;
      IF v_tp_slot = 'team1' THEN UPDATE matches SET team1 = v_loser WHERE id = v_tp_id AND tournament_id = p_tournament_id;
      ELSE UPDATE matches SET team2 = v_loser WHERE id = v_tp_id AND tournament_id = p_tournament_id; END IF;
    END IF;
  END IF;

  -- Final → set champion
  IF v_next_id IS NULL THEN
    UPDATE categories SET champion = v_winner WHERE id = p_category_id AND tournament_id = p_tournament_id;
    SELECT bool_and(champion IS NOT NULL) INTO v_all_cats_done FROM categories WHERE tournament_id = p_tournament_id;
    IF v_all_cats_done THEN
      SELECT array_agg(champion) INTO v_champions FROM categories WHERE tournament_id = p_tournament_id AND champion IS NOT NULL;
      IF array_length(v_champions, 1) = 1 THEN v_tournament_champion := v_champions[1];
      ELSE v_tournament_champion := '✅ Hoàn thành'; END IF;
      UPDATE tournaments SET champion = v_tournament_champion WHERE id = p_tournament_id;
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- Reset knockout match with cascade (transactional, scoped to tournament)
CREATE OR REPLACE FUNCTION rpc_reset_knockout_match(
  p_match_id UUID, p_category_id UUID, p_tournament_id UUID
) RETURNS VOID AS $$
DECLARE
  v_match RECORD;
  v_next_match RECORD;
  v_next_round INT;
  v_next_match_idx INT;
  v_tp RECORD;
  v_loser TEXT;
BEGIN
  -- AUTH: caller must be owner, collaborator, or admin of this tournament
  IF NOT can_edit_tournament(p_tournament_id) THEN
    RAISE EXCEPTION 'Permission denied: not owner, collaborator, or admin';
  END IF;

  -- SCOPE: match must belong to this tournament AND category
  SELECT * INTO v_match FROM matches
  WHERE id = p_match_id AND tournament_id = p_tournament_id AND category_id = p_category_id;
  IF v_match.id IS NULL THEN
    RAISE EXCEPTION 'Match does not belong to this tournament/category';
  END IF;
  IF v_match.type NOT IN ('knockout', 'thirdplace') THEN
    RAISE EXCEPTION 'Only knockout or third-place matches can be reset here';
  END IF;
  IF NOT v_match.played THEN RETURN; END IF;

  UPDATE matches SET score1=NULL, score2=NULL, penalty1=NULL, penalty2=NULL,
    sets=NULL, played=FALSE, winner=NULL
  WHERE id = p_match_id AND tournament_id = p_tournament_id;

  IF v_match.round_index IS NOT NULL AND v_match.winner IS NOT NULL THEN
    v_next_round := v_match.round_index + 1;
    v_next_match_idx := v_match.match_index / 2;

    SELECT * INTO v_next_match FROM matches
    WHERE category_id = p_category_id AND tournament_id = p_tournament_id
      AND type = 'knockout' AND round_index = v_next_round AND match_index = v_next_match_idx LIMIT 1;

    IF v_next_match.id IS NOT NULL THEN
      IF v_next_match.team1 = v_match.winner OR v_next_match.team2 = v_match.winner THEN
        IF v_next_match.played THEN
          PERFORM rpc_reset_knockout_match(v_next_match.id, p_category_id, p_tournament_id);
        END IF;
        IF v_next_match.team1 = v_match.winner THEN UPDATE matches SET team1=NULL WHERE id = v_next_match.id AND tournament_id = p_tournament_id;
        ELSE UPDATE matches SET team2=NULL WHERE id = v_next_match.id AND tournament_id = p_tournament_id; END IF;
      END IF;
    END IF;

    IF v_match.winner = v_match.team1 THEN v_loser := v_match.team2; ELSE v_loser := v_match.team1; END IF;
    IF v_loser IS NOT NULL THEN
      SELECT * INTO v_tp FROM matches
      WHERE category_id = p_category_id AND tournament_id = p_tournament_id AND type = 'thirdplace' LIMIT 1;
      IF v_tp.id IS NOT NULL THEN
        IF v_tp.team1 = v_loser THEN
          IF v_tp.played THEN UPDATE matches SET score1=NULL,score2=NULL,penalty1=NULL,penalty2=NULL,sets=NULL,played=FALSE,winner=NULL,team1=NULL WHERE id=v_tp.id AND tournament_id = p_tournament_id;
          ELSE UPDATE matches SET team1=NULL WHERE id=v_tp.id AND tournament_id = p_tournament_id; END IF;
        ELSIF v_tp.team2 = v_loser THEN
          IF v_tp.played THEN UPDATE matches SET score1=NULL,score2=NULL,penalty1=NULL,penalty2=NULL,sets=NULL,played=FALSE,winner=NULL,team2=NULL WHERE id=v_tp.id AND tournament_id = p_tournament_id;
          ELSE UPDATE matches SET team2=NULL WHERE id=v_tp.id AND tournament_id = p_tournament_id; END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  UPDATE categories SET champion = NULL WHERE id = p_category_id AND tournament_id = p_tournament_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- ════════════════════════════════════════
-- 6. REALTIME
-- ════════════════════════════════════════

ALTER PUBLICATION supabase_realtime ADD TABLE matches;
ALTER PUBLICATION supabase_realtime ADD TABLE groups;
ALTER PUBLICATION supabase_realtime ADD TABLE categories;
ALTER PUBLICATION supabase_realtime ADD TABLE tournaments;


-- ════════════════════════════════════════
-- 7. GRANTS
-- ════════════════════════════════════════

GRANT EXECUTE ON FUNCTION can_edit_tournament TO authenticated;
GRANT EXECUTE ON FUNCTION is_collaborator TO authenticated;
GRANT EXECUTE ON FUNCTION is_admin TO authenticated;
GRANT EXECUTE ON FUNCTION find_user_by_email TO authenticated;
GRANT EXECUTE ON FUNCTION admin_get_stats TO authenticated;
GRANT EXECUTE ON FUNCTION admin_get_users TO authenticated;
GRANT EXECUTE ON FUNCTION admin_get_tournaments TO authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_tournament TO authenticated;
GRANT EXECUTE ON FUNCTION admin_ban_user TO authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_user TO authenticated;
GRANT EXECUTE ON FUNCTION admin_promote_user TO authenticated;
GRANT EXECUTE ON FUNCTION admin_demote_user TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_advance_knockout_winner TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_reset_knockout_match TO authenticated;
