-- Allow startups to read investor_profiles for deals aligned with their startup
DROP POLICY IF EXISTS "startup_read_deal_investors" ON public.investor_profiles;
CREATE POLICY "startup_read_deal_investors"
  ON public.investor_profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.deals d
      JOIN public.startups s ON s.id = d.startup_id
      WHERE d.investor_id = investor_profiles.id
        AND d.status IN ('in_talks', 'term_sheet', 'closed')
        AND (
          s.founder_id = auth.uid()
          OR lower(s.founder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );
