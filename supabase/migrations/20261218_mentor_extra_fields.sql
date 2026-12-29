-- Add phone, mentor_type, industries, skills, education, certifications, languages to mentors
ALTER TABLE public.mentors
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS mentor_type text DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS industries text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS skills text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS education jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS certifications jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS languages text[] DEFAULT '{}'::text[];
