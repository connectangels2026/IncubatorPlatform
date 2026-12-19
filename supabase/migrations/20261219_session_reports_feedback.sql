-- Session reports (mentor post-session reports) and founder session feedback
CREATE TABLE IF NOT EXISTS public.session_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.mentorship_sessions(id) ON DELETE CASCADE,
  mentor_id uuid NOT NULL REFERENCES public.mentors(id) ON DELETE CASCADE,
  startup_id uuid NOT NULL REFERENCES public.startups(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  discussion_topics text DEFAULT '',
  key_challenges text DEFAULT '',
  advice_provided text DEFAULT '',
  progress_since_last text DEFAULT '',
  action_items jsonb DEFAULT '[]'::jsonb,
  next_meeting_recommendation text DEFAULT '',
  overall_rating integer CHECK (overall_rating BETWEEN 1 AND 5),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.session_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL UNIQUE REFERENCES public.mentorship_sessions(id) ON DELETE CASCADE,
  mentor_id uuid NOT NULL REFERENCES public.mentors(id) ON DELETE CASCADE,
  startup_id uuid NOT NULL REFERENCES public.startups(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL,
  founder_user_id uuid,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_session_reports_mentor ON public.session_reports(mentor_id);
CREATE INDEX IF NOT EXISTS idx_session_reports_startup ON public.session_reports(startup_id);
CREATE INDEX IF NOT EXISTS idx_session_feedback_mentor ON public.session_feedback(mentor_id);
CREATE INDEX IF NOT EXISTS idx_session_feedback_startup ON public.session_feedback(startup_id);

-- Additional columns for reworked mentor session flow (idempotent)
ALTER TABLE public.session_reports
  ADD COLUMN IF NOT EXISTS progress_status text CHECK (progress_status IN ('On track', 'Needs attention', 'Behind'));

ALTER TABLE public.mentorship_sessions
  ADD COLUMN IF NOT EXISTS discussion_topics text DEFAULT '',
  ADD COLUMN IF NOT EXISTS key_challenges text DEFAULT '',
  ADD COLUMN IF NOT EXISTS progress_since_last text DEFAULT '',
  ADD COLUMN IF NOT EXISTS carried_action_items jsonb DEFAULT '[]'::jsonb;

ALTER TABLE public.session_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_feedback ENABLE ROW LEVEL SECURITY;

-- Mentor can manage reports for their own sessions
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_reports' AND policyname = 'mentor_manage_own_session_reports') THEN
    CREATE POLICY mentor_manage_own_session_reports ON public.session_reports
      FOR ALL TO authenticated
      USING (
        mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid())
      )
      WITH CHECK (
        mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid())
      );
  END IF;

  -- Founder can read submitted reports for their own startup
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_reports' AND policyname = 'founder_read_own_session_reports') THEN
    CREATE POLICY founder_read_own_session_reports ON public.session_reports
      FOR SELECT TO authenticated
      USING (
        status = 'submitted' AND
        startup_id IN (SELECT id FROM public.startups WHERE founder_id = auth.uid())
      );
  END IF;

  -- Incubator can read reports in its own organization
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_reports' AND policyname = 'incubator_read_org_session_reports') THEN
    CREATE POLICY incubator_read_org_session_reports ON public.session_reports
      FOR SELECT TO authenticated
      USING (
        organization_id IN (SELECT organization_id FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'incubator_admin', 'incubator'))
      );
  END IF;

  -- Founder can insert/update/select feedback for their own startup sessions
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_feedback' AND policyname = 'founder_manage_own_session_feedback') THEN
    CREATE POLICY founder_manage_own_session_feedback ON public.session_feedback
      FOR ALL TO authenticated
      USING (
        startup_id IN (SELECT id FROM public.startups WHERE founder_id = auth.uid())
      )
      WITH CHECK (
        startup_id IN (SELECT id FROM public.startups WHERE founder_id = auth.uid())
      );
  END IF;

  -- Mentor can read feedback for their own sessions
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_feedback' AND policyname = 'mentor_read_own_session_feedback') THEN
    CREATE POLICY mentor_read_own_session_feedback ON public.session_feedback
      FOR SELECT TO authenticated
      USING (
        mentor_id IN (SELECT id FROM public.mentors WHERE user_id = auth.uid())
      );
  END IF;

  -- Incubator can read feedback in its own organization
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_feedback' AND policyname = 'incubator_read_org_session_feedback') THEN
    CREATE POLICY incubator_read_org_session_feedback ON public.session_feedback
      FOR SELECT TO authenticated
      USING (
        organization_id IN (SELECT organization_id FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'incubator_admin', 'incubator'))
      );
  END IF;
END $$;
