-- Migration: Per-round best-of support
-- Run this in Supabase Dashboard → SQL Editor

-- Per-match best_of (NULL = inherit from category.best_of)
ALTER TABLE matches ADD COLUMN IF NOT EXISTS best_of INTEGER DEFAULT NULL;

-- Per-round knockout config stored as JSON on category
-- Example: {"Tứ Kết":1,"Bán Kết":3,"Chung Kết":5}
ALTER TABLE categories ADD COLUMN IF NOT EXISTS knockout_best_of JSONB DEFAULT NULL;
