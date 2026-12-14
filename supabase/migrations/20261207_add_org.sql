-- Idempotent migration for Add Organization flow & first-login password change
-- 1. Missing columns on existing tables
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS org_type text DEFAULT 'Incubator';

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS current_period_end timestamptz;

-- 2. Storage bucket & RLS policies for organization logos
INSERT INTO storage.buckets (id, name, public)
VALUES ('org-logos', 'org-logos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read org-logos" ON storage.objects;
CREATE POLICY "Public read org-logos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'org-logos');

DROP POLICY IF EXISTS "Super admins upload org-logos" ON storage.objects;
CREATE POLICY "Super admins upload org-logos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'org-logos'
    AND EXISTS (
      SELECT 1 FROM public.super_admins sa
      WHERE lower(sa.email) = lower(auth.jwt() ->> 'email')
        AND sa.is_active = true
    )
  );

-- 3. Atomic RPC to create organization, admin user profile/role, and subscription in one transaction
CREATE OR REPLACE FUNCTION public.create_organization_with_admin(
  p_admin_user_id uuid,
  p_org_name text,
  p_org_slug text,
  p_org_type text,
  p_logo_url text,
  p_website text,
  p_admin_name text,
  p_admin_email text,
  p_phone text,
  p_address text,
  p_tier text,
  p_trial_days integer,
  p_billing_email text,
  p_status text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_org_id uuid;
  v_tier_lower text := lower(COALESCE(NULLIF(trim(p_tier), ''), 'free'));
  v_monthly_cost numeric := 0;
  v_max_startups integer := 20;
  v_trial_days integer := GREATEST(0, COALESCE(p_trial_days, 14));
  v_trial_end timestamptz := CASE WHEN GREATEST(0, COALESCE(p_trial_days, 14)) > 0
    THEN now() + make_interval(days => GREATEST(0, COALESCE(p_trial_days, 14)))
    ELSE NULL END;
  v_period_end timestamptz := now() + make_interval(days => GREATEST(30, COALESCE(p_trial_days, 14)));
  v_first_name text := split_part(trim(p_admin_name), ' ', 1);
  v_last_name text := NULLIF(trim(substr(trim(p_admin_name), length(split_part(trim(p_admin_name), ' ', 1)) + 1)), '');
  v_status_lower text := lower(COALESCE(NULLIF(trim(p_status), ''), 'active'));
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.organizations
    WHERE lower(name) = lower(trim(p_org_name)) AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Organization name already exists';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users
    WHERE lower(email) = lower(trim(p_admin_email)) AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Admin email already exists';
  END IF;

  SELECT COALESCE(pt.monthly_price, 0), COALESCE(pt.max_startups, 20)
  INTO v_monthly_cost, v_max_startups
  FROM public.pricing_tiers pt
  WHERE lower(pt.tier_name) = v_tier_lower
  LIMIT 1;

  IF NOT FOUND THEN
    v_monthly_cost := CASE v_tier_lower WHEN 'enterprise' THEN 1299 WHEN 'pro' THEN 499 ELSE 0 END;
    v_max_startups := CASE v_tier_lower WHEN 'enterprise' THEN 100 WHEN 'pro' THEN 50 ELSE 10 END;
  END IF;

  INSERT INTO public.organizations (
    name, slug, org_type, logo_url, website, email, phone, address,
    founder_name, founder_email, billing_email,
    subscription_tier, subscription_status, subscription_started_at, subscription_ends_at,
    max_startups_allowed, is_active
  )
  VALUES (
    trim(p_org_name),
    p_org_slug,
    COALESCE(NULLIF(trim(p_org_type), ''), 'Incubator'),
    NULLIF(trim(p_logo_url), ''),
    NULLIF(trim(p_website), ''),
    lower(trim(p_admin_email)),
    NULLIF(trim(p_phone), ''),
    NULLIF(trim(p_address), ''),
    trim(p_admin_name),
    lower(trim(p_admin_email)),
    lower(COALESCE(NULLIF(trim(p_billing_email), ''), trim(p_admin_email))),
    v_tier_lower,
    v_status_lower,
    now(),
    v_period_end,
    v_max_startups,
    (v_status_lower = 'active')
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.users (
    id, organization_id, email, phone, first_name, last_name, full_name,
    role, is_active, email_verified, must_change_password
  )
  VALUES (
    p_admin_user_id,
    v_org_id,
    lower(trim(p_admin_email)),
    NULLIF(trim(p_phone), ''),
    COALESCE(NULLIF(v_first_name, ''), 'Admin'),
    v_last_name,
    trim(p_admin_name),
    'admin',
    true,
    true,
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    organization_id = EXCLUDED.organization_id,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    full_name = EXCLUDED.full_name,
    role = 'admin',
    is_active = true,
    must_change_password = true,
    updated_at = now();

  INSERT INTO public.user_roles (user_id, organization_id, role, is_active)
  VALUES (p_admin_user_id, v_org_id, 'admin', true);

  INSERT INTO public.organization_subscriptions (
    organization_id, tier, status, monthly_cost, billing_email,
    trial_start_date, trial_end_date, trial_ends_at,
    next_billing_date, current_period_end, max_startups
  )
  VALUES (
    v_org_id,
    v_tier_lower,
    v_status_lower,
    v_monthly_cost,
    lower(COALESCE(NULLIF(trim(p_billing_email), ''), trim(p_admin_email))),
    CASE WHEN v_trial_days > 0 THEN CURRENT_DATE ELSE NULL END,
    CASE WHEN v_trial_end IS NOT NULL THEN v_trial_end::date ELSE NULL END,
    v_trial_end,
    v_period_end::date,
    v_period_end,
    v_max_startups
  );

  INSERT INTO public.organization_activity_log (
    organization_id, action, description, triggered_by
  )
  VALUES (
    v_org_id,
    'organization_created',
    'Organization provisioned with admin ' || lower(trim(p_admin_email)),
    'Super Admin'
  );

  RETURN v_org_id;
END;
$$;
