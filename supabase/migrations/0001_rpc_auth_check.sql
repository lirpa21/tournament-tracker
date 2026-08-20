-- ============================================================
-- 0001: Add auth checks to knockout RPC functions
-- Ensures only tournament owner, collaborator, or admin can call
-- ============================================================

-- Helper: check if user can edit a tournament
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

GRANT EXECUTE ON FUNCTION can_edit_tournament TO authenticated;


-- Recreate rpc_advance_knockout_winner WITH auth check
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
  -- AUTH CHECK: must be owner, collaborator, or admin
  IF NOT can_edit_tournament(p_tournament_id) THEN
    RAISE EXCEPTION 'Permission denied: not owner, collaborator, or admin';
  END IF;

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


-- Recreate rpc_reset_knockout_match WITH auth check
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
  -- AUTH CHECK: must be owner, collaborator, or admin
  IF NOT can_edit_tournament(p_tournament_id) THEN
    RAISE EXCEPTION 'Permission denied: not owner, collaborator, or admin';
  END IF;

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
