-- Additive schema for university-specific curricula and elective choices.
ALTER TABLE covered.subjects ADD COLUMN IF NOT EXISTS option_group text;
