-- Add term_sheet_url and agreement_url columns to public.deals
ALTER TABLE public.deals
  ADD COLUMN IF NOT EXISTS term_sheet_url text,
  ADD COLUMN IF NOT EXISTS agreement_url text;

-- Ensure deal-docs storage policy allows the deal's incubator, investor, and startup to read & upload
DROP POLICY IF EXISTS "deal_docs_access" ON storage.objects;
CREATE POLICY "deal_docs_access"
  ON storage.objects
  FOR ALL
  TO authenticated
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
