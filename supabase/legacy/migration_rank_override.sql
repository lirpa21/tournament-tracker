-- Migration: Add rank_override column to groups table
-- This stores manual team ordering when automatic tiebreakers can't resolve ties
-- Format: ["Đội 3", "Đội 2", "Đội 1"] — ordered by BTC decision
ALTER TABLE groups ADD COLUMN IF NOT EXISTS rank_override jsonb DEFAULT NULL;
