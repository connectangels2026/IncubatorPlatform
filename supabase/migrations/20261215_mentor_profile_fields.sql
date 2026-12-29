-- Add extended mentor profile fields and mentor-photos storage bucket
ALTER TABLE public.mentors
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS experience jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS qualifications text,
  ADD COLUMN IF NOT EXISTS mentorship_types text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS pricing jsonb DEFAULT '{"is_paid":false,"rate":0,"currency":"USD"}'::jsonb,
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS portfolio_url text,
  ADD COLUMN IF NOT EXISTS is_verified boolean DEFAULT false;

INSERT INTO storage.buckets (id, name, public)
VALUES ('mentor-photos', 'mentor-photos', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'mentor_photos_public_read'
  ) THEN
    CREATE POLICY mentor_photos_public_read
      ON storage.objects FOR SELECT
      USING (bucket_id = 'mentor-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'mentor_photos_auth_upload'
  ) THEN
    CREATE POLICY mentor_photos_auth_upload
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (bucket_id = 'mentor-photos');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'mentor_photos_auth_update'
  ) THEN
    CREATE POLICY mentor_photos_auth_update
      ON storage.objects FOR UPDATE
      TO authenticated
      USING (bucket_id = 'mentor-photos');
  END IF;
END $$;
