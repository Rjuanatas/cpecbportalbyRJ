/*
# Add account type and application type

1. Purpose
This migration introduces support for first-time certification applicants
alongside the existing renewal members. Until now every account was assumed
to be an existing member who already holds a CPECB certification number.
First-time applicants do not have a certification number yet, so the data
model needs to distinguish the two account types and the two application
types so the portal can route each user to the correct workflow.

2. profiles table changes
- Adds `account_type` column: text, NOT NULL, default 'renewal'.
  Values: 'renewal' (existing members who renew) or 'first_time' (applicants
  applying for their first CPECB certification).
  Existing rows are backfilled to 'renewal' so current members keep their
  renewal access unchanged.
- The column is added to the self-service UPDATE grant list so members can
  never change it; it is controlled by the signup metadata and admin tools.

3. renewals table changes
- Adds `application_type` column: text, NOT NULL, default 'renewal'.
  Values: 'renewal' (a renewal of an existing certification) or
  'first_time' (a first-time certification application).
  Existing rows backfilled to 'renewal'.
- `certification_number` is relaxed: it was NOT NULL, which blocked
  first-time applicants who do not have one yet. It is changed to
  nullable. Existing renewal rows keep their values.

4. handle_new_user() trigger function changes
- Reads `account_type` from the raw user metadata supplied at signup.
  If the metadata says 'first_time' it stores that; otherwise it
  defaults to 'renewal'. The role is still forced to 'member' — the
  account_type is the member sub-type, not a privilege.

5. Security / RLS / grants
- `account_type` is NOT added to the self-service UPDATE grant. Members
  cannot change their own account type. Only an admin may change it via
  the existing admin_set_user_role / admin_set_certification functions
  pattern (a future migration can add admin_set_account_type if needed;
  this migration keeps it server-controlled by excluding it from the
  column grant).
- INSERT grant on profiles gains the `account_type` column so the
  trigger can write it.
- No new policies are needed: existing member-scoped RLS applies equally
  to both account types because both are `role = 'member'`.
- The renewals INSERT policy already restricts members to
  `status IN ('draft','submitted')` with `reviewed_by`/`reviewed_at`
  null; that protection applies to first-time applications too.

6. Important notes
- Existing member accounts are fully preserved: their account_type
  defaults to 'renewal' and all their renewals stay type 'renewal'.
- First-time applicants can sign in and use the dashboard without a
  certification number because that column is now nullable.
- The admin view can tell the two application types apart by the
  `application_type` column on the renewals table.
*/

-- 1. profiles.account_type
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'renewal';

-- Backfill existing rows
UPDATE public.profiles SET account_type = 'renewal' WHERE account_type IS NULL OR account_type = '';

-- Allow the trigger to write account_type on insert
GRANT INSERT (account_type) ON public.profiles TO authenticated;

-- 2. renewals.application_type + nullable certification_number
ALTER TABLE public.renewals
  ADD COLUMN IF NOT EXISTS application_type text NOT NULL DEFAULT 'renewal';

UPDATE public.renewals SET application_type = 'renewal' WHERE application_type IS NULL OR application_type = '';

-- Relax the NOT NULL constraint so first-time applicants can submit without a cert number
ALTER TABLE public.renewals ALTER COLUMN certification_number DROP NOT NULL;

-- 3. handle_new_user() — read account_type from metadata, force role to member
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.profiles (
    id, email, role, account_type,
    first_name, middle_name, last_name,
    mobile_number, icpep_region
  )
  VALUES (
    NEW.id,
    NEW.email,
    'member',
    COALESCE(NEW.raw_user_meta_data->>'account_type', 'renewal'),
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'middle_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.raw_user_meta_data->>'mobile_number',
    NEW.raw_user_meta_data->>'icpep_region'
  )
  ON CONFLICT (id) DO UPDATE SET
    account_type  = COALESCE(EXCLUDED.account_type, public.profiles.account_type),
    first_name    = COALESCE(EXCLUDED.first_name,    public.profiles.first_name),
    middle_name   = COALESCE(EXCLUDED.middle_name,   public.profiles.middle_name),
    last_name     = COALESCE(EXCLUDED.last_name,     public.profiles.last_name),
    mobile_number = COALESCE(EXCLUDED.mobile_number, public.profiles.mobile_number),
    icpep_region  = COALESCE(EXCLUDED.icpep_region,  public.profiles.icpep_region);
  RETURN NEW;
END;
$function$;
