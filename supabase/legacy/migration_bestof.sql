-- Migration: Add best_of format support for racket sports
-- Run this in Supabase Dashboard → SQL Editor

ALTER TABLE categories ADD COLUMN IF NOT EXISTS best_of INTEGER NOT NULL DEFAULT 3;
