-- Idempotent SQL for Investor Role & Onboarding
-- Run this in the Supabase SQL Editor before testing /investor/onboarding

CREATE TABLE IF NOT EXISTS public.investor_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Step 1: Personal Info
  full_name text,
  phone text,
  city text,
  country text,
  profile_photo_url text,
  linkedin_url text,
  -- Step 2: Investor / Organization Info
  investor_type text,
  organization_name text,
  designation text,
  website text,
  years_active integer,
  bio text,
  -- Step 3: Investment Preferences
  sectors text[] DEFAULT '{}'::text[],
  stages text[] DEFAULT '{}'::text[],
  ticket_size_min numeric,
  ticket_size_max numeric,
  preferred_geography text,
  investment_type text,
  -- Step 4: Experience & Verification
  past_investments_count integer,
  notable_portfolio text,
  proof_document_url text,
  accepted_terms boolean NOT NULL DEFAULT false,
  -- Workflow status
  current_step integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'rejected')),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.investor_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "investor_profiles_select_own" ON public.investor_profiles;
CREATE POLICY "investor_profiles_select_own"
  ON public.investor_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "investor_profiles_insert_own" ON public.investor_profiles;
CREATE POLICY "investor_profiles_insert_own"
  ON public.investor_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "investor_profiles_update_own" ON public.investor_profiles;
CREATE POLICY "investor_profiles_update_own"
  ON public.investor_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Storage bucket for investor profile photos & verification documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('investor-docs', 'investor-docs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "investor_docs_select_own" ON storage.objects;
CREATE POLICY "investor_docs_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'investor-docs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "investor_docs_insert_own" ON storage.objects;
CREATE POLICY "investor_docs_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'investor-docs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "investor_docs_update_own" ON storage.objects;
CREATE POLICY "investor_docs_update_own"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'investor-docs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "investor_docs_delete_own" ON storage.objects;
CREATE POLICY "investor_docs_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'investor-docs'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
