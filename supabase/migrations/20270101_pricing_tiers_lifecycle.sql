-- Upgrade pricing_tiers to support actual/discounted pricing and draft/published/unpublished lifecycle
ALTER TABLE public.pricing_tiers
  ADD COLUMN IF NOT EXISTS actual_price NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published';

-- Constrain status values (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pricing_tiers_status_check'
  ) THEN
    ALTER TABLE public.pricing_tiers
      ADD CONSTRAINT pricing_tiers_status_check
      CHECK (status IN ('draft', 'published', 'unpublished'));
  END IF;
END $$;

-- Backfill existing rows cleanly without changing live monthly_price
UPDATE public.pricing_tiers
SET
  actual_price = COALESCE(actual_price, monthly_price),
  discount_percent = COALESCE(discount_percent, 0),
  status = CASE WHEN is_active THEN 'published' ELSE 'unpublished' END
WHERE actual_price IS NULL OR status IS NULL;
