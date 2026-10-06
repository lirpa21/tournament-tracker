-- ============================================================
-- 0002: Lock down find_user_by_email
-- Before: callable by anyone (even anonymous) → lets outsiders check
--         whether an email has an account (user enumeration).
-- After:  only logged-in users who own at least one tournament
--         (the only people who can add collaborators) may call it.
-- ============================================================

CREATE OR REPLACE FUNCTION find_user_by_email(target_email TEXT)
RETURNS TABLE(id UUID, email TEXT) AS $$
BEGIN
  -- Must be logged in
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Must own at least one tournament (adding collaborators is owner-only)
  IF NOT EXISTS (SELECT 1 FROM tournaments WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
    SELECT au.id, au.email::TEXT
    FROM auth.users au
    WHERE lower(au.email) = lower(target_email)
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Remove execute rights from everyone except logged-in users
REVOKE ALL ON FUNCTION find_user_by_email(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION find_user_by_email(TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION find_user_by_email(TEXT) TO authenticated;
