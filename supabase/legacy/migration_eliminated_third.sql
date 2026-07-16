-- Add eliminated_third_group column to categories table
-- Stores the groupIdx (0, 1, 2) of the group whose 3rd-place team is eliminated
-- Only used when all 3 third-place teams have identical stats in 3-group format

ALTER TABLE categories
ADD COLUMN IF NOT EXISTS eliminated_third_group integer;

-- Add comment for documentation
COMMENT ON COLUMN categories.eliminated_third_group IS 'Index of group whose 3rd-place team is eliminated (used when 3 third-place teams are tied in 3-group format)';
