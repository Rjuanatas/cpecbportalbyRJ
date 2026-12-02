/*
# Restrict which profile columns a signed-in user may write

1. Plain-English explanation
Row level security authorises a ROW, not a column. The existing
`profiles_update_own` policy lets a user update their own profile row, which with
a table-wide UPDATE grant meant they could also rewrite their own `role`
(becoming an administrator) and their own certification record (number, type,
issue date, expiry, status), making an expired certification look active.

This migration keeps the same policies but narrows the PRIVILEGES, so the
privileged columns are simply not in the writable set for the `authenticated`
role. Role changes and certification maintenance move into two
`SECURITY DEFINER` functions that check the caller's role server-side.

2. Security changes
- REVOKE table-wide INSERT and UPDATE on `public.profiles` from `authenticated`.
- GRANT UPDATE only on the self-service columns the profile screen edits.
- GRANT INSERT only on the columns the signup fallback needs (never `role`).
- NEW `public.admin_set_user_role(uuid, text)`: admin-only role assignment.
- NEW `public.admin_set_certification(...)`: officer/admin-only certification
  maintenance.
- Both functions are REVOKEd from PUBLIC and anon and granted to
  `authenticated` only; each re-checks the caller's role from `public.profiles`.

3. Important notes
1. SELECT is deliberately left untouched, so every existing `select('*')` in the
   app keeps working and no screen loses data.
2. No column is dropped and no row is modified.
3. Members keep full control of their personal and address details.
*/

REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;

GRANT UPDATE (
  first_name, middle_name, last_name,
  communication_email, mobile_number,
  place_of_birth, unit_number, village_subdivision,
  street, barangay, city_town, zip_code,
  icpep_region, profile_photo_url, updated_at
) ON public.profiles TO authenticated;

GRANT INSERT (
  id, first_name, middle_name, last_name,
  communication_email, mobile_number,
  place_of_birth, unit_number, village_subdivision,
  street, barangay, city_town, zip_code,
  icpep_region, profile_photo_url, updated_at
) ON public.profiles TO authenticated;

-- Admin-only role assignment -------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  target_user_id uuid,
  new_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()) <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF new_role NOT IN ('member', 'officer', 'admin') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  UPDATE public.profiles SET role = new_role, updated_at = now()
  WHERE id = target_user_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;

-- Officer/admin-only certification maintenance -------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_certification(
  target_user_id uuid,
  p_certification_number text,
  p_certification_type text,
  p_date_issued date,
  p_expiration_date date,
  p_cert_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
     NOT IN ('officer', 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE public.profiles SET
    certification_number = COALESCE(p_certification_number, certification_number),
    certification_type   = COALESCE(p_certification_type,   certification_type),
    date_issued          = COALESCE(p_date_issued,          date_issued),
    expiration_date      = COALESCE(p_expiration_date,      expiration_date),
    cert_status          = COALESCE(p_cert_status,          cert_status),
    updated_at           = now()
  WHERE id = target_user_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_set_certification(uuid, text, text, date, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_certification(uuid, text, text, date, date, text) TO authenticated;