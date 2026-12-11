-- Step 1: Investor Deal Flow (deals table, RLS policies, and private deal-docs bucket)
-- Existing tables & owner columns verified in codebase:
--   public.investor_profiles (id, user_id)
--   public.organizations     (id, auth_user_id) + public.users (id, organization_id)
--   public.startups          (id, organization_id, founder_id, founder_email)

CREATE TABLE IF NOT EXISTS public.deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES public.investor_profiles(id) ON DELETE CASCADE,
  startup_id uuid NOT NULL REFERENCES public.startups(id) ON DELETE CASCADE,
  incubator_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'viewing', 'in_talks', 'term_sheet', 'closed', 'rejected', 'expired', 'cancelled')),
  message text,
  shared_sections text[] NOT NULL DEFAULT '{}'::text[],
  nda_required boolean NOT NULL DEFAULT false,
  nda_doc_url text,
  signed_doc_url text,
  reject_reason text,
  invested_amount numeric,
  viewed_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (investor_id, startup_id)
);

CREATE INDEX IF NOT EXISTS idx_deals_investor_id ON public.deals (investor_id);
CREATE INDEX IF NOT EXISTS idx_deals_startup_id ON public.deals (startup_id);
CREATE INDEX IF NOT EXISTS idx_deals_incubator_id ON public.deals (incubator_id);
CREATE INDEX IF NOT EXISTS idx_deals_status ON public.deals (status);

ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;

-- Incubator: full access to its own deals
DROP POLICY IF EXISTS "deals_incubator_all" ON public.deals;
CREATE POLICY "deals_incubator_all"
  ON public.deals
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = incubator_id
        AND (
          o.auth_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.organization_id = o.id
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = incubator_id
        AND (
          o.auth_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = auth.uid() AND u.organization_id = o.id
          )
        )
    )
  );

-- Investor: select and update only their own deals
DROP POLICY IF EXISTS "deals_investor_select" ON public.deals;
CREATE POLICY "deals_investor_select"
  ON public.deals
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.id = investor_id AND ip.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "deals_investor_update" ON public.deals;
CREATE POLICY "deals_investor_update"
  ON public.deals
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.id = investor_id AND ip.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.id = investor_id AND ip.user_id = auth.uid()
    )
  );

-- Startup: select and update only their own deals
DROP POLICY IF EXISTS "deals_startup_select" ON public.deals;
CREATE POLICY "deals_startup_select"
  ON public.deals
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.startups s
      WHERE s.id = startup_id
        AND (
          s.founder_id = auth.uid()
          OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS "deals_startup_update" ON public.deals;
CREATE POLICY "deals_startup_update"
  ON public.deals
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.startups s
      WHERE s.id = startup_id
        AND (
          s.founder_id = auth.uid()
          OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.startups s
      WHERE s.id = startup_id
        AND (
          s.founder_id = auth.uid()
          OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

-- Incubators can read all investors
DROP POLICY IF EXISTS "incubator_read_all_investors" ON public.investor_profiles;
CREATE POLICY "incubator_read_all_investors"
  ON public.investor_profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.auth_user_id = auth.uid()
         OR EXISTS (
           SELECT 1 FROM public.users u
           WHERE u.id = auth.uid() AND u.organization_id = o.id
         )
    )
  );

-- Investors can read only startups with a deal in invited/viewing/in_talks/term_sheet/closed
DROP POLICY IF EXISTS "investor_read_active_startups" ON public.startups;
DROP POLICY IF EXISTS "investor_read_deal_startups" ON public.startups;
CREATE POLICY "investor_read_deal_startups"
  ON public.startups
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.deals d
      JOIN public.investor_profiles ip ON ip.id = d.investor_id
      WHERE d.startup_id = startups.id
        AND ip.user_id = auth.uid()
        AND d.status IN ('invited', 'viewing', 'in_talks', 'term_sheet', 'closed')
    )
  );

-- Private storage bucket 'deal-docs' (path: {deal_id}/file)
INSERT INTO storage.buckets (id, name, public)
VALUES ('deal-docs', 'deal-docs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "deal_docs_access" ON storage.objects;
CREATE POLICY "deal_docs_access"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.deals d
      WHERE d.id::text = (storage.foldername(name))[1]
        AND (
          EXISTS (
            SELECT 1 FROM public.organizations o
            WHERE o.id = d.incubator_id
              AND (
                o.auth_user_id = auth.uid()
                OR EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.organization_id = o.id)
              )
          )
          OR EXISTS (
            SELECT 1 FROM public.investor_profiles ip
            WHERE ip.id = d.investor_id AND ip.user_id = auth.uid()
          )
          OR EXISTS (
            SELECT 1 FROM public.startups s
            WHERE s.id = d.startup_id
              AND (
                s.founder_id = auth.uid()
                OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
              )
          )
        )
    )
  )
  WITH CHECK (
    bucket_id = 'deal-docs'
    AND EXISTS (
      SELECT 1 FROM public.deals d
      WHERE d.id::text = (storage.foldername(name))[1]
        AND (
          EXISTS (
            SELECT 1 FROM public.organizations o
            WHERE o.id = d.incubator_id
              AND (
                o.auth_user_id = auth.uid()
                OR EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.organization_id = o.id)
              )
          )
          OR EXISTS (
            SELECT 1 FROM public.investor_profiles ip
            WHERE ip.id = d.investor_id AND ip.user_id = auth.uid()
          )
          OR EXISTS (
            SELECT 1 FROM public.startups s
            WHERE s.id = d.startup_id
              AND (
                s.founder_id = auth.uid()
                OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
              )
          )
        )
    )
  );
