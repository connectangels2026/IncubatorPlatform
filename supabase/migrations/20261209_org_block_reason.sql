-- Idempotent migration: add status, block_reason, and blocked_at to organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS block_reason text,
  ADD COLUMN IF NOT EXISTS blocked_at timestamptz;
