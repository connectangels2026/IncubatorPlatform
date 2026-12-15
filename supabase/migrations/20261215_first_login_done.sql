-- Add first_login_done (default true) to users (and profiles if present)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS first_login_done boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS first_login_done boolean NOT NULL DEFAULT true;
  END IF;
END $$;
