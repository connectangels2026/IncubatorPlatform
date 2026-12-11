-- Fix RLS infinite recursion across deals, startups, investor_profiles, and organizations
-- Run this in the Supabase SQL Editor. No app code changes needed.

-- 1. SECURITY DEFINER helper functions (bypass RLS inside function body)
CREATE OR REPLACE FUNCTION public.my_incubator_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id
  FROM public.organizations o
  WHERE o.auth_user_id = auth.uid()
     OR lower(coalesce(o.founder_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  UNION
  SELECT u.organization_id
  FROM public.users u
  WHERE u.organization_id IS NOT NULL
    AND (
      u.id = auth.uid()
      OR lower(coalesce(u.email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;

CREATE OR REPLACE FUNCTION public.is_incubator_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.my_incubator_ids());
$$;

CREATE OR REPLACE FUNCTION public.my_investor_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ip.id
  FROM public.investor_profiles ip
  WHERE ip.user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.my_startup_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id
  FROM public.startups s
  WHERE s.founder_id = auth.uid()
     OR lower(coalesce(s.founder_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.investor_deal_startup_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.startup_id
  FROM public.deals d
  WHERE d.investor_id IN (SELECT public.my_investor_ids())
    AND d.status IN ('invited', 'viewing', 'in_talks', 'term_sheet', 'closed');
$$;

CREATE OR REPLACE FUNCTION public.startup_aligned_investor_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.investor_id
  FROM public.deals d
  WHERE d.startup_id IN (SELECT public.my_startup_ids())
    AND d.status IN ('in_talks', 'term_sheet', 'closed');
$$;

CREATE OR REPLACE FUNCTION public.can_access_deal_doc(p_deal_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.deals d
    WHERE d.id = p_deal_id
      AND (
        d.incubator_id IN (SELECT public.my_incubator_ids())
        OR d.investor_id IN (SELECT public.my_investor_ids())
        OR d.startup_id IN (SELECT public.my_startup_ids())
      )
  );
$$;

-- 2. Recreate deals policies without cross-table subqueries
DROP POLICY IF EXISTS "deals_incubator_all" ON public.deals;
CREATE POLICY "deals_incubator_all"
  ON public.deals FOR ALL TO authenticated
  USING (incubator_id IN (SELECT public.my_incubator_ids()))
  WITH CHECK (incubator_id IN (SELECT public.my_incubator_ids()));

DROP POLICY IF EXISTS "deals_investor_select" ON public.deals;
CREATE POLICY "deals_investor_select"
  ON public.deals FOR SELECT TO authenticated
  USING (investor_id IN (SELECT public.my_investor_ids()));

DROP POLICY IF EXISTS "deals_investor_update" ON public.deals;
CREATE POLICY "deals_investor_update"
  ON public.deals FOR UPDATE TO authenticated
  USING (investor_id IN (SELECT public.my_investor_ids()))
  WITH CHECK (investor_id IN (SELECT public.my_investor_ids()));

DROP POLICY IF EXISTS "deals_startup_select" ON public.deals;
CREATE POLICY "deals_startup_select"
  ON public.deals FOR SELECT TO authenticated
  USING (startup_id IN (SELECT public.my_startup_ids()));

DROP POLICY IF EXISTS "deals_startup_update" ON public.deals;
CREATE POLICY "deals_startup_update"
  ON public.deals FOR UPDATE TO authenticated
  USING (startup_id IN (SELECT public.my_startup_ids()))
  WITH CHECK (startup_id IN (SELECT public.my_startup_ids()));

-- 3. Recreate investor_profiles policies without cross-table subqueries
DROP POLICY IF EXISTS "incubator_read_all_investors" ON public.investor_profiles;
CREATE POLICY "incubator_read_all_investors"
  ON public.investor_profiles FOR SELECT TO authenticated
  USING (public.is_incubator_user());

DROP POLICY IF EXISTS "startup_read_deal_investors" ON public.investor_profiles;
CREATE POLICY "startup_read_deal_investors"
  ON public.investor_profiles FOR SELECT TO authenticated
  USING (id IN (SELECT public.startup_aligned_investor_ids()));

-- 4. Recreate startups policy without cross-table subqueries
DROP POLICY IF EXISTS "investor_read_deal_startups" ON public.startups;
CREATE POLICY "investor_read_deal_startups"
  ON public.startups FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND id IN (SELECT public.investor_deal_startup_ids()));

-- 5. Recreate deal-docs storage policy using helper
DROP POLICY IF EXISTS "deal_docs_access" ON storage.objects;
CREATE POLICY "deal_docs_access"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'deal-docs'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    AND public.can_access_deal_doc(((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'deal-docs'
    AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
    AND public.can_access_deal_doc(((storage.foldername(name))[1])::uuid)
  );
