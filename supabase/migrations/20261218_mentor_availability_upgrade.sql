-- Upgrade mentor availability: weekly ranges, custom overrides, session preferences, and atomic slot uniqueness
ALTER TABLE public.mentors
  ADD COLUMN IF NOT EXISTS availability_ranges jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS availability_overrides jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS session_duration integer DEFAULT 45,
  ADD COLUMN IF NOT EXISTS buffer_minutes integer DEFAULT 15,
  ADD COLUMN IF NOT EXISTS max_sessions_per_day integer DEFAULT 4;

-- Prevent two simultaneous bookings for the same mentor, date, and start time
CREATE UNIQUE INDEX IF NOT EXISTS uniq_mentorship_sessions_active_slot
  ON public.mentorship_sessions (mentor_id, scheduled_date, start_time)
  WHERE status NOT IN ('cancelled', 'declined');
