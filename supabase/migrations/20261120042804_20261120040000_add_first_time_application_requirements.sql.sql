/*
# Add first-time certification application requirements support

## Purpose
This migration adds database support for the detailed first-time certification
application requirements (14 sections including education entries, professional
experience entries, CPE activity entries, and multiple document upload types)
that differ from the simpler renewal workflow.

## Changes

### 1. renewals table: add first_time_application_data JSONB column
- New column `first_time_application_data` (JSONB, nullable).
- Stores structured data for first-time applications: education entries,
  professional experience entries, and CPE activity entries.
- Nullable so existing renewal rows are unaffected.
- Granted INSERT/SELECT/UPDATE to authenticated so members can save drafts
  and submit.

### 2. documents table: extend document_type CHECK constraint
- The current document_type allows: profile_photo, old_id, regional_certificate,
  national_certificate, proof_of_payment, signature, other.
- New types added for first-time application:
  cover_letter, application_form, icpep_membership, diploma, transcript,
  nbi_clearance, psa_birth_certificate, marriage_certificate, passport_photo,
  application_letter, prc_license, deposit_slip.
- The constraint is replaced (drop old, add new) to include all types.

### 3. validate_first_time_application() function
- SECURITY DEFINER function that validates a first-time application's
  structured data and document counts before it can be submitted.
- Checks: certification_type is CCPE or PCPE, at least 5 education entries
  (each with school, year_graduated, bachelors_degree), at least 5 professional
  experience entries, at least 5 CPE activity entries, and minimum document
  counts for diploma (3), transcript (3), and presence of required documents.
- Returns a JSONB array of error strings (empty = valid).
- REVOKE EXECUTE from PUBLIC/anon, GRANT to authenticated.

### 4. RLS / Grants
- first_time_application_data column granted to authenticated for
  INSERT, SELECT, UPDATE.
- No new tables created — reuses existing renewals + documents infrastructure.
- Existing RLS policies on renewals and documents already scope by member_id
  and status, which applies equally to first-time applications.

## Important notes
- Existing renewal rows and documents are unaffected — the new column is
  nullable and defaults to NULL.
- The extended document_type CHECK is additive — all old types still work.
- Drafts save with status='draft' (already allowed by existing INSERT policy).
- On submit, the application calls validate_first_time_application() and
  only proceeds if the returned error array is empty.
*/

-- 1. Add first_time_application_data JSONB column to renewals
ALTER TABLE public.renewals
  ADD COLUMN IF NOT EXISTS first_time_application_data jsonb;

-- Grant access to the new column
GRANT INSERT (first_time_application_data), SELECT (first_time_application_data), UPDATE (first_time_application_data)
  ON public.renewals TO authenticated;

-- 2. Extend documents.document_type CHECK constraint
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
    'application_letter', 'prc_license', 'deposit_slip'
  ]));

-- 3. Validation function for first-time application submit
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
  v_education_count int := 0;
  v_experience_count int := 0;
  v_activity_count int := 0;
  v_entry jsonb;
  v_has_marriage boolean := false;
  v_has_prc boolean := false;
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

  -- Check conditional flags from application data
  IF v_data ? 'has_marriage_certificate' THEN
    v_has_marriage := (v_data->>'has_marriage_certificate')::boolean;
  END IF;
  IF v_data ? 'has_prc_license' THEN
    v_has_prc := (v_data->>'has_prc_license')::boolean;
  END IF;

  -- 1. Cover Letter
  IF COALESCE((v_doc_counts->>'cover_letter')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Cover Letter is required.');
  END IF;

  -- 2. Application Form
  IF COALESCE((v_doc_counts->>'application_form')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Application Form is required.');
  END IF;

  -- 3. Education entries (min 5, each with school, year_graduated, bachelors_degree)
  IF v_data ? 'education_entries' AND jsonb_typeof(v_data->'education_entries') = 'array' THEN
    v_education_count := 0;
    FOR v_entry IN SELECT * FROM jsonb_array_elements(v_data->'education_entries')
    LOOP
      IF v_entry ? 'school' AND v_entry ? 'year_graduated' AND v_entry ? 'bachelors_degree'
         AND COALESCE(v_entry->>'school', '') <> ''
         AND COALESCE(v_entry->>'year_graduated', '') <> ''
         AND COALESCE(v_entry->>'bachelors_degree', '') <> ''
      THEN
        v_education_count := v_education_count + 1;
      END IF;
    END LOOP;
  END IF;
  IF v_education_count < 5 THEN
    v_errors := v_errors || jsonb_build_array(
      'At least 5 complete education entries are required (each with School, Year Graduated, and Bachelor''s Degree). ' ||
      'Currently ' || v_education_count || ' of 5 complete.'
    );
  END IF;

  -- 4. ICpEP Membership Certificate or ID (at least 1)
  IF COALESCE((v_doc_counts->>'icpep_membership')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Photocopy of ICpEP Membership Certificate or ID is required.');
  END IF;

  -- 5. Professional Experience entries (min 5)
  IF v_data ? 'experience_entries' AND jsonb_typeof(v_data->'experience_entries') = 'array' THEN
    v_experience_count := 0;
    FOR v_entry IN SELECT * FROM jsonb_array_elements(v_data->'experience_entries')
    LOOP
      IF v_entry ? 'description' AND COALESCE(v_entry->>'description', '') <> ''
      THEN
        v_experience_count := v_experience_count + 1;
      END IF;
    END LOOP;
  END IF;
  IF v_experience_count < 5 THEN
    v_errors := v_errors || jsonb_build_array(
      'At least 5 complete professional experience entries are required. ' ||
      'Currently ' || v_experience_count || ' of 5 complete.'
    );
  END IF;

  -- 6. CPE Activity entries (min 5)
  IF v_data ? 'activity_entries' AND jsonb_typeof(v_data->'activity_entries') = 'array' THEN
    v_activity_count := 0;
    FOR v_entry IN SELECT * FROM jsonb_array_elements(v_data->'activity_entries')
    LOOP
      IF v_entry ? 'description' AND COALESCE(v_entry->>'description', '') <> ''
      THEN
        v_activity_count := v_activity_count + 1;
      END IF;
    END LOOP;
  END IF;
  IF v_activity_count < 5 THEN
    v_errors := v_errors || jsonb_build_array(
      'At least 5 complete CPE activity entries are required. ' ||
      'Currently ' || v_activity_count || ' of 5 complete.'
    );
  END IF;

  -- 7. Diploma (min 3)
  IF COALESCE((v_doc_counts->>'diploma')::int, 0) < 3 THEN
    v_errors := v_errors || jsonb_build_array(
      'At least 3 authenticated digital copies of Diploma are required. ' ||
      'Currently ' || COALESCE((v_doc_counts->>'diploma')::int, 0) || ' of 3 uploaded.'
    );
  END IF;

  -- 8. Transcript (min 3)
  IF COALESCE((v_doc_counts->>'transcript')::int, 0) < 3 THEN
    v_errors := v_errors || jsonb_build_array(
      'At least 3 digital copies of Official Transcript of Records are required. ' ||
      'Currently ' || COALESCE((v_doc_counts->>'transcript')::int, 0) || ' of 3 uploaded.'
    );
  END IF;

  -- 9. NBI Clearance
  IF COALESCE((v_doc_counts->>'nbi_clearance')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Digital Copy of NBI Clearance is required.');
  END IF;

  -- 10. PSA Birth Certificate (required) + Marriage Certificate (conditional)
  IF COALESCE((v_doc_counts->>'psa_birth_certificate')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Digital Copy of PSA Birth Certificate is required.');
  END IF;
  IF v_has_marriage AND COALESCE((v_doc_counts->>'marriage_certificate')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Marriage Certificate is required when applicable.');
  END IF;

  -- 11. Passport-size photographs
  IF COALESCE((v_doc_counts->>'passport_photo')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Recent passport-size photograph is required.');
  END IF;

  -- 12. Application Letter
  IF COALESCE((v_doc_counts->>'application_letter')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Application Letter is required.');
  END IF;

  -- 13. PRC License (conditional)
  IF v_has_prc AND COALESCE((v_doc_counts->>'prc_license')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('PRC-Issued Registered/Professional Engineer License is required when applicable.');
  END IF;

  -- 14. Deposit Slip
  IF COALESCE((v_doc_counts->>'deposit_slip')::int, 0) < 1 THEN
    v_errors := v_errors || jsonb_build_array('Digital Copy of Bank Deposit Slip is required.');
  END IF;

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
