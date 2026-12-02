/*
# Freeze an application's documents once it leaves the member's hands

1. Plain-English explanation
The three write policies on `public.documents` checked only that the parent
renewal belonged to the caller. They never looked at the renewal's status, so a
member could add, replace or delete the attached evidence AFTER the application
had been reviewed or approved, leaving the approved record pointing at different
files than the ones staff actually saw.

2. Security changes
- `documents_insert`, `documents_update`, `documents_delete`: the member branch
  now additionally requires the parent renewal to still be in 'draft' or
  'submitted'.
- The admin branch is unchanged, so administrators can still correct records.

3. Important notes
1. The renewal wizard inserts documents for a freshly created 'submitted'
   renewal, so normal submission still works.
2. No document row is deleted or modified by this migration.
*/

DROP POLICY IF EXISTS "documents_insert" ON public.documents;
CREATE POLICY "documents_insert"
ON public.documents FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.renewals r
    WHERE r.id = documents.renewal_id
      AND r.member_id = auth.uid()
      AND r.status IN ('draft', 'submitted')
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "documents_update" ON public.documents;
CREATE POLICY "documents_update"
ON public.documents FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.renewals r
    WHERE r.id = documents.renewal_id
      AND r.member_id = auth.uid()
      AND r.status IN ('draft', 'submitted')
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.renewals r
    WHERE r.id = documents.renewal_id
      AND r.member_id = auth.uid()
      AND r.status IN ('draft', 'submitted')
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);

DROP POLICY IF EXISTS "documents_delete" ON public.documents;
CREATE POLICY "documents_delete"
ON public.documents FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.renewals r
    WHERE r.id = documents.renewal_id
      AND r.member_id = auth.uid()
      AND r.status IN ('draft', 'submitted')
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  )
);