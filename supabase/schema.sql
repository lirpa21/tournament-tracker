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
CREATE TABLE IF NOT EXISTS collaborators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(tournament_id, user_id)
);


-- ════════════════════════════════════════
-- 2. ROW LEVEL SECURITY
-- ════════════════════════════════════════

ALTER TABLE tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;

-- Helper: check if user is collaborator
CREATE OR REPLACE FUNCTION is_collaborator(t_id UUID, u_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM collaborators WHERE tournament_id = t_id AND user_id = u_id
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Helper: check if user is admin
CREATE OR REPLACE FUNCTION is_admin(u_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_users WHERE user_id = u_id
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

-- Collaborators: owner manages, user can read own
CREATE POLICY "Read collaborators" ON collaborators FOR SELECT USING (
  user_id = auth.uid() OR EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner adds collaborators" ON collaborators FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);
CREATE POLICY "Owner removes collaborators" ON collaborators FOR DELETE USING (
  EXISTS (SELECT 1 FROM tournaments WHERE id = tournament_id AND user_id = auth.uid())
);

-- Admin users: admin can read
CREATE POLICY "Admin can read admin_users" ON admin_users FOR SELECT USING (is_admin(auth.uid()));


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
-- 4. ADMIN RPC FUNCTIONS
-- ════════════════════════════════════════

-- Get all users (admin only)
CREATE OR REPLACE FUNCTION rpc_get_users()
RETURNS TABLE (id UUID, email TEXT, created_at TIMESTAMPTZ) AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  RETURN QUERY SELECT p.id, p.email, p.created_at FROM profiles p ORDER BY p.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin tournament view
CREATE OR REPLACE VIEW admin_tournaments AS
SELECT
  t.id, t.name, t.champion, t.user_id, t.created_at, t.updated_at,
  p.email AS owner_email,
  (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id) AS match_count,
  (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id AND m.played) AS played_count
FROM tournaments t
LEFT JOIN profiles p ON t.user_id = p.id;

-- Admin user detail view
CREATE OR REPLACE VIEW admin_users_detail AS
SELECT
  p.id, p.email, p.created_at,
  (SELECT COUNT(*) FROM tournaments t WHERE t.user_id = p.id) AS tournament_count
FROM profiles p;

-- Admin: delete tournament
CREATE OR REPLACE FUNCTION rpc_admin_delete_tournament(t_id UUID)
RETURNS VOID AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  DELETE FROM tournaments WHERE id = t_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin: reset user password
CREATE OR REPLACE FUNCTION rpc_admin_reset_password(target_user_id UUID, new_password TEXT)
RETURNS VOID AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE auth.users SET encrypted_password = crypt(new_password, gen_salt('bf')) WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin: delete user
CREATE OR REPLACE FUNCTION rpc_admin_delete_user(target_user_id UUID)
RETURNS VOID AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin: update user email
CREATE OR REPLACE FUNCTION rpc_admin_update_user_email(target_user_id UUID, new_email TEXT)
RETURNS VOID AS $$
BEGIN
  IF NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE auth.users SET email = new_email WHERE id = target_user_id;
  UPDATE profiles SET email = new_email WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ════════════════════════════════════════
-- 5. KNOCKOUT RPC FUNCTIONS (transactional)
-- ════════════════════════════════════════

-- Advance knockout winner to next round (transactional)
CREATE OR REPLACE FUNCTION rpc_advance_knockout_winner(
  p_tournament_id UUID, p_category_id UUID,
  p_round_index INT, p_match_index INT,
  p_winner TEXT, p_loser TEXT
) RETURNS VOID AS $$
DECLARE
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
  IF p_match_index % 2 = 0 THEN v_slot := 'team1'; ELSE v_slot := 'team2'; END IF;

  SELECT id INTO v_next_id FROM matches
  WHERE category_id = p_category_id AND type = 'knockout'
    AND round_index = v_next_round AND match_index = v_next_match LIMIT 1;

  IF v_next_id IS NOT NULL THEN
    IF v_slot = 'team1' THEN UPDATE matches SET team1 = p_winner WHERE id = v_next_id;
    ELSE UPDATE matches SET team2 = p_winner WHERE id = v_next_id; END IF;
  END IF;

  -- Semifinal → fill loser into 3rd-place
  SELECT COUNT(*) INTO v_current_count FROM matches WHERE category_id = p_category_id AND type = 'knockout' AND round_index = p_round_index;
  SELECT COUNT(*) INTO v_next_count FROM matches WHERE category_id = p_category_id AND type = 'knockout' AND round_index = v_next_round;

  IF v_next_count = 1 AND v_current_count = 2 THEN
    SELECT id INTO v_tp_id FROM matches WHERE category_id = p_category_id AND type = 'thirdplace' LIMIT 1;
    IF v_tp_id IS NOT NULL THEN
      IF p_match_index = 0 THEN v_tp_slot := 'team1'; ELSE v_tp_slot := 'team2'; END IF;
      IF v_tp_slot = 'team1' THEN UPDATE matches SET team1 = p_loser WHERE id = v_tp_id;
      ELSE UPDATE matches SET team2 = p_loser WHERE id = v_tp_id; END IF;
    END IF;
  END IF;

  -- Final → set champion
  IF v_next_id IS NULL THEN
    UPDATE categories SET champion = p_winner WHERE id = p_category_id;
    SELECT bool_and(champion IS NOT NULL) INTO v_all_cats_done FROM categories WHERE tournament_id = p_tournament_id;
    IF v_all_cats_done THEN
      SELECT array_agg(champion) INTO v_champions FROM categories WHERE tournament_id = p_tournament_id AND champion IS NOT NULL;
      IF array_length(v_champions, 1) = 1 THEN v_tournament_champion := v_champions[1];
      ELSE v_tournament_champion := '✅ Hoàn thành'; END IF;
      UPDATE tournaments SET champion = v_tournament_champion WHERE id = p_tournament_id;
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Reset knockout match with cascade (transactional)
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
  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match IS NULL OR NOT v_match.played THEN RETURN; END IF;

  UPDATE matches SET score1=NULL, score2=NULL, penalty1=NULL, penalty2=NULL,
    sets=NULL, played=FALSE, winner=NULL WHERE id = p_match_id;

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
        IF v_next_match.team1 = v_match.winner THEN UPDATE matches SET team1=NULL WHERE id = v_next_match.id;
        ELSE UPDATE matches SET team2=NULL WHERE id = v_next_match.id; END IF;
      END IF;
    END IF;

    IF v_match.winner = v_match.team1 THEN v_loser := v_match.team2; ELSE v_loser := v_match.team1; END IF;
    IF v_loser IS NOT NULL THEN
      SELECT * INTO v_tp FROM matches WHERE category_id = p_category_id AND tournament_id = p_tournament_id AND type = 'thirdplace' LIMIT 1;
      IF v_tp.id IS NOT NULL THEN
        IF v_tp.team1 = v_loser THEN
          IF v_tp.played THEN UPDATE matches SET score1=NULL,score2=NULL,penalty1=NULL,penalty2=NULL,sets=NULL,played=FALSE,winner=NULL,team1=NULL WHERE id=v_tp.id;
          ELSE UPDATE matches SET team1=NULL WHERE id=v_tp.id; END IF;
        ELSIF v_tp.team2 = v_loser THEN
          IF v_tp.played THEN UPDATE matches SET score1=NULL,score2=NULL,penalty1=NULL,penalty2=NULL,sets=NULL,played=FALSE,winner=NULL,team2=NULL WHERE id=v_tp.id;
          ELSE UPDATE matches SET team2=NULL WHERE id=v_tp.id; END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  UPDATE categories SET champion = NULL WHERE id = p_category_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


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

GRANT EXECUTE ON FUNCTION is_collaborator TO authenticated;
GRANT EXECUTE ON FUNCTION is_admin TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_get_users TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_delete_tournament TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_reset_password TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_delete_user TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_admin_update_user_email TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_advance_knockout_winner TO authenticated;
GRANT EXECUTE ON FUNCTION rpc_reset_knockout_match TO authenticated;
