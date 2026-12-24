-- Login & redirect performance indexes (idempotent, non-destructive)
CREATE INDEX IF NOT EXISTS idx_users_lower_email
  ON public.users (lower(email));

CREATE INDEX IF NOT EXISTS idx_startups_lower_founder_email
  ON public.startups (lower(founder_email))
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_startups_founder_id
  ON public.startups (founder_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_applications_lower_email_created
  ON public.applications (lower(applicant_email), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mentors_user_id_active
  ON public.mentors (user_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_investor_profiles_user_id
  ON public.investor_profiles (user_id);
