/*
# Stop members creating an already-approved renewal

1. Plain-English explanation
The UPDATE policy on `public.renewals` carefully pinned members to the 'draft'
state, but the INSERT policy only checked ownership. A member could therefore
skip the whole review workflow by CREATING a row that already said
`status = 'approved'`, with review fields filled in.

2. Security changes
- `renewals_insert` now additionally requires, for a member creating their own
  row, that the status is 'draft' or 'submitted' and that the reviewer fields
  (`reviewed_by`, `reviewed_at`) are empty.
- Officers and admins may still insert rows in any state.

3. Important notes
1. The renewal wizard inserts `status = 'submitted'` with no reviewer fields, so
   normal submissions are unaffected.
2. No existing row is altered.
*/

DROP POLICY IF EXISTS "renewals_insert" ON public.renewals;

CREATE POLICY "renewals_insert"
ON public.renewals FOR INSERT
TO authenticated
WITH CHECK (
  (
    member_id = auth.uid()
    AND status IN ('draft', 'submitted')
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('officer', 'admin')
  )
);