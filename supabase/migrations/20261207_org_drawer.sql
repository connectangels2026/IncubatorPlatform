-- Idempotent migration for Super Admin Organization Detail Drawer
-- Adds trial_ends_at, org_notes table with super_admin RLS, and updates super_admin_organizations_view

ALTER TABLE public.organization_subscriptions
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;

UPDATE public.organization_subscriptions
SET trial_ends_at = trial_end_date::timestamptz
WHERE trial_ends_at IS NULL AND trial_end_date IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.org_notes (
  id uuid PRIMARY KEY DEFAULT extensions.uuid_generate_v4(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  author_name text,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_notes_org_created
  ON public.org_notes (organization_id, created_at DESC);

ALTER TABLE public.org_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Super admins manage org_notes" ON public.org_notes;
CREATE POLICY "Super admins manage org_notes"
  ON public.org_notes
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.super_admins sa
      WHERE lower(sa.email) = lower(auth.jwt() ->> 'email')
        AND sa.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.super_admins sa
      WHERE lower(sa.email) = lower(auth.jwt() ->> 'email')
        AND sa.is_active = true
    )
  );

CREATE OR REPLACE VIEW public.super_admin_organizations_view AS
SELECT
  o.id,
  o.name,
  o.slug,
  o.logo_url AS logo,
  o.website,
  COALESCE(NULLIF(adm.full_name, ''), NULLIF(o.founder_name, ''), o.name) AS admin_name,
  COALESCE(NULLIF(adm.email, ''), NULLIF(o.founder_email, ''), o.email, '') AS admin_email,
  COALESCE(NULLIF(o.phone, ''), adm.phone, '') AS phone,
  COALESCE(
    NULLIF(CONCAT_WS(', ', NULLIF(o.address, ''), NULLIF(o.city, ''), NULLIF(o.state, ''), NULLIF(o.country, '')), ''),
    ''
  ) AS address,
  CASE
    WHEN lower(COALESCE(sub.tier, o.subscription_tier, 'free')) = 'enterprise' THEN 'Enterprise'
    WHEN lower(COALESCE(sub.tier, o.subscription_tier, 'free')) = 'pro' THEN 'Pro'
    ELSE 'Free'
  END AS tier,
  COALESCE(pt.display_name, INITCAP(COALESCE(sub.tier, o.subscription_tier, 'free')) || ' Tier') AS plan_display_name,
  COALESCE(sub.monthly_cost, pt.monthly_price, 0)::numeric AS cost,
  COALESCE(NULLIF(sub.billing_email, ''), NULLIF(o.billing_email, ''), NULLIF(o.email, ''), '') AS billing_email,
  COALESCE(sub.trial_ends_at, sub.trial_end_date::timestamptz) AS trial_ends_at,
  COALESCE(uc.users_count, 0)::integer AS users_count,
  COALESCE(sc.startups_count, 0)::integer AS startups_count,
  COALESCE(pt.max_startups, sub.max_startups, o.max_startups_allowed, 20)::integer AS max_startups,
  COALESCE(sub.features_enabled, pt.features, '{}'::jsonb) AS features_enabled,
  CASE
    WHEN lower(COALESCE(li.payment_status, sub.payment_status, 'pending')) = 'paid' THEN 'Paid'
    WHEN lower(COALESCE(li.payment_status, sub.payment_status, 'pending')) IN ('overdue', 'unpaid') THEN 'Overdue'
    WHEN lower(COALESCE(li.payment_status, sub.payment_status, 'pending')) IN ('failed', 'suspended') THEN 'Suspended'
    ELSE 'Pending'
  END AS payment_status,
  lpi.paid_date AS last_payment_date,
  COALESCE(sub.next_billing_date, o.subscription_ends_at::date) AS next_billing_date,
  CASE
    WHEN COALESCE(sub.is_blocked, false) = true OR lower(COALESCE(sub.status, o.subscription_status, '')) = 'blocked' THEN 'Blocked'
    WHEN o.is_active = false OR lower(COALESCE(sub.status, o.subscription_status, '')) = 'suspended' THEN 'Suspended'
    ELSE 'Active'
  END AS status,
  o.created_at,
  COALESCE(inv_arr.invoices, '[]'::jsonb) AS invoices,
  COALESCE(note_arr.notes, '[]'::jsonb) AS notes
FROM public.organizations o
LEFT JOIN LATERAL (
  SELECT s.*
  FROM public.organization_subscriptions s
  WHERE s.organization_id = o.id
  ORDER BY s.created_at DESC NULLS LAST
  LIMIT 1
) sub ON true
LEFT JOIN LATERAL (
  SELECT pt_inner.*
  FROM public.pricing_tiers pt_inner
  WHERE lower(pt_inner.tier_name) = lower(COALESCE(sub.tier, o.subscription_tier, 'free'))
  LIMIT 1
) pt ON true
LEFT JOIN LATERAL (
  SELECT
    COALESCE(NULLIF(u.full_name, ''), NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '')) AS full_name,
    u.email,
    u.phone
  FROM public.users u
  LEFT JOIN public.user_roles ur ON ur.user_id = u.id AND ur.organization_id = o.id AND ur.is_active = true
  WHERE u.organization_id = o.id AND u.deleted_at IS NULL
  ORDER BY
    CASE WHEN lower(COALESCE(ur.role, '')) IN ('admin', 'incubator_admin', 'incubator') THEN 0 ELSE 1 END,
    u.created_at ASC
  LIMIT 1
) adm ON true
LEFT JOIN LATERAL (
  SELECT COUNT(*)::integer AS users_count
  FROM public.users u2
  WHERE u2.organization_id = o.id AND u2.deleted_at IS NULL
) uc ON true
LEFT JOIN LATERAL (
  SELECT COUNT(*)::integer AS startups_count
  FROM public.startups st
  WHERE st.organization_id = o.id AND st.deleted_at IS NULL
) sc ON true
LEFT JOIN LATERAL (
  SELECT bi.payment_status, bi.invoice_date, bi.created_at
  FROM public.billing_invoices bi
  WHERE bi.organization_id = o.id
  ORDER BY bi.invoice_date DESC NULLS LAST, bi.created_at DESC NULLS LAST
  LIMIT 1
) li ON true
LEFT JOIN LATERAL (
  SELECT bi2.paid_date
  FROM public.billing_invoices bi2
  WHERE bi2.organization_id = o.id AND lower(COALESCE(bi2.payment_status, '')) = 'paid'
  ORDER BY bi2.paid_date DESC NULLS LAST, bi2.invoice_date DESC NULLS LAST
  LIMIT 1
) lpi ON true
LEFT JOIN LATERAL (
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', bi3.id,
      'invoice_number', bi3.invoice_number,
      'date', to_char(bi3.invoice_date, 'Mon DD, YYYY'),
      'amount', bi3.amount,
      'currency', COALESCE(bi3.currency, 'INR'),
      'status', INITCAP(COALESCE(bi3.payment_status, 'unpaid')),
      'invoice_url', bi3.invoice_url
    )
    ORDER BY bi3.invoice_date DESC NULLS LAST
  ) AS invoices
  FROM (
    SELECT id, invoice_number, invoice_date, amount, currency, payment_status, invoice_url
    FROM public.billing_invoices
    WHERE organization_id = o.id
    ORDER BY invoice_date DESC NULLS LAST, created_at DESC NULLS LAST
    LIMIT 5
  ) bi3
) inv_arr ON true
LEFT JOIN LATERAL (
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', n.id,
      'text', n.note,
      'author', COALESCE(NULLIF(u_auth.full_name, ''), NULLIF(n.author_name, ''), 'Super Admin'),
      'created_at', n.created_at
    )
    ORDER BY n.created_at DESC
  ) AS notes
  FROM (
    SELECT id, note, author_id, author_name, created_at
    FROM public.org_notes
    WHERE organization_id = o.id
    ORDER BY created_at DESC
    LIMIT 20
  ) n
  LEFT JOIN public.users u_auth ON u_auth.id = n.author_id
) note_arr ON true
WHERE o.deleted_at IS NULL;
