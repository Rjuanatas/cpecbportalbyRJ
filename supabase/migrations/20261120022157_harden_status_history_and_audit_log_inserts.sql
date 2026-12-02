/*
# Stop members writing forged entries into the application timeline and audit log

1. Plain-English explanation
Two tables accepted rows that misrepresented who did what:

- `renewal_status_history` only checked that the renewal belonged to the caller,
  so a member could insert a row claiming their application was 'approved', and
  could name an administrator as the person who changed it. The tracking timeline
  shown to staff and members reads straight from this table.
- `audit_logs` explicitly allowed `user_id IS NULL`, so any signed-in user could
  write actor-less entries into the administrators' audit record, and could also
  label them with any action they liked.

2. Security changes
- `rsh_insert`: the member branch now only permits `status = 'submitted'` and
  requires `changed_by = auth.uid()`. Officers and admins are unchanged.
- `audit_logs_insert`: now requires `user_id = auth.uid()` for every caller.
- `audit_logs.user_id` gains `DEFAULT auth.uid()` so inserts that omit it still
  record the real actor instead of being anonymous.

3. Important notes
1. The renewal wizard inserts exactly `status = 'submitted'` with
   `changed_by = <own id>`, so submission still works.
2. Officers and admins continue to record any status transition.
3. No existing row is changed or removed.
*/

DROP POLICY IF EXISTS "rsh_insert" ON public.renewal_status_history;

CREATE POLICY "rsh_insert"
ON public.renewal_status_history FOR INSERT
TO authenticated
WITH CHECK (
  (
    changed_by = auth.uid()
    AND status = 'submitted'
    AND EXISTS (
      SELECT 1 FROM public.renewals r
      WHERE r.id = renewal_status_history.renewal_id
        AND r.member_id = auth.uid()
    )
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('officer', 'admin')
  )
);

ALTER TABLE public.audit_logs ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "audit_logs_insert" ON public.audit_logs;

CREATE POLICY "audit_logs_insert"
ON public.audit_logs FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());