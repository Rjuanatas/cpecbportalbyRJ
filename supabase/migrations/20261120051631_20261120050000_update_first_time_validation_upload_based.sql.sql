/*
# Update first-time application validation: upload-based requirements

## Purpose
Replaces the previous text-entry-based requirements (education entries with
school/year/degree fields, experience text entries, activity text entries)
with file-upload-based requirements. The numbers 5 and 3 are now upload caps
(maximum files allowed), not minimums. A required section is complete once it
has at least one valid uploaded file.

## Changes

### 1. documents.document_type CHECK: add new types
- Adds 'education', 'experience', 'activities' to the allowed document_type
  values so the three former text-entry sections can now store uploaded files.

### 2. validate_first_time_application() — rewrite validation logic
- Removes all education_entries/experience_entries/activity_entries JSONB
  array counting and completeness checks.
- Removes the min-3 requirement on diploma and transcript.
- Adds: education, experience, activities document types each require >= 1 file.
- Diploma and transcript now require >= 1 file (was >= 3).
- All other existing checks (cover_letter, application_form, icpep_membership,
  nbi_clearance, psa_birth_certificate, passport_photo, application_letter,
  deposit_slip, conditional marriage_certificate and prc_license, payment fields)
  remain unchanged — each still requires >= 1 file when applicable.

### 3. RLS / Grants
- No new tables or columns. Existing grants and policies apply.

## Important notes
- The first_time_application_data JSONB column is still used for
  has_marriage_certificate and has_prc_license boolean flags.
- Existing drafts that stored education_entries/experience_entries/activity_entries
  in the JSONB are unaffected — the validation function simply no longer reads
  those keys.
- Existing renewal rows and documents are unaffected.
*/

-- 1. Extend documents.document_type CHECK with new types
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
    'education', 'experience', 'activities'
  ]));

-- 2. Rewrite validation function
CREATE OR REPLACE FUNCTION public.validate_first_time_application(
  p_renewal_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_renewal record;
  v_doc_counts jsonb;
  v_data jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_has_marriage boolean := false;
  v_has_prc boolean := false;
  v_count int;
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

  -- Check certification type
  IF v_renewal.renewal_type IS NULL OR v_renewal.renewal_type NOT IN ('CCPE', 'PCPE') THEN
    v_errors := v_errors || jsonb_build_array('Certification type is required.');
  END IF;

  v_data := v_renewal.first_time_application_data;

  -- Count document types
  SELECT COALESCE(jsonb_object_agg(doc_type, cnt), '{}'::jsonb) INTO v_doc_counts
  FROM (
    SELECT document_type AS doc_type, count(*)::int AS cnt
    FROM public.documents
    WHERE renewal_id = p_renewal_id
    GROUP BY document_type
  ) t;

  -- Check conditional flags
  IF v_data ? 'has_marriage_certificate' THEN
    v_has_marriage := (v_data->>'has_marriage_certificate')::boolean;
  END IF;
  IF v_data ? 'has_prc_license' THEN
    v_has_prc := (v_data->>'has_prc_license')::boolean;
  END IF;

  -- Helper: count or 0
  v_count := COALESCE((v_doc_counts->>'cover_letter')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Cover Letter is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'application_form')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Application Form is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'education')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Education document is required. Upload at least one file showing school, year graduated, and bachelor''s degree.'); END IF;

  v_count := COALESCE((v_doc_counts->>'icpep_membership')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Photocopy of ICpEP Membership Certificate or ID is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'experience')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Professional Experience document is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'activities')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Significant Computer Engineering Work / CPE Activities document is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'diploma')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Authenticated Digital Copy of Diploma is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'transcript')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of Official Transcript of Records is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'nbi_clearance')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of NBI Clearance is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'psa_birth_certificate')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of PSA Birth Certificate is required.'); END IF;

  IF v_has_marriage THEN
    v_count := COALESCE((v_doc_counts->>'marriage_certificate')::int, 0);
    IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Marriage Certificate is required when applicable.'); END IF;
  END IF;

  v_count := COALESCE((v_doc_counts->>'passport_photo')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Recent passport-size photograph is required.'); END IF;

  v_count := COALESCE((v_doc_counts->>'application_letter')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Application Letter is required.'); END IF;

  IF v_has_prc THEN
    v_count := COALESCE((v_doc_counts->>'prc_license')::int, 0);
    IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('PRC-Issued Registered/Professional Engineer License is required when applicable.'); END IF;
  END IF;

  v_count := COALESCE((v_doc_counts->>'deposit_slip')::int, 0);
  IF v_count < 1 THEN v_errors := v_errors || jsonb_build_array('Digital Copy of Bank Deposit Slip is required.'); END IF;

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

REVOKE EXECUTE ON FUNCTION public.validate_first_time_application(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_first_time_application(uuid) TO authenticated;
