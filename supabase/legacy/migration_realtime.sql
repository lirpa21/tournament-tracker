-- Enable Supabase Realtime for tournament tables
-- Run this in Supabase Dashboard → SQL Editor

-- Enable realtime on matches table
ALTER PUBLICATION supabase_realtime ADD TABLE matches;

-- Enable realtime on groups table
ALTER PUBLICATION supabase_realtime ADD TABLE groups;
