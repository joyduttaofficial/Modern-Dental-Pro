import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  AttachmentType,
  ClinicalTreatmentLog,
  ClinicalTreatmentStatus,
  PaymentStatus,
  TreatmentFee,
  TreatmentLogAttachment,
} from '../types';
import {
  FDI_LOWER_LEFT,
  FDI_LOWER_RIGHT,
  FDI_UPPER_LEFT,
  FDI_UPPER_RIGHT,
  TOOTH_CONDITIONS,
  TREATMENT_CATEGORIES,
  compressClinicalFile,
  formatBDT,
  getEffectivePermissions,
  getTodayLocalDate,
} from '../utils/clinicalBilling';
import { ModalPortal } from './ModalPortal';
import {
  Activity,
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  History,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';

export const CLINICAL_STATUS_META: Record<
  ClinicalTreatmentStatus,
  { labelEn: string; labelBn: string; cls: string }
> = {
  Planned: {
    labelEn: 'Planned',
    labelBn: 'পরিকল্পিত',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  Pending: {
    labelEn: 'Pending',
    labelBn: 'অপেক্ষমান',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  'In Progress': {
    labelEn: 'In Progress',
    labelBn: 'চলমান',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  Completed: {
    labelEn: 'Completed',
    labelBn: 'সম্পন্ন',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  'On Hold': {
    labelEn: 'On Hold',
    labelBn: 'স্থগিত',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  Cancelled: {
    labelEn: 'Cancelled',
    labelBn: 'বাতিল',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { labelEn: string; labelBn: string; cls: string }
> = {
  UNPAID: {
    labelEn: 'UNPAID',
    labelBn: 'অপরিশোধিত',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  'PARTIALLY PAID': {
    labelEn: 'PARTIALLY PAID',
    labelBn: 'আংশিক পরিশোধিত',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'PAID / CLEARED': {
    labelEn: 'PAID / CLEARED',
    labelBn: 'পরিশোধিত / ক্লিয়ারড',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  OVERDUE: {
    labelEn: 'OVERDUE',
    labelBn: 'মেয়াদোত্তীর্ণ বকেয়া',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  WAIVED: {
    labelEn: 'WAIVED',
    labelBn: 'মওকুফ',
    cls: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  REFUNDED: {
    labelEn: 'REFUNDED',
    labelBn: 'ফেরত (রিফান্ড)',
    cls: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  'PENDING VERIFICATION': {
    labelEn: 'PENDING VERIFICATION',
    labelBn: 'ভেরিফিকেশন বাকি',
    cls: 'bg-blue-50 text-blue-800 border-blue-200',
  },
};

interface ClinicalTreatmentLogsProps {
  viewMode?: 'logs' | 'history';
  scopedPatientId?: string;
  initialToothFilter?: string;
  onOpenBillingTab?: () => void;
}

export const ClinicalTreatmentLogs: React.FC<ClinicalTreatmentLogsProps> = ({
  viewMode = 'logs',
  scopedPatientId,
  initialToothFilter = '',
  onOpenBillingTab,
}) => {
  const {
    currentUser,
    language,
    patients,
    appointments,
    staffUsers,
    doctors,
    clinicSettings,
    clinicalLogs,
    treatmentAttachments,
    treatmentFees,
    treatmentCollaborators,
    createClinicalLog,
    updateClinicalLog,
    addTreatmentAttachment,
    createFeeForTreatmentLog,
    addTreatmentCollaborator,
  } = useApp();

  const perms = getEffectivePermissions(currentUser);
  const canCreateOrEdit = perms.canManageTreatments || perms.canManagePatients;
  const canSeeConfidential = Boolean(perms.canViewConfidentialClinicalNotes);
  const canApproveSignature =
    currentUser?.role === 'doctor' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'clinic_admin';

  // Filters & view state
  const [activeSubMode, setActiveSubMode] = useState<'logs' | 'history'>(viewMode);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPatientId, setFilterPatientId] = useState(scopedPatientId || '');
  const [filterDentistId, setFilterDentistId] = useState('');
  const [onlyMyDoctorLogs, setOnlyMyDoctorLogs] = useState(currentUser?.role === 'doctor');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterTooth, setFilterTooth] = useState(initialToothFilter);
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Collaborator state inside inspectLog modal
  const [collabDoctorId, setCollabDoctorId] = useState('');
  const [collabRole, setCollabRole] = useState<'Primary Performer' | 'Assisting Specialist' | 'Consultant'>('Assisting Specialist');
  const [collabNotes, setCollabNotes] = useState('');
  const [collabSaving, setCollabSaving] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const showBanner = (type: 'success' | 'error', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Create / Edit Log Modal
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<ClinicalTreatmentLog | null>(null);
  const [amendmentReason, setAmendmentReason] = useState('');
  const [formError, setFormError] = useState('');
  const [isSavingLog, setIsSavingLog] = useState(false);

  // Form fields
  const [fPatientId, setFPatientId] = useState(scopedPatientId || '');
  const [fTreatmentDate, setFTreatmentDate] = useState(getTodayLocalDate());
  const [fAppointmentId, setFAppointmentId] = useState('');
  const [fDentistId, setFDentistId] = useState('');
  const [fAssistantId, setFAssistantId] = useState('');
  const [fTeeth, setFTeeth] = useState<string[]>([]);
  const [fCategory, setFCategory] = useState(TREATMENT_CATEGORIES[0]);
  const [fTreatmentName, setFTreatmentName] = useState('');
  const [fDiagnosis, setFDiagnosis] = useState('');
  const [fToothCondition, setFToothCondition] = useState('');
  const [fProcedure, setFProcedure] = useState('');
  const [fMaterials, setFMaterials] = useState('');
  const [fAnesthesia, setFAnesthesia] = useState('');
  const [fObservations, setFObservations] = useState('');
  const [fNotes, setFNotes] = useState('');
  const [fPostInstructions, setFPostInstructions] = useState('');
  const [fFollowUpDate, setFFollowUpDate] = useState('');
  const [fStatus, setFStatus] = useState<ClinicalTreatmentStatus>('In Progress');
  const [fApproveSign, setFApproveSign] = useState(false);
  const [fSignatureText, setFSignatureText] = useState('');
  // Optional initial billing link
  const [fTotalFee, setFTotalFee] = useState('');
  const [fDiscount, setFDiscount] = useState('');
  const [fDiscountReason, setFDiscountReason] = useState('');
  const [fDueDate, setFDueDate] = useState('');
  const [fCreateInvoice, setFCreateInvoice] = useState(true);
  // Staged attachments while creating log
  const [stagedFiles, setStagedFiles] = useState<
    { title: string; attachmentType: AttachmentType; url: string; mimeType: string; fileName: string }[]
  >([]);

  // Detail & Attachment Modal
  const [inspectLog, setInspectLog] = useState<ClinicalTreatmentLog | null>(null);
  const [attModalLog, setAttModalLog] = useState<ClinicalTreatmentLog | null>(null);
  const [attTitle, setAttTitle] = useState('');
  const [attType, setAttType] = useState<AttachmentType>('before_image');
  const [attNotes, setAttNotes] = useState('');
  const [attFileData, setAttFileData] = useState<{ url: string; mimeType: string; fileName: string } | null>(null);
  const [attSaving, setAttSaving] = useState(false);
  const [attError, setAttError] = useState('');

  // Add Fee Modal for existing log
  const [feeModalLog, setFeeModalLog] = useState<ClinicalTreatmentLog | null>(null);
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDiscount, setFeeDiscount] = useState('');
  const [feeDiscReason, setFeeDiscReason] = useState('');
  const [feeDueDate, setFeeDueDate] = useState('');
  const [feeMakeInvoice, setFeeMakeInvoice] = useState(true);
  const [feeNotes, setFeeNotes] = useState('');
  const [feeSaving, setFeeSaving] = useState(false);
  const [feeErr, setFeeErr] = useState('');

  // Image Lightbox
  const [lightboxAtt, setLightboxAtt] = useState<TreatmentLogAttachment | null>(null);

  const dentistsList = useMemo(() => {
    const docs = staffUsers.filter(
      (u) => u.isActive !== false && (u.role === 'doctor' || u.role === 'admin' || u.role === 'clinic_admin')
    );
    if (docs.length === 0 && clinicSettings?.doctorName) {
      return [{ uid: 'primary_doctor', name: clinicSettings.doctorName, role: 'doctor' }];
    }
    return docs;
  }, [staffUsers, clinicSettings]);

  const assistantsList = useMemo(
    () => staffUsers.filter((u) => u.isActive !== false && (u.role === 'assistant' || u.role === 'receptionist')),
    [staffUsers]
  );

  // Sync viewMode prop when sidebar switches between Clinical Treatment Logs and Patient Treatment History
  React.useEffect(() => {
    setActiveSubMode(viewMode);
  }, [viewMode]);

  React.useEffect(() => {
    if (scopedPatientId) {
      setFilterPatientId(scopedPatientId);
      setFPatientId(scopedPatientId);
    }
  }, [scopedPatientId]);

  const feeByLogId = useMemo(() => {
    const map = new Map<string, TreatmentFee[]>();
    treatmentFees.forEach((f) => {
      const list = map.get(f.treatmentLogId) || [];
      list.push(f);
      map.set(f.treatmentLogId, list);
    });
    return map;
  }, [treatmentFees]);

  const attachmentsByLogId = useMemo(() => {
    const map = new Map<string, TreatmentLogAttachment[]>();
    treatmentAttachments.forEach((a) => {
      const list = map.get(a.treatmentLogId) || [];
      list.push(a);
      map.set(a.treatmentLogId, list);
    });
    return map;
  }, [treatmentAttachments]);

  const effectivePatientFilter = scopedPatientId || filterPatientId;

  const myCollaboratingLogIds = useMemo(() => {
    const myIds = new Set([currentUser?.uid, currentUser?.linkedDoctorId].filter(Boolean));
    return new Set(
      treatmentCollaborators.filter((c) => myIds.has(c.doctorId)).map((c) => c.treatmentLogId)
    );
  }, [treatmentCollaborators, currentUser]);

  const filteredLogs = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const myDocIds = new Set([currentUser?.uid, currentUser?.linkedDoctorId].filter(Boolean));
    return clinicalLogs
      .filter((log) => {
        if (
          onlyMyDoctorLogs &&
          currentUser?.role === 'doctor' &&
          !myDocIds.has(log.dentistId) &&
          !myCollaboratingLogIds.has(log.id)
        ) {
          return false;
        }
        if (effectivePatientFilter && log.patientId !== effectivePatientFilter) return false;
        if (filterDentistId && log.dentistId !== filterDentistId) return false;
        if (filterCategory && log.treatmentCategory !== filterCategory) return false;
        if (filterStatus && log.treatmentStatus !== filterStatus) return false;
        if (dateFrom && log.treatmentDate < dateFrom) return false;
        if (dateTo && log.treatmentDate > dateTo) return false;
        if (filterTooth.trim()) {
          const tq = filterTooth.trim();
          const hasTooth =
            (log.toothNumbers || []).some((tn) => tn.includes(tq)) ||
            (log.toothNumberDisplay || '').includes(tq);
          if (!hasTooth) return false;
        }
        if (term) {
          const hay = [
            log.logNumber,
            log.patientName,
            log.patientPhone,
            log.treatmentName,
            log.treatmentCategory,
            canSeeConfidential ? log.clinicalDiagnosis : '',
            log.dentistName,
            log.toothNumberDisplay,
            canSeeConfidential ? log.treatmentNotes : '',
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.treatmentDate || '').localeCompare(a.treatmentDate || '') || b.createdAt.localeCompare(a.createdAt));
  }, [
    clinicalLogs,
    onlyMyDoctorLogs,
    currentUser,
    myCollaboratingLogIds,
    canSeeConfidential,
    effectivePatientFilter,
    filterDentistId,
    filterCategory,
    filterStatus,
    dateFrom,
    dateTo,
    filterTooth,
    searchTerm,
  ]);

  const openNewLogModal = (preselectedTeeth: string[] = []) => {
    setEditingLog(null);
    setAmendmentReason('');
    setFormError('');
    setFPatientId(scopedPatientId || filterPatientId || (patients[0]?.id ?? ''));
    setFTreatmentDate(getTodayLocalDate());
    setFAppointmentId('');
    setFDentistId(
      currentUser?.role === 'doctor' || currentUser?.role === 'admin'
        ? currentUser.uid
        : dentistsList[0]?.uid || ''
    );
    setFAssistantId('');
    setFTeeth(preselectedTeeth);
    setFCategory(TREATMENT_CATEGORIES[0]);
    setFTreatmentName('');
    setFDiagnosis('');
    setFToothCondition('');
    setFProcedure('');
    setFMaterials('');
    setFAnesthesia('');
    setFObservations('');
    setFNotes('');
    setFPostInstructions('');
    setFFollowUpDate('');
    setFStatus('Completed');
    setFApproveSign(false);
    setFSignatureText(currentUser?.name || clinicSettings?.doctorSignature || '');
    setFTotalFee('');
    setFDiscount('');
    setFDiscountReason('');
    setFDueDate('');
    setFCreateInvoice(true);
    setStagedFiles([]);
    setIsLogModalOpen(true);
  };

  const openEditLogModal = (log: ClinicalTreatmentLog) => {
    setEditingLog(log);
    setAmendmentReason('');
    setFormError('');
    setFPatientId(log.patientId);
    setFTreatmentDate(log.treatmentDate);
    setFAppointmentId(log.appointmentId || '');
    setFDentistId(log.dentistId);
    setFAssistantId(log.assistantId || '');
    setFTeeth(log.toothNumbers || []);
    setFCategory(log.treatmentCategory);
    setFTreatmentName(log.treatmentName);
    setFDiagnosis(log.clinicalDiagnosis || '');
    setFToothCondition(log.toothCondition || '');
    setFProcedure(log.treatmentProcedure || '');
    setFMaterials(log.materialsUsed || '');
    setFAnesthesia(log.anesthesiaDetails || '');
    setFObservations(log.clinicalObservations || '');
    setFNotes(log.treatmentNotes || '');
    setFPostInstructions(log.postTreatmentInstructions || '');
    setFFollowUpDate(log.followUpDate || '');
    setFStatus(log.treatmentStatus);
    setFApproveSign(Boolean(log.doctorApproval?.approved));
    setFSignatureText(log.doctorApproval?.signatureText || currentUser?.name || '');
    setStagedFiles([]);
    setIsLogModalOpen(true);
  };

  const toggleToothSelection = (tooth: string) => {
    setFTeeth((prev) =>
      prev.includes(tooth) ? prev.filter((t) => t !== tooth) : [...prev, tooth].sort((a, b) => Number(a) - Number(b))
    );
  };

  const handleStageFileChange = async (e: React.ChangeEvent<HTMLInputElement>, attTypeSelection: AttachmentType) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await compressClinicalFile(file);
      setStagedFiles((prev) => [
        ...prev,
        {
          title: file.name.replace(/\.[^.]+$/, ''),
          attachmentType: attTypeSelection,
          url: processed.dataUrl,
          mimeType: processed.mimeType,
          fileName: processed.fileName,
        },
      ]);
      e.target.value = '';
    } catch (err: any) {
      setFormError(err?.message || 'Could not attach selected file.');
    }
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const patientObj = patients.find((p) => p.id === fPatientId);
    if (!patientObj) {
      setFormError(language === 'bn' ? 'রোগী নির্বাচন করুন।' : 'Please select a patient.');
      return;
    }
    if (!fTreatmentName.trim()) {
      setFormError(language === 'bn' ? 'ট্রিটমেন্টের নাম আবশ্যিক।' : 'Treatment name is required.');
      return;
    }
    const dentistObj = dentistsList.find((d) => d.uid === fDentistId) || dentistsList[0];
    if (!dentistObj) {
      setFormError(language === 'bn' ? 'চিকিৎসক নির্বাচন করুন।' : 'Attending dentist is required.');
      return;
    }
    const assistantObj = assistantsList.find((a) => a.uid === fAssistantId);
    const apptObj = appointments.find((a) => a.id === fAppointmentId);

    setIsSavingLog(true);
    try {
      if (editingLog) {
        if (editingLog.isFinalized && !amendmentReason.trim()) {
          setFormError(
            language === 'bn'
              ? 'ফাইনালাইজড লগ সংশোধন করতে সংশোধনের কারণ লিখতে হবে।'
              : 'An amendment reason is required to modify a finalized clinical log.'
          );
          setIsSavingLog(false);
          return;
        }

        const approveFlag = Boolean(fApproveSign && canApproveSignature);
        await updateClinicalLog(
          editingLog.id,
          {
            treatmentDate: fTreatmentDate,
            appointmentId: fAppointmentId || '',
            appointmentRef: apptObj ? `${apptObj.date} ${apptObj.time} (${apptObj.purpose})` : '',
            dentistId: dentistObj.uid,
            dentistName: dentistObj.name,
            assistantId: assistantObj?.uid || '',
            assistantName: assistantObj?.name || '',
            toothNumbers: fTeeth,
            toothNumberDisplay: fTeeth.join(', '),
            treatmentCategory: fCategory,
            treatmentName: fTreatmentName.trim(),
            clinicalDiagnosis: fDiagnosis.trim(),
            toothCondition: fToothCondition.trim(),
            treatmentProcedure: fProcedure.trim(),
            materialsUsed: fMaterials.trim(),
            anesthesiaDetails: fAnesthesia.trim(),
            clinicalObservations: fObservations.trim(),
            treatmentNotes: fNotes.trim(),
            postTreatmentInstructions: fPostInstructions.trim(),
            followUpDate: fFollowUpDate || '',
            treatmentStatus: fStatus,
            isFinalized: editingLog.isFinalized || approveFlag,
            doctorApproval: approveFlag
              ? {
                  approved: true,
                  approvedById: editingLog.doctorApproval?.approvedById || currentUser?.uid || '',
                  approvedByName: editingLog.doctorApproval?.approvedByName || currentUser?.name || '',
                  signatureText: fSignatureText.trim() || currentUser?.name || '',
                  approvedAt: editingLog.doctorApproval?.approvedAt || new Date().toISOString(),
                }
              : { approved: false },
          },
          amendmentReason.trim() || undefined
        );

        for (const sf of stagedFiles) {
          await addTreatmentAttachment({
            treatmentLogId: editingLog.id,
            patientId: patientObj.id,
            title: sf.title,
            attachmentType: sf.attachmentType,
            fileName: sf.fileName,
            mimeType: sf.mimeType,
            url: sf.url,
            notes: '',
          });
        }

        showBanner(
          'success',
          language === 'bn' ? 'ক্লিনিক্যাল ট্রিটমেন্ট লগ আপডেট করা হয়েছে।' : 'Clinical treatment log updated.'
        );
      } else {
        const res = await createClinicalLog({
          patientId: patientObj.id,
          patientName: patientObj.name,
          patientPhone: patientObj.phone || '',
          treatmentDate: fTreatmentDate,
          appointmentId: fAppointmentId || '',
          appointmentRef: apptObj ? `${apptObj.date} ${apptObj.time} (${apptObj.purpose})` : '',
          dentistId: dentistObj.uid,
          dentistName: dentistObj.name,
          assistantId: assistantObj?.uid || '',
          assistantName: assistantObj?.name || '',
          toothNumbers: fTeeth,
          treatmentCategory: fCategory,
          treatmentName: fTreatmentName.trim(),
          clinicalDiagnosis: fDiagnosis.trim(),
          toothCondition: fToothCondition.trim(),
          treatmentProcedure: fProcedure.trim(),
          materialsUsed: fMaterials.trim(),
          anesthesiaDetails: fAnesthesia.trim(),
          clinicalObservations: fObservations.trim(),
          treatmentNotes: fNotes.trim(),
          postTreatmentInstructions: fPostInstructions.trim(),
          followUpDate: fFollowUpDate || '',
          treatmentStatus: fStatus,
          approveWithSignature: Boolean(fApproveSign && canApproveSignature),
          signatureText: fSignatureText.trim(),
          totalFee: fTotalFee ? Number(fTotalFee) : 0,
          discount: fDiscount ? Number(fDiscount) : 0,
          discountReason: fDiscountReason.trim(),
          dueDate: fDueDate || '',
          createInvoice: fCreateInvoice,
        });

        for (const sf of stagedFiles) {
          await addTreatmentAttachment({
            treatmentLogId: res.logId,
            patientId: patientObj.id,
            title: sf.title,
            attachmentType: sf.attachmentType,
            fileName: sf.fileName,
            mimeType: sf.mimeType,
            url: sf.url,
            notes: '',
          });
        }

        showBanner(
          'success',
          res.feeId
            ? language === 'bn'
              ? 'ট্রিটমেন্ট লগ ও ফি রেকর্ড সফলভাবে যুক্ত হয়েছে।'
              : 'Clinical treatment log & linked fee created.'
            : language === 'bn'
            ? 'ক্লিনিক্যাল ট্রিটমেন্ট লগ সংরক্ষিত হয়েছে।'
            : 'Clinical treatment log saved.'
        );
      }

      setIsLogModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save treatment log.');
    } finally {
      setIsSavingLog(false);
    }
  };

  const handleUploadAttachmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attModalLog) return;
    setAttError('');
    if (!attFileData) {
      setAttError(language === 'bn' ? 'একটি ইমেজ বা ডকুমেন্ট ফাইল নির্বাচন করুন।' : 'Please choose an image or document file.');
      return;
    }
    setAttSaving(true);
    try {
      await addTreatmentAttachment({
        treatmentLogId: attModalLog.id,
        patientId: attModalLog.patientId,
        title: attTitle.trim() || attFileData.fileName,
        attachmentType: attType,
        fileName: attFileData.fileName,
        mimeType: attFileData.mimeType,
        url: attFileData.url,
        notes: attNotes.trim(),
      });
      setAttModalLog(null);
      setAttFileData(null);
      setAttTitle('');
      setAttNotes('');
      showBanner('success', language === 'bn' ? 'ফাইল সফলভাবে সংযুক্ত হয়েছে।' : 'Clinical document attached.');
    } catch (err: any) {
      setAttError(err?.message || 'Could not upload attachment.');
    } finally {
      setAttSaving(false);
    }
  };

  const handleCreateFeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeModalLog) return;
    setFeeErr('');
    const numFee = Number(feeAmount);
    if (!Number.isFinite(numFee) || numFee <= 0) {
      setFeeErr(language === 'bn' ? 'সঠিক ট্রিটমেন্ট ফি দিন।' : 'Enter a valid treatment fee greater than zero.');
      return;
    }
    setFeeSaving(true);
    try {
      await createFeeForTreatmentLog({
        treatmentLogId: feeModalLog.id,
        totalFee: numFee,
        discount: feeDiscount ? Number(feeDiscount) : 0,
        discountReason: feeDiscReason.trim(),
        dueDate: feeDueDate || '',
        createInvoice: feeMakeInvoice,
        paymentNotes: feeNotes.trim(),
      });
      setFeeModalLog(null);
      setFeeAmount('');
      setFeeDiscount('');
      setFeeDiscReason('');
      setFeeNotes('');
      showBanner('success', language === 'bn' ? 'ট্রিটমেন্ট ফি ও ইনভয়েস যুক্ত হয়েছে।' : 'Treatment fee linked to clinical log.');
    } catch (err: any) {
      setFeeErr(err?.message || 'Failed to create fee record.');
    } finally {
      setFeeSaving(false);
    }
  };

  const patientAppointmentsForModal = useMemo(
    () => appointments.filter((a) => a.patientId === fPatientId).sort((a, b) => b.date.localeCompare(a.date)),
    [appointments, fPatientId]
  );

  // Summary metrics
  const stats = useMemo(() => {
    const total = filteredLogs.length;
    const completed = filteredLogs.filter((l) => l.treatmentStatus === 'Completed').length;
    const ongoing = filteredLogs.filter((l) => l.treatmentStatus === 'In Progress' || l.treatmentStatus === 'Planned').length;
    const signed = filteredLogs.filter((l) => l.doctorApproval?.approved).length;
    return { total, completed, ongoing, signed };
  }, [filteredLogs]);

  return (
    <div className="space-y-5 font-sans">
      {/* Header Card */}
      <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
            {activeSubMode === 'history' ? (
              <History className="w-5 h-5 text-blue-600 shrink-0" />
            ) : (
              <ClipboardList className="w-5 h-5 text-blue-600 shrink-0" />
            )}
            <span>
              {activeSubMode === 'history'
                ? language === 'bn'
                  ? 'পেশেন্ট ট্রিটমেন্ট ইতিহাস ও টাইমলাইন'
                  : 'Patient Treatment History Timeline'
                : language === 'bn'
                ? 'ক্লিনিক্যাল ট্রিটমেন্ট লগ (FDI টুথ ভিত্তিক)'
                : 'Clinical Treatment Logs (FDI Tooth Records)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn'
              ? 'দাঁত-ভিত্তিক ক্লিনিক্যাল নোট, ডায়াগনোসিস, ছবি/এক্স-রে এবং স্বতন্ত্র বিলিং সমন্বয় (ক্লিনিক্যাল ও পেমেন্ট স্ট্যাটাস সম্পূর্ণ পৃথক)'
              : 'FDI tooth-level clinical documentation, doctor sign-off, before/after records, and independent fee linkage.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Sub-view Switch */}
          <div className="inline-flex bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveSubMode('logs')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                activeSubMode === 'logs' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              {language === 'bn' ? 'ট্রিটমেন্ট লগ' : 'Clinical Logs'}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubMode('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                activeSubMode === 'history' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              {language === 'bn' ? 'ক্রোনোলজিক্যাল টাইমলাইন' : 'History Timeline'}
            </button>
          </div>

          {canCreateOrEdit && (
            <button
              id="btn-new-clinical-log"
              type="button"
              onClick={() => openNewLogModal(initialToothFilter ? [initialToothFilter] : [])}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'bn' ? 'নতুন ট্রিটমেন্ট লগ' : 'New Clinical Log'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {feedback.msg}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 rounded-lg hover:bg-black/5 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="glass-card p-4 rounded-2xl border border-white/60">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {language === 'bn' ? 'মোট ক্লিনিক্যাল লগ' : 'Total Clinical Logs'}
          </span>
          <p className="text-2xl font-extrabold text-slate-800 mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="glass-card p-4 rounded-2xl border border-white/60">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            {language === 'bn' ? 'সম্পন্ন চিকিৎসা' : 'Clinically Completed'}
          </span>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{stats.completed}</p>
        </div>
        <div className="glass-card p-4 rounded-2xl border border-white/60">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
            {language === 'bn' ? 'চলমান / পরিকল্পিত' : 'Active / Planned'}
          </span>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{stats.ongoing}</p>
        </div>
        <div className="glass-card p-4 rounded-2xl border border-white/60">
          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
            {language === 'bn' ? 'ডাক্তার স্বাক্ষরিত' : 'Doctor Signed-Off'}
          </span>
          <p className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">{stats.signed}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="glass-card p-4 rounded-2xl border border-white/60 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'লগ আইডি, রোগী, ট্রিটমেন্ট, ডায়াগনোসিস দিয়ে খুঁজুন...'
                  : 'Search log ID, patient, procedure, diagnosis...'
              }
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {!scopedPatientId && (
            <select
              value={filterPatientId}
              onChange={(e) => setFilterPatientId(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 outline-none cursor-pointer max-w-[200px]"
            >
              <option value="">{language === 'bn' ? 'সকল রোগী' : 'All Patients'}</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.phone})
                </option>
              ))}
            </select>
          )}

          <select
            value={filterDentistId}
            onChange={(e) => setFilterDentistId(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="">{language === 'bn' ? 'সকল চিকিৎসক' : 'All Dentists'}</option>
            {dentistsList.map((d) => (
              <option key={d.uid} value={d.uid}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="">{language === 'bn' ? 'সকল ক্যাটাগরি' : 'All Categories'}</option>
            {TREATMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 outline-none cursor-pointer"
          >
            <option value="">{language === 'bn' ? 'সকল ক্লিনিক্যাল স্ট্যাটাস' : 'All Clinical Statuses'}</option>
            {(['Planned', 'Pending', 'In Progress', 'Completed', 'On Hold', 'Cancelled'] as ClinicalTreatmentStatus[]).map((st) => (
              <option key={st} value={st}>
                {language === 'bn' ? CLINICAL_STATUS_META[st].labelBn : CLINICAL_STATUS_META[st].labelEn}
              </option>
            ))}
          </select>

          {currentUser?.role === 'doctor' && (
            <label className="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-blue-800 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMyDoctorLogs}
                onChange={(e) => setOnlyMyDoctorLogs(e.target.checked)}
              />
              <span>{language === 'bn' ? 'শুধু আমার রোগীদের লগ' : 'My Clinical Logs Only'}</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-slate-500 font-semibold">
            <Filter className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'FDI দাঁত ও তারিখ:' : 'Tooth & Dates:'}</span>
          </div>
          <input
            type="text"
            value={filterTooth}
            onChange={(e) => setFilterTooth(e.target.value)}
            placeholder={language === 'bn' ? 'দাঁত নং (যেমন 16)' : 'FDI Tooth (e.g. 16)'}
            className="w-36 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-mono outline-none"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-mono outline-none"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-mono outline-none"
          />
          {(searchTerm || filterDentistId || filterCategory || filterStatus || filterTooth || dateFrom || dateTo || (!scopedPatientId && filterPatientId)) && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                if (!scopedPatientId) setFilterPatientId('');
                setFilterDentistId('');
                setFilterCategory('');
                setFilterStatus('');
                setFilterTooth('');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 px-2.5 py-1 rounded-lg bg-rose-50 cursor-pointer whitespace-nowrap"
            >
              {language === 'bn' ? 'ফিল্টার রিসেট' : 'Clear Filters'}
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Either Structured Log Cards/Table OR Chronological Timeline */}
      {filteredLogs.length === 0 ? (
        <div className="glass-card p-10 rounded-3xl border border-dashed border-slate-300 text-center space-y-2">
          <Stethoscope className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-600">
            {language === 'bn' ? 'কোনো ক্লিনিক্যাল ট্রিটমেন্ট লগ পাওয়া যায়নি' : 'No clinical treatment logs recorded yet'}
          </p>
          <p className="text-xs text-slate-400">
            {language === 'bn'
              ? 'নতুন লগ যুক্ত করতে উপরের "নতুন ট্রিটমেন্ট লগ" বাটনে ক্লিক করুন।'
              : 'Click "New Clinical Log" above to record an FDI tooth-wise treatment entry.'}
          </p>
        </div>
      ) : activeSubMode === 'history' ? (
        /* CHRONOLOGICAL HISTORY TIMELINE VIEW */
        <div className="relative pl-6 border-l-2 border-blue-200 ml-3 space-y-5">
          {filteredLogs.map((log) => {
            const linkedFees = feeByLogId.get(log.id) || [];
            const linkedAtts = attachmentsByLogId.get(log.id) || [];
            const statusMeta = CLINICAL_STATUS_META[log.treatmentStatus] || CLINICAL_STATUS_META.Planned;

            return (
              <div key={log.id} className="relative">
                <span className="absolute -left-[33px] top-4 w-3.5 h-3.5 rounded-full bg-blue-600 ring-4 ring-white shadow-xs" />

                <div className="glass-card p-5 rounded-2xl border border-white/70 shadow-xs space-y-3">
                  {/* Top Header */}
                  <div className="flex flex-wrap justify-between items-start gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                          {log.logNumber}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" />
                          {log.treatmentDate}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}>
                          {language === 'bn' ? statusMeta.labelBn : statusMeta.labelEn}
                        </span>
                        {log.doctorApproval?.approved && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            {language === 'bn' ? 'স্বাক্ষরিত' : 'Signed'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-800">
                        {log.treatmentName}{' '}
                        <span className="text-xs font-semibold text-slate-500">· {log.treatmentCategory}</span>
                      </h3>
                      <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-1">
                        {!scopedPatientId && (
                          <span className="font-bold text-slate-800">
                            {log.patientName} ({log.patientId.slice(0, 6).toUpperCase()})
                          </span>
                        )}
                        <span>
                          {language === 'bn' ? 'চিকিৎসক:' : 'Dentist:'} <strong>{log.dentistName}</strong>
                        </span>
                        {log.assistantName && (
                          <span>
                            {language === 'bn' ? 'সহকারী:' : 'Assistant:'} {log.assistantName}
                          </span>
                        )}
                        {log.appointmentRef && (
                          <span className="text-slate-500">
                            {language === 'bn' ? 'অ্যাপয়েন্টমেন্ট:' : 'Appt:'} {log.appointmentRef}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* FDI Tooth Badges & Financial Snapshot */}
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex flex-wrap gap-1 justify-end">
                        {(log.toothNumbers || []).length > 0 ? (
                          log.toothNumbers.map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[11px] font-bold"
                            >
                              #{t}
                            </span>
                          ))
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
                            General
                          </span>
                        )}
                      </div>

                      {linkedFees.length > 0 ? (
                        linkedFees.map((f) => {
                          const pm = PAYMENT_STATUS_META[f.paymentStatus] || PAYMENT_STATUS_META.UNPAID;
                          return (
                            <div key={f.id} className="flex items-center gap-2 text-xs tabular-nums">
                              <span className="font-bold text-slate-700">{formatBDT(f.finalPayable)}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${pm.cls}`}>
                                {pm.labelEn}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          {language === 'bn' ? 'ফি এখনো নির্ধারিত হয়নি' : 'No fee recorded'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Clinical Summary Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs bg-slate-50/70 border border-slate-200/60 rounded-xl p-3">
                    {log.clinicalDiagnosis && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'ডায়াগনোসিস' : 'Diagnosis'}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {canSeeConfidential
                            ? log.clinicalDiagnosis
                            : language === 'bn'
                              ? 'গোপনীয় ক্লিনিক্যাল তথ্য (সীমাবদ্ধ)'
                              : 'Confidential clinical note (Restricted)'}
                        </span>
                      </div>
                    )}
                    {log.toothCondition && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'দাঁতের অবস্থা' : 'Tooth Condition'}
                        </span>
                        <span className="font-semibold text-slate-800">{log.toothCondition}</span>
                      </div>
                    )}
                    {log.treatmentProcedure && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'চিকিৎসা পদ্ধতি' : 'Procedure'}
                        </span>
                        <span className="text-slate-700">{log.treatmentProcedure}</span>
                      </div>
                    )}
                    {log.materialsUsed && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'ব্যবহৃত উপকরণ' : 'Materials Used'}
                        </span>
                        <span className="text-slate-700">{log.materialsUsed}</span>
                      </div>
                    )}
                    {log.anesthesiaDetails && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'অ্যানেস্থেশিয়া' : 'Anesthesia'}
                        </span>
                        <span className="text-slate-700">{log.anesthesiaDetails}</span>
                      </div>
                    )}
                    {log.followUpDate && (
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          {language === 'bn' ? 'ফলো-আপ তারিখ' : 'Follow-Up Date'}
                        </span>
                        <span className="font-mono font-bold text-blue-700">{log.followUpDate}</span>
                      </div>
                    )}
                  </div>

                  {(log.treatmentNotes || log.postTreatmentInstructions) && (
                    <div className="text-xs text-slate-600 space-y-1">
                      {log.treatmentNotes && (
                        <p>
                          <strong className="text-slate-700">{language === 'bn' ? 'ক্লিনিক্যাল নোট:' : 'Notes:'}</strong>{' '}
                          {canSeeConfidential
                            ? log.treatmentNotes
                            : language === 'bn'
                              ? 'গোপনীয় নোট (শুধু অনুমোদিত চিকিৎসকের জন্য)'
                              : 'Confidential — Authorized clinicians only'}
                        </p>
                      )}
                      {log.postTreatmentInstructions && (
                        <p>
                          <strong className="text-slate-700">
                            {language === 'bn' ? 'চিকিৎসা-পরবর্তী নির্দেশনা:' : 'Post-Op Instructions:'}
                          </strong>{' '}
                          {log.postTreatmentInstructions}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Before/After & X-ray Thumbnails */}
                  {linkedAtts.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {linkedAtts.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => setLightboxAtt(att)}
                          className="group flex items-center gap-2 bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-1.5 pr-2.5 text-left transition cursor-pointer"
                        >
                          {att.mimeType?.startsWith('image/') ? (
                            <img
                              src={att.url}
                              alt={att.title}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-100"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
                              <FileText className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-blue-600 block">
                              {att.attachmentType.replace('_', ' ')}
                            </span>
                            <span className="text-xs font-semibold text-slate-700 truncate max-w-[130px] block">
                              {att.title}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Actions Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInspectLog(log)}
                        className="text-xs font-bold text-slate-600 hover:text-blue-700 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                      </button>

                      {canCreateOrEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditLogModal(log)}
                            className="text-xs font-bold text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg bg-indigo-50/60 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>
                              {log.isFinalized
                                ? language === 'bn'
                                  ? 'সংশোধন (Amendment)'
                                  : 'Amend Log'
                                : language === 'bn'
                                ? 'এডিট'
                                : 'Edit'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAttModalLog(log);
                              setAttTitle('');
                              setAttType('before_image');
                              setAttNotes('');
                              setAttFileData(null);
                              setAttError('');
                            }}
                            className="text-xs font-bold text-teal-700 hover:bg-teal-50 px-2.5 py-1.5 rounded-lg bg-teal-50/60 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            <span>{language === 'bn' ? '+ ছবি/ডকুমেন্ট' : '+ Attach File'}</span>
                          </button>
                        </>
                      )}
                    </div>

                    {linkedFees.length === 0 && (perms.canManageTreatments || perms.canRecordPayments) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFeeModalLog(log);
                          setFeeAmount('');
                          setFeeDiscount('');
                          setFeeDiscReason('');
                          setFeeDueDate('');
                          setFeeMakeInvoice(true);
                          setFeeNotes('');
                          setFeeErr('');
                        }}
                        className="text-xs font-bold text-emerald-700 hover:bg-emerald-100 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'ফি ও বিল যুক্ত করুন' : 'Assign Treatment Fee'}</span>
                      </button>
                    )}

                    {linkedFees.length > 0 && onOpenBillingTab && (
                      <button
                        type="button"
                        onClick={onOpenBillingTab}
                        className="text-xs font-bold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {language === 'bn' ? 'বিলিং ও পেমেন্ট দেখুন →' : 'View Billing & Payments →'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* STRUCTURED TREATMENT LOGS REGISTER */
        <div className="glass-card rounded-3xl border border-white/60 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Log ID & Date</th>
                  {!scopedPatientId && <th className="px-4 py-3 whitespace-nowrap">Patient</th>}
                  <th className="px-4 py-3 whitespace-nowrap">FDI Teeth</th>
                  <th className="px-4 py-3 whitespace-nowrap">Treatment & Diagnosis</th>
                  <th className="px-4 py-3 whitespace-nowrap">Dentist</th>
                  <th className="px-4 py-3 whitespace-nowrap">Clinical Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">Linked Fee & Payment</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/75">
                {filteredLogs.map((log) => {
                  const statusMeta = CLINICAL_STATUS_META[log.treatmentStatus] || CLINICAL_STATUS_META.Planned;
                  const linkedFees = feeByLogId.get(log.id) || [];
                  const primaryFee = linkedFees[0];
                  const linkedAtts = attachmentsByLogId.get(log.id) || [];

                  return (
                    <tr key={log.id} className="hover:bg-blue-50/30 transition">
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800">{log.logNumber}</div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">{log.treatmentDate}</div>
                        {linkedAtts.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-700 mt-1">
                            <ImageIcon className="w-3 h-3" /> {linkedAtts.length} file(s)
                          </span>
                        )}
                      </td>

                      {!scopedPatientId && (
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-bold text-slate-800">{log.patientName}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            ID: {log.patientId.slice(0, 6).toUpperCase()}
                          </div>
                        </td>
                      )}

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap gap-1 max-w-[130px]">
                          {(log.toothNumbers || []).length > 0 ? (
                            log.toothNumbers.map((tn) => (
                              <span
                                key={tn}
                                className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px] font-bold"
                              >
                                {tn}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400">General</span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top max-w-[260px]">
                        <div className="font-bold text-slate-800">{log.treatmentName}</div>
                        <div className="text-[11px] text-slate-500">{log.treatmentCategory}</div>
                        {log.clinicalDiagnosis && (
                          <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                            {canSeeConfidential ? `Dx: ${log.clinicalDiagnosis}` : 'Dx: Restricted'}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{log.dentistName}</div>
                        {log.assistantName && (
                          <div className="text-[11px] text-slate-400">Asst: {log.assistantName}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${statusMeta.cls}`}>
                          {language === 'bn' ? statusMeta.labelBn : statusMeta.labelEn}
                        </span>
                        {log.doctorApproval?.approved && (
                          <div className="text-[10px] font-bold text-blue-700 flex items-center gap-1 mt-1">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{language === 'bn' ? 'ডক্টর অনুমোদিত' : 'Signed Off'}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        {primaryFee ? (
                          <div className="space-y-1 tabular-nums">
                            <div className="font-bold text-slate-800">
                              {formatBDT(primaryFee.finalPayable)}{' '}
                              <span className="text-[10px] font-normal text-slate-400">
                                (Paid {formatBDT(primaryFee.verifiedPaidAmount)})
                              </span>
                            </div>
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                (PAYMENT_STATUS_META[primaryFee.paymentStatus] || PAYMENT_STATUS_META.UNPAID).cls
                              }`}
                            >
                              {primaryFee.paymentStatus}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setFeeModalLog(log);
                              setFeeAmount('');
                              setFeeDiscount('');
                              setFeeDiscReason('');
                              setFeeDueDate('');
                              setFeeMakeInvoice(true);
                              setFeeNotes('');
                              setFeeErr('');
                            }}
                            className="text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            + {language === 'bn' ? 'ফি যোগ করুন' : 'Add Fee'}
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInspectLog(log)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 cursor-pointer transition"
                            title={language === 'bn' ? 'বিস্তারিত দেখুন' : 'View Full Log'}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canCreateOrEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditLogModal(log)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 cursor-pointer transition"
                                title={log.isFinalized ? 'Amend Finalized Log' : 'Edit Log'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAttModalLog(log);
                                  setAttTitle('');
                                  setAttType('before_image');
                                  setAttNotes('');
                                  setAttFileData(null);
                                  setAttError('');
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-teal-100 text-slate-600 hover:text-teal-700 cursor-pointer transition"
                                title={language === 'bn' ? 'ফাইল/ছবি সংযুক্ত করুন' : 'Attach File'}
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: CREATE / EDIT / AMEND CLINICAL TREATMENT LOG */}
      {isLogModalOpen && (
        <ModalPortal>
          <div
            onClick={() => !isSavingLog && setIsLogModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden my-auto"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                    <Stethoscope className="w-5 h-5 text-blue-600" />
                    <span>
                      {editingLog
                        ? editingLog.isFinalized
                          ? language === 'bn'
                            ? `ফাইনালাইজড লগ সংশোধন (${editingLog.logNumber})`
                            : `Amend Finalized Log (${editingLog.logNumber})`
                          : language === 'bn'
                          ? `ট্রিটমেন্ট লগ এডিট (${editingLog.logNumber})`
                          : `Edit Clinical Log (${editingLog.logNumber})`
                        : language === 'bn'
                        ? 'নতুন ক্লিনিক্যাল ট্রিটমেন্ট লগ যুক্ত করুন'
                        : 'New Clinical Treatment Log'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {language === 'bn'
                      ? 'ক্লিনিক্যাল চিকিৎসা এবং পেমেন্ট ক্লিয়ারেন্স সম্পূর্ণ আলাদাভাবে সংরক্ষিত হয়।'
                      : 'Clinical progress & payment clearance stay independent — patient care is never blocked by unpaid balances.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSavingLog}
                  onClick={() => setIsLogModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveLog} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  {formError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {editingLog?.isFinalized && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                        <Lock className="w-4 h-4 text-amber-700" />
                        <span>
                          {language === 'bn'
                            ? 'এই লগটি ডাক্তার দ্বারা স্বাক্ষরিত ও ফাইনালাইজড। পরিবর্তনের কারণ উল্লেখ করা আবশ্যিক।'
                            : 'This clinical record is signed and finalized. Enter an auditable amendment reason below.'}
                        </span>
                      </div>
                      <input
                        type="text"
                        required
                        value={amendmentReason}
                        onChange={(e) => setAmendmentReason(e.target.value)}
                        placeholder={
                          language === 'bn'
                            ? 'সংশোধনের কারণ লিখুন (যেমন: ফলো-আপ ডায়াগনোসিস আপডেট)...'
                            : 'Reason for amendment (e.g. Updated post-op diagnosis note)...'
                        }
                        className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  )}

                  {/* Row 1: Patient, Date, Appointment, Dentist, Assistant */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'রোগী নির্বাচন *' : 'Patient *'}
                      </label>
                      <select
                        required
                        disabled={Boolean(editingLog || scopedPatientId)}
                        value={fPatientId}
                        onChange={(e) => {
                          setFPatientId(e.target.value);
                          setFAppointmentId('');
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                      >
                        <option value="">-- Select Patient --</option>
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.phone})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ট্রিটমেন্টের তারিখ *' : 'Treatment Date *'}
                      </label>
                      <input
                        type="date"
                        required
                        value={fTreatmentDate}
                        onChange={(e) => setFTreatmentDate(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'অ্যাপয়েন্টমেন্ট রেফারেন্স' : 'Appointment Reference'}
                      </label>
                      <select
                        value={fAppointmentId}
                        onChange={(e) => setFAppointmentId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">{language === 'bn' ? 'সরাসরি ভিজিট / কোনোটি নয়' : 'Walk-in / None'}</option>
                        {patientAppointmentsForModal.map((ap) => (
                          <option key={ap.id} value={ap.id}>
                            {ap.date} {ap.time} — {ap.purpose}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'দায়িত্বপ্রাপ্ত ডেন্টিস্ট *' : 'Attending Dentist *'}
                      </label>
                      <select
                        required
                        value={fDentistId}
                        onChange={(e) => setFDentistId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {dentistsList.map((d) => (
                          <option key={d.uid} value={d.uid}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ডেন্টাল অ্যাসিস্ট্যান্ট (ঐচ্ছিক)' : 'Dental Assistant (Optional)'}
                      </label>
                      <select
                        value={fAssistantId}
                        onChange={(e) => setFAssistantId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">{language === 'bn' ? 'কেউ নয়' : 'None'}</option>
                        {assistantsList.map((a) => (
                          <option key={a.uid} value={a.uid}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ক্লিনিক্যাল স্ট্যাটাস *' : 'Clinical Status *'}
                      </label>
                      <select
                        value={fStatus}
                        onChange={(e) => setFStatus(e.target.value as ClinicalTreatmentStatus)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {(['Planned', 'Pending', 'In Progress', 'Completed', 'On Hold', 'Cancelled'] as ClinicalTreatmentStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {language === 'bn' ? CLINICAL_STATUS_META[st].labelBn : CLINICAL_STATUS_META[st].labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Interactive FDI Tooth Selector */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-700">
                        {language === 'bn' ? 'দাঁতের নম্বর নির্বাচন (FDI পদ্ধতি)' : 'FDI Tooth Number Selection'}
                      </span>
                      <div className="flex items-center gap-2 text-xs">
                        {fTeeth.length > 0 && (
                          <span className="font-mono font-bold text-blue-700">
                            Selected: {fTeeth.join(', ')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setFTeeth([])}
                          className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Upper Right (Q1)</span>
                        <div className="flex flex-wrap gap-1">
                          {FDI_UPPER_RIGHT.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleToothSelection(t)}
                              className={`w-7 h-7 rounded-lg font-mono text-[11px] font-bold border cursor-pointer transition ${
                                fTeeth.includes(t)
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Upper Left (Q2)</span>
                        <div className="flex flex-wrap gap-1">
                          {FDI_UPPER_LEFT.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleToothSelection(t)}
                              className={`w-7 h-7 rounded-lg font-mono text-[11px] font-bold border cursor-pointer transition ${
                                fTeeth.includes(t)
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Lower Right (Q4)</span>
                        <div className="flex flex-wrap gap-1">
                          {FDI_LOWER_RIGHT.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleToothSelection(t)}
                              className={`w-7 h-7 rounded-lg font-mono text-[11px] font-bold border cursor-pointer transition ${
                                fTeeth.includes(t)
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase text-slate-400">Lower Left (Q3)</span>
                        <div className="flex flex-wrap gap-1">
                          {FDI_LOWER_LEFT.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleToothSelection(t)}
                              className={`w-7 h-7 rounded-lg font-mono text-[11px] font-bold border cursor-pointer transition ${
                                fTeeth.includes(t)
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Category, Treatment Name, Diagnosis, Tooth Condition */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ট্রিটমেন্ট ক্যাটাগরি *' : 'Treatment Category *'}
                      </label>
                      <select
                        value={fCategory}
                        onChange={(e) => setFCategory(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {TREATMENT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ট্রিটমেন্টের নাম *' : 'Treatment Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={fTreatmentName}
                        onChange={(e) => setFTreatmentName(e.target.value)}
                        placeholder={language === 'bn' ? 'যেমন: রুট ক্যানেল (RCT) ও ক্রাউন' : 'e.g. Root Canal Therapy (Single Sitting)'}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ক্লিনিক্যাল ডায়াগনোসিস' : 'Clinical Diagnosis'}
                      </label>
                      <input
                        type="text"
                        value={fDiagnosis}
                        onChange={(e) => setFDiagnosis(e.target.value)}
                        placeholder="e.g. Irreversible Pulpitis #16"
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'দাঁতের অবস্থা (Tooth Condition)' : 'Tooth Condition'}
                      </label>
                      <input
                        type="text"
                        list="tooth-condition-presets"
                        value={fToothCondition}
                        onChange={(e) => setFToothCondition(e.target.value)}
                        placeholder="Select or type tooth condition..."
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <datalist id="tooth-condition-presets">
                        {TOOTH_CONDITIONS.map((tc) => (
                          <option key={tc} value={tc} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Row 3: Procedure, Materials, Anesthesia, Follow-Up */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'চিকিৎসা পদ্ধতি (Procedure)' : 'Treatment Procedure'}
                      </label>
                      <textarea
                        rows={2}
                        value={fProcedure}
                        onChange={(e) => setFProcedure(e.target.value)}
                        placeholder="Access opening, biomechanical preparation, obturation..."
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ব্যবহৃত উপকরণ (Materials Used)' : 'Materials Used'}
                      </label>
                      <textarea
                        rows={2}
                        value={fMaterials}
                        onChange={(e) => setFMaterials(e.target.value)}
                        placeholder="Gutta-percha, AH Plus sealer, 3M Z350 composite..."
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'অ্যানেস্থেশিয়া বিবরণ' : 'Anesthesia Details'}
                      </label>
                      <input
                        type="text"
                        value={fAnesthesia}
                        onChange={(e) => setFAnesthesia(e.target.value)}
                        placeholder="e.g. 2% Lidocaine with 1:80,000 Epinephrine (IANB)"
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'পরবর্তী ফলো-আপ তারিখ' : 'Follow-Up Date'}
                      </label>
                      <input
                        type="date"
                        value={fFollowUpDate}
                        onChange={(e) => setFFollowUpDate(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Row 4: Observations, Notes, Post-Op */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ক্লিনিক্যাল পর্যবেক্ষণ' : 'Clinical Observations'}
                      </label>
                      <textarea
                        rows={2}
                        value={fObservations}
                        onChange={(e) => setFObservations(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'ট্রিটমেন্ট নোট' : 'Treatment Notes'}
                      </label>
                      <textarea
                        rows={2}
                        value={fNotes}
                        onChange={(e) => setFNotes(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'চিকিৎসা-পরবর্তী নির্দেশনা' : 'Post-Treatment Instructions'}
                      </label>
                      <textarea
                        rows={2}
                        value={fPostInstructions}
                        onChange={(e) => setFPostInstructions(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* Optional Immediate Billing & Invoice Block (only when creating a new log) */}
                  {!editingLog && (
                    <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-emerald-700" />
                          {language === 'bn'
                            ? 'ঐচ্ছিক: ট্রিটমেন্ট ফি ও ইনভয়েস যুক্ত করুন (পরেও যুক্ত করা যাবে)'
                            : 'Optional: Link Treatment Fee & Invoice (Can also be billed later)'}
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fCreateInvoice}
                            onChange={(e) => setFCreateInvoice(e.target.checked)}
                            className="rounded border-emerald-300 text-emerald-600"
                          />
                          <span>{language === 'bn' ? 'অটো ইনভয়েস তৈরি করুন' : 'Auto-generate Invoice'}</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            {language === 'bn' ? 'মোট ট্রিটমেন্ট ফি (৳)' : 'Total Fee (৳)'}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={fTotalFee}
                            onChange={(e) => setFTotalFee(e.target.value)}
                            placeholder="e.g. 5000"
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                          />
                        </div>
                        {perms.canApproveDiscountsWaivers && (
                          <>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                {language === 'bn' ? 'ছাড় / ডিসকাউন্ট (৳)' : 'Discount (৳)'}
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={fDiscount}
                                onChange={(e) => setFDiscount(e.target.value)}
                                placeholder="0"
                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                {language === 'bn' ? 'ডিসকাউন্টের কারণ' : 'Discount Reason'}
                              </label>
                              <input
                                type="text"
                                value={fDiscountReason}
                                onChange={(e) => setFDiscountReason(e.target.value)}
                                placeholder="Privilege / Senior citizen"
                                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                              />
                            </div>
                          </>
                        )}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            {language === 'bn' ? 'পেমেন্টের শেষ তারিখ' : 'Payment Due Date'}
                          </label>
                          <input
                            type="date"
                            value={fDueDate}
                            onChange={(e) => setFDueDate(e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Staged Attachments Upload */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                        <Upload className="w-4 h-4 text-blue-600" />
                        {language === 'bn' ? 'ছবি, এক্স-রে বা ডকুমেন্ট সংযুক্ত করুন' : 'Attach Before/After Images, X-Rays or Documents'}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(['before_image', 'after_image', 'xray'] as AttachmentType[]).map((kind) => (
                          <label
                            key={kind}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-slate-700 cursor-pointer transition"
                          >
                            + {kind === 'before_image' ? 'Before Img' : kind === 'after_image' ? 'After Img' : 'X-Ray'}
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={(e) => handleStageFileChange(e, kind)}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                    {stagedFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {stagedFiles.map((sf, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1 text-xs"
                          >
                            <span className="font-bold text-blue-700 uppercase text-[10px]">
                              {sf.attachmentType.replace('_', ' ')}
                            </span>
                            <span className="truncate max-w-[150px]">{sf.fileName}</span>
                            <button
                              type="button"
                              onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Doctor Digital Signature / Approval */}
                  {canApproveSignature && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs font-extrabold text-blue-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fApproveSign}
                          onChange={(e) => setFApproveSign(e.target.checked)}
                          className="rounded border-blue-300 text-blue-600"
                        />
                        <span>
                          {language === 'bn'
                            ? 'ডাক্তারের ডিজিটাল স্বাক্ষর ও অনুমোদনসহ ফাইনালাইজ করুন'
                            : "Approve & Finalize with Doctor's Digital Signature"}
                        </span>
                      </label>
                      {fApproveSign && (
                        <input
                          type="text"
                          value={fSignatureText}
                          onChange={(e) => setFSignatureText(e.target.value)}
                          placeholder="Authorized Doctor Signature"
                          className="sm:w-64 bg-white border border-blue-200 rounded-xl px-3 py-1.5 text-xs font-semibold outline-none"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingLog}
                    onClick={() => setIsLogModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200/70 text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {language === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingLog}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white shadow-xs cursor-pointer"
                  >
                    {isSavingLog
                      ? language === 'bn'
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : editingLog
                      ? language === 'bn'
                        ? 'আপডেট সংরক্ষণ করুন'
                        : 'Save Changes'
                      : language === 'bn'
                      ? 'ক্লিনিক্যাল লগ সংরক্ষণ করুন'
                      : 'Save Clinical Log'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 2: ATTACH DOCUMENT / BEFORE-AFTER IMAGE */}
      {attModalLog && (
        <ModalPortal>
          <div
            onClick={() => !attSaving && setAttModalLog(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-auto"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-teal-600" />
                  <span>{language === 'bn' ? 'ফাইল / ছবি সংযুক্ত করুন' : 'Attach Clinical Document'}</span>
                </h3>
                <button type="button" onClick={() => setAttModalLog(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {attError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">
                  {attError}
                </div>
              )}

              <form onSubmit={handleUploadAttachmentSubmit} className="space-y-3.5">
                <div className="text-xs text-slate-500">
                  Log <strong className="font-mono text-slate-800">{attModalLog.logNumber}</strong> · {attModalLog.patientName}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Attachment Type</label>
                  <select
                    value={attType}
                    onChange={(e) => setAttType(e.target.value as AttachmentType)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  >
                    <option value="before_image">Before Treatment Photo</option>
                    <option value="after_image">After Treatment Photo</option>
                    <option value="xray">Dental X-Ray / OPG</option>
                    <option value="lab_report">Lab Report</option>
                    <option value="consent_form">Signed Consent Form</option>
                    <option value="other">Other Document</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Title</label>
                  <input
                    type="text"
                    value={attTitle}
                    onChange={(e) => setAttTitle(e.target.value)}
                    placeholder="e.g. Pre-op RVG Tooth #16"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Choose Image or PDF *</label>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        setAttError('');
                        const processed = await compressClinicalFile(file);
                        setAttFileData({ url: processed.dataUrl, mimeType: processed.mimeType, fileName: processed.fileName });
                        if (!attTitle) setAttTitle(file.name.replace(/\.[^.]+$/, ''));
                      } catch (err: any) {
                        setAttError(err?.message || 'File too large.');
                      }
                    }}
                    className="w-full text-xs border border-slate-200 rounded-xl p-2 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Notes</label>
                  <input
                    type="text"
                    value={attNotes}
                    onChange={(e) => setAttNotes(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setAttModalLog(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={attSaving}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-60 cursor-pointer"
                  >
                    {attSaving ? 'Uploading...' : 'Save Attachment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 3: CREATE TREATMENT FEE FOR LOG */}
      {feeModalLog && (
        <ModalPortal>
          <div
            onClick={() => !feeSaving && setFeeModalLog(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-auto"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  <span>{language === 'bn' ? 'ট্রিটমেন্ট ফি নির্ধারণ করুন' : 'Assign Treatment Fee'}</span>
                </h3>
                <button type="button" onClick={() => setFeeModalLog(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {feeErr && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">
                  {feeErr}
                </div>
              )}

              <form onSubmit={handleCreateFeeSubmit} className="space-y-3.5">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-0.5">
                  <div className="font-bold text-slate-800">{feeModalLog.treatmentName}</div>
                  <div className="text-slate-500">
                    {feeModalLog.patientName} · Log <span className="font-mono">{feeModalLog.logNumber}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Total Treatment Fee (৳) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={feeAmount}
                    onChange={(e) => setFeeAmount(e.target.value)}
                    placeholder="5000"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {perms.canApproveDiscountsWaivers && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Discount (৳)</label>
                      <input
                        type="number"
                        min={0}
                        value={feeDiscount}
                        onChange={(e) => setFeeDiscount(e.target.value)}
                        placeholder="0"
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Discount Reason</label>
                      <input
                        type="text"
                        value={feeDiscReason}
                        onChange={(e) => setFeeDiscReason(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Payment Due Date</label>
                  <input
                    type="date"
                    value={feeDueDate}
                    onChange={(e) => setFeeDueDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={feeMakeInvoice}
                    onChange={(e) => setFeeMakeInvoice(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Generate finalized invoice immediately</span>
                </label>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Billing Notes</label>
                  <input
                    type="text"
                    value={feeNotes}
                    onChange={(e) => setFeeNotes(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setFeeModalLog(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={feeSaving}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                  >
                    {feeSaving ? 'Saving...' : 'Create Fee Record'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 4: FULL CLINICAL LOG INSPECTOR + AMENDMENT HISTORY */}
      {inspectLog && (
        <ModalPortal>
          <div
            onClick={() => setInspectLog(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden my-auto"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <div>
                  <span className="font-mono text-xs font-bold text-blue-700">{inspectLog.logNumber}</span>
                  <h3 className="text-base font-extrabold text-slate-800">{inspectLog.treatmentName}</h3>
                </div>
                <button type="button" onClick={() => setInspectLog(null)} className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                  <div><span className="text-slate-400 block">Patient</span><strong>{inspectLog.patientName}</strong></div>
                  <div><span className="text-slate-400 block">Date</span><strong className="font-mono">{inspectLog.treatmentDate}</strong></div>
                  <div><span className="text-slate-400 block">Dentist</span><strong>{inspectLog.dentistName}</strong></div>
                  <div><span className="text-slate-400 block">FDI Teeth</span><strong className="font-mono">{inspectLog.toothNumberDisplay || 'General'}</strong></div>
                  <div><span className="text-slate-400 block">Category</span><strong>{inspectLog.treatmentCategory}</strong></div>
                  <div><span className="text-slate-400 block">Clinical Status</span><strong>{inspectLog.treatmentStatus}</strong></div>
                </div>

                {[
                  ['Clinical Diagnosis', canSeeConfidential ? inspectLog.clinicalDiagnosis : (inspectLog.clinicalDiagnosis ? 'Confidential clinical note (Restricted)' : '')],
                  ['Tooth Condition', inspectLog.toothCondition],
                  ['Procedure Performed', inspectLog.treatmentProcedure],
                  ['Materials Used', inspectLog.materialsUsed],
                  ['Anesthesia Details', inspectLog.anesthesiaDetails],
                  ['Clinical Observations', canSeeConfidential ? inspectLog.clinicalObservations : (inspectLog.clinicalObservations ? 'Confidential clinical observation (Restricted)' : '')],
                  ['Treatment Notes', canSeeConfidential ? inspectLog.treatmentNotes : (inspectLog.treatmentNotes ? 'Confidential — Authorized clinicians only' : '')],
                  ['Post-Treatment Instructions', inspectLog.postTreatmentInstructions],
                  ['Follow-up Date', inspectLog.followUpDate],
                ]
                  .filter(([, val]) => Boolean(val))
                  .map(([label, val]) => (
                    <div key={String(label)} className="border-b border-slate-100 pb-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">{label}</span>
                      <p className="text-slate-800 mt-0.5">{val}</p>
                    </div>
                  ))}

                {/* Collaborating Specialists on this Treatment Log */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-extrabold uppercase text-slate-600 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      <span>{language === 'bn' ? 'সহযোগী বিশেষজ্ঞ ডক্টরবৃন্দ' : 'Collaborating Specialists & Co-Performers'}</span>
                    </h4>
                  </div>

                  {treatmentCollaborators.filter((c) => c.treatmentLogId === inspectLog.id).length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      {language === 'bn' ? 'অতিরিক্ত কোনো সহযোগী ডক্টর যুক্ত নেই।' : 'No additional collaborating doctors assigned.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {treatmentCollaborators
                        .filter((c) => c.treatmentLogId === inspectLog.id)
                        .map((c) => (
                          <div key={c.id} className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-800">{c.doctorName}</span>
                              {c.responsibilityNotes && (
                                <p className="text-[11px] text-slate-500">{c.responsibilityNotes}</p>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold whitespace-nowrap">
                              {c.role}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}

                  {canCreateOrEdit && doctors.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200/70">
                      <select
                        value={collabDoctorId}
                        onChange={(e) => setCollabDoctorId(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs outline-none"
                      >
                        <option value="">{language === 'bn' ? 'ডক্টর নির্বাচন করুন' : 'Select Doctor...'}</option>
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>{d.fullName} ({d.specialization})</option>
                        ))}
                      </select>
                      <select
                        value={collabRole}
                        onChange={(e) => setCollabRole(e.target.value as any)}
                        className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs outline-none"
                      >
                        <option value="Assisting Specialist">Assisting Specialist</option>
                        <option value="Consultant">Consultant</option>
                        <option value="Primary Performer">Primary Performer</option>
                      </select>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={collabNotes}
                          onChange={(e) => setCollabNotes(e.target.value)}
                          placeholder="Responsibility note"
                          className="flex-1 min-w-0 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs outline-none"
                        />
                        <button
                          type="button"
                          disabled={collabSaving || !collabDoctorId}
                          onClick={async () => {
                            const docObj = doctors.find((d) => d.id === collabDoctorId);
                            if (!docObj) return;
                            setCollabSaving(true);
                            try {
                              await addTreatmentCollaborator({
                                treatmentLogId: inspectLog.id,
                                patientId: inspectLog.patientId,
                                doctorId: docObj.id,
                                doctorName: docObj.fullName,
                                role: collabRole,
                                responsibilityNotes: collabNotes.trim(),
                              });
                              setCollabDoctorId('');
                              setCollabNotes('');
                              showBanner('success', language === 'bn' ? 'সহযোগী ডক্টর যুক্ত হয়েছে।' : 'Collaborating specialist added.');
                            } catch (err: any) {
                              showBanner('error', err?.message || 'Failed to add collaborator.');
                            } finally {
                              setCollabSaving(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          {collabSaving ? '...' : '+ Add'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {inspectLog.doctorApproval?.approved && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-blue-900 font-bold">
                      <FileCheck2 className="w-4 h-4 text-blue-700" />
                      <span>Digitally Approved by {inspectLog.doctorApproval.signatureText || inspectLog.doctorApproval.approvedByName}</span>
                    </div>
                    <span className="font-mono text-[10px] text-blue-700">
                      {inspectLog.doctorApproval.approvedAt?.slice(0, 10)}
                    </span>
                  </div>
                )}

                {inspectLog.amendmentHistory && inspectLog.amendmentHistory.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h4 className="text-[11px] font-extrabold uppercase text-slate-500">Amendment Audit Trail</h4>
                    {inspectLog.amendmentHistory.map((am, i) => (
                      <div key={i} className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 text-[11px]">
                        <div className="font-bold text-amber-900">
                          {am.amendedByName} · <span className="font-mono">{am.amendedAt.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                        <div className="text-amber-800">Reason: {am.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 5: IMAGE / DOCUMENT LIGHTBOX */}
      {lightboxAtt && (
        <ModalPortal>
          <div
            onClick={() => setLightboxAtt(null)}
            className="fixed inset-0 z-[115] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl"
            >
              <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold uppercase text-blue-600">
                    {lightboxAtt.attachmentType.replace('_', ' ')}
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-800">{lightboxAtt.title}</h4>
                </div>
                <button type="button" onClick={() => setLightboxAtt(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 bg-slate-950 flex items-center justify-center overflow-auto max-h-[75vh]">
                {lightboxAtt.mimeType?.startsWith('image/') ? (
                  <img src={lightboxAtt.url} alt={lightboxAtt.title} className="max-w-full max-h-[70vh] object-contain rounded-lg" />
                ) : (
                  <div className="text-center p-8 text-white space-y-3">
                    <FileText className="w-12 h-12 mx-auto text-slate-300" />
                    <p className="text-sm font-bold">{lightboxAtt.fileName}</p>
                    <a
                      href={lightboxAtt.url}
                      download={lightboxAtt.fileName || 'clinical-document'}
                      className="inline-block px-4 py-2 bg-blue-600 rounded-xl text-xs font-bold text-white"
                    >
                      Download Document
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
