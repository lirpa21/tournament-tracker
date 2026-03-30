-- Add format column to categories table
-- Run this in Supabase SQL Editor

ALTER TABLE categories 
ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'group_knockout';

-- Update existing categories to have the default format
UPDATE categories SET format = 'group_knockout' WHERE format IS NULL;
