/*
# Fix first-time application submission: RLS policy and constraint

## Purpose
Fixes two issues that block standard first-time certification application
submission:

1. RLS UPDATE policy on `renewals` only allows updates when the row's
   current status is 'draft'. When a member submits their application,
   the UPDATE that sets `status = 'submitted'` is rejected because the
   WITH CHECK requires `status = 'draft'` on the *new* row. The policy
   must allow the owner to transition their own draft to 'submitted'.

2. The `renewal_type` column is NOT NULL with a CHECK constraint limiting
   it to ('CCPE', 'PCPE'). First-time applicants create a draft before
   selecting a certification type, so `ensureDraft()` passes NULL for
   `renewal_type`, which violates the NOT NULL constraint. We relax the
   column to nullable so drafts can be created before the certification
   type is chosen, while keeping the CHECK constraint to ensure only
   valid values are stored when set.

## Changes

### 1. renewals.renewal_type: allow NULL
- ALTER COLUMN renewal_type DROP NOT NULL
- The CHECK constraint is updated to allow NULL: renewal_type IS NULL
  OR renewal_type IN ('CCPE', 'PCPE')
- The server-side validation functions already check that renewal_type
  is set before submission, so NULL is only allowed for draft rows.

### 2. renewals_update policy: allow draft->submitted transition
- The USING clause now allows members to update rows where status is
  'draft' OR 'submitted' (so they can still see/update their own
  submitted data for read purposes).
- The WITH CHECK allows the owner to set status to 'draft' or
  'submitted' on their own row, while keeping the officer/admin bypass.
- This lets the member UPDATE a draft to 'submitted' in a single
  operation.

### 3. renewals_insert policy: already allows 'submitted'
- No change needed — the INSERT policy already allows status IN
  ('draft', 'submitted').

## Important notes
- Existing rows and drafts are unaffected.
- The CCPE 2021 and renewal workflows use the same UPDATE path and
  benefit from the same fix.
- Officer and admin access is unchanged — they can still update any
  row via their role check.
- The `validate_first_time_application` and `validate_ccpe_2021_application`
  functions still enforce that renewal_type is set before submission.
*/

-- 1. Allow renewal_type to be NULL for drafts
ALTER TABLE public.renewals ALTER COLUMN renewal_type DROP NOT NULL;

-- Replace the CHECK constraint to allow NULL while still validating values
ALTER TABLE public.renewals DROP CONSTRAINT IF EXISTS renewals_renewal_type_check;
ALTER TABLE public.renewals
  ADD CONSTRAINT renewals_renewal_type_check
  CHECK (renewal_type IS NULL OR renewal_type = ANY (ARRAY['CCPE'::text, 'PCPE'::text]));

-- 2. Update the UPDATE policy to allow draft->submitted transition
DROP POLICY IF EXISTS "renewals_update" ON public.renewals;
CREATE POLICY "renewals_update"
ON public.renewals FOR UPDATE
TO authenticated
USING (
  (member_id = auth.uid() AND status = ANY (ARRAY['draft'::text, 'submitted'::text]))
  OR (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = ANY (ARRAY['officer'::text, 'admin'::text])))
)
WITH CHECK (
  (member_id = auth.uid() AND status = ANY (ARRAY['draft'::text, 'submitted'::text]))
  OR (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = ANY (ARRAY['officer'::text, 'admin'::text])))
);
