-- Add mou_url, investor_doc_url, reject_reason to public.deals & allow 'accepted' status
ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS mou_url text,
  ADD COLUMN IF NOT EXISTS investor_doc_url text,
  ADD COLUMN IF NOT EXISTS reject_reason text;

ALTER TABLE public.deals
  DROP CONSTRAINT IF EXISTS deals_status_check;

ALTER TABLE public.deals
  ADD CONSTRAINT deals_status_check
  CHECK (status IN ('invited', 'viewing', 'accepted', 'in_talks', 'term_sheet', 'closed', 'rejected', 'expired', 'cancelled'));

CREATE OR REPLACE FUNCTION public.investor_deal_startup_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT d.startup_id FROM public.deals d
  WHERE d.investor_id IN (SELECT public.my_investor_ids())
    AND d.status IN ('invited', 'viewing', 'accepted', 'in_talks', 'term_sheet', 'closed');
$$;

CREATE OR REPLACE FUNCTION public.startup_aligned_investor_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT d.investor_id FROM public.deals d
  WHERE d.startup_id IN (SELECT public.my_startup_ids())
    AND d.status IN ('accepted', 'in_talks', 'term_sheet', 'closed');
$$;
