-- Add Investor support to public.applications + one-time backfill
-- Run this in Supabase SQL Editor before using the updated onboarding/applications flow

-- 1. Allow organization_id to be NULL (investors are not tied to an incubator organization)
ALTER TABLE public.applications
  ALTER COLUMN organization_id DROP NOT NULL;

-- 2. Add investor_id column with unique constraint (one application row per investor)
ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS investor_id uuid REFERENCES public.investor_profiles(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_investor_id_unique
  ON public.applications (investor_id)
  WHERE investor_id IS NOT NULL;

-- 3. RLS policies so authenticated investors can insert/update/select their own investor application row
DROP POLICY IF EXISTS "applications_investor_own_all" ON public.applications;
CREATE POLICY "applications_investor_own_all"
  ON public.applications
  FOR ALL
  TO authenticated
  USING (
    application_type = 'investor'
    AND EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.id = investor_id AND ip.user_id = auth.uid()
    )
  )
  WITH CHECK (
    application_type = 'investor'
    AND EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.id = investor_id AND ip.user_id = auth.uid()
    )
  );

-- 4. One-time backfill for existing submitted/approved investors
INSERT INTO public.applications (
  organization_id,
  startup_id,
  investor_id,
  application_type,
  applicant_name,
  applicant_email,
  applicant_phone,
  form_data,
  status,
  submitted_at,
  created_by
)
SELECT
  NULL,
  NULL,
  ip.id,
  'investor',
  COALESCE(NULLIF(trim(ip.full_name), ''), u.raw_user_meta_data->>'full_name', u.email, 'Investor'),
  COALESCE(u.email, ''),
  ip.phone,
  jsonb_build_object(
    'investor_id', ip.id,
    'investor_type', ip.investor_type,
    'organization_name', ip.organization_name,
    'designation', ip.designation,
    'city', ip.city,
    'country', ip.country,
    'linkedin_url', ip.linkedin_url,
    'website', ip.website,
    'sectors', ip.sectors,
    'stages', ip.stages,
    'ticket_size_min', ip.ticket_size_min,
    'ticket_size_max', ip.ticket_size_max,
    'bio', ip.bio
  ),
  'approved',
  COALESCE(ip.submitted_at, ip.created_at, now()),
  ip.user_id
FROM public.investor_profiles ip
LEFT JOIN auth.users u ON u.id = ip.user_id
WHERE ip.status IN ('approved', 'active', 'pending')
ON CONFLICT (investor_id) WHERE investor_id IS NOT NULL
DO UPDATE SET
  applicant_name = EXCLUDED.applicant_name,
  applicant_email = EXCLUDED.applicant_email,
  applicant_phone = EXCLUDED.applicant_phone,
  form_data = EXCLUDED.form_data,
  updated_at = now();
