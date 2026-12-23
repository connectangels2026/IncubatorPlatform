-- Idempotent demo seed for Allocate Mentor modal
-- Prefix: [DEMO] in bio / notes so rows can be deleted cleanly:
-- DELETE FROM public.startup_mentors WHERE notes LIKE '[DEMO]%';
-- DELETE FROM public.mentors WHERE bio LIKE '[DEMO]%';

-- 1. Turn on "accepting startups" for existing active mentor accounts
UPDATE public.mentors
SET is_active = true, is_available = true
WHERE deleted_at IS NULL;

-- 2. Insert 3 [DEMO] mentors in the default/first organization if missing
DO $$
DECLARE
  v_org_id uuid;
  v_mentor_id uuid;
  v_startup_id uuid;
BEGIN
  SELECT id INTO v_org_id FROM public.organizations ORDER BY created_at ASC LIMIT 1;
  IF v_org_id IS NULL THEN
    v_org_id := '6f0ac9a7-4c1d-48df-81ba-f9d34f1eb279'::uuid;
  END IF;

  -- Dr. Anita Rao (General, B2B SaaS, capacity 5)
  IF NOT EXISTS (SELECT 1 FROM public.mentors WHERE email = 'anita.rao.demo@incubator.local') THEN
    INSERT INTO public.mentors (
      organization_id, email, mentor_type, primary_expertise, expertise_areas,
      bio, is_active, is_available, max_startups, status
    ) VALUES (
      v_org_id, 'anita.rao.demo@incubator.local', 'general', 'B2B SaaS',
      '["B2B SaaS", "GTM", "Pricing"]'::jsonb,
      '[DEMO] Dr. Anita Rao — General mentor, B2B SaaS advisor (rating 4.8).',
      true, true, 5, 'active'
    );
  END IF;

  -- Karan Shah (SME, FinTech, capacity 3)
  IF NOT EXISTS (SELECT 1 FROM public.mentors WHERE email = 'karan.shah.demo@incubator.local') THEN
    INSERT INTO public.mentors (
      organization_id, email, mentor_type, primary_expertise, expertise_areas,
      bio, is_active, is_available, max_startups, status
    ) VALUES (
      v_org_id, 'karan.shah.demo@incubator.local', 'sme', 'FinTech',
      '["FinTech", "Compliance", "Payments"]'::jsonb,
      '[DEMO] Karan Shah — SME FinTech mentor (rating 4.5).',
      true, true, 3, 'active'
    );
  END IF;

  -- Meera Iyer (SME, EdTech/AI, capacity 4)
  IF NOT EXISTS (SELECT 1 FROM public.mentors WHERE email = 'meera.iyer.demo@incubator.local') THEN
    INSERT INTO public.mentors (
      organization_id, email, mentor_type, primary_expertise, expertise_areas,
      bio, is_active, is_available, max_startups, status
    ) VALUES (
      v_org_id, 'meera.iyer.demo@incubator.local', 'sme', 'EdTech / AI',
      '["EdTech", "AI", "Product"]'::jsonb,
      '[DEMO] Meera Iyer — SME EdTech/AI mentor (rating 4.9).',
      true, true, 4, 'active'
    );
  END IF;

  -- 3. Seed 1 pending request to existing mentor for startup "healiai"
  SELECT id INTO v_startup_id
  FROM public.startups
  WHERE lower(startup_name) = 'healiai'
  LIMIT 1;

  SELECT id INTO v_mentor_id
  FROM public.mentors
  WHERE email NOT LIKE '%.demo@incubator.local' AND deleted_at IS NULL
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_startup_id IS NOT NULL AND v_mentor_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.startup_mentors
      WHERE startup_id = v_startup_id AND mentor_id = v_mentor_id AND status IN ('pending', 'active')
    ) THEN
      INSERT INTO public.startup_mentors (
        organization_id, startup_id, mentor_id, status, notes
      ) VALUES (
        v_org_id, v_startup_id, v_mentor_id, 'pending',
        '[DEMO] Pending mentorship allocation request for healiai.'
      );
    END IF;
  END IF;
END $$;
