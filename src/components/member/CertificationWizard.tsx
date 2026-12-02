import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ChevronLeft, User, FileText, PenLine, Info, Save, Loader2, FileEdit } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { ICPEP_REGIONS } from '../../types';
import FileUpload, { ExistingFile } from '../common/FileUpload';
import TopBar from '../common/TopBar';
import { Page } from '../common/Sidebar';

interface CertificationWizardProps {
  onNavigate: (page: Page) => void;
}

interface Step1Data {
  lastName: string;
  firstName: string;
  middleName: string;
  email: string;
  communicationEmail: string;
  mobileNumber: string;
  placeOfBirth: string;
  unitNumber: string;
  villageSub: string;
  street: string;
  barangay: string;
  cityTown: string;
  zipCode: string;
  icpepRegion: string;
  profilePhoto: File[];
}

interface Step2Data {
  certificationType: 'CCPE' | 'PCPE' | '';
  amountPaid: string;
  bankName: string;
  branchLocation: string;
  depositDate: string;
  depositTime: string;
  referenceNumber: string;
  batchNumber: string;
  hasMarriageCertificate: boolean;
  hasPrcLicense: boolean;
  coverLetter: File[];
  applicationForm: File[];
  education: File[];
  icpepMembership: File[];
  experience: File[];
  activities: File[];
  diploma: File[];
  transcript: File[];
  nbiClearance: File[];
  psaBirthCertificate: File[];
  marriageCertificate: File[];
  passportPhoto: File[];
  applicationLetter: File[];
  prcLicense: File[];
  depositSlip: File[];
}

interface Step3Data {
  signature: File[];
  dateSigned: string;
  declared: boolean;
}

interface ExistingDocs {
  [docType: string]: ExistingFile[];
}

type DocFieldKey =
  | 'coverLetter' | 'applicationForm' | 'education' | 'icpepMembership' | 'experience'
  | 'activities' | 'diploma' | 'transcript' | 'nbiClearance' | 'psaBirthCertificate'
  | 'marriageCertificate' | 'passportPhoto' | 'applicationLetter' | 'prcLicense' | 'depositSlip';

const steps = [
  { number: 1, label: 'Personal Information', icon: User },
  { number: 2, label: 'Certification Requirements', icon: FileText },
  { number: 3, label: 'Declaration', icon: PenLine },
];

const DOC_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png';
const PHOTO_ACCEPT = '.jpg,.jpeg,.png';

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-center gap-0 mb-8">
      {steps.map((step, idx) => {
        const done = current > step.number;
        const active = current === step.number;
        return (
          <React.Fragment key={step.number}>
            <div className="flex flex-col items-center gap-1">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all
                  ${done ? 'bg-green-500 text-white' : active ? 'bg-royal-500 text-white shadow-lg' : 'bg-gray-200 text-gray-500'}`}
              >
                {done ? <Check className="w-5 h-5" /> : step.number}
              </div>
              <span className={`text-xs font-medium hidden sm:block whitespace-nowrap ${active ? 'text-navy-900' : 'text-gray-400'}`}>
                {step.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div className={`flex-1 h-0.5 mx-2 mt-[-14px] sm:mt-[-8px] ${done ? 'bg-green-500' : 'bg-gray-200'}`} style={{ minWidth: 32, maxWidth: 80 }} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

const emptyStep1: Step1Data = {
  lastName: '', firstName: '', middleName: '', email: '', communicationEmail: '',
  mobileNumber: '', placeOfBirth: '', unitNumber: '', villageSub: '', street: '',
  barangay: '', cityTown: '', zipCode: '', icpepRegion: '', profilePhoto: [],
};

const emptyStep2: Step2Data = {
  certificationType: '', amountPaid: '', bankName: '', branchLocation: '',
  depositDate: '', depositTime: '', referenceNumber: '', batchNumber: '',
  hasMarriageCertificate: false, hasPrcLicense: false,
  coverLetter: [], applicationForm: [], education: [],
  icpepMembership: [], experience: [], activities: [],
  diploma: [], transcript: [], nbiClearance: [],
  psaBirthCertificate: [], marriageCertificate: [], passportPhoto: [],
  applicationLetter: [], prcLicense: [], depositSlip: [],
};

const emptyStep3: Step3Data = { signature: [], dateSigned: '', declared: false };

interface DocFieldConfig {
  key: DocFieldKey;
  docType: string;
  label: string;
  hint?: string;
  multiple?: boolean;
  maxFiles?: number;
  required: boolean;
  accept?: string;
  showCount?: boolean;
}

const DOC_FIELDS: DocFieldConfig[] = [
  { key: 'coverLetter', docType: 'cover_letter', label: 'Cover Letter', hint: 'PDF, Word, or image format', required: true, accept: DOC_ACCEPT },
  { key: 'applicationForm', docType: 'application_form', label: 'Completed Application Form', hint: 'PDF, Word, or image format', required: true, accept: DOC_ACCEPT },
  { key: 'education', docType: 'education', label: 'Education', hint: 'Upload documents showing school, year graduated, and bachelor\u2019s degree', multiple: true, maxFiles: 5, required: true, accept: DOC_ACCEPT, showCount: true },
  { key: 'icpepMembership', docType: 'icpep_membership', label: 'Photocopy of ICpEP Membership Certificate or ID', hint: 'Either document is accepted', required: true, accept: DOC_ACCEPT },
  { key: 'experience', docType: 'experience', label: 'Professional Experience', hint: 'Upload documents showing your professional experience', multiple: true, maxFiles: 5, required: true, accept: DOC_ACCEPT, showCount: true },
  { key: 'activities', docType: 'activities', label: 'Significant Computer Engineering Work \u2014 Summary of Activities Claimed as CPE', hint: 'Upload documents detailing your CPE activities', multiple: true, maxFiles: 5, required: true, accept: DOC_ACCEPT, showCount: true },
  { key: 'diploma', docType: 'diploma', label: 'Authenticated Digital Copy of Diploma', hint: 'Maximum 3 files', multiple: true, maxFiles: 3, required: true, accept: DOC_ACCEPT, showCount: true },
  { key: 'transcript', docType: 'transcript', label: 'Digital Copy of Official Transcript of Records', hint: 'Maximum 3 files', multiple: true, maxFiles: 3, required: true, accept: DOC_ACCEPT, showCount: true },
  { key: 'nbiClearance', docType: 'nbi_clearance', label: 'NBI Clearance', required: true, accept: DOC_ACCEPT },
  { key: 'psaBirthCertificate', docType: 'psa_birth_certificate', label: 'PSA Birth Certificate', required: true, accept: DOC_ACCEPT },
  { key: 'marriageCertificate', docType: 'marriage_certificate', label: 'Marriage Certificate', hint: 'Required only if married', required: false, accept: DOC_ACCEPT },
  { key: 'passportPhoto', docType: 'passport_photo', label: 'Passport-Size Photographs', hint: 'White background with name tag. Men must wear a coat and tie.', multiple: true, maxFiles: 5, required: true, accept: PHOTO_ACCEPT, showCount: true },
  { key: 'applicationLetter', docType: 'application_letter', label: 'Application Letter', hint: 'Separate from the Cover Letter', required: true, accept: DOC_ACCEPT },
  { key: 'prcLicense', docType: 'prc_license', label: 'PRC-Issued Registered/Professional Engineer License', hint: 'Required only if you hold a PRC license', required: false, accept: DOC_ACCEPT },
  { key: 'depositSlip', docType: 'deposit_slip', label: 'Bank Deposit Slip', required: true, accept: DOC_ACCEPT },
];

function FieldGroup({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="card p-6 mb-6">
      <div className="flex items-center justify-between mb-5 pb-3 border-b border-cpecb-border">
        <h3 className="text-navy-900 font-semibold text-base">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

function Step2UploadField({
  field,
  data,
  onFilesSelected,
  existingDocs,
  onRemoveExisting,
  uploading,
  error,
}: {
  field: DocFieldConfig;
  data: Step2Data;
  onFilesSelected: (key: DocFieldKey, files: File[]) => void;
  existingDocs: ExistingDocs;
  onRemoveExisting: (docType: string, url: string) => void;
  uploading: boolean;
  error: string | null;
}) {
  return (
    <FileUpload
      label={field.label}
      accept={field.accept ?? DOC_ACCEPT}
      multiple={field.multiple}
      maxFiles={field.maxFiles}
      files={data[field.key]}
      onChange={(f) => onFilesSelected(field.key, f)}
      hint={field.hint}
      required={field.required}
      showCount={field.showCount}
      existingFiles={existingDocs[field.docType] ?? []}
      onRemoveExisting={(url) => onRemoveExisting(field.docType, url)}
      uploading={uploading}
      error={error ?? undefined}
    />
  );
}

export default function CertificationWizard({ onNavigate }: CertificationWizardProps) {
  const { profile } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(1);
  const [step1, setStep1] = useState<Step1Data>({
    ...emptyStep1,
    firstName: profile?.first_name ?? '',
    lastName: profile?.last_name ?? '',
    middleName: profile?.middle_name ?? '',
    email: profile?.email ?? '',
    communicationEmail: profile?.communication_email ?? '',
    mobileNumber: profile?.mobile_number ?? '',
    placeOfBirth: profile?.place_of_birth ?? '',
    unitNumber: profile?.unit_number ?? '',
    villageSub: profile?.village_subdivision ?? '',
    street: profile?.street ?? '',
    barangay: profile?.barangay ?? '',
    cityTown: profile?.city_town ?? '',
    zipCode: profile?.zip_code ?? '',
    icpepRegion: profile?.icpep_region ?? '',
  });
  const [step2, setStep2] = useState<Step2Data>(emptyStep2);
  const [step3, setStep3] = useState<Step3Data>(emptyStep3);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [existingDocs, setExistingDocs] = useState<ExistingDocs>({});
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [uploadingFields, setUploadingFields] = useState<Set<DocFieldKey>>(new Set());
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<DocFieldKey, string | null>>>({});
  const [draftRestored, setDraftRestored] = useState(false);

  const update1 = (k: keyof Step1Data, v: unknown) => setStep1((p) => ({ ...p, [k]: v }));
  const update2 = useCallback((k: keyof Step2Data, v: unknown) => setStep2((p) => ({ ...p, [k]: v })), []);
  const update3 = (k: keyof Step3Data, v: unknown) => setStep3((p) => ({ ...p, [k]: v }));

  const buildApplicationData = () => ({
    has_marriage_certificate: step2.hasMarriageCertificate,
    has_prc_license: step2.hasPrcLicense,
  });

  const ensureDraft = useCallback(async (): Promise<string | null> => {
    if (draftId) return draftId;
    if (!profile?.id) return null;
    const payload = {
      member_id: profile.id,
      application_type: 'first_time' as const,
      renewal_type: null,
      certification_number: null,
      status: 'draft' as const,
    };
    const { data, error } = await supabase.from('renewals').insert(payload).select().single();
    if (error) throw error;
    setDraftId(data.id);
    return data.id;
  }, [draftId, profile?.id]);

  const uploadFile = async (file: File, path: string) => {
    const { data, error } = await supabase.storage
      .from('renewal-documents')
      .upload(path, file, { upsert: true });
    if (error) throw error;
    return data.path;
  };

  const refreshExistingDocs = useCallback(async (renewalId: string) => {
    const { data: docs } = await supabase
      .from('documents')
      .select('document_type, file_name, file_url, file_size')
      .eq('renewal_id', renewalId);
    if (docs) {
      const docMap: ExistingDocs = {};
      for (const doc of docs) {
        const t = doc.document_type as string;
        if (!docMap[t]) docMap[t] = [];
        docMap[t].push({ name: doc.file_name, url: doc.file_url, size: doc.file_size });
      }
      setExistingDocs(docMap);
    }
  }, []);

  const handleFilesSelected = useCallback(async (key: DocFieldKey, files: File[]) => {
    update2(key, files);
    if (files.length === 0) return;

    const field = DOC_FIELDS.find((f) => f.key === key);
    if (!field) return;
    const docType = field.docType;

    setUploadingFields((prev) => new Set(prev).add(key));
    setFieldErrors((prev) => ({ ...prev, [key]: null }));

    try {
      const renewalId = await ensureDraft();
      if (!renewalId) throw new Error('Could not create draft.');

      for (const file of files) {
        const path = `${profile!.id}/${renewalId}/${docType}/${file.name}`;
        const url = await uploadFile(file, path);
        const { error: docErr } = await supabase.from('documents').insert({
          renewal_id: renewalId,
          document_type: docType,
          file_name: file.name,
          file_url: url,
          file_size: file.size,
        });
        if (docErr) throw new Error(`Could not save document record for ${file.name}.`);
      }

      await refreshExistingDocs(renewalId);
      update2(key, []);
    } catch (err: unknown) {
      console.error(`Upload failed for ${docType}:`, err);
      setFieldErrors((prev) => ({ ...prev, [key]: 'Upload failed. Please try again.' }));
    } finally {
      setUploadingFields((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [update2, ensureDraft, profile?.id, refreshExistingDocs]);

  useEffect(() => {
    (async () => {
      if (!profile?.id) return;
      try {
        const { data: drafts } = await supabase
          .from('renewals')
          .select('*')
          .eq('member_id', profile.id)
          .eq('application_type', 'first_time')
          .eq('status', 'draft')
          .order('updated_at', { ascending: false })
          .limit(10);

        if (drafts && drafts.length > 0) {
          const standardDraft = drafts.find((d) => {
            const data = d.first_time_application_data as { pathway?: string } | null;
            return !data?.pathway || data.pathway !== 'ccpe_2021';
          });

          if (standardDraft) {
            const draft = standardDraft;
            setDraftId(draft.id);

            const d = (draft.first_time_application_data as { has_marriage_certificate?: boolean; has_prc_license?: boolean } | null);
            setStep2((prev) => ({
              ...prev,
              hasMarriageCertificate: d?.has_marriage_certificate ?? false,
              hasPrcLicense: d?.has_prc_license ?? false,
              certificationType: (draft.renewal_type as 'CCPE' | 'PCPE') ?? '',
              amountPaid: draft.amount_paid?.toString() ?? '',
              bankName: draft.bank_name ?? '',
              branchLocation: draft.branch_location ?? '',
              depositDate: draft.deposit_date ?? '',
              depositTime: draft.deposit_time ?? '',
              referenceNumber: draft.reference_number ?? '',
              batchNumber: draft.batch_number ?? '',
            }));
            setStep3((prev) => ({
              ...prev,
              dateSigned: draft.date_signed ?? '',
              declared: draft.declaration_agreed ?? false,
            }));

            await refreshExistingDocs(draft.id);
            setDraftRestored(true);
          }
        }
      } catch (err) {
        console.error('Failed to load draft:', err);
      } finally {
        setLoadingDraft(false);
      }
    })();
  }, [profile?.id, refreshExistingDocs]);

  const handleRemoveExistingDoc = useCallback((docType: string, url: string) => {
    setExistingDocs((prev) => ({ ...prev, [docType]: (prev[docType] ?? []).filter((f) => f.url !== url) }));
    if (draftId) {
      (async () => {
        try {
          await supabase.storage.from('renewal-documents').remove([url]);
        } catch { /* ignore */ }
        await supabase.from('documents').delete().eq('file_url', url).eq('renewal_id', draftId);
      })();
    }
  }, [draftId]);

  const validateStep1 = () => {
    const errs: string[] = [];
    if (!step1.firstName.trim()) errs.push('First name is required.');
    if (!step1.lastName.trim()) errs.push('Last name is required.');
    if (!step1.communicationEmail.trim()) errs.push('Communication email is required.');
    if (!step1.mobileNumber.trim()) errs.push('Mobile number is required.');
    if (!step1.placeOfBirth.trim()) errs.push('Place of birth is required.');
    if (!step1.unitNumber.trim()) errs.push('Unit number is required.');
    if (!step1.villageSub.trim()) errs.push('Village / Subdivision is required.');
    if (!step1.street.trim()) errs.push('Street is required.');
    if (!step1.barangay.trim()) errs.push('Barangay is required.');
    if (!step1.cityTown.trim()) errs.push('City / Town is required.');
    if (!step1.zipCode.trim()) errs.push('Zip code is required.');
    if (!step1.icpepRegion) errs.push('ICPEP Region is required.');
    if (step1.profilePhoto.length === 0 && !existingDocs['profile_photo']?.length) errs.push('2x2 picture is required.');
    return errs;
  };

  const validateStep2 = (): string[] => {
    const errs: string[] = [];
    if (!step2.certificationType) errs.push('Certification type is required.');

    if (!step2.amountPaid) errs.push('Amount paid is required.');
    if (!step2.bankName.trim()) errs.push('Bank name is required.');
    if (!step2.branchLocation.trim()) errs.push('Branch / Location is required.');
    if (!step2.depositDate) errs.push('Date of deposit is required.');
    if (!step2.depositTime) errs.push('Time of deposit is required.');
    if (!step2.referenceNumber.trim()) errs.push('Reference number is required.');
    if (!step2.batchNumber.trim()) errs.push('Batch number is required.');

    for (const field of DOC_FIELDS) {
      const newFiles = (step2[field.key] as File[]) ?? [];
      const exFiles = existingDocs[field.docType] ?? [];
      const count = newFiles.length + exFiles.length;
      const isRequired = field.required ||
        (field.docType === 'marriage_certificate' && step2.hasMarriageCertificate) ||
        (field.docType === 'prc_license' && step2.hasPrcLicense);
      if (isRequired && count < 1) {
        errs.push(`${field.label} is required.`);
      }
      if (field.multiple && count > (field.maxFiles ?? 5)) {
        errs.push(`${field.label}: Maximum ${field.maxFiles} files allowed. You have ${count}.`);
      }
    }

    return errs;
  };

  const validateStep3 = () => {
    const errs: string[] = [];
    if (step3.signature.length === 0 && !existingDocs['signature']?.length) errs.push('Signature upload is required.');
    if (!step3.dateSigned) errs.push('Date signed is required.');
    if (!step3.declared) errs.push('You must certify that the information provided is true and correct.');
    return errs;
  };

  const handleNext = () => {
    const errs = step === 1 ? validateStep1() : step === 2 ? validateStep2() : validateStep3();
    setErrors(errs);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (errs.length === 0) {
      setStep((s) => s + 1);
    }
  };

  const handleSaveDraft = async () => {
    if (!profile?.id) return;
    setSavingDraft(true);
    setErrors([]);
    try {
      const renewalId = await ensureDraft();
      if (!renewalId) throw new Error('Could not create draft.');

      const { error } = await supabase
        .from('renewals')
        .update({
          renewal_type: step2.certificationType || null,
          amount_paid: step2.amountPaid ? parseFloat(step2.amountPaid) : null,
          bank_name: step2.bankName || null,
          branch_location: step2.branchLocation || null,
          deposit_date: step2.depositDate || null,
          deposit_time: step2.depositTime || null,
          reference_number: step2.referenceNumber || null,
          batch_number: step2.batchNumber || null,
          first_time_application_data: buildApplicationData(),
          date_signed: step3.dateSigned || null,
          declaration_agreed: step3.declared,
        })
        .eq('id', renewalId);
      if (error) throw error;

      setDraftSavedAt(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Draft save failed:', err);
      setErrors(['Could not save draft. Please try again.']);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async () => {
    if (submitting || submitted) return;

    const errs = validateStep3();
    setErrors(errs);
    if (errs.length > 0) return;

    const step1Errs = validateStep1();
    if (step1Errs.length > 0) {
      setErrors(step1Errs);
      setStep(1);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const step2Errs = validateStep2();
    if (step2Errs.length > 0) {
      setErrors(step2Errs);
      setStep(2);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (uploadingFields.size > 0) {
      setErrors(['Some files are still uploading. Please wait a moment and try again.']);
      return;
    }

    setSubmitting(true);
    setErrors([]);

    const refId = `SUB-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const renewalId = await ensureDraft();
      if (!renewalId) throw new Error('Could not create application record.');

      // Check if this draft is already submitted (idempotent retry)
      const { data: currentRenewal } = await supabase
        .from('renewals')
        .select('status')
        .eq('id', renewalId)
        .maybeSingle();

      if (currentRenewal?.status === 'submitted') {
        // Already submitted — show success, don't create a duplicate
        setSubmitted(true);
        return;
      }

      // Step 1: Save all form data while status is still 'draft'
      const { error: saveErr } = await supabase
        .from('renewals')
        .update({
          renewal_type: step2.certificationType || null,
          amount_paid: step2.amountPaid ? parseFloat(step2.amountPaid) : null,
          bank_name: step2.bankName || null,
          branch_location: step2.branchLocation || null,
          deposit_date: step2.depositDate || null,
          deposit_time: step2.depositTime || null,
          reference_number: step2.referenceNumber || null,
          batch_number: step2.batchNumber || null,
          first_time_application_data: buildApplicationData(),
          date_signed: step3.dateSigned || null,
          declaration_agreed: step3.declared,
        })
        .eq('id', renewalId);
      if (saveErr) throw new Error(`Failed to save application data: ${saveErr.message}`);

      // Step 2: Upload profile photo and signature if newly selected
      if (step1.profilePhoto.length > 0) {
        const folder = `${profile!.id}/${renewalId}`;
        for (const file of step1.profilePhoto) {
          const url = await uploadFile(file, `${folder}/profile_photo/${file.name}`);
          await supabase.from('documents').insert({
            renewal_id: renewalId, document_type: 'profile_photo',
            file_name: file.name, file_url: url, file_size: file.size,
          });
        }
        await refreshExistingDocs(renewalId);
      }

      if (step3.signature.length > 0) {
        const folder = `${profile!.id}/${renewalId}`;
        for (const file of step3.signature) {
          const url = await uploadFile(file, `${folder}/signature/${file.name}`);
          await supabase.from('documents').insert({
            renewal_id: renewalId, document_type: 'signature',
            file_name: file.name, file_url: url, file_size: file.size,
          });
        }
        await refreshExistingDocs(renewalId);
      }

      // Step 3: Validate server-side BEFORE flipping status
      const { data: validationErrors, error: valErr } = await supabase
        .rpc('validate_first_time_application', { p_renewal_id: renewalId });

      if (valErr) throw new Error(`Server validation error: ${valErr.message}`);

      const valErrorArr = validationErrors as string[];
      if (valErrorArr && valErrorArr.length > 0) {
        // Validation failed — stay as draft, show field-specific errors
        setErrors(valErrorArr);
        setStep(2);
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // Step 4: Validation passed — flip status to submitted
      const { error: updateErr } = await supabase
        .from('renewals')
        .update({
          status: 'submitted',
          submitted_at: new Date().toISOString(),
        })
        .eq('id', renewalId);
      if (updateErr) throw new Error(`Failed to submit application: ${updateErr.message}`);

      // Step 5: Record status history and send notification (non-fatal if these fail)
      const { error: histErr } = await supabase.from('renewal_status_history').insert({
        renewal_id: renewalId,
        status: 'submitted',
        changed_by: profile!.id,
        remarks: 'First-time certification application submitted by member',
      });
      if (histErr) console.error(`[${refId}] Status history insert failed:`, histErr.message);

      const { error: notifErr } = await supabase.from('notifications').insert({
        user_id: profile!.id,
        title: 'Certification Application Submitted',
        message: 'Your first-time certification application has been successfully submitted and is awaiting verification by CPECB.',
        type: 'success',
      });
      if (notifErr) console.error(`[${refId}] Notification insert failed:`, notifErr.message);

      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[${refId}] Certification submission failed:`, msg);
      setErrors([`We could not submit your application. Please try again. If the problem persists, reference this ID when contacting support: ${refId}`]);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDraft) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <TopBar title="Certification Application" subtitle="First-Time CPECB Certification" />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-royal-500 animate-spin" />
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <TopBar title="Certification Application" subtitle="First-Time CPECB Certification" />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="card p-10 max-w-lg w-full text-center animate-fadeInUp">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
              <Check className="w-10 h-10 text-green-600" />
            </div>
            <h2 className="text-navy-900 text-2xl font-bold mb-3">
              Certification Application Successfully Submitted
            </h2>
            <p className="text-gray-600 text-sm leading-relaxed mb-2">
              Your first-time certification application has been successfully submitted and is awaiting verification by the Computer Engineering Certification Board (CPECB).
            </p>
            <p className="text-gray-600 text-sm leading-relaxed mb-2">
              An acknowledgment notification has been sent to your account.
            </p>
            <p className="text-gray-600 text-sm leading-relaxed mb-6">
              Please monitor your registered communication email address for future communications.
            </p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => onNavigate('history')} className="btn-primary">
                Track Application
              </button>
              <button onClick={() => onNavigate('dashboard')} className="btn-secondary">
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <TopBar title="Certification Application" subtitle="First-Time CPECB Certification" />

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          <StepIndicator current={step} />

          {draftRestored && draftId && (
            <div className="mb-4 bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center gap-2">
              <FileEdit className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-sm text-blue-700">
                Continuing your saved application. Your previously uploaded documents and entered details have been restored.
              </span>
            </div>
          )}

          {draftSavedAt && (
            <div className="mb-4 bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-2">
              <Check className="w-4 h-4 text-green-600" />
              <span className="text-sm text-green-700">Draft saved at {draftSavedAt}</span>
            </div>
          )}

          {errors.length > 0 && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4">
              <p className="text-red-700 font-semibold text-sm mb-2">Please correct the following:</p>
              <ul className="list-disc list-inside space-y-1">
                {errors.map((e, i) => (
                  <li key={i} className="text-red-600 text-sm">{e}</li>
                ))}
              </ul>
            </div>
          )}

          {step === 1 && <Step1 data={step1} update={update1} />}
          {step === 2 && (
            <Step2
              data={step2}
              update={update2}
              existingDocs={existingDocs}
              onRemoveExisting={handleRemoveExistingDoc}
              onFilesSelected={handleFilesSelected}
              uploadingFields={uploadingFields}
              fieldErrors={fieldErrors}
            />
          )}
          {step === 3 && <Step3 data={step3} update={update3} />}

          <div className="flex justify-between mt-8">
            <button
              type="button"
              onClick={() => {
                setErrors([]);
                setStep((s) => s - 1);
                scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              disabled={step === 1}
              className="btn-secondary flex items-center gap-2 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            <div className="flex gap-3">
              {step > 1 && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={savingDraft || submitting}
                  className="btn-secondary flex items-center gap-2"
                >
                  {savingDraft ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                  ) : (
                    <><Save className="w-4 h-4" /> Save Draft</>
                  )}
                </button>
              )}

              {step < 3 ? (
                <button type="button" onClick={handleNext} className="btn-primary flex items-center gap-2">
                  Next Step
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting || submitted}
                  className="btn-primary flex items-center gap-2"
                >
                  {submitting ? (
                    <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Submitting...</>
                  ) : (
                    <><Check className="w-4 h-4" />Submit Certification Application</>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Step1({ data, update }: { data: Step1Data; update: (k: keyof Step1Data, v: unknown) => void }) {
  return (
    <div className="animate-fadeInUp">
      <FieldGroup title="Personal Details">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Last Name <span className="text-red-500">*</span></label>
            <input value={data.lastName} onChange={(e) => update('lastName', e.target.value)} className="input-field" placeholder="Dela Cruz" />
          </div>
          <div>
            <label className="label">First Name <span className="text-red-500">*</span></label>
            <input value={data.firstName} onChange={(e) => update('firstName', e.target.value)} className="input-field" placeholder="Juan" />
          </div>
          <div>
            <label className="label">Middle Name</label>
            <input value={data.middleName} onChange={(e) => update('middleName', e.target.value)} className="input-field" placeholder="Santos" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div>
            <label className="label">Email Address <span className="text-red-500">*</span></label>
            <input type="email" value={data.email} onChange={(e) => update('email', e.target.value)} className="input-field" placeholder="your@email.com" />
          </div>
          <div>
            <label className="label">
              Communication Email <span className="text-red-500">*</span>
              <span className="text-gray-400 font-normal ml-1 text-xs">— for application updates</span>
            </label>
            <input type="email" value={data.communicationEmail} onChange={(e) => update('communicationEmail', e.target.value)} className="input-field" placeholder="comms@email.com" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div>
            <label className="label">Philippine Cell Phone Number <span className="text-red-500">*</span></label>
            <input value={data.mobileNumber} onChange={(e) => update('mobileNumber', e.target.value)} className="input-field" placeholder="+63 9XX XXX XXXX" />
          </div>
          <div>
            <label className="label">Place of Birth <span className="text-red-500">*</span></label>
            <input value={data.placeOfBirth} onChange={(e) => update('placeOfBirth', e.target.value)} className="input-field" placeholder="City, Province" />
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="Address Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Unit Number <span className="text-red-500">*</span></label>
            <input value={data.unitNumber} onChange={(e) => update('unitNumber', e.target.value)} className="input-field" placeholder="Unit / Room No." />
          </div>
          <div>
            <label className="label">Village / Subdivision <span className="text-red-500">*</span></label>
            <input value={data.villageSub} onChange={(e) => update('villageSub', e.target.value)} className="input-field" placeholder="Subdivision name" />
          </div>
          <div>
            <label className="label">Street <span className="text-red-500">*</span></label>
            <input value={data.street} onChange={(e) => update('street', e.target.value)} className="input-field" placeholder="Street name" />
          </div>
          <div>
            <label className="label">Barangay <span className="text-red-500">*</span></label>
            <input value={data.barangay} onChange={(e) => update('barangay', e.target.value)} className="input-field" placeholder="Barangay" />
          </div>
          <div>
            <label className="label">City / Town <span className="text-red-500">*</span></label>
            <input value={data.cityTown} onChange={(e) => update('cityTown', e.target.value)} className="input-field" placeholder="City or Municipality" />
          </div>
          <div>
            <label className="label">Zip Code <span className="text-red-500">*</span></label>
            <input value={data.zipCode} onChange={(e) => update('zipCode', e.target.value)} className="input-field" placeholder="1234" maxLength={4} />
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="Membership Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">ICPEP Region <span className="text-red-500">*</span></label>
            <select value={data.icpepRegion} onChange={(e) => update('icpepRegion', e.target.value)} className="input-field appearance-none">
              <option value="">Select Region</option>
              {ICPEP_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="2x2 Picture">
        <FileUpload
          label="Upload 2x2 Picture"
          accept={PHOTO_ACCEPT}
          files={data.profilePhoto}
          onChange={(f) => update('profilePhoto', f)}
          hint="JPG or PNG format, white background preferred"
          maxSize={5 * 1024 * 1024}
          required
        />
      </FieldGroup>
    </div>
  );
}

function Step2({
  data,
  update,
  existingDocs,
  onRemoveExisting,
  onFilesSelected,
  uploadingFields,
  fieldErrors,
}: {
  data: Step2Data;
  update: (k: keyof Step2Data, v: unknown) => void;
  existingDocs: ExistingDocs;
  onRemoveExisting: (docType: string, url: string) => void;
  onFilesSelected: (key: DocFieldKey, files: File[]) => void;
  uploadingFields: Set<DocFieldKey>;
  fieldErrors: Partial<Record<DocFieldKey, string | null>>;
}) {
  const fieldNumMap: Partial<Record<DocFieldKey, number>> = {};
  DOC_FIELDS.forEach((f, i) => { fieldNumMap[f.key] = i + 1; });

  return (
    <div className="animate-fadeInUp">
      <div className="card p-4 mb-6 border-l-4 border-royal-500 bg-blue-50/50">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-royal-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-navy-900">First-Time Certification Application</p>
            <p className="text-xs text-gray-600 mt-1">
              You do not need an existing CPECB ID for this application. Your certification number will be assigned by CPECB upon approval.
              Please complete all requirements below. You can save a draft and return later.
            </p>
          </div>
        </div>
      </div>

      <FieldGroup title="Certification Type">
        <div className="flex gap-6">
          {(['CCPE', 'PCPE'] as const).map((type) => (
            <label key={type} className="flex items-center gap-3 cursor-pointer group">
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${data.certificationType === type ? 'border-royal-500 bg-royal-500' : 'border-gray-300 group-hover:border-royal-400'}`}>
                {data.certificationType === type && <div className="w-2 h-2 rounded-full bg-white" />}
              </div>
              <input type="radio" className="sr-only" value={type} checked={data.certificationType === type} onChange={() => update('certificationType', type)} />
              <span className={`font-semibold ${data.certificationType === type ? 'text-royal-500' : 'text-gray-600'}`}>{type} Certification</span>
            </label>
          ))}
        </div>
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.coverLetter}. Cover Letter`}>
        <Step2UploadField field={DOC_FIELDS[0]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('coverLetter')} error={fieldErrors.coverLetter ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.applicationForm}. Application Form`}>
        <Step2UploadField field={DOC_FIELDS[1]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('applicationForm')} error={fieldErrors.applicationForm ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.education}. Education`}>
        <Step2UploadField field={DOC_FIELDS[2]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('education')} error={fieldErrors.education ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.icpepMembership}. Photocopy of ICpEP Membership Certificate or ID`}>
        <Step2UploadField field={DOC_FIELDS[3]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('icpepMembership')} error={fieldErrors.icpepMembership ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.experience}. Professional Experience`}>
        <Step2UploadField field={DOC_FIELDS[4]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('experience')} error={fieldErrors.experience ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.activities}. Significant Computer Engineering Work — Summary of Activities Claimed as CPE`}>
        <Step2UploadField field={DOC_FIELDS[5]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('activities')} error={fieldErrors.activities ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.diploma}. Authenticated Digital Copy of Diploma`}>
        <Step2UploadField field={DOC_FIELDS[6]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('diploma')} error={fieldErrors.diploma ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.transcript}. Digital Copy of Official Transcript of Records`}>
        <Step2UploadField field={DOC_FIELDS[7]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('transcript')} error={fieldErrors.transcript ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.nbiClearance}. Digital Copy of NBI Clearance`}>
        <Step2UploadField field={DOC_FIELDS[8]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('nbiClearance')} error={fieldErrors.nbiClearance ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.psaBirthCertificate}. Digital Copy of PSA Birth Certificate and Marriage Certificate (if applicable)`}>
        <Step2UploadField field={DOC_FIELDS[9]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('psaBirthCertificate')} error={fieldErrors.psaBirthCertificate ?? null} />

        <div className="border-t border-cpecb-border pt-4 mt-4">
          <label className="flex items-center gap-3 cursor-pointer group mb-3">
            <input
              type="checkbox"
              className="sr-only"
              checked={data.hasMarriageCertificate}
              onChange={(e) => update('hasMarriageCertificate', e.target.checked)}
            />
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-all ${data.hasMarriageCertificate ? 'border-royal-500 bg-royal-500' : 'border-gray-300 group-hover:border-royal-400'}`}>
              {data.hasMarriageCertificate && <Check className="w-3 h-3 text-white pointer-events-none" />}
            </div>
            <span className="text-sm text-gray-700">I am married and need to submit a Marriage Certificate</span>
          </label>
          {data.hasMarriageCertificate && (
            <Step2UploadField field={DOC_FIELDS[10]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('marriageCertificate')} error={fieldErrors.marriageCertificate ?? null} />
          )}
        </div>
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.passportPhoto}. Recent Passport-Size Photographs`}>
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-4">
          <p className="text-xs text-yellow-800 leading-relaxed">
            Upload recent passport-size photographs with a white background and a name tag. Men must wear a coat and tie.
          </p>
        </div>
        <Step2UploadField field={DOC_FIELDS[11]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('passportPhoto')} error={fieldErrors.passportPhoto ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.applicationLetter}. Application Letter`}>
        <Step2UploadField field={DOC_FIELDS[12]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('applicationLetter')} error={fieldErrors.applicationLetter ?? null} />
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.prcLicense}. Photocopy or Digital Copy of PRC-Issued Registered/Professional Engineer License (if applicable)`}>
        <label className="flex items-center gap-3 cursor-pointer group mb-3">
          <input
            type="checkbox"
            className="sr-only"
            checked={data.hasPrcLicense}
            onChange={(e) => update('hasPrcLicense', e.target.checked)}
          />
          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-all ${data.hasPrcLicense ? 'border-royal-500 bg-royal-500' : 'border-gray-300 group-hover:border-royal-400'}`}>
            {data.hasPrcLicense && <Check className="w-3 h-3 text-white pointer-events-none" />}
          </div>
          <span className="text-sm text-gray-700">I hold a PRC-Issued Registered/Professional Engineer License</span>
        </label>
        {data.hasPrcLicense && (
          <Step2UploadField field={DOC_FIELDS[13]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('prcLicense')} error={fieldErrors.prcLicense ?? null} />
        )}
      </FieldGroup>

      <FieldGroup title={`${fieldNumMap.depositSlip}. Digital Copy of Bank Deposit Slip`}>
        <Step2UploadField field={DOC_FIELDS[14]} data={data} onFilesSelected={onFilesSelected} existingDocs={existingDocs} onRemoveExisting={onRemoveExisting} uploading={uploadingFields.has('depositSlip')} error={fieldErrors.depositSlip ?? null} />
      </FieldGroup>

      <FieldGroup title="Payment Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Amount Paid (PHP) <span className="text-red-500">*</span></label>
            <input type="number" min="0" step="0.01" value={data.amountPaid} onChange={(e) => update('amountPaid', e.target.value)} className="input-field" placeholder="0.00" />
          </div>
          <div>
            <label className="label">Batch Number <span className="text-red-500">*</span></label>
            <input value={data.batchNumber} onChange={(e) => update('batchNumber', e.target.value)} className="input-field" placeholder="BATCH-XXXX" />
          </div>
          <div>
            <label className="label">Bank Name <span className="text-red-500">*</span></label>
            <input value={data.bankName} onChange={(e) => update('bankName', e.target.value)} className="input-field" placeholder="BPI, BDO, Metrobank..." />
          </div>
          <div>
            <label className="label">Branch / Location <span className="text-red-500">*</span></label>
            <input value={data.branchLocation} onChange={(e) => update('branchLocation', e.target.value)} className="input-field" placeholder="Branch name and location" />
          </div>
          <div>
            <label className="label">Date of Deposit / Transfer <span className="text-red-500">*</span></label>
            <input type="date" value={data.depositDate} onChange={(e) => update('depositDate', e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="label">Time of Deposit / Transfer <span className="text-red-500">*</span></label>
            <input type="time" value={data.depositTime} onChange={(e) => update('depositTime', e.target.value)} className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Reference Number <span className="text-red-500">*</span></label>
            <input value={data.referenceNumber} onChange={(e) => update('referenceNumber', e.target.value)} className="input-field font-mono" placeholder="Transaction reference number" />
          </div>
        </div>
      </FieldGroup>
    </div>
  );
}

function Step3({ data, update }: { data: Step3Data; update: (k: keyof Step3Data, v: unknown) => void }) {
  return (
    <div className="animate-fadeInUp">
      <div className="card p-6 mb-6 border-l-4 border-navy-900">
        <h3 className="text-navy-900 font-bold text-lg mb-3">Certification Application Declaration</h3>
        <p className="text-gray-700 text-sm leading-relaxed italic">
          I certify that the foregoing information and the attached documents are true and correct.
          I am fully aware that any false or misleading statements on this form or on the attachments
          will be grounds for the disqualification of my Certification Application.
        </p>
      </div>

      <FieldGroup title="Signature & Date">
        <div className="space-y-5">
          <FileUpload
            label="Upload Signature"
            accept={PHOTO_ACCEPT}
            files={data.signature}
            onChange={(f) => update('signature', f)}
            hint="Clear signature on white background, JPG or PNG"
            required
          />
          <div>
            <label className="label">Date Signed <span className="text-red-500">*</span></label>
            <input
              type="date"
              value={data.dateSigned}
              onChange={(e) => update('dateSigned', e.target.value)}
              className="input-field max-w-xs"
              max={new Date().toISOString().split('T')[0]}
            />
          </div>
        </div>
      </FieldGroup>

      <div className="card p-6">
        <label className="flex items-start gap-3 cursor-pointer group select-none">
          <input
            type="checkbox"
            className="sr-only"
            checked={data.declared}
            onChange={(e) => update('declared', e.target.checked)}
          />
          <div
            className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${data.declared ? 'border-royal-500 bg-royal-500' : 'border-gray-300 group-hover:border-royal-400'}`}
          >
            {data.declared && <Check className="w-3 h-3 text-white pointer-events-none" />}
          </div>
          <span className="text-sm text-gray-700 leading-relaxed">
            <span className="font-semibold text-navy-900">I certify that</span> all information provided is true and correct.
            I understand that any false declarations may result in the disqualification of my certification application.
          </span>
        </label>
      </div>
    </div>
  );
}
