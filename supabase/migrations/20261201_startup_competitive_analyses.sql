-- Migration: Competitive Analysis storage (one-time per startup)
CREATE TABLE IF NOT EXISTS public.startup_competitive_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  startup_id uuid NOT NULL UNIQUE REFERENCES public.startups(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  analysis_data jsonb NOT NULL,
  model_used text,
  search_powered boolean DEFAULT true,
  analyzed_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_startup_competitive_analyses_startup_id
  ON public.startup_competitive_analyses (startup_id);

ALTER TABLE public.startups
  ADD COLUMN IF NOT EXISTS competitive_analysis jsonb;

ALTER TABLE public.startup_competitive_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "competitive_analyses_select" ON public.startup_competitive_analyses;
CREATE POLICY "competitive_analyses_select" ON public.startup_competitive_analyses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.startups
      WHERE startups.id = startup_competitive_analyses.startup_id
        AND (
          startups.founder_id = auth.uid()
          OR startups.founder_email ILIKE (SELECT email FROM auth.users WHERE id = auth.uid())
          OR EXISTS (
            SELECT 1 FROM public.users
            WHERE users.id = auth.uid()
              AND users.organization_id = startups.organization_id
          )
        )
    )
  );

DROP POLICY IF EXISTS "competitive_analyses_insert" ON public.startup_competitive_analyses;
CREATE POLICY "competitive_analyses_insert" ON public.startup_competitive_analyses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.startups
      WHERE startups.id = startup_competitive_analyses.startup_id
        AND (
          startups.founder_id = auth.uid()
          OR startups.founder_email ILIKE (SELECT email FROM auth.users WHERE id = auth.uid())
          OR EXISTS (
            SELECT 1 FROM public.users
            WHERE users.id = auth.uid()
              AND users.organization_id = startups.organization_id
          )
        )
    )
  );
