import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ChevronLeft, User, FileText, PenLine, Save, Loader2, GraduationCap } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { ICPEP_REGIONS } from '../../types';
import FileUpload, { ExistingFile } from '../common/FileUpload';
import TopBar from '../common/TopBar';
import { Page } from '../common/Sidebar';

interface CCPE2021WizardProps {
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
  yearGraduated: string;
  profilePhoto: File[];
}

interface Step2Data {
  amountPaid: string;
  bankName: string;
  branchLocation: string;
  depositDate: string;
  depositTime: string;
  referenceNumber: string;
  batchNumber: string;
  icpepProMembership: File[];
  originalDiploma: File[];
  originalTranscript: File[];
  paymentReceipt: File[];
  idPicture2x2: File[];
  signature: File[];
}

interface Step3Data {
  dateSigned: string;
  declared: boolean;
}

interface ExistingDocs {
  [docType: string]: ExistingFile[];
}

type DocFieldKey = 'icpepProMembership' | 'originalDiploma' | 'originalTranscript' | 'paymentReceipt' | 'idPicture2x2' | 'signature';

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
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all ${done ? 'bg-green-500 text-white' : active ? 'bg-royal-500 text-white shadow-lg' : 'bg-gray-200 text-gray-500'}`}>
                {done ? <Check className="w-5 h-5" /> : step.number}
              </div>
              <span className={`text-xs font-medium hidden sm:block whitespace-nowrap ${active ? 'text-navy-900' : 'text-gray-400'}`}>{step.label}</span>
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
  barangay: '', cityTown: '', zipCode: '', icpepRegion: '', yearGraduated: '', profilePhoto: [],
};

const emptyStep2: Step2Data = {
  amountPaid: '', bankName: '', branchLocation: '', depositDate: '', depositTime: '',
  referenceNumber: '', batchNumber: '',
  icpepProMembership: [], originalDiploma: [], originalTranscript: [],
  paymentReceipt: [], idPicture2x2: [], signature: [],
};

const emptyStep3: Step3Data = { dateSigned: '', declared: false };

const DOC_FIELDS: Array<{ key: DocFieldKey; docType: string; label: string; }> = [
  { key: 'icpepProMembership', docType: 'icpep_pro_membership', label: 'Proof of ICpEP Professional Membership' },
  { key: 'originalDiploma', docType: 'original_diploma', label: 'Digital Copy of Original Diploma' },
  { key: 'originalTranscript', docType: 'original_transcript', label: 'Digital Copy of Original Transcript of Records' },
  { key: 'paymentReceipt', docType: 'payment_receipt', label: 'Scanned Proof of Payment' },
  { key: 'idPicture2x2', docType: 'id_picture_2x2', label: '2x2 ID Picture' },
  { key: 'signature', docType: 'signature', label: 'Signature' },
];

function Step2Field({
  field,
  data,
  onFilesSelected,
  existingDocs,
  onRemoveExisting,
  uploading,
  error,
}: {
  field: { key: DocFieldKey; docType: string; label: string; };
  data: Step2Data;
  onFilesSelected: (key: DocFieldKey, files: File[]) => void;
  existingDocs: ExistingDocs;
  onRemoveExisting: (docType: string, url: string) => void;
  uploading: boolean;
  error: string | null;
}) {
  const accept = field.key === 'idPicture2x2' || field.key === 'signature' ? PHOTO_ACCEPT : DOC_ACCEPT;
  return (
    <FieldGroup title={`${DOC_FIELDS.indexOf(field) + 1}. ${field.label}`}>
      <FileUpload
        label={field.label}
        accept={accept}
        files={data[field.key]}
        onChange={(f) => onFilesSelected(field.key, f)}
        hint={`Upload ${field.label}`}
        required
        existingFiles={existingDocs[field.docType] ?? []}
        onRemoveExisting={(url) => onRemoveExisting(field.docType, url)}
        uploading={uploading}
        error={error ?? undefined}
      />
    </FieldGroup>
  );
}

function FieldGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-6 mb-6">
      <h3 className="text-navy-900 font-semibold text-base mb-5 pb-3 border-b border-cpecb-border">{title}</h3>
      {children}
    </div>
  );
}

export default function CCPE2021Wizard({ onNavigate }: CCPE2021WizardProps) {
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
    yearGraduated: profile?.year_graduated?.toString() ?? '',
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

  const update1 = (k: keyof Step1Data, v: unknown) => setStep1((p) => ({ ...p, [k]: v }));
  const update2 = useCallback((k: keyof Step2Data, v: unknown) => setStep2((p) => ({ ...p, [k]: v })), []);
  const update3 = (k: keyof Step3Data, v: unknown) => setStep3((p) => ({ ...p, [k]: v }));

  const docCount = useCallback((docType: string): number => {
    const field = DOC_FIELDS.find((f) => f.docType === docType);
    const newFiles = field ? (step2[field.key] as File[]) ?? [] : [];
    const exFiles = existingDocs[docType] ?? [];
    return newFiles.length + exFiles.length;
  }, [step2, existingDocs]);

  const ensureDraft = useCallback(async (): Promise<string | null> => {
    if (draftId) return draftId;
    if (!profile?.id) return null;
    const payload = {
      member_id: profile.id,
      application_type: 'first_time' as const,
      renewal_type: 'CCPE',
      certification_number: null,
      first_time_application_data: { pathway: 'ccpe_2021' },
      status: 'draft' as const,
    };
    const { data, error } = await supabase.from('renewals').insert(payload).select().single();
    if (error) throw error;
    setDraftId(data.id);
    return data.id;
  }, [draftId, profile?.id]);

  const uploadFile = async (file: File, path: string) => {
    const { data, error } = await supabase.storage.from('renewal-documents').upload(path, file, { upsert: true });
    if (error) throw error;
    return data.path;
  };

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
  }, [update2, ensureDraft, profile?.id]);

  useEffect(() => {
    (async () => {
      if (!profile?.id) return;
      try {
        const { data: drafts } = await supabase
          .from('renewals')
          .select('*')
          .eq('member_id', profile.id)
          .eq('application_type', 'first_time')
          .eq('renewal_type', 'CCPE')
          .eq('status', 'draft')
          .order('updated_at', { ascending: false })
          .limit(1);

        if (drafts && drafts.length > 0) {
          const draft = drafts[0];
          setDraftId(draft.id);
          setStep2((prev) => ({
            ...prev,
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
          }));

          const { data: docs } = await supabase
            .from('documents')
            .select('document_type, file_name, file_url, file_size')
            .eq('renewal_id', draft.id);
          if (docs) {
            const docMap: ExistingDocs = {};
            for (const doc of docs) {
              const t = doc.document_type as string;
              if (!docMap[t]) docMap[t] = [];
              docMap[t].push({ name: doc.file_name, url: doc.file_url, size: doc.file_size });
            }
            setExistingDocs(docMap);
          }
        }
      } catch (err) {
        console.error('Failed to load draft:', err);
      } finally {
        setLoadingDraft(false);
      }
    })();
  }, [profile?.id]);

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
    const currentYear = new Date().getFullYear();
    const yearNum = parseInt(step1.yearGraduated, 10);
    if (!step1.yearGraduated || isNaN(yearNum)) {
      errs.push('Year Graduated is required.');
    } else if (yearNum < 2021 || yearNum > currentYear) {
      errs.push(`Year Graduated must be between 2021 and ${currentYear}.`);
    }
    return errs;
  };

  const validateStep2 = (): string[] => {
    const errs: string[] = [];
    if (!step2.amountPaid) errs.push('Amount paid is required.');
    if (!step2.bankName.trim()) errs.push('Bank name is required.');
    if (!step2.branchLocation.trim()) errs.push('Branch / Location is required.');
    if (!step2.depositDate) errs.push('Date of deposit is required.');
    if (!step2.depositTime) errs.push('Time of deposit is required.');
    if (!step2.referenceNumber.trim()) errs.push('Reference number is required.');
    if (!step2.batchNumber.trim()) errs.push('Batch number is required.');

    for (const { docType, label } of DOC_FIELDS) {
      if (docCount(docType) < 1) {
        errs.push(`${label} is required.`);
      }
    }
    return errs;
  };

  const validateStep3 = () => {
    const errs: string[] = [];
    if (!step3.dateSigned) errs.push('Date signed is required.');
    if (!step3.declared) errs.push('You must certify that the information provided is true and correct.');
    return errs;
  };

  const handleNext = () => {
    const errs = step === 1 ? validateStep1() : step === 2 ? validateStep2() : validateStep3();
    setErrors(errs);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (errs.length === 0) setStep((s) => s + 1);
  };

  const handleSaveDraft = async () => {
    if (!profile?.id) return;
    setSavingDraft(true);
    setErrors([]);
    try {
      const renewalId = await ensureDraft();
      if (!renewalId) throw new Error('Could not create draft.');

      const { error } = await supabase.from('renewals').update({
        amount_paid: step2.amountPaid ? parseFloat(step2.amountPaid) : null,
        bank_name: step2.bankName || null,
        branch_location: step2.branchLocation || null,
        deposit_date: step2.depositDate || null,
        deposit_time: step2.depositTime || null,
        reference_number: step2.referenceNumber || null,
        batch_number: step2.batchNumber || null,
      }).eq('id', renewalId);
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

    const step3Errs = validateStep3();
    if (step3Errs.length > 0) { setErrors(step3Errs); return; }
    const step2Errs = validateStep2();
    if (step2Errs.length > 0) {
      setErrors(step2Errs); setStep(2);
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    setErrors([]);

    const refId = `SUB-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const renewalId = await ensureDraft();
      if (!renewalId) throw new Error('Could not create application record.');

      const { error: saveErr } = await supabase.from('renewals').update({
        amount_paid: step2.amountPaid ? parseFloat(step2.amountPaid) : null,
        bank_name: step2.bankName || null,
        branch_location: step2.branchLocation || null,
        deposit_date: step2.depositDate || null,
        deposit_time: step2.depositTime || null,
        reference_number: step2.referenceNumber || null,
        batch_number: step2.batchNumber || null,
        date_signed: step3.dateSigned || null,
        declaration_agreed: step3.declared,
      }).eq('id', renewalId);
      if (saveErr) throw new Error(`Failed to save application data: ${saveErr.message}`);

      if (step1.profilePhoto.length > 0) {
        const folder = `${profile!.id}/${renewalId}`;
        for (const file of step1.profilePhoto) {
          const url = await uploadFile(file, `${folder}/profile_photo/${file.name}`);
          await supabase.from('documents').insert({
            renewal_id: renewalId, document_type: 'profile_photo',
            file_name: file.name, file_url: url, file_size: file.size,
          });
        }
      }

      const { error: updateErr } = await supabase.from('renewals').update({
        status: 'submitted',
        submitted_at: new Date().toISOString(),
      }).eq('id', renewalId);
      if (updateErr) throw new Error(`Failed to submit application: ${updateErr.message}`);

      const { data: valErrors, error: valErr } = await supabase
        .rpc('validate_ccpe_2021_application', { p_renewal_id: renewalId });
      if (valErr) throw new Error(`Server validation error: ${valErr.message}`);
      const errArr = valErrors as string[];
      if (errArr && errArr.length > 0) {
        await supabase.from('renewals').update({ status: 'draft', submitted_at: null }).eq('id', renewalId);
        setErrors(errArr); setStep(2);
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setSubmitting(false);
        return;
      }

      await supabase.from('renewal_status_history').insert({
        renewal_id: renewalId, status: 'submitted', changed_by: profile!.id,
        remarks: 'CCPE certification application submitted (2021 onwards pathway)',
      });
      await supabase.from('notifications').insert({
        user_id: profile!.id, title: 'CCPE Application Submitted',
        message: 'Your CCPE certification application has been submitted and is awaiting verification by CPECB.',
        type: 'success',
      });

      setSubmitted(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[${refId}] CCPE submission failed:`, msg);
      setErrors([`We could not submit your application. Please try again. If the problem persists, reference this ID when contacting support: ${refId}`]);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDraft) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <TopBar title="CCPE Certification Application" subtitle="Graduates of 2021 Onwards" />
        <div className="flex-1 flex items-center justify-center"><Loader2 className="w-8 h-8 text-royal-500 animate-spin" /></div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <TopBar title="CCPE Certification Application" subtitle="Graduates of 2021 Onwards" />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="card p-10 max-w-lg w-full text-center animate-fadeInUp">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5">
              <Check className="w-10 h-10 text-green-600" />
            </div>
            <h2 className="text-navy-900 text-2xl font-bold mb-3">CCPE Application Successfully Submitted</h2>
            <p className="text-gray-600 text-sm leading-relaxed mb-2">
              Your CCPE certification application has been submitted and is awaiting verification by CPECB.
            </p>
            <p className="text-gray-600 text-sm leading-relaxed mb-6">
              An acknowledgment notification has been sent to your account. Please monitor your communication email for updates.
            </p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => onNavigate('history')} className="btn-primary">Track Application</button>
              <button onClick={() => onNavigate('dashboard')} className="btn-secondary">Back to Dashboard</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <TopBar title="CCPE Certification Application" subtitle="Graduates of 2021 Onwards" />
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          <StepIndicator current={step} />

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
                {errors.map((e, i) => <li key={i} className="text-red-600 text-sm">{e}</li>)}
              </ul>
            </div>
          )}

          {step === 1 && <Step1 data={step1} update={update1} />}
          {step === 2 && (
            <Step2
              data={step2}
              onFilesSelected={handleFilesSelected}
              existingDocs={existingDocs}
              onRemoveExisting={handleRemoveExistingDoc}
              uploadingFields={uploadingFields}
              fieldErrors={fieldErrors}
              update={update2}
            />
          )}
          {step === 3 && <Step3 data={step3} update={update3} />}

          <div className="flex justify-between mt-8">
            <button type="button" onClick={() => { setErrors([]); setStep((s) => s - 1); scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={step === 1} className="btn-secondary flex items-center gap-2 disabled:opacity-40">
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <div className="flex gap-3">
              {step > 1 && (
                <button type="button" onClick={handleSaveDraft} disabled={savingDraft || submitting} className="btn-secondary flex items-center gap-2">
                  {savingDraft ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : <><Save className="w-4 h-4" /> Save Draft</>}
                </button>
              )}
              {step < 3 ? (
                <button type="button" onClick={handleNext} className="btn-primary flex items-center gap-2">
                  Next Step <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button type="button" onClick={handleSubmit} disabled={submitting || submitted} className="btn-primary flex items-center gap-2">
                  {submitting ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Submitting...</> : <><Check className="w-4 h-4" />Submit CCPE Application</>}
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
          <div><label className="label">Last Name <span className="text-red-500">*</span></label><input value={data.lastName} onChange={(e) => update('lastName', e.target.value)} className="input-field" placeholder="Dela Cruz" /></div>
          <div><label className="label">First Name <span className="text-red-500">*</span></label><input value={data.firstName} onChange={(e) => update('firstName', e.target.value)} className="input-field" placeholder="Juan" /></div>
          <div><label className="label">Middle Name</label><input value={data.middleName} onChange={(e) => update('middleName', e.target.value)} className="input-field" placeholder="Santos" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div><label className="label">Email Address <span className="text-red-500">*</span></label><input type="email" value={data.email} onChange={(e) => update('email', e.target.value)} className="input-field" placeholder="your@email.com" /></div>
          <div><label className="label">Communication Email <span className="text-red-500">*</span></label><input type="email" value={data.communicationEmail} onChange={(e) => update('communicationEmail', e.target.value)} className="input-field" placeholder="comms@email.com" /></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
          <div><label className="label">Mobile Number <span className="text-red-500">*</span></label><input value={data.mobileNumber} onChange={(e) => update('mobileNumber', e.target.value)} className="input-field" placeholder="+63 9XX XXX XXXX" /></div>
          <div><label className="label">Place of Birth <span className="text-red-500">*</span></label><input value={data.placeOfBirth} onChange={(e) => update('placeOfBirth', e.target.value)} className="input-field" placeholder="City, Province" /></div>
        </div>
      </FieldGroup>

      <FieldGroup title="Address Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="label">Unit Number <span className="text-red-500">*</span></label><input value={data.unitNumber} onChange={(e) => update('unitNumber', e.target.value)} className="input-field" /></div>
          <div><label className="label">Village / Subdivision <span className="text-red-500">*</span></label><input value={data.villageSub} onChange={(e) => update('villageSub', e.target.value)} className="input-field" /></div>
          <div><label className="label">Street <span className="text-red-500">*</span></label><input value={data.street} onChange={(e) => update('street', e.target.value)} className="input-field" /></div>
          <div><label className="label">Barangay <span className="text-red-500">*</span></label><input value={data.barangay} onChange={(e) => update('barangay', e.target.value)} className="input-field" /></div>
          <div><label className="label">City / Town <span className="text-red-500">*</span></label><input value={data.cityTown} onChange={(e) => update('cityTown', e.target.value)} className="input-field" /></div>
          <div><label className="label">Zip Code <span className="text-red-500">*</span></label><input value={data.zipCode} onChange={(e) => update('zipCode', e.target.value)} className="input-field" maxLength={4} /></div>
        </div>
      </FieldGroup>

      <FieldGroup title="Membership & Education Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">ICPEP Region <span className="text-red-500">*</span></label>
            <select value={data.icpepRegion} onChange={(e) => update('icpepRegion', e.target.value)} className="input-field appearance-none">
              <option value="">Select Region</option>
              {ICPEP_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Year Graduated <span className="text-red-500">*</span></label>
            <input type="number" min="2021" max={new Date().getFullYear()} value={data.yearGraduated} onChange={(e) => update('yearGraduated', e.target.value)} className="input-field" placeholder="2021" />
            <p className="text-xs text-gray-400 mt-1">Must be between 2021 and {new Date().getFullYear()}</p>
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="2x2 Picture">
        <FileUpload label="Upload 2x2 Picture" accept={PHOTO_ACCEPT} files={data.profilePhoto} onChange={(f) => update('profilePhoto', f)} hint="JPG or PNG, white background preferred" maxSize={5 * 1024 * 1024} required />
      </FieldGroup>
    </div>
  );
}

function Step2({
  data,
  onFilesSelected,
  existingDocs,
  onRemoveExisting,
  uploadingFields,
  fieldErrors,
  update,
}: {
  data: Step2Data;
  onFilesSelected: (key: DocFieldKey, files: File[]) => void;
  existingDocs: ExistingDocs;
  onRemoveExisting: (docType: string, url: string) => void;
  uploadingFields: Set<DocFieldKey>;
  fieldErrors: Partial<Record<DocFieldKey, string | null>>;
  update: (k: keyof Step2Data, v: unknown) => void;
}) {
  return (
    <div className="animate-fadeInUp">
      <div className="card p-4 mb-6 border-l-4 border-royal-500 bg-blue-50/50">
        <div className="flex items-start gap-3">
          <GraduationCap className="w-5 h-5 text-royal-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-navy-900">CCPE Certification — Graduates of 2021 Onwards</p>
            <p className="text-xs text-gray-600 mt-1">
              Certification Type: Certified Computer Engineer (CCPE). Please upload all six required documents below.
            </p>
          </div>
        </div>
      </div>

      <div className="card p-6 mb-6">
        <h3 className="text-navy-900 font-semibold text-base mb-4">Certification Type</h3>
        <div className="flex items-center gap-3 bg-blue-50 rounded-xl p-4 border border-blue-200">
          <GraduationCap className="w-5 h-5 text-royal-500" />
          <span className="font-semibold text-royal-500">Certified Computer Engineer (CCPE)</span>
          <span className="text-xs text-gray-500 ml-auto">Fixed for this pathway</span>
        </div>
      </div>

      {DOC_FIELDS.map((field) => (
        <Step2Field
          key={field.key}
          field={field}
          data={data}
          onFilesSelected={onFilesSelected}
          existingDocs={existingDocs}
          onRemoveExisting={onRemoveExisting}
          uploading={uploadingFields.has(field.key)}
          error={fieldErrors[field.key] ?? null}
        />
      ))}

      <FieldGroup title="Payment Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="label">Amount Paid (PHP) <span className="text-red-500">*</span></label><input type="number" min="0" step="0.01" value={data.amountPaid} onChange={(e) => update('amountPaid', e.target.value)} className="input-field" placeholder="0.00" /></div>
          <div><label className="label">Batch Number <span className="text-red-500">*</span></label><input value={data.batchNumber} onChange={(e) => update('batchNumber', e.target.value)} className="input-field" placeholder="BATCH-XXXX" /></div>
          <div><label className="label">Bank Name <span className="text-red-500">*</span></label><input value={data.bankName} onChange={(e) => update('bankName', e.target.value)} className="input-field" placeholder="BPI, BDO, Metrobank..." /></div>
          <div><label className="label">Branch / Location <span className="text-red-500">*</span></label><input value={data.branchLocation} onChange={(e) => update('branchLocation', e.target.value)} className="input-field" /></div>
          <div><label className="label">Date of Deposit / Transfer <span className="text-red-500">*</span></label><input type="date" value={data.depositDate} onChange={(e) => update('depositDate', e.target.value)} className="input-field" /></div>
          <div><label className="label">Time of Deposit / Transfer <span className="text-red-500">*</span></label><input type="time" value={data.depositTime} onChange={(e) => update('depositTime', e.target.value)} className="input-field" /></div>
          <div className="sm:col-span-2"><label className="label">Reference Number <span className="text-red-500">*</span></label><input value={data.referenceNumber} onChange={(e) => update('referenceNumber', e.target.value)} className="input-field font-mono" /></div>
        </div>
      </FieldGroup>
    </div>
  );
}

function Step3({ data, update }: { data: Step3Data; update: (k: keyof Step3Data, v: unknown) => void }) {
  return (
    <div className="animate-fadeInUp">
      <div className="card p-6 mb-6 border-l-4 border-navy-900">
        <h3 className="text-navy-900 font-bold text-lg mb-3">CCPE Application Declaration</h3>
        <p className="text-gray-700 text-sm leading-relaxed italic">
          I certify that the foregoing information and the attached documents are true and correct.
          I am fully aware that any false or misleading statements on this form or on the attachments
          will be grounds for the disqualification of my Certification Application.
        </p>
      </div>

      <FieldGroup title="Date Signed">
        <div>
          <label className="label">Date Signed <span className="text-red-500">*</span></label>
          <input type="date" value={data.dateSigned} onChange={(e) => update('dateSigned', e.target.value)} className="input-field max-w-xs" max={new Date().toISOString().split('T')[0]} />
        </div>
      </FieldGroup>

      <div className="card p-6">
        <label className="flex items-start gap-3 cursor-pointer group select-none">
          <input type="checkbox" className="sr-only" checked={data.declared} onChange={(e) => update('declared', e.target.checked)} />
          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all ${data.declared ? 'border-royal-500 bg-royal-500' : 'border-gray-300 group-hover:border-royal-400'}`}>
            {data.declared && <Check className="w-3 h-3 text-white pointer-events-none" />}
          </div>
          <span className="text-sm text-gray-700 leading-relaxed">
            <span className="font-semibold text-navy-900">I certify that</span> all information provided is true and correct.
            I understand that any false declarations may result in the disqualification of my CCPE certification application.
          </span>
        </label>
      </div>
    </div>
  );
}
