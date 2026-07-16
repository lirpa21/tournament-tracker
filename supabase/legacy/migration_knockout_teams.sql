-- Add knockout_teams column to categories table
-- Used for 5/6/7 group formats where user manually sets up knockout matchups
-- Stores the number of teams advancing to knockout (4, 8, or 16)
ALTER TABLE categories ADD COLUMN IF NOT EXISTS knockout_teams integer DEFAULT NULL;
