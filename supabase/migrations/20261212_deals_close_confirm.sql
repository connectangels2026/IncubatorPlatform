-- Add amount, equity_percent, closed_at, agreement_url & closed_confirmed/dropped statuses
ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS amount numeric,
  ADD COLUMN IF NOT EXISTS equity_percent numeric,
  ADD COLUMN IF NOT EXISTS closed_at date,
  ADD COLUMN IF NOT EXISTS agreement_url text;

ALTER TABLE public.deals
  DROP CONSTRAINT IF EXISTS deals_status_check;

ALTER TABLE public.deals
  ADD CONSTRAINT deals_status_check
  CHECK (status IN (
    'invited', 'viewing', 'accepted', 'in_talks', 'term_sheet',
    'closed', 'closed_confirmed', 'dropped', 'rejected', 'expired', 'cancelled'
  ));

CREATE OR REPLACE FUNCTION public.investor_deal_startup_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT d.startup_id FROM public.deals d
  WHERE d.investor_id IN (SELECT public.my_investor_ids())
    AND d.status IN ('invited', 'viewing', 'accepted', 'in_talks', 'term_sheet', 'closed', 'closed_confirmed');
$$;

CREATE OR REPLACE FUNCTION public.startup_aligned_investor_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT d.investor_id FROM public.deals d
  WHERE d.startup_id IN (SELECT public.my_startup_ids())
    AND d.status IN ('accepted', 'in_talks', 'term_sheet', 'closed', 'closed_confirmed');
$$;
