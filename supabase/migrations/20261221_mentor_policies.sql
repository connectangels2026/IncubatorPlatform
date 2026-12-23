-- Mentor Policies migration (idempotent)
-- Remove demo rows:
-- DELETE FROM public.mentor_policy_acceptances WHERE rejection_reason LIKE '[DEMO]%' OR signature_name LIKE '[DEMO]%';
-- DELETE FROM public.policies WHERE title LIKE '[DEMO]%';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'policies'
  ) THEN
    ALTER TABLE public.policies
      ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'startups';

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'policies_audience_check'
    ) THEN
      ALTER TABLE public.policies
        ADD CONSTRAINT policies_audience_check CHECK (audience IN ('startups', 'mentors', 'both'));
    END IF;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.mentor_policy_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid NOT NULL,
  version integer NOT NULL DEFAULT 1,
  mentor_id uuid NOT NULL REFERENCES public.mentors(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  signature_name text,
  rejection_reason text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (policy_id, version, mentor_id)
);

CREATE INDEX IF NOT EXISTS idx_mentor_policy_acc_mentor ON public.mentor_policy_acceptances(mentor_id);
CREATE INDEX IF NOT EXISTS idx_mentor_policy_acc_policy ON public.mentor_policy_acceptances(policy_id);
CREATE INDEX IF NOT EXISTS idx_mentor_policy_acc_org ON public.mentor_policy_acceptances(organization_id);

ALTER TABLE public.mentor_policy_acceptances ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'mentor_policy_acceptances' AND policyname = 'mentor_read_update_own_policy_acceptances'
  ) THEN
    CREATE POLICY mentor_read_own_policy_acceptances ON public.mentor_policy_acceptances
      FOR SELECT TO authenticated
      USING (mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid()));

    CREATE POLICY mentor_update_own_pending_policy_acceptances ON public.mentor_policy_acceptances
      FOR UPDATE TO authenticated
      USING (
        status = 'pending' AND
        mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid())
      )
      WITH CHECK (
        status IN ('accepted', 'rejected') AND
        mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'mentor_policy_acceptances' AND policyname = 'incubator_manage_org_policy_acceptances'
  ) THEN
    CREATE POLICY incubator_manage_org_policy_acceptances ON public.mentor_policy_acceptances
      FOR ALL TO authenticated
      USING (
        organization_id IN (
          SELECT organization_id FROM public.users
          WHERE id = auth.uid() AND role IN ('admin', 'incubator_admin', 'incubator')
        )
      )
      WITH CHECK (
        organization_id IN (
          SELECT organization_id FROM public.users
          WHERE id = auth.uid() AND role IN ('admin', 'incubator_admin', 'incubator')
        )
      );
  END IF;
END $$;

-- Idempotent [DEMO] seed for Mentor Agreement acceptances
DO $$
DECLARE
  v_org_id uuid;
  v_policy_id uuid;
  v_existing_mentor uuid;
  v_anita uuid;
  v_karan uuid;
  v_meera uuid;
BEGIN
  SELECT id INTO v_org_id FROM public.organizations ORDER BY created_at ASC LIMIT 1;
  IF v_org_id IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'policies'
  ) THEN
    SELECT id INTO v_policy_id FROM public.policies WHERE title = '[DEMO] Mentor Agreement' LIMIT 1;
    IF v_policy_id IS NULL THEN
      INSERT INTO public.policies (organization_id, title, category, body, audience, status, version)
      VALUES (
        v_org_id,
        '[DEMO] Mentor Agreement',
        'Governance',
        'MENTOR AGREEMENT — Governs mentor engagement, confidentiality, and advisory expectations.',
        'mentors',
        'published',
        1
      )
      RETURNING id INTO v_policy_id;
    END IF;

    SELECT id INTO v_existing_mentor FROM public.mentors WHERE email NOT LIKE '%.demo@incubator.local' AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1;
    SELECT id INTO v_anita FROM public.mentors WHERE email = 'anita.rao.demo@incubator.local' LIMIT 1;
    SELECT id INTO v_karan FROM public.mentors WHERE email = 'karan.shah.demo@incubator.local' LIMIT 1;
    SELECT id INTO v_meera FROM public.mentors WHERE email = 'meera.iyer.demo@incubator.local' LIMIT 1;

    IF v_existing_mentor IS NOT NULL THEN
      INSERT INTO public.mentor_policy_acceptances (policy_id, version, mentor_id, organization_id, status)
      VALUES (v_policy_id, 1, v_existing_mentor, v_org_id, 'pending')
      ON CONFLICT (policy_id, version, mentor_id) DO NOTHING;
    END IF;

    IF v_anita IS NOT NULL THEN
      INSERT INTO public.mentor_policy_acceptances (policy_id, version, mentor_id, organization_id, status, signature_name, responded_at)
      VALUES (v_policy_id, 1, v_anita, v_org_id, 'accepted', '[DEMO] Dr. Anita Rao', now())
      ON CONFLICT (policy_id, version, mentor_id) DO NOTHING;
    END IF;

    IF v_karan IS NOT NULL THEN
      INSERT INTO public.mentor_policy_acceptances (policy_id, version, mentor_id, organization_id, status, rejection_reason, responded_at)
      VALUES (v_policy_id, 1, v_karan, v_org_id, 'rejected', '[DEMO] Requesting clarification on IP clause', now())
      ON CONFLICT (policy_id, version, mentor_id) DO NOTHING;
    END IF;

    IF v_meera IS NOT NULL THEN
      INSERT INTO public.mentor_policy_acceptances (policy_id, version, mentor_id, organization_id, status)
      VALUES (v_policy_id, 1, v_meera, v_org_id, 'pending')
      ON CONFLICT (policy_id, version, mentor_id) DO NOTHING;
    END IF;
  END IF;
END $$;
