/*
# Add admin_delete_member server-side function

1. Purpose
Provides a single protected database function that prepares a member
profile for permanent deletion by clearing foreign-key references that
would otherwise block the cascade. The actual auth.users deletion is
performed by the delete-member edge function using the service role key;
this function handles only the DB-side cleanup that the service role
cannot do through the auth admin API.

2. New function: public.admin_delete_member(target_user_id uuid)
- SECURITY DEFINER, search_path = ''
- Verifies the caller is an admin (auth.uid() -> profiles.role = 'admin')
- Clears reviewed_by references on renewals where the target was the reviewer
  (the renewals themselves are preserved if they belong to other members;
  renewals owned by the target will be cascade-deleted when the profile row
  is removed, so clearing reviewed_by only matters for other members' renewals)
- Clears changed_by references on renewal_status_history where the target
  was the actor
- Returns void on success, raises an exception on authorization failure

3. Security
- REVOKE EXECUTE FROM PUBLIC, anon (only authenticated can call it)
- GRANT EXECUTE TO authenticated (the edge function calls it with the
  service role, which bypasses RLS but still needs the grant)
- The function is idempotent: running it twice on the same target is safe
  because the UPDATE statements are no-ops the second time

4. Important notes
- This function does NOT delete the auth.users row — that is done by the
  edge function via the auth admin API. Deleting auth.users cascades to
  profiles (CASCADE), which cascades to renewals (CASCADE), which cascades
  to documents and renewal_status_history (CASCADE). Notifications cascade
  from profiles too. Audit_logs.user_id is SET NULL, so audit records are
  preserved as required.
- The function must run BEFORE the auth.users deletion to avoid FK
  constraint violations on reviewed_by and changed_by (both NO ACTION).
*/

CREATE OR REPLACE FUNCTION public.admin_delete_member(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  caller_role text;
BEGIN
  SELECT p.role INTO caller_role
  FROM public.profiles p
  WHERE p.id = auth.uid();

  IF caller_role IS NULL OR caller_role <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Clear references that would block cascade deletion (NO ACTION constraints)
  UPDATE public.renewals SET reviewed_by = NULL, updated_at = now()
  WHERE reviewed_by = target_user_id;

  UPDATE public.renewal_status_history SET changed_by = NULL
  WHERE changed_by = target_user_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_delete_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_member(uuid) TO authenticated;
