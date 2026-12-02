/*
# Add CCPE 2021-onwards registration pathway

## Purpose
Adds support for a dedicated registration pathway for first-time CCPE applicants
who graduated in 2021 or later. This pathway has a simplified 6-upload
requirements checklist compared to the standard first-time application.

## Changes

### 1. profiles table: add year_graduated column
- New nullable integer column `year_graduated` on profiles.
- Used only for the ccpe_2021 pathway to record the applicant's graduation year.
- Granted INSERT and UPDATE to authenticated so signup and profile updates can
  write it.

### 2. account_type: add 'ccpe_2021' value
- The account_type column is text with no CHECK constraint (existing migration
  did not add one), so no constraint change is needed — the new value 'ccpe_2021'
  is simply stored.
- handle_new_user() is updated to pass through account_type from metadata,
  which already works since it uses COALESCE on the metadata value.

### 3. handle_new_user(): store year_graduated from metadata
- Updated to read `year_graduated` from raw_user_meta_data and store it in
  the profiles row.

### 4. documents.document_type CHECK: add ccpe_2021 specific types
- Adds: 'icpep_pro_membership', 'original_diploma', 'original_transcript',
  'payment_receipt', 'id_picture_2x2' (signature already exists).

### 5. validate_ccpe_2021_application() function
- SECURITY DEFINER function that validates a ccpe_2021 application before
  final submission. Checks:
  - certification_type is 'CCPE'
  - year_graduated on the profile is between 2021 and current year
  - All 6 required document types have at least 1 file:
    icpep_pro_membership, original_diploma, original_transcript,
    payment_receipt, id_picture_2x2, signature
  - Payment fields (amount_paid, bank_name, branch_location, deposit_date,
    deposit_time, reference_number, batch_number) are all present
- Returns JSONB array of error strings (empty = valid).

## Important notes
- Existing accounts and workflows are unaffected.
- The 'ccpe_2021' account_type is treated as a first-time variant — the member
  dashboard shows "Apply for Certification" and the wizard loads the simplified
  checklist.
- Renewals created through this pathway use application_type = 'first_time'
  and renewal_type = 'CCPE'.
*/

-- 1. Add year_graduated to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS year_graduated int;

GRANT INSERT (year_graduated), UPDATE (year_graduated)
  ON public.profiles TO authenticated;

-- 2. Update handle_new_user() to store year_graduated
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
    mobile_number, icpep_region, year_graduated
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
    NEW.raw_user_meta_data->>'icpep_region',
    CASE
      WHEN NEW.raw_user_meta_data ? 'year_graduated'
        THEN (NEW.raw_user_meta_data->>'year_graduated')::int
      ELSE NULL
    END
  )
  ON CONFLICT (id) DO UPDATE SET
    account_type  = COALESCE(EXCLUDED.account_type, public.profiles.account_type),
    first_name    = COALESCE(EXCLUDED.first_name,    public.profiles.first_name),
    middle_name   = COALESCE(EXCLUDED.middle_name,   public.profiles.middle_name),
    last_name     = COALESCE(EXCLUDED.last_name,     public.profiles.last_name),
    mobile_number = COALESCE(EXCLUDED.mobile_number, public.profiles.mobile_number),
    icpep_region  = COALESCE(EXCLUDED.icpep_region,  public.profiles.icpep_region),
    year_graduated = COALESCE(EXCLUDED.year_graduated, public.profiles.year_graduated);
  RETURN NEW;
END;
$function$;

-- 3. Extend documents.document_type CHECK with ccpe_2021 types
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'documents_document_type_check'
      AND conrelid = 'public.documents'::regclass
  ) THEN
    ALTER TABLE public.documents DROP CONSTRAINT documents_document_type_check;
  END IF;
END $$;

ALTER TABLE public.documents
  ADD CONSTRAINT documents_document_type_check
  CHECK (document_type = ANY (ARRAY[
    'profile_photo', 'old_id', 'regional_certificate', 'national_certificate',
    'proof_of_payment', 'signature', 'other',
    'cover_letter', 'application_form', 'icpep_membership',
    'diploma', 'transcript', 'nbi_clearance',
    'psa_birth_certificate', 'marriage_certificate', 'passport_photo',
    'application_letter', 'prc_license', 'deposit_slip',
    'education', 'experience', 'activities',
    'icpep_pro_membership', 'original_diploma', 'original_transcript',
    'payment_receipt', 'id_picture_2x2'
  ]));

-- 4. Validation function for ccpe_2021 application
CREATE OR REPLACE FUNCTION public.validate_ccpe_2021_application(
  p_renewal_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_renewal record;
  v_profile record;
  v_doc_counts jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_count int;
  v_current_year int := EXTRACT(YEAR FROM now())::int;
BEGIN
  SELECT r.* INTO v_renewal
  FROM public.renewals r
  WHERE r.id = p_renewal_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_array('Application not found.');
  END IF;

  IF v_renewal.application_type <> 'first_time' THEN
    RETURN jsonb_build_array('This function only validates first-time applications.');
  END IF;

  -- Check certification type is CCPE
  IF v_renewal.renewal_type IS NULL OR v_renewal.renewal_type <> 'CCPE' THEN
    v_errors := v_errors || jsonb_build_array('Certification type must be CCPE for this pathway.');
  END IF;

  -- Get profile to check year_graduated
  SELECT p.* INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_renewal.member_id;

  IF v_profile.account_type <> 'ccpe_2021' THEN
    v_errors := v_errors || jsonb_build_array('This validation is for CCPE 2021-onwards applicants only.');
  END IF;

  IF v_profile.year_graduated IS NULL THEN
    v_errors := v_errors || jsonb_build_array('Year Graduated is required.');
  ELSIF v_profile.year_graduated < 2021 OR v_profile.year_graduated > v_current_year THEN
    v_errors := v_errors || jsonb_build_array('Year Graduated must be between 2021 and ' || v_current_year || '.');
  END IF;

  -- Count document types
  SELECT COALESCE(jsonb_object_agg(doc_type, cnt), '{}'::jsonb) INTO v_doc_counts
  FROM (
    SELECT document_type AS doc_type, count(*)::int AS cnt
    FROM public.documents
    WHERE renewal_id = p_renewal_id
    GROUP BY document_type
  ) t;

  -- 1. ICpEP Professional Membership
  v_count := COALESCE((v_doc_counts->>'icpep_pro_membership')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Proof of ICpEP Professional Membership is required.'); END IF;

  -- 2. Original Diploma
  v_count := COALESCE((v_doc_counts->>'original_diploma')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of Original Diploma is required.'); END IF;

  -- 3. Original Transcript
  v_count := COALESCE((v_doc_counts->>'original_transcript')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of Original Transcript of Records is required.'); END IF;

  -- 4. Payment Receipt
  v_count := COALESCE((v_doc_counts->>'payment_receipt')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Scanned Proof of Payment is required.'); END IF;

  -- 5. 2x2 ID Picture
  v_count := COALESCE((v_doc_counts->>'id_picture_2x2')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('2x2 ID Picture is required.'); END IF;

  -- 6. Signature
  v_count := COALESCE((v_doc_counts->>'signature')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Signature is required.'); END IF;

  -- Payment fields
  IF v_renewal.amount_paid IS NULL THEN
    v_errors := v_errors || jsonb_build_array('Amount paid is required.');
  END IF;
  IF COALESCE(v_renewal.bank_name, '') = '' THEN
    v_errors := v_errors || jsonb_build_array('Bank name is required.');
  END IF;
  IF COALESCE(v_renewal.branch_location, '') = '' THEN
    v_errors := v_errors || jsonb_build_array('Branch / Location is required.');
  END IF;
  IF v_renewal.deposit_date IS NULL THEN
    v_errors := v_errors || jsonb_build_array('Date of deposit is required.');
  END IF;
  IF COALESCE(v_renewal.deposit_time, '') = '' THEN
    v_errors := v_errors || jsonb_build_array('Time of deposit is required.');
  END IF;
  IF COALESCE(v_renewal.reference_number, '') = '' THEN
    v_errors := v_errors || jsonb_build_array('Reference number is required.');
  END IF;
  IF COALESCE(v_renewal.batch_number, '') = '' THEN
    v_errors := v_errors || jsonb_build_array('Batch number is required.');
  END IF;

  RETURN v_errors;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.validate_ccpe_2021_application(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_ccpe_2021_application(uuid) TO authenticated;
