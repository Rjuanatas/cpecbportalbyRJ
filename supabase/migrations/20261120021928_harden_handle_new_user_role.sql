/*
# Prevent role self-assignment at signup

1. Security changes
- `public.handle_new_user()` previously copied `raw_user_meta_data->>'role'` into
  `public.profiles.role`. That field is supplied verbatim by the client calling
  signUp, so any visitor could register with role = 'admin'.
- The trigger now always assigns the literal 'member'. Staff roles must be granted
  by an administrator through `public.admin_set_user_role`.

2. Important notes
1. Existing rows are untouched; no data is removed.
2. All other metadata fields (names, mobile number, region) keep working exactly
   as before.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.profiles (
    id, email, role,
    first_name, middle_name, last_name,
    mobile_number, icpep_region
  )
  VALUES (
    NEW.id,
    NEW.email,
    'member',
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'middle_name',
    NEW.raw_user_meta_data->>'last_name',
    NEW.raw_user_meta_data->>'mobile_number',
    NEW.raw_user_meta_data->>'icpep_region'
  )
  ON CONFLICT (id) DO UPDATE SET
    first_name    = COALESCE(EXCLUDED.first_name,    public.profiles.first_name),
    middle_name   = COALESCE(EXCLUDED.middle_name,   public.profiles.middle_name),
    last_name     = COALESCE(EXCLUDED.last_name,     public.profiles.last_name),
    mobile_number = COALESCE(EXCLUDED.mobile_number, public.profiles.mobile_number),
    icpep_region  = COALESCE(EXCLUDED.icpep_region,  public.profiles.icpep_region);
  RETURN NEW;
END;
$function$;