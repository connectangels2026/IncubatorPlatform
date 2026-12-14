-- Idempotent SQL for Investor Dashboard (Deals, Portfolio, Startups Viewed & RLS)
-- Run this in the Supabase SQL Editor before using /investor/[id]/dashboard

ALTER TABLE public.investor_profiles
  ADD COLUMN IF NOT EXISTS startups_viewed_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.investor_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES public.investor_profiles(id) ON DELETE CASCADE,
  startup_id uuid NOT NULL REFERENCES public.startups(id) ON DELETE CASCADE,
  stage text NOT NULL DEFAULT 'Interested' CHECK (stage IN ('Interested', 'In Talks', 'Term Sheet', 'Closed', 'Rejected')),
  amount numeric DEFAULT 0,
  notes text,
  invested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (investor_id, startup_id)
);

CREATE TABLE IF NOT EXISTS public.investor_portfolio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES public.investor_profiles(id) ON DELETE CASCADE,
  startup_id uuid NOT NULL REFERENCES public.startups(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  invested_date date NOT NULL DEFAULT current_date,
  status text NOT NULL DEFAULT 'Active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.investor_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investor_portfolio ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "investor_deals_own_all" ON public.investor_deals;
CREATE POLICY "investor_deals_own_all"
  ON public.investor_deals
  FOR ALL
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

DROP POLICY IF EXISTS "investor_portfolio_own_all" ON public.investor_portfolio;
CREATE POLICY "investor_portfolio_own_all"
  ON public.investor_portfolio
  FOR ALL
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

DROP POLICY IF EXISTS "investor_read_active_startups" ON public.startups;
CREATE POLICY "investor_read_active_startups"
  ON public.startups
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.investor_profiles ip
      WHERE ip.user_id = auth.uid()
    )
  );
