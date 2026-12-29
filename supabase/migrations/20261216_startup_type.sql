-- Add startup_type column to users for fixed founder program type (pre-incubator / incubator)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS startup_type text;
