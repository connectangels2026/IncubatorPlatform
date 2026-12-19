-- Seed 2 demo startups (EduSpark & PayNest) allocated to the mentor with email matching 'mentor@%'
-- Idempotent: skips startups/allocations/sessions that already exist.
-- Replace 'mentor@%' with your exact mentor email if you have multiple mentor accounts.

DO $$
DECLARE
  v_mentor_id uuid;
  v_org_id uuid;
  v_alloc_by uuid;
  v_eduspark_id uuid;
  v_paynest_id uuid;
BEGIN
  SELECT id, organization_id, user_id
  INTO v_mentor_id, v_org_id, v_alloc_by
  FROM public.mentors
  WHERE email ILIKE 'mentor@%'
    AND deleted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1;

  SELECT COALESCE((SELECT auth_user_id FROM public.organizations WHERE id = v_org_id), v_alloc_by)
  INTO v_alloc_by;

  IF v_mentor_id IS NULL THEN
    RAISE EXCEPTION 'No mentor found with email matching mentor@%%. Update the WHERE clause with the exact mentor email.';
  END IF;

  -- 1. EduSpark
  SELECT id INTO v_eduspark_id
  FROM public.startups
  WHERE organization_id = v_org_id
    AND startup_name ILIKE 'EduSpark'
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_eduspark_id IS NULL THEN
    INSERT INTO public.startups (
      organization_id, startup_name, founder_name, founder_email,
      sector, stage, track, status, is_active, stage_progress,
      description, problem_statement, solution_description, target_market,
      business_model, revenue_model, team_size,
      team_members, milestones
    ) VALUES (
      v_org_id,
      'EduSpark',
      'Priya Sharma',
      'priya.sharma@eduspark.demo',
      'EdTech',
      'Idea',
      'pre-incubator',
      'active',
      true,
      35,
      '[DEMO] AI-powered micro-learning and adaptive exam prep companion for K-12 students.',
      'Students struggle with one-size-fits-all video lectures and lack personalized revision loops.',
      'Adaptive 5-minute interactive practice modules that adjust difficulty in real time.',
      'K-12 students and coaching institutes across Tier-1 & Tier-2 cities.',
      'B2C freemium subscription + B2B school licensing.',
      'Freemium SaaS ($9/mo)',
      2,
      '[
        {"name": "Priya Sharma", "role": "Co-Founder & CEO", "email": "priya.sharma@eduspark.demo"},
        {"name": "Arjun Nair", "role": "Co-Founder & CTO", "email": "arjun@eduspark.demo"}
      ]'::jsonb,
      '[
        {"title": "Complete 30 student discovery interviews", "completed": true},
        {"title": "Launch clickable MVP for Grade 8 Math", "completed": false}
      ]'::jsonb
    )
    RETURNING id INTO v_eduspark_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.startup_mentors
    WHERE startup_id = v_eduspark_id AND mentor_id = v_mentor_id
  ) THEN
    INSERT INTO public.startup_mentors (organization_id, startup_id, mentor_id, allocated_by, status, domain)
    VALUES (v_org_id, v_eduspark_id, v_mentor_id, v_alloc_by, 'active', 'EdTech & Product');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.mentorship_sessions
    WHERE startup_id = v_eduspark_id AND mentor_id = v_mentor_id AND session_title = '[DEMO] Discovery & MVP Scoping'
  ) THEN
    INSERT INTO public.mentorship_sessions (
      organization_id, startup_id, mentor_id, mentor_name, session_title,
      scheduled_date, start_time, end_time, duration_minutes, status, mentor_feedback
    ) VALUES (
      v_org_id, v_eduspark_id, v_mentor_id, 'Mentor', '[DEMO] Discovery & MVP Scoping',
      (CURRENT_DATE - INTERVAL '7 days')::date, '10:00', '11:00', 60, 'completed',
      '[DEMO] Strong problem clarity. Focus on validating retention with 20 pilot students before adding gamification.'
    );
  END IF;

  -- 2. PayNest
  SELECT id INTO v_paynest_id
  FROM public.startups
  WHERE organization_id = v_org_id
    AND startup_name ILIKE 'PayNest'
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_paynest_id IS NULL THEN
    INSERT INTO public.startups (
      organization_id, startup_name, founder_name, founder_email,
      sector, stage, track, status, is_active, stage_progress,
      description, problem_statement, solution_description, target_market,
      business_model, revenue_model, team_size,
      team_members, milestones
    ) VALUES (
      v_org_id,
      'PayNest',
      'Rahul Mehta',
      'rahul.mehta@paynest.demo',
      'FinTech',
      'MVP',
      'incubator',
      'on_hold',
      false,
      70,
      '[DEMO] Automated B2B invoice reconciliation and instant vendor payout platform for SMBs.',
      'Finance teams waste 15+ hours weekly matching GST invoices, bank feeds, and vendor approvals.',
      'One-click ERP sync with automated 3-way matching and scheduled UPI/NEFT payouts.',
      'Mid-market D2C brands and manufacturing SMBs (50-500 employees).',
      'Monthly SaaS platform fee + transaction basis points.',
      'B2B SaaS + Tx Fee',
      2,
      '[
        {"name": "Rahul Mehta", "role": "Founder & CEO", "email": "rahul.mehta@paynest.demo"},
        {"name": "Sneha Kulkarni", "role": "Head of Engineering", "email": "sneha@paynest.demo"}
      ]'::jsonb,
      '[
        {"title": "Integrate Tally & Zoho Books sandbox", "completed": true},
        {"title": "Complete RBI PA/PG compliance review", "completed": false}
      ]'::jsonb
    )
    RETURNING id INTO v_paynest_id;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.startup_mentors
    WHERE startup_id = v_paynest_id AND mentor_id = v_mentor_id
  ) THEN
    INSERT INTO public.startup_mentors (organization_id, startup_id, mentor_id, allocated_by, status, domain)
    VALUES (v_org_id, v_paynest_id, v_mentor_id, v_alloc_by, 'active', 'FinTech & GTM');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.mentorship_sessions
    WHERE startup_id = v_paynest_id AND mentor_id = v_mentor_id AND session_title = '[DEMO] GTM & Compliance Review'
  ) THEN
    INSERT INTO public.mentorship_sessions (
      organization_id, startup_id, mentor_id, mentor_name, session_title,
      scheduled_date, start_time, end_time, duration_minutes, status, mentor_feedback
    ) VALUES (
      v_org_id, v_paynest_id, v_mentor_id, 'Mentor', '[DEMO] GTM & Compliance Review',
      (CURRENT_DATE - INTERVAL '4 days')::date, '15:00', '16:00', 60, 'completed',
      '[DEMO] Solid MVP traction. Keep onboarding paused until banking partner KYC sign-off completes.'
    );
  END IF;
END $$;
