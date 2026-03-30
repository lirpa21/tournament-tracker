-- Migration: Add sport type support
-- Run this in Supabase Dashboard → SQL Editor

-- 1. Add sport_type to categories
ALTER TABLE categories ADD COLUMN IF NOT EXISTS sport_type TEXT NOT NULL DEFAULT 'football';

-- 2. Add sets column to matches (JSON array for racket sport set scores)
ALTER TABLE matches ADD COLUMN IF NOT EXISTS sets JSONB DEFAULT NULL;

-- 3. Update existing categories to football
UPDATE categories SET sport_type = 'football' WHERE sport_type IS NULL;
