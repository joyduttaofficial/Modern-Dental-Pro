import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Patient, Treatment, Prescription, Appointment, AttachmentType, TreatmentLogAttachment } from '../types';
import { 
  Plus, 
  Search, 
  User, 
  Phone, 
  Heart, 
  Trash2, 
  FileText, 
  PlusCircle, 
  X, 
  Activity, 
  FileSpreadsheet,
  Stethoscope,
  AlertTriangle,
  CheckSquare,
  AlertCircle,
  CheckCircle2,
  Banknote,
  Image as ImageIcon,
  Upload,
  Shield,
  Printer,
  Clock,
  Check,
  CalendarDays,
  MapPin
} from 'lucide-react';
import { ModalPortal, ConfirmDialog } from './ModalPortal';
import { compressClinicalFile, formatBDT, fromPaisa, getEffectivePermissions, getTodayLocalDate, printHtmlViaIframe, toPaisa } from '../utils/clinicalBilling';
import {
  buildPatientPaymentReceiptHtml,
  collectTreatmentDuePayment,
  getConfiguredPaymentMethods,
  getConfiguredQuickTreatmentPresets,
  getConfiguredTreatmentStatuses,
  getTreatmentDue,
  isTreatmentStatusCompleted,
  recordTreatmentWithPayment,
} from '../utils/treatmentPaymentSync';
import {
  computeDoctorVisitSummary,
  doesRecordMatchPatient,
  findPatientByPhone,
  getNextFollowUpForPatient,
  normalizePhoneNumber,
} from '../utils/patientProfile';
import { formatTime12h } from './AppointmentSlotPicker';

interface PatientsProps {
  selectedPatientId?: string;
  setSelectedPatientId: (id: string | undefined) => void;
  setActiveTab: (tab: string) => void;
}

type PatientProfileTab =
  | 'overview'
  | 'treatments'
  | 'payments'
  | 'dentalChart'
  | 'prescriptions'
  | 'medicalHistory'
  | 'documents';

export const Patients: React.FC<PatientsProps> = ({ selectedPatientId, setSelectedPatientId, setActiveTab }) => {
  const { 
    patients, 
    treatments, 
    transactions,
    prescriptions, 
    appointments,
    clinicalLogs,
    treatmentAttachments,
    doctors,
    clinicSettings,
    activeBranchId,
    addPatient, 
    deletePatient, 
    addTreatment,
    updateTreatment,
    addTransaction,
    addTreatmentAttachment,
    language, 
    t,
    currentUser
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [activeTabSection, setActiveTabSection] = useState<PatientProfileTab>('overview');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTreatmentModalOpen, setIsTreatmentModalOpen] = useState(false);
  const [selectedTooth, setSelectedTooth] = useState<string>('');
  const [docFilterType, setDocFilterType] = useState<string>('all');
  const [docUploadLogId, setDocUploadLogId] = useState<string>('');
  const [docUploadType, setDocUploadType] = useState<AttachmentType>('xray');
  const [docUploadTitle, setDocUploadTitle] = useState('');
  const [docUploading, setDocUploading] = useState(false);
  const [lightboxDoc, setLightboxDoc] = useState<TreatmentLogAttachment | null>(null);
  const [treatmentListFilter, setTreatmentListFilter] = useState<'all' | 'active' | 'completed' | 'due'>('all');

  // Auto-open and save patient file logic for smooth doctor sessions
  useEffect(() => {
    if (selectedPatientId) {
      localStorage.setItem('last_viewed_patient_id', selectedPatientId);
    }
  }, [selectedPatientId]);

  useEffect(() => {
    const presetPatient = localStorage.getItem('preset_prescription_patient');
    if (presetPatient) {
      try {
        const parsed = JSON.parse(presetPatient);
        if (parsed && parsed.id) {
          setSelectedPatientId(parsed.id);
          localStorage.removeItem('preset_prescription_patient');
          return;
        }
      } catch (e) {}
    }

    if (!selectedPatientId && patients.length > 0) {
      const todayStr = getTodayLocalDate();
      const todayAppointments = appointments.filter(a => a.date === todayStr);
      
      if (todayAppointments.length > 0) {
        const activeApp = todayAppointments.find(a => a.status === 'Scheduled') || todayAppointments[0];
        if (activeApp && activeApp.patientId && patients.some(p => p.id === activeApp.patientId)) {
          setSelectedPatientId(activeApp.patientId);
          return;
        }
      }

      const lastViewedId = localStorage.getItem('last_viewed_patient_id');
      if (lastViewedId && patients.some(p => p.id === lastViewedId)) {
        setSelectedPatientId(lastViewedId);
      }
    }
  }, [selectedPatientId, appointments, patients, setSelectedPatientId]);

  // Patient Outstanding Dues & Payment Collection states
  const [isReceiveDueModalOpen, setIsReceiveDueModalOpen] = useState(false);
  const [dueReceiveAmount, setDueReceiveAmount] = useState('');
  const [duePaymentMethod, setDuePaymentMethod] = useState<string>('Cash');
  const [dueTargetTreatmentId, setDueTargetTreatmentId] = useState<string>('');
  const [dueSplitMap, setDueSplitMap] = useState<Record<string, string>>({});
  const [dueNote, setDueNote] = useState('');
  const [isSubmittingDue, setIsSubmittingDue] = useState(false);
  const [patientFormError, setPatientFormError] = useState('');
  const [treatmentFormError, setTreatmentFormError] = useState('');
  const [dueFormError, setDueFormError] = useState('');
  const [pageFeedback, setPageFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const configuredStatuses = getConfiguredTreatmentStatuses(clinicSettings);
  const configuredPaymentMethods = getConfiguredPaymentMethods(clinicSettings);
  const configuredQuickPresets = getConfiguredQuickTreatmentPresets(clinicSettings);

  const formatStatusLabel = (status: string) => {
    if (status === 'Completed') return t('completed');
    if (status === 'In Progress') return t('inProgress');
    if (status === 'Planned') return t('planned');
    return status;
  };

  const showFeedback = (type: 'success' | 'error', msg: string) => {
    setPageFeedback({ type, msg });
    setTimeout(() => setPageFeedback(null), 3500);
  };

  // New Patient Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [address, setAddress] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [allergies, setAllergies] = useState('');
  const [dentalHistory, setDentalHistory] = useState('');
  const [primaryDoctorId, setPrimaryDoctorId] = useState('');
  const [medicalConditions, setMedicalConditions] = useState<string[]>([]);

  // New Treatment Form state
  const [treatmentName, setTreatmentName] = useState('');
  const [cost, setCost] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [treatmentPaymentMethod, setTreatmentPaymentMethod] = useState<string>('Cash');
  const [treatmentDoctorId, setTreatmentDoctorId] = useState('');
  const [treatmentStatus, setTreatmentStatus] = useState<string>('Completed');
  const [treatmentNotes, setTreatmentNotes] = useState('');

  // Medical History Presets
  const medicalPresets = [
    { id: 'diabetes', bn: 'ডায়াবেটিস (Diabetes)', en: 'Diabetes' },
    { id: 'hypertension', bn: 'উচ্চ রক্তচাপ (Hypertension)', en: 'Hypertension' },
    { id: 'cardiac', bn: 'হৃদরোগ (Cardiac History)', en: 'Heart Disease' },
    { id: 'allergy', bn: 'ওষুধে অ্যালার্জি (Drug Allergy)', en: 'Drug Allergy' },
    { id: 'asthma', bn: 'হাপানি (Asthma)', en: 'Asthma' },
    { id: 'bleeding', bn: 'অত্যধিক রক্তক্ষরণ সমস্যা (Bleeding Disorder)', en: 'Bleeding Disorder' }
  ];

  // Dental Tooth Number options (universal number scheme)
  const teethUpper = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28'];
  const teethLower = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38'];

  // Permissions check
  const effPerms = getEffectivePermissions(currentUser);
  const canManage = effPerms.canManagePatients;
  const canTreat = effPerms.canManageTreatments;
  const canCollectPayment = Boolean(
    effPerms.canRecordPayments || effPerms.canManageTransactions || currentUser?.role === 'receptionist'
  );
  const canViewClinical = effPerms.canViewConfidentialClinicalNotes;

  // Filter patients (supports name, phone with normalized digits/Bengali digits, patientCode, address)
  const filteredPatients = patients.filter(patient => {
    const term = searchTerm.toLowerCase();
    const normTerm = normalizePhoneNumber(searchTerm);
    const patientNormPhone = patient.normalizedPhone || normalizePhoneNumber(patient.phone);
    return (
      patient.name.toLowerCase().includes(term) ||
      patient.phone.includes(term) ||
      Boolean(normTerm && patientNormPhone.includes(normTerm)) ||
      (patient.patientCode && patient.patientCode.toLowerCase().includes(term)) ||
      (patient.address && patient.address.toLowerCase().includes(term))
    );
  });

  const activePatient = patients.find(p => p.id === selectedPatientId);
  const patientTreatments = activePatient
    ? treatments
        .filter(t => t.patientId === activePatient.id)
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    : [];
  const patientPrescriptions = activePatient
    ? prescriptions
        .filter(p => doesRecordMatchPatient(activePatient, p))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    : [];
  const patientAppointments = activePatient
    ? appointments
        .filter(a => doesRecordMatchPatient(activePatient, a))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    : [];
  const patientClinicalLogs = activePatient
    ? clinicalLogs.filter(l => doesRecordMatchPatient(activePatient, l))
    : [];
  const patientDocs = activePatient
    ? treatmentAttachments.filter(a => a.patientId === activePatient.id)
    : [];

  // Unified visit summary per doctor & upcoming follow-up date
  const visitSummary = activePatient
    ? computeDoctorVisitSummary(
        activePatient,
        patientAppointments,
        patientTreatments,
        patientClinicalLogs,
        patientPrescriptions,
        doctors
      )
    : { totalUniqueVisits: 0, totalRecordsCount: 0, doctors: [] };
  const todayLocalDate = getTodayLocalDate();
  const nextFollowUp = activePatient
    ? getNextFollowUpForPatient(patientAppointments, patientPrescriptions, todayLocalDate)
    : null;

  // Unified Patient Billing Totals
  const totalBillCost = fromPaisa(patientTreatments.reduce((sum, t) => sum + toPaisa(t.cost), 0));
  const totalPaidSum = fromPaisa(patientTreatments.reduce((sum, t) => sum + toPaisa(t.paidAmount), 0));
  const totalDueAmount = Math.max(0, fromPaisa(toPaisa(totalBillCost) - toPaisa(totalPaidSum)));

  const handleToggleCondition = (conditionName: string) => {
    if (medicalConditions.includes(conditionName)) {
      setMedicalConditions(medicalConditions.filter(c => c !== conditionName));
    } else {
      setMedicalConditions([...medicalConditions, conditionName]);
    }
  };

  const isToothSelected = (tooth: string) => {
    return selectedTooth
      .split(',')
      .map(t => t.trim())
      .filter(Boolean)
      .includes(tooth);
  };

  const handleToggleTooth = (tooth: string) => {
    const currentTeeth = selectedTooth
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    
    if (currentTeeth.includes(tooth)) {
      const updated = currentTeeth.filter(t => t !== tooth);
      setSelectedTooth(updated.join(', '));
    } else {
      const updated = [...currentTeeth, tooth].sort((a, b) => Number(a) - Number(b));
      setSelectedTooth(updated.join(', '));
    }
  };

  const handleSelectUpperJaw = () => {
    setSelectedTooth(teethUpper.join(', '));
  };

  const handleSelectLowerJaw = () => {
    setSelectedTooth(teethLower.join(', '));
  };

  const handleClearTeeth = () => {
    setSelectedTooth('');
  };

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setPatientFormError('');
    if (!name.trim() || !phone.trim() || !age) {
      setPatientFormError(language === 'bn' ? 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং বয়স দিন!' : 'Please fill patient name, phone and age!');
      return;
    }

    const existingByPhone = findPatientByPhone(patients, phone);
    if (existingByPhone) {
      setPatientFormError(
        language === 'bn'
          ? `এই মোবাইল নম্বর (${existingByPhone.phone}) দিয়ে ইতিমধ্যেই "${existingByPhone.name}"-এর প্রোফাইল তৈরি আছে। নতুন প্রোফাইল না খুলে নিচের বাটন থেকে বিদ্যমান প্রোফাইলটি খুলুন।`
          : `A unified profile for "${existingByPhone.name}" already exists with phone ${existingByPhone.phone}. Open the existing profile instead of creating a duplicate.`
      );
      return;
    }

    try {
      const assignedDoc = doctors.find((d) => d.id === primaryDoctorId);
      const patientData = {
        name: name.trim(),
        phone: phone.trim(),
        age: parseInt(age, 10),
        gender,
        address: address.trim(),
        bloodGroup,
        allergies: allergies.trim(),
        dentalHistory: dentalHistory.trim(),
        primaryDoctorId: assignedDoc?.id || '',
        primaryDoctorName: assignedDoc?.fullName || '',
        medicalHistory: medicalConditions,
        createdBy: currentUser?.uid || 'default'
      };

      const newId = await addPatient(patientData);
      setIsAddModalOpen(false);
      setSelectedPatientId(newId);
      // Reset form
      setName('');
      setPhone('');
      setAge('');
      setAddress('');
      setBloodGroup('O+');
      setAllergies('');
      setDentalHistory('');
      setPrimaryDoctorId('');
      setMedicalConditions([]);
      showFeedback('success', language === 'bn' ? 'নতুন রোগী সফলভাবে নিবন্ধিত হয়েছে!' : 'Patient registered successfully!');
    } catch (err: any) {
      console.error(err);
      setPatientFormError(
        err?.message || (language === 'bn' ? 'রোগী নিবন্ধনে সমস্যা হয়েছে!' : 'Failed to register patient.')
      );
    }
  };

  const handleAddTreatmentRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setTreatmentFormError('');
    if (!activePatient) return;
    if (!treatmentName.trim()) {
      setTreatmentFormError(language === 'bn' ? 'ট্রিটমেন্টের নাম দিন!' : 'Please provide treatment type!');
      return;
    }

    const numCost = Number(cost) || 0;
    const numPaid = Number(paidAmount) || 0;
    if (numCost > 0 && numPaid > numCost) {
      setTreatmentFormError(
        language === 'bn'
          ? 'জমা টাকা মোট বিলের চেয়ে বেশি হতে পারবে না।'
          : 'Paid amount cannot exceed treatment fee.'
      );
      return;
    }

    const assignedDoc = doctors.find(
      (d) =>
        d.id ===
        (treatmentDoctorId ||
          currentUser?.linkedDoctorId ||
          activePatient.primaryDoctorId)
    );

    try {
      await recordTreatmentWithPayment({
        addTreatment,
        addTransaction,
        patient: activePatient,
        treatmentName: treatmentName.trim(),
        toothNumber: selectedTooth,
        notes: treatmentNotes,
        cost: numCost,
        paidNow: numPaid,
        paymentMethod: treatmentPaymentMethod,
        status: treatmentStatus,
        doctorId: assignedDoc?.id || currentUser?.linkedDoctorId || '',
        doctorName: assignedDoc?.fullName || currentUser?.name || 'Doctor',
        branchId: activePatient.branchId || activeBranchId || 'branch_main',
        currentUser,
        language,
      });

      setIsTreatmentModalOpen(false);
      setTreatmentName('');
      setCost('');
      setPaidAmount('');
      setTreatmentPaymentMethod(configuredPaymentMethods[0] || 'Cash');
      setSelectedTooth('');
      setTreatmentNotes('');
      showFeedback('success', language === 'bn' ? 'ট্রিটমেন্ট এবং পেমেন্ট সফলভাবে সংরক্ষিত হয়েছে!' : 'Treatment and payment saved!');
    } catch (err) {
      console.error(err);
      setTreatmentFormError(language === 'bn' ? 'ট্রিটমেন্ট সংরক্ষণে সমস্যা হয়েছে!' : 'Failed to save treatment record.');
    }
  };

  const openPatientTreatmentModal = () => {
    setTreatmentFormError('');
    setTreatmentStatus(
      configuredStatuses.includes('Completed')
        ? 'Completed'
        : configuredStatuses[0] || 'Completed'
    );
    setTreatmentPaymentMethod(configuredPaymentMethods[0] || 'Cash');
    setIsTreatmentModalOpen(true);
  };

  const confirmDeletePatient = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    try {
      await deletePatient(id);
      setSelectedPatientId(undefined);
      showFeedback('success', language === 'bn' ? 'রোগীর প্রোফাইল ডিলিট করা হয়েছে।' : 'Patient profile deleted.');
    } catch (err) {
      console.error(err);
      showFeedback('error', language === 'bn' ? 'রোগী ডিলিট করতে সমস্যা হয়েছে!' : 'Failed to delete patient.');
    }
  };

  const buildFifoSplitMap = (amountNum: number): Record<string, string> => {
    const unpaid = patientTreatments
      .map((t) => ({ t, duePaisa: Math.max(0, toPaisa(t.cost) - toPaisa(t.paidAmount)) }))
      .filter((item) => item.duePaisa > 0)
      .sort((a, b) => (a.t.date || '').localeCompare(b.t.date || ''));
    let remaining = Math.max(0, toPaisa(amountNum));
    const next: Record<string, string> = {};
    unpaid.forEach((item) => {
      if (remaining <= 0) {
        next[item.t.id] = '';
        return;
      }
      const alloc = Math.min(remaining, item.duePaisa);
      next[item.t.id] = alloc > 0 ? String(fromPaisa(alloc)) : '';
      remaining -= alloc;
    });
    return next;
  };

  const openReceiveDueModal = (targetTreatment?: Treatment) => {
    setDueFormError('');
    setDueNote('');
    setDuePaymentMethod(configuredPaymentMethods[0] || 'Cash');
    if (targetTreatment) {
      setDueTargetTreatmentId(targetTreatment.id);
      const tDue = getTreatmentDue(targetTreatment);
      setDueReceiveAmount(String(tDue));
      setDueSplitMap({});
    } else {
      setDueTargetTreatmentId('');
      setDueReceiveAmount(totalDueAmount > 0 ? String(totalDueAmount) : '');
      setDueSplitMap(totalDueAmount > 0 ? buildFifoSplitMap(totalDueAmount) : {});
    }
    setIsReceiveDueModalOpen(true);
  };

  const executeCollectDue = async (shouldPrint: boolean) => {
    setDueFormError('');
    if (!activePatient || !dueReceiveAmount) return;
    const amountToApply = Number(dueReceiveAmount);
    if (isNaN(amountToApply) || amountToApply <= 0) {
      setDueFormError(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকা দিন!' : 'Please enter a valid payment amount!');
      return;
    }

    const unpaidList = patientTreatments.filter((t) => getTreatmentDue(t) > 0);
    const useCustomSplit = !dueTargetTreatmentId && unpaidList.length >= 2 && Object.keys(dueSplitMap).length > 0;
    const customAllocations = useCustomSplit
      ? unpaidList
          .map((t) => ({ treatmentId: t.id, amount: Number(dueSplitMap[t.id] || 0) }))
          .filter((a) => !Number.isNaN(a.amount) && a.amount > 0)
      : undefined;

    setIsSubmittingDue(true);
    try {
      const result = await collectTreatmentDuePayment({
        treatments,
        updateTreatment,
        addTransaction,
        patientId: activePatient.id,
        patientName: activePatient.name,
        amount: amountToApply,
        paymentMethod: duePaymentMethod,
        note: dueNote,
        targetTreatmentId: dueTargetTreatmentId || undefined,
        customAllocations,
        branchId: activePatient.branchId || activeBranchId || 'branch_main',
        currentUser,
        language,
      });

      if (shouldPrint) {
        const updatedSnapshot = patientTreatments.map((t) => {
          if (dueTargetTreatmentId && t.id !== dueTargetTreatmentId) return t;
          return t;
        });
        const html = buildPatientPaymentReceiptHtml({
          clinicSettings,
          patient: activePatient,
          treatments: updatedSnapshot,
          paymentAmount: result.appliedAmount,
          paymentMethod: duePaymentMethod,
          paymentDate: getTodayLocalDate(),
          receiptNo: result.receiptCode,
          receivedBy: currentUser?.name || 'Reception',
          note: dueNote,
          language,
        });
        printHtmlViaIframe(html);
      }

      setIsReceiveDueModalOpen(false);
      setDueReceiveAmount('');
      setDueTargetTreatmentId('');
      setDueSplitMap({});
      setDueNote('');
      showFeedback(
        'success',
        language === 'bn'
          ? `${formatBDT(result.appliedAmount)} বকেয়া পেমেন্ট গ্রহণ ও আয় রিপোর্টে যুক্ত হয়েছে!`
          : `${formatBDT(result.appliedAmount)} collected & recorded in Income Report!`
      );
    } catch (err: any) {
      console.error(err);
      setDueFormError(err?.message || (language === 'bn' ? 'ত্রুটি ঘটেছে, আবার চেষ্টা করুন।' : 'Error receiving due, please try again.'));
    } finally {
      setIsSubmittingDue(false);
    }
  };

  const handleReceiveDue = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeCollectDue(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 font-sans">
      
      {/* 1. Left side column - Patients list & Search */}
      <div className="lg:col-span-1 glass-card p-5 flex flex-col h-[700px] rounded-3xl border border-white/60">
        
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center">
              <User className="w-5 h-5 mr-1.5 text-blue-600" />
              {language === 'bn' ? 'রোগী তালিকা' : 'Registered Patients'}
            </h2>
            <span className="text-[11px] text-slate-400 font-semibold">
              {language === 'bn' ? `মোট: ${patients.length} জন` : `Total: ${patients.length} patient(s)`}
            </span>
          </div>

          {canManage && (
            <button
              id="btn-open-patient-modal"
              onClick={() => {
                setPatientFormError('');
                setIsAddModalOpen(true);
              }}
              className="bg-blue-605 hover:bg-blue-700 text-white p-2 rounded-xl flex items-center justify-center transition shadow-lg shadow-blue-200/30 font-bold cursor-pointer"
              title={t('addPatient')}
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>

        {pageFeedback && (
          <div className={`mb-3 px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border ${
            pageFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}>
            {pageFeedback.type === 'success' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
            <span>{pageFeedback.msg}</span>
          </div>
        )}

        {/* Search */}
        <div className="relative mb-4">
          <input
            id="patient-search-input"
            type="text"
            placeholder={t('search')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white/45 border border-white/65 rounded-xl pl-9 pr-4 py-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
          />
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
        </div>

        {/* List items block */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {filteredPatients.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs font-semibold">
              {t('noData')}
            </div>
          ) : (
            filteredPatients.map(patient => (
              <div 
                key={patient.id}
                id={`patient-card-${patient.id}`}
                onClick={() => setSelectedPatientId(patient.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition flex justify-between items-center ${
                  selectedPatientId === patient.id 
                    ? 'border-blue-500 bg-blue-105/50 shadow-xs' 
                    : 'border-white/50 hover:border-slate-350 bg-white/35 backdrop-blur-xs'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-800 text-xs truncate">{patient.name}</h4>
                    <span className="text-[9px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded shrink-0">
                      {patient.patientCode || patient.id.substring(0, 6).toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 font-semibold mt-0.5 flex items-center">
                    <Phone className="w-3 h-3 mr-1 text-slate-450" />
                    {patient.phone}
                  </p>
                  <p className="text-[10px] text-slate-450 font-semibold mt-0.5">
                    {language === 'bn' ? `${patient.age} বছর` : `${patient.age} yrs`} • {patient.gender === 'Male' || patient.gender === 'পুরুষ' ? (language === 'bn' ? 'পুরুষ' : 'Male') : (language === 'bn' ? 'মহিলা' : 'Female')}
                    {patient.primaryDoctorName ? ` • Dr. ${patient.primaryDoctorName.replace(/^Dr\.\s*/i, '')}` : ''}
                  </p>
                </div>
                
                {patient.medicalHistory && patient.medicalHistory.length > 0 && (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 mr-2 shrink-0" title="Medical Risk Alert" />
                )}
                
                <span className="text-[10px] font-bold text-slate-500 bg-white/50 border border-white/60 px-2 py-0.5 rounded-md uppercase">
                  {patient.bloodGroup || 'O+'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 2. Right side column: Patient Details & Case File / Clinical Report Dashboard */}
      <div className="lg:col-span-2 h-[700px] flex flex-col">
        {!activePatient ? (
          <div className="flex-1 glass-card border border-white/60 rounded-3xl flex flex-col items-center justify-center text-center p-8 shadow-sm">
            <div className="w-16 h-16 bg-white/40 border border-white/50 text-blue-500 rounded-2xl flex items-center justify-center mb-3 shadow-xs">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h3 className="font-bold text-slate-800 text-sm">{language === 'bn' ? 'পেশেন্ট ও রিপোর্ট ওভারভিউ' : 'Patient Clinical Record System'}</h3>
          </div>
        ) : (
          <div className="glass-card p-6 flex flex-col h-full overflow-y-auto space-y-6 rounded-3xl border border-white/60 shadow-sm">
            
            {/* Clinical Detail Header */}
            <div className="flex max-sm:flex-col justify-between items-start border-b border-white/30 pb-5 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-blue-105 text-blue-800 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border border-blue-200/40">
                    ID: {activePatient.patientCode || activePatient.id.substring(0, 6).toUpperCase()}
                  </span>
                  {activePatient.primaryDoctorName && (
                    <span className="bg-teal-50 text-teal-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-teal-200/60">
                      Primary: Dr. {activePatient.primaryDoctorName.replace(/^Dr\.\s*/i, '')}
                    </span>
                  )}
                  <span className="text-[10px] font-bold text-slate-400">
                    {language === 'bn' ? 'নিবন্ধক:' : 'Registered by'} {activePatient.createdByName || 'Doctor'}
                  </span>
                </div>
                <h1 className="text-xl font-extrabold text-slate-800 tracking-tight mt-1">
                  {activePatient.name}
                </h1>
                <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex items-center"><Phone className="w-3.5 h-3.5 mr-1 text-blue-605" /> {activePatient.phone}</span>
                  <span className="flex items-center"><MapPin className="w-3.5 h-3.5 mr-1 text-slate-400" /> {activePatient.address || (language === 'bn' ? 'ঠিকানা নেই' : 'No address')}</span>
                  <span className="flex items-center"><CalendarDays className="w-3.5 h-3.5 mr-1 text-slate-400" /> {activePatient.registeredAt}</span>
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0 self-end">
                {canManage && (
                  <button
                    id="btn-delete-active-patient"
                    onClick={() => setDeleteConfirmId(activePatient.id)}
                    className="p-2 border border-white/60 text-rose-500 hover:bg-rose-50/50 rounded-xl transition cursor-pointer"
                    title={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                
                {canTreat && (
                  <button
                    id="btn-add-treatment-shortcut"
                    onClick={openPatientTreatmentModal}
                    className="bg-blue-605/10 hover:bg-blue-605/20 text-blue-750 font-bold border border-blue-200/20 text-xs px-3 py-2 rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>{language === 'bn' ? '+ ট্রিটমেন্ট' : '+ Treatment'}</span>
                  </button>
                )}

                <button
                  id="btn-prescribe-shortcut"
                  onClick={() => {
                    localStorage.setItem('preset_prescription_patient', JSON.stringify({
                      id: activePatient.id,
                      name: activePatient.name,
                      phone: activePatient.phone,
                      age: activePatient.age,
                      gender: activePatient.gender
                    }));
                    setActiveTab('prescriptions');
                  }}
                  className="bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-805 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center space-x-1.5 transition shadow-md shadow-blue-250/20 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileText className="w-4 h-4" />
                  <span>{language === 'bn' ? '+ প্রেসক্রিপশন' : '+ Prescription'}</span>
                </button>
              </div>
            </div>

            {/* 7-Tab Clean Patient Profile Navigation Bar */}
            <div className="flex border-b border-slate-100 pb-0.5 gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'overview', labelBn: 'একনজরে (Overview)', labelEn: 'Overview', icon: User },
                  { id: 'treatments', labelBn: 'ট্রিটমেন্ট তালিকা', labelEn: 'Treatments', icon: Stethoscope },
                  { id: 'payments', labelBn: 'পেমেন্ট ও বকেয়া', labelEn: 'Payments & Due', icon: Banknote },
                  { id: 'dentalChart', labelBn: 'দাঁতের ম্যাপ (FDI)', labelEn: 'Dental Chart', icon: Activity },
                  { id: 'prescriptions', labelBn: 'প্রেসক্রিপশন', labelEn: 'Prescriptions', icon: FileText },
                  { id: 'medicalHistory', labelBn: 'মেডিকেল হিস্ট্রি', labelEn: 'Medical History', icon: Heart },
                  { id: 'documents', labelBn: 'ডকুমেন্টস ও এক্স-রে', labelEn: 'Documents', icon: ImageIcon },
                ] as { id: PatientProfileTab; labelBn: string; labelEn: string; icon: any }[]
              ).map((tabItem) => {
                const TabIcon = tabItem.icon;
                const active = activeTabSection === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    id={`tab-btn-patient-${tabItem.id}`}
                    type="button"
                    onClick={() => setActiveTabSection(tabItem.id)}
                    className={`pb-2.5 px-2.5 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                      active ? 'text-blue-600 font-extrabold' : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <TabIcon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span>{language === 'bn' ? tabItem.labelBn : tabItem.labelEn}</span>
                    {tabItem.id === 'prescriptions' && patientPrescriptions.length > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 text-[9px] font-extrabold rounded-full bg-indigo-50 text-indigo-700 tabular-nums">
                        {patientPrescriptions.length}
                      </span>
                    )}
                    {tabItem.id === 'payments' && totalDueAmount > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.5 text-[9px] font-extrabold rounded-full bg-rose-100 text-rose-700 tabular-nums">
                        {formatBDT(totalDueAmount)}
                      </span>
                    )}
                    {active && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
                  </button>
                );
              })}
            </div>

            {/* Render Tab Contents */}

            {/* TAB 1: OVERVIEW */}
            {activeTabSection === 'overview' && (
              <div className="space-y-5 animate-fade-in">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-blue-50/60 border border-blue-100 p-3.5 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-blue-700 block">
                      {language === 'bn' ? 'মোট ট্রিটমেন্ট' : 'Treatments'}
                    </span>
                    <p className="text-xl font-extrabold text-slate-800 mt-1 tabular-nums">{patientTreatments.length}</p>
                    <span className="text-[10px] text-slate-500 font-semibold block mt-0.5 tabular-nums">
                      {patientTreatments.filter((t) => isTreatmentStatusCompleted(t.status)).length} {language === 'bn' ? 'সম্পন্ন' : 'completed'}
                    </span>
                  </div>
                  <div className="bg-slate-50/80 border border-slate-200/70 p-3.5 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-slate-600 block">
                      {language === 'bn' ? 'মোট ট্রিটমেন্ট বিল' : 'Total Billed'}
                    </span>
                    <p className="text-xl font-extrabold text-slate-800 mt-1 tabular-nums">{formatBDT(totalBillCost)}</p>
                  </div>
                  <div className="bg-emerald-50/60 border border-emerald-100 p-3.5 rounded-2xl">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      {language === 'bn' ? 'মোট পরিশোধ' : 'Total Paid'}
                    </span>
                    <p className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatBDT(totalPaidSum)}</p>
                  </div>
                  <div className={`p-3.5 rounded-2xl border ${totalDueAmount > 0 ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/40 border-emerald-100'}`}>
                    <span className={`text-[10px] font-bold uppercase block ${totalDueAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {language === 'bn' ? 'বকেয়া ফি (Due)' : 'Remaining Due'}
                    </span>
                    <p className={`text-xl font-extrabold mt-1 tabular-nums ${totalDueAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatBDT(totalDueAmount)}
                    </p>
                    {totalDueAmount > 0 && canCollectPayment && (
                      <button
                        type="button"
                        onClick={() => openReceiveDueModal()}
                        className="mt-1.5 text-[10px] font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap"
                      >
                        {language === 'bn' ? 'বকেয়া নিন' : 'Collect Due'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Patient Demographic & Quick Shortcuts */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-slate-100 rounded-2xl p-4 space-y-2 text-xs">
                    <h3 className="font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">
                      {language === 'bn' ? 'রোগীর মৌলিক তথ্য (নম্বর ভিত্তিক প্রোফাইল)' : 'Unified Profile Info'}
                    </h3>
                    <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                      <div><span className="text-slate-400 block">{language === 'bn' ? 'বয়স / লিঙ্গ' : 'Age / Gender'}</span><strong>{activePatient.age} yrs · {activePatient.gender}</strong></div>
                      <div><span className="text-slate-400 block">{language === 'bn' ? 'রক্তের গ্রুপ' : 'Blood Group'}</span><strong>{activePatient.bloodGroup || 'O+'}</strong></div>
                      <div><span className="text-slate-400 block">{language === 'bn' ? 'মোবাইল নম্বর' : 'Phone'}</span><strong className="font-mono">{activePatient.phone}</strong></div>
                      <div><span className="text-slate-400 block">{language === 'bn' ? 'মোট ভিজিট / প্রেসক্রিপশন' : 'Visits / Rx'}</span><strong>{visitSummary.totalUniqueVisits} {language === 'bn' ? 'বার' : 'visit(s)'} · {patientPrescriptions.length} Rx</strong></div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-100 rounded-2xl p-4 space-y-2.5 text-xs">
                    <h3 className="font-extrabold text-slate-700 uppercase tracking-wider text-[11px]">
                      {language === 'bn' ? 'দ্রুত অ্যাকশন' : 'Quick Actions'}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {canTreat && (
                        <button
                          type="button"
                          onClick={openPatientTreatmentModal}
                          className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer whitespace-nowrap"
                        >
                          {language === 'bn' ? '+ নতুন ট্রিটমেন্ট' : '+ New Treatment'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTabSection('payments')}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer whitespace-nowrap"
                      >
                        {language === 'bn' ? 'পেমেন্ট ও বকেয়া সংগ্রহ' : 'Payments & Collect Due'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTabSection('prescriptions')}
                        className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold cursor-pointer whitespace-nowrap"
                      >
                        {language === 'bn' ? `সব প্রেসক্রিপশন (${patientPrescriptions.length})` : `Prescriptions (${patientPrescriptions.length})`}
                      </button>
                    </div>
                    {nextFollowUp && (
                      <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1.5 text-teal-700 font-bold">
                          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {language === 'bn' ? 'পরবর্তী অ্যাপয়েন্টমেন্ট:' : 'Next Appointment:'}
                          </span>
                        </span>
                        <span className="font-extrabold text-slate-800 tabular-nums">
                          {nextFollowUp.date}
                          {nextFollowUp.time ? ` · ${formatTime12h(nextFollowUp.time)}` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Doctor-Wise Visit Summary Card */}
                <div className="bg-white border border-slate-100 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Stethoscope className="w-4 h-4 text-blue-600" />
                      <span>{language === 'bn' ? 'কোন ডাক্তারকে কতবার দেখিয়েছে (Doctor Visit Summary)' : 'Visits Per Doctor'}</span>
                    </h3>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {language === 'bn'
                        ? `মোট ভিজিট: ${visitSummary.totalUniqueVisits} বার`
                        : `Total visits: ${visitSummary.totalUniqueVisits}`}
                    </span>
                  </div>
                  {visitSummary.doctors.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      {language === 'bn'
                        ? 'এখনো কোনো ভিজিট, অ্যাপয়েন্টমেন্ট বা প্রেসক্রিপশন রেকর্ড নেই।'
                        : 'No visits, appointments, or prescriptions recorded yet.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {visitSummary.doctors.map((docStat) => (
                        <div
                          key={docStat.doctorKey}
                          className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-extrabold text-slate-800 truncate">
                              {docStat.doctorName}
                            </p>
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5 tabular-nums">
                              {docStat.treatmentsCount} {language === 'bn' ? 'ট্রিটমেন্ট' : 'tx'} · {docStat.prescriptionsCount} {language === 'bn' ? 'প্রেসক্রিপশন' : 'Rx'}
                              {docStat.lastVisitDate ? ` · ${language === 'bn' ? 'শেষ:' : 'Last:'} ${docStat.lastVisitDate}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span className="text-base font-black text-blue-700 leading-none block">
                              {docStat.visits}
                            </span>
                            <span className="text-[9px] font-bold text-slate-400 uppercase">
                              {language === 'bn' ? 'বার' : docStat.visits === 1 ? 'visit' : 'visits'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Treatments Preview */}
                <div className="bg-white border border-slate-100 rounded-2xl p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                      {language === 'bn' ? 'সাম্প্রতিক ও চলমান ট্রিটমেন্ট' : 'Recent & Active Treatments'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTabSection('treatments')}
                      className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      {language === 'bn' ? 'সব দেখুন →' : 'View All →'}
                    </button>
                  </div>
                  {patientTreatments.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      {language === 'bn' ? 'এই রোগীর এখনো কোনো ট্রিটমেন্ট যুক্ত হয়নি।' : 'No treatments recorded yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {patientTreatments.slice(0, 5).map((tr) => {
                        const due = getTreatmentDue(tr);
                        return (
                          <div key={tr.id} className="py-2.5 flex justify-between items-center gap-3">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 truncate">
                                {tr.treatmentName}
                                {tr.toothNumber && (
                                  <span className="ml-2 text-[10px] font-mono bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">
                                    #{tr.toothNumber}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {tr.date} · {tr.doctorName || tr.performedByName || 'Doctor'}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="font-bold text-slate-700">{formatBDT(tr.cost)}</span>
                              {due > 0 ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                                  Due {formatBDT(due)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                  {language === 'bn' ? 'পরিশোধিত' : 'Paid'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: SIMPLE CHRONOLOGICAL TREATMENTS LIST */}
            {activeTabSection === 'treatments' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', bn: 'সব', en: 'All' },
                        { id: 'active', bn: 'চলমান', en: 'Ongoing' },
                        { id: 'completed', bn: 'সম্পন্ন', en: 'Completed' },
                        { id: 'due', bn: 'বকেয়া আছে', en: 'Due Pending' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTreatmentListFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                          treatmentListFilter === f.id
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {language === 'bn' ? f.bn : f.en}
                      </button>
                    ))}
                  </div>
                  {canTreat && (
                    <button
                      type="button"
                      onClick={openPatientTreatmentModal}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'নতুন ট্রিটমেন্ট দিন' : 'New Treatment'}</span>
                    </button>
                  )}
                </div>

                {(() => {
                  const visibleList = patientTreatments.filter((tr) => {
                    const completed = isTreatmentStatusCompleted(tr.status);
                    if (treatmentListFilter === 'active') return !completed;
                    if (treatmentListFilter === 'completed') return completed;
                    if (treatmentListFilter === 'due') return getTreatmentDue(tr) > 0;
                    return true;
                  });
                  if (visibleList.length === 0) {
                    return (
                      <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                        {language === 'bn' ? 'কোনো ট্রিটমেন্ট পাওয়া যায়নি।' : 'No treatments match this filter.'}
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-3">
                      {visibleList.map((tr) => {
                        const due = getTreatmentDue(tr);
                        const isDone = isTreatmentStatusCompleted(tr.status);
                        const rowStatuses = configuredStatuses.includes(tr.status)
                          ? configuredStatuses
                          : [tr.status, ...configuredStatuses];
                        return (
                          <div key={tr.id} className="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3 shadow-2xs">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-extrabold text-sm text-slate-800">{tr.treatmentName}</h4>
                                  {tr.toothNumber && (
                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                                      Tooth #{tr.toothNumber}
                                    </span>
                                  )}
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                    isDone ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}>
                                    {isDone ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                    {formatStatusLabel(tr.status)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1">
                                  {tr.date} · {tr.doctorName || tr.performedByName || 'Doctor'}
                                  {tr.notes ? ` · ${tr.notes}` : ''}
                                </p>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {canTreat && (
                                  <select
                                    value={tr.status}
                                    onChange={async (e) => {
                                      await updateTreatment(tr.id, {
                                        status: e.target.value,
                                      });
                                    }}
                                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer outline-none ${
                                      isDone
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        : 'border-slate-200 bg-white text-slate-700'
                                    }`}
                                  >
                                    {rowStatuses.map((st) => (
                                      <option key={st} value={st}>
                                        {formatStatusLabel(st)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {due > 0 && canCollectPayment && (
                                  <button
                                    type="button"
                                    onClick={() => openReceiveDueModal(tr)}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    {language === 'bn' ? 'বকেয়া নিন' : 'Collect Due'}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs tabular-nums">
                              <div>
                                <span className="text-[10px] text-slate-400 uppercase font-bold block">{language === 'bn' ? 'বিল' : 'Fee'}</span>
                                <strong className="text-slate-800">{formatBDT(tr.cost)}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 uppercase font-bold block">{language === 'bn' ? 'পরিশোধ' : 'Paid'}</span>
                                <strong className="text-emerald-700">{formatBDT(tr.paidAmount)}</strong>
                              </div>
                              <div>
                                <span className="text-[10px] text-slate-400 uppercase font-bold block">{language === 'bn' ? 'বকেয়া' : 'Due'}</span>
                                <strong className={due > 0 ? 'text-rose-600' : 'text-emerald-700'}>{formatBDT(due)}</strong>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: MEDICAL HISTORY */}
            {activeTabSection === 'medicalHistory' && (
              <div className="space-y-6 animate-fade-in">
                
                {/* 1. Disease Profile Board */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Medical History Section */}
                  <div className="bg-rose-50/40 rounded-2xl p-4 border border-rose-100 shadow-3xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-rose-800 mb-2.5 flex items-center">
                        <Heart className="w-4.5 h-4.5 text-rose-500 mr-1.5 shrink-0" />
                        {language === 'bn' ? 'প্রাক-বিদ্যমান শারীরিক ঝুঁকি' : 'Pre-existing Medical Conditions'}
                      </h3>
                      {activePatient.medicalHistory && activePatient.medicalHistory.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activePatient.medicalHistory.map((cond, idx) => {
                            const presetMatch = medicalPresets.find(p => p.id === cond);
                            return (
                              <span 
                                key={idx} 
                                className="bg-rose-100/70 border border-rose-200 text-rose-800 text-[9px] font-bold px-2 py-0.5 rounded-lg uppercase tracking-wide flex items-center shrink-0"
                              >
                                ⚠️ {presetMatch ? (language === 'bn' ? presetMatch.bn.split(' (')[0] : presetMatch.en) : cond}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-rose-600/60 italic font-medium">{language === 'bn' ? 'কোনো পূর্ববর্তী রোগ বা শারীরিক ঝুঁকি নেই' : 'No pre-existing conditions recorded'}</p>
                      )}
                    </div>
                  </div>

                  {/* Diagnosis Summary Section */}
                  <div className="bg-blue-50/40 rounded-2xl p-4 border border-blue-100 shadow-3xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-blue-800 mb-2.5 flex items-center">
                        <AlertTriangle className="w-4.5 h-4.5 text-blue-600 mr-1.5 shrink-0" />
                        {language === 'bn' ? 'ডায়াগনোসিস ও রোগ সমূহ' : 'Diagnosed Diseases'}
                      </h3>
                      {!canViewClinical ? (
                        <p className="text-xs text-slate-500 italic flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-slate-400" />
                          {language === 'bn' ? 'গোপনীয় ক্লিনিক্যাল তথ্য সংরক্ষিত' : 'Restricted — Clinical Access Required'}
                        </p>
                      ) : (() => {
                        const uniqueDiagnoses = Array.from(new Set(
                          patientPrescriptions
                            .map(p => p.diagnosis?.trim())
                            .filter((d): d is string => !!d && d.length > 0)
                        ));
                        if (uniqueDiagnoses.length > 0) {
                          return (
                            <div className="flex flex-wrap gap-1.5">
                              {uniqueDiagnoses.map((diag, idx) => (
                                <span 
                                  key={idx} 
                                  className="bg-blue-100/70 border border-blue-200 text-blue-800 text-[9px] font-bold px-2.5 py-0.5 rounded-lg flex items-center shrink-0"
                                >
                                  🩺 {diag}
                                </span>
                              ))}
                            </div>
                          );
                        }
                        return <p className="text-xs text-blue-600/60 italic font-medium">{language === 'bn' ? 'কোনো রোগ ডায়াগনসিস করা হয়নি' : 'No diagnosis logs yet'}</p>;
                      })()}
                    </div>
                  </div>

                  {/* Symptoms & Allergies Summary Section */}
                  <div className="bg-teal-50/30 rounded-2xl p-4 border border-teal-100 shadow-3xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-teal-800 mb-2.5 flex items-center">
                        <Activity className="w-4.5 h-4.5 text-teal-600 mr-1.5 shrink-0" />
                        {language === 'bn' ? 'উপসর্গ ও অ্যালার্জি তথ্য' : 'Symptoms, Allergies & Dental History'}
                      </h3>
                      {!canViewClinical ? (
                        <p className="text-xs text-slate-500 italic flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-slate-400" />
                          {language === 'bn' ? 'গোপনীয় ক্লিনিক্যাল তথ্য সংরক্ষিত' : 'Restricted — Clinical Access Required'}
                        </p>
                      ) : (
                        <div className="space-y-2 text-[11px]">
                          {activePatient.allergies && (
                            <p className="text-rose-700 font-bold bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                              Allergies: {activePatient.allergies}
                            </p>
                          )}
                          {activePatient.dentalHistory && (
                            <p className="text-slate-700 font-medium bg-white px-2 py-1 rounded-lg border border-slate-200">
                              Dental History: {activePatient.dentalHistory}
                            </p>
                          )}
                          {(() => {
                            const uniqueSymptoms = Array.from(new Set(
                              patientPrescriptions
                                .map(p => p.symptoms?.trim())
                                .filter((s): s is string => !!s && s.length > 0)
                            ));
                            if (uniqueSymptoms.length > 0) {
                              return (
                                <div className="flex flex-wrap gap-1.5">
                                  {uniqueSymptoms.map((sym, idx) => (
                                    <span 
                                      key={idx} 
                                      className="bg-teal-100/60 border border-teal-200/50 text-teal-850 text-[9px] font-bold px-2.5 py-0.5 rounded-lg flex items-center shrink-0"
                                    >
                                      🔸 {sym}
                                    </span>
                                  ))}
                                </div>
                              );
                            }
                            return !activePatient.allergies && !activePatient.dentalHistory ? (
                              <p className="text-xs text-teal-600/60 italic font-medium">{language === 'bn' ? 'কোনো উপসর্গের রেকর্ড পাওয়া যায়নি' : 'No symptoms logged'}</p>
                            ) : null;
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Connected Medicines Box (সব ওষুধ বিবরণী) */}
                <div className="border border-slate-100 bg-white/40 rounded-2xl p-4 shadow-3xs">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <FileText className="w-4.5 h-4.5 text-blue-600 shrink-0" />
                    {language === 'bn' ? 'পূর্বে ডক্টর প্রদত্ত সব ওষুধ ও নির্দেশনা' : 'All Historically Prescribed Medications'}
                  </h3>
                  
                  {(() => {
                    const allPrescribedMedicines: { name: string; dosage: string; duration: string; instructions: string; lastPrescribed: string }[] = [];
                    patientPrescriptions.forEach(p => {
                      p.medicines.forEach(m => {
                        const existingIdx = allPrescribedMedicines.findIndex(med => med.name.toLowerCase() === m.name.toLowerCase());
                        if (existingIdx === -1) {
                          allPrescribedMedicines.push({
                            name: m.name,
                            dosage: m.dosage,
                            duration: m.duration,
                            instructions: m.instructions,
                            lastPrescribed: p.date
                          });
                        } else {
                          if (p.date > allPrescribedMedicines[existingIdx].lastPrescribed) {
                            allPrescribedMedicines[existingIdx] = {
                              name: m.name,
                              dosage: m.dosage,
                              duration: m.duration,
                              instructions: m.instructions,
                              lastPrescribed: p.date
                            };
                          }
                        }
                      });
                    });

                    if (allPrescribedMedicines.length === 0) {
                      return (
                        <p className="text-slate-400 text-xs italic font-medium py-3 border border-dashed border-slate-100 bg-slate-50/50 rounded-xl text-center">
                          {language === 'bn' ? 'এই রোগীকে এখনো কোনো ওষুধ দেওয়া হয়নি' : 'No medicines have been prescribed to this patient yet'}
                        </p>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {allPrescribedMedicines.map((med, idx) => (
                          <div key={idx} className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 flex items-start justify-between gap-3 group hover:border-blue-200 transition">
                            <div className="min-w-0">
                              <h4 className="font-extrabold text-slate-800 text-xs md:text-sm group-hover:text-blue-700 transition">{med.name}</h4>
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                <span className="bg-white border border-slate-200 text-slate-650 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                  {language === 'bn' ? 'ডোজ:' : 'Dosage:'} {med.dosage}
                                </span>
                                <span className="bg-white border border-slate-200 text-slate-650 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                  ⏱️ {med.duration}
                                </span>
                                {med.instructions && (
                                  <span className="bg-teal-50 border border-teal-150/40 text-teal-700 text-[10px] font-medium px-2 py-0.5 rounded-md">
                                    {med.instructions}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-[9px] font-extrabold bg-blue-50/40 border border-blue-100/30 text-blue-700 px-2 py-0.5 rounded-md font-mono self-start shrink-0">
                              Rx: {med.lastPrescribed}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Dental Work & Completed Procedures summary */}
                <div className="border border-slate-100 bg-white/40 rounded-2xl p-4 shadow-3xs">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <CheckSquare className="w-4.5 h-4.5 text-blue-600 shrink-0" />
                    {language === 'bn' ? 'চিকিৎসা ও ট্রিটমেন্ট হিস্ট্রি বিবরণী' : 'Connected Treatments & Clinical Procedures'}
                  </h3>

                  {patientTreatments.length === 0 ? (
                    <p className="text-slate-400 text-xs italic font-medium py-3 border border-dashed border-slate-100 bg-slate-50/50 rounded-xl text-center">
                      {language === 'bn' ? 'কোনো চিকিৎসা বা ট্রিটমেন্ট এখনও রেকর্ড করা হয়নি' : 'No treatment history found'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-white">
                      {patientTreatments.map(t => (
                        <div key={t.id} className="p-3.5 flex justify-between items-center hover:bg-slate-50/30 transition gap-4">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-bold text-slate-800 text-xs md:text-sm">{t.treatmentName}</h4>
                              {t.toothNumber && (
                                <span className="bg-blue-50 text-blue-700 border border-blue-100/30 text-[9px] font-extrabold px-1.5 py-0.5 rounded-md">
                                  Tooth {t.toothNumber}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-450 mt-1 font-semibold">
                              📅 {t.date} {t.notes ? `• 📝 ${t.notes}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className={`inline-block text-[9px] px-2 py-0.5 rounded-full font-black uppercase tracking-wider ${
                              isTreatmentStatusCompleted(t.status) ? 'bg-emerald-50 text-emerald-700 border border-emerald-100/40' : 'bg-amber-50 text-amber-700 border border-amber-100/40'
                            }`}>
                              {formatStatusLabel(t.status)}
                            </span>
                            <p className="text-xs font-black text-slate-800 mt-0.5">৳ {t.cost.toLocaleString()}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. Complete Visits Timeline (ডাক্তার দেখানোর বিবরণী ও সাক্ষাৎ ইতিহাস) */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <CalendarDays className="w-4.5 h-4.5 text-blue-600" />
                    {language === 'bn' ? 'সাক্ষাৎ ইতিহাস ও সমন্বিত কেস ফাইল টাইমলাইন' : 'Integrated Visit Timeline & Case Files'}
                  </h3>

                  {(() => {
                    const dates = new Set<string>();
                    patientPrescriptions.forEach(p => p.date && dates.add(p.date));
                    patientTreatments.forEach(t => t.date && dates.add(t.date));
                    patientAppointments.filter(a => a.status === 'Completed').forEach(a => a.date && dates.add(a.date));
                    const visitDates = Array.from(dates).sort((a, b) => b.localeCompare(a));

                    if (visitDates.length === 0) {
                      return (
                        <p className="text-slate-450 text-xs italic font-semibold p-4 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                          {language === 'bn' ? 'কোনো সাক্ষাৎ বা ভিজিট রেকর্ড এখনো পাওয়া যায়নি।' : 'No physical clinic visits recorded yet.'}
                        </p>
                      );
                    }

                    return (
                      <div className="relative border-l-2 border-blue-100 ml-3 pl-5 space-y-6">
                        {visitDates.map((vDate, vIdx) => {
                          const prescriptionsOnDate = patientPrescriptions.filter(p => p.date === vDate);
                          const treatmentsOnDate = patientTreatments.filter(t => t.date === vDate);
                          return (
                            <div key={vIdx} className="relative">
                              {/* Bullets */}
                              <span className="absolute -left-[27.5px] top-1.5 bg-blue-600 w-3 h-3 rounded-full ring-4 ring-white shadow-xs" />
                              
                              <div className="bg-white border border-slate-100 rounded-2xl p-4 shadow-xs space-y-2">
                                <span className="bg-slate-100 border border-slate-205 text-slate-700 text-[10px] font-black px-2.5 py-0.5 rounded-full inline-block">
                                  📅 {vDate}
                                </span>

                                <div className="space-y-2 mt-1">
                                  {prescriptionsOnDate.map((p, pIdx) => (
                                    <div key={pIdx} className="p-3 bg-teal-50/20 border border-teal-100 rounded-xl flex items-start justify-between gap-3">
                                      <div className="space-y-1">
                                        <h4 className="text-xs font-extrabold text-teal-800">
                                          📄 {language === 'bn' ? 'ডিজিটাল প্রেসক্রিপশন প্রদান করা হয়েছে' : 'Digital Prescription Issued'}
                                        </h4>
                                        <p className="text-[11px] text-teal-700 font-semibold">
                                          {language === 'bn' ? 'রোগনির্ণয়:' : 'Diagnosis:'} <span className="font-extrabold">{p.diagnosis || (language === 'bn' ? 'সাধারণ চেকআপ' : 'General checkup')}</span>
                                        </p>
                                        <p className="text-[10px] text-slate-500 font-semibold leading-relaxed">
                                          {p.medicines.length} {language === 'bn' ? 'টি ওষুধ দেওয়া হয়েছে:' : 'medicine(s) prescribed:'} {p.medicines.map(m => m.name).join(', ')}
                                        </p>
                                      </div>
                                      <button 
                                        type="button"
                                        onClick={() => {
                                          localStorage.setItem('prescription_view_item', JSON.stringify(p));
                                          setActiveTab('prescriptions');
                                        }}
                                        className="text-[10px] font-black text-teal-700 hover:text-teal-900 border border-teal-200 bg-white hover:bg-teal-50 px-2 py-1 rounded-lg transition shrink-0 cursor-pointer"
                                      >
                                        {language === 'bn' ? 'ভিউ আরএক্স' : 'View Rx'}
                                      </button>
                                    </div>
                                  ))}

                                  {treatmentsOnDate.map((t, tIdx) => (
                                    <div key={tIdx} className="p-3 bg-emerald-50/20 border border-emerald-100 rounded-xl">
                                      <div className="flex justify-between items-start gap-2">
                                        <div>
                                          <h4 className="text-xs font-extrabold text-emerald-800">
                                            🦷 {language === 'bn' ? `চিকিৎসা করা হয়েছে: ${t.treatmentName}` : `Treatment Performed: ${t.treatmentName}`}
                                          </h4>
                                          {t.toothNumber && (
                                            <span className="bg-emerald-100/50 text-emerald-800 text-[9px] font-black px-1.5 py-0.5 rounded-md inline-block mt-1">
                                              Tooth {t.toothNumber}
                                            </span>
                                          )}
                                          {t.notes && <p className="text-[10px] text-slate-500 mt-1 font-semibold">📝 {t.notes}</p>}
                                        </div>
                                        <div className="text-right shrink-0">
                                          <span className="text-xs font-black text-slate-850 block">{t.cost.toLocaleString()} ৳</span>
                                          <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded inline-block mt-1 ${
                                            isTreatmentStatusCompleted(t.status) ? 'bg-emerald-50 text-emerald-750' : 'bg-amber-50 text-amber-750'
                                          }`}>
                                            {formatStatusLabel(t.status)}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

              </div>
            )}

            {/* TAB 3: DENTAL CHART (FDI) */}
            {activeTabSection === 'dentalChart' && (
              <div className="space-y-6">
                {/* Teeth Map/Diagram Interactive Dental chart */}
                <div>
                  <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
                    <h3 className="text-xs font-bold text-slate-700 flex items-center">
                      <Activity className="w-4.5 h-4.5 text-emerald-600 mr-1.5" />
                      {t('toothDiagram')}
                    </h3>
                    {selectedTooth && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold bg-emerald-100 text-emerald-850 px-2 py-0.5 rounded shadow-2xs">
                          {language === 'bn' ? `নির্বাচিত দাঁত: ${selectedTooth}` : `Selected Teeth: ${selectedTooth}`}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearTeeth}
                          className="text-[10px] bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 px-1.5 py-0.5 rounded font-bold cursor-pointer transition"
                        >
                          {language === 'bn' ? 'মুছুন' : 'Clear'}
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-400 mb-3 font-medium">
                    {language === 'bn' ? 'ট্রিটমেন্ট রেকর্ড বুক করার আগে ডায়াগ্রামের দাঁতসমূহে ক্লিক করে একাধিক নির্বাচন করতে পারেন:' : 'Select teeth from the interactive diagram (supports multiple selection):'}
                  </p>

                  <div id="tooth-map-control" className="border border-slate-100 rounded-xl p-4 bg-slate-50/50 flex flex-col space-y-4">
                    {/* Quick Selection Actions */}
                    <div className="flex flex-wrap gap-2 border-b border-slate-200/50 pb-2">
                      <button
                        type="button"
                        onClick={handleSelectUpperJaw}
                        className="text-[10px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                      >
                        {language === 'bn' ? 'উপরের চোয়াল সব' : 'Select All Upper'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectLowerJaw}
                        className="text-[10px] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                      >
                        {language === 'bn' ? 'নিচের চোয়াল সব' : 'Select All Lower'}
                      </button>
                      {selectedTooth && (
                        <button
                          type="button"
                          onClick={handleClearTeeth}
                          className="text-[10px] bg-slate-100 hover:bg-slate-200 border border-slate-205 text-slate-700 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                        >
                          {language === 'bn' ? 'সব সিলেকশন মুছুন' : 'Clear All'}
                        </button>
                      )}
                    </div>

                    {/* Upper Jaw */}
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('upperJaw')}</span>
                      <div className="flex flex-wrap gap-1 md:gap-1.5 mt-1.5">
                        {teethUpper.map(tooth => (
                          <button
                            key={tooth}
                            type="button"
                            onClick={() => handleToggleTooth(tooth)}
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-xs font-bold transition border cursor-pointer ${
                              isToothSelected(tooth)
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-md scale-105 transform'
                                : 'bg-white border-slate-100 text-slate-700 hover:border-emerald-300 hover:text-emerald-600'
                            }`}
                          >
                            {tooth}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Lower Jaw */}
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{t('lowerJaw')}</span>
                      <div className="flex flex-wrap gap-1 md:gap-1.5 mt-1.5">
                        {teethLower.map(tooth => (
                          <button
                            key={tooth}
                            type="button"
                            onClick={() => handleToggleTooth(tooth)}
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-xs font-bold transition border cursor-pointer ${
                              isToothSelected(tooth)
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-md scale-105 transform'
                                : 'bg-white border-slate-100 text-slate-700 hover:border-emerald-300 hover:text-emerald-600'
                            }`}
                          >
                            {tooth}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cost KPI Summaries */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-emerald-50/40 border border-emerald-100/60 p-4 rounded-xl text-center">
                    <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider">{t('totalBill')}</span>
                    <p className="text-xl font-extrabold text-slate-800 mt-1">{totalBillCost.toLocaleString()} ৳</p>
                  </div>
                  <div className="bg-sky-50/40 border border-sky-100/60 p-4 rounded-xl text-center">
                    <span className="text-[10px] text-sky-850 font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                    <p className="text-xl font-extrabold text-sky-700 mt-1">{totalPaidSum.toLocaleString()} ৳</p>
                  </div>
                  <div className={`p-4 rounded-xl text-center border ${totalDueAmount > 0 ? 'bg-amber-50/40 border-amber-250/50' : 'bg-slate-50/50 border-slate-100'}`}>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${totalDueAmount > 0 ? 'text-amber-800' : 'text-slate-500'}`}>{t('dueAmount')}</span>
                    <p className={`text-xl font-extrabold mt-1 ${totalDueAmount > 0 ? 'text-amber-700' : 'text-slate-600'}`}>{totalDueAmount.toLocaleString()} ৳</p>
                  </div>
                </div>

                {/* Quick action to add Treatment on selected teeth */}
                {selectedTooth && canTreat && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 border border-blue-200 rounded-2xl p-3.5 text-xs">
                    <span className="font-bold text-blue-900">
                      {language === 'bn'
                        ? `নির্বাচিত দাঁত (#${selectedTooth}) এর জন্য নতুন ট্রিটমেন্ট যোগ করুন`
                        : `Add a new treatment for Tooth #${selectedTooth}`}
                    </span>
                    <button
                      type="button"
                      onClick={openPatientTreatmentModal}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      {language === 'bn' ? '+ ট্রিটমেন্ট দিন' : '+ Add Treatment'}
                    </button>
                  </div>
                )}

                {/* Treatments Performed History list */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700 mb-3 uppercase tracking-wider">
                    💊 {language === 'bn' ? 'দাঁত-ভিত্তিক পূর্বের ট্রিটমেন্ট সমূহ' : 'Tooth-Wise Treatment History'}
                  </h3>
                  <div className="space-y-2.5 max-h-[250px] overflow-y-auto">
                    {patientTreatments.length === 0 && patientClinicalLogs.length === 0 ? (
                      <p className="text-slate-400 text-xs italic font-medium py-2">{language === 'bn' ? 'কোনো ট্রিটমেন্ট রেকর্ড নেই' : 'No treatment logs found'}</p>
                    ) : (
                      <>
                        {patientClinicalLogs.map(log => (
                          <div key={log.id} className="p-3 border border-blue-100 bg-blue-50/30 rounded-xl flex justify-between items-center">
                            <div>
                              <div className="flex items-center space-x-1.5">
                                <span className="font-mono text-[10px] font-bold text-blue-700">{log.logNumber}</span>
                                <h4 className="font-bold text-slate-800 text-xs">{log.treatmentName}</h4>
                                {log.toothNumberDisplay && (
                                  <span className="bg-indigo-100 text-indigo-800 text-[10px] font-mono font-bold px-2 py-0.5 rounded">
                                    #{log.toothNumberDisplay}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5 font-medium">{log.treatmentDate} · {log.dentistName}</p>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-white border border-slate-200 text-slate-700">
                              {log.treatmentStatus}
                            </span>
                          </div>
                        ))}
                        {patientTreatments.map(t => (
                          <div key={t.id} className="p-3 border border-slate-100 rounded-xl flex justify-between items-center hover:bg-slate-50/30 transition">
                            <div>
                              <div className="flex items-center space-x-1.5">
                                <h4 className="font-bold text-slate-800 text-xs">{t.treatmentName}</h4>
                                {t.toothNumber && (
                                  <span className="bg-slate-100 text-slate-600 text-[10px] font-semibold px-2 py-0.5 rounded">
                                    Tooth {t.toothNumber}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5 font-medium">{t.date} • {t.notes || (language === 'bn' ? 'কোনো মন্তব্য নেই' : 'No comments')}</p>
                              <p className="text-[9px] text-slate-400 font-medium">By: {t.performedByName || 'Doctor'}</p>
                            </div>
                            <div className="text-right">
                              <span className={`inline-block text-[10px] px-2 py-0.5 rounded-full font-bold mb-1 ${
                                isTreatmentStatusCompleted(t.status) ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                              }`}>
                                {formatStatusLabel(t.status)}
                              </span>
                              <p className="text-xs font-bold text-slate-800">
                                {t.cost} ৳ {language === 'bn' ? 'বিল' : 'Bill'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: PRESCRIPTIONS LIST */}
            {activeTabSection === 'prescriptions' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-indigo-600" />
                      <span>
                        {language === 'bn'
                          ? `একই প্রোফাইলের সকল প্রেসক্রিপশন (${patientPrescriptions.length})`
                          : `All Prescriptions in This Profile (${patientPrescriptions.length})`}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {language === 'bn'
                        ? `মোবাইল: ${activePatient.phone} — আলাদা প্রোফাইল না খুলে সব প্রেসক্রিপশন এখানে সংরক্ষিত আছে।`
                        : `Phone: ${activePatient.phone} — All prescriptions are linked under one profile.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('preset_prescription_patient', JSON.stringify({
                        id: activePatient.id,
                        name: activePatient.name,
                        phone: activePatient.phone,
                        age: activePatient.age,
                        gender: activePatient.gender
                      }));
                      setActiveTab('prescriptions');
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'নতুন প্রেসক্রিপশন' : 'New Prescription'}</span>
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {patientPrescriptions.length === 0 ? (
                    <p className="text-slate-400 text-xs italic font-medium py-4 text-center bg-slate-50/50 rounded-2xl border border-slate-100">
                      {language === 'bn' ? 'এই রোগীর জন্য এখনো কোনো প্রেসক্রিপশন তৈরি হয়নি।' : 'No prescriptions issued for this patient yet.'}
                    </p>
                  ) : (
                    patientPrescriptions.map(p => (
                      <div key={p.id} className="p-3.5 border border-slate-200/70 bg-white rounded-2xl flex flex-wrap justify-between items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-bold text-slate-800 text-xs truncate">
                              Rx: {p.diagnosis || (language === 'bn' ? 'সাধারণ ডেন্টাল চেকআপ' : 'General checkup')}
                            </h4>
                            {p.doctorName && (
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                                {p.doctorName}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 font-medium mt-1 tabular-nums">
                            {p.date} • {p.medicines.length} {language === 'bn' ? 'টি ওষুধ' : 'medicine(s)'}
                            {p.currentTreatment ? ` • ${p.currentTreatment}` : ''}
                          </p>
                          {p.nextAppointmentDate && (
                            <p className="text-[11px] font-bold text-teal-700 mt-1 flex items-center gap-1 tabular-nums">
                              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {language === 'bn' ? 'পরবর্তী ভিজিট:' : 'Next Visit:'} {p.nextAppointmentDate}
                                {p.nextAppointmentTime ? ` · ${formatTime12h(p.nextAppointmentTime)}` : ''}
                              </span>
                            </p>
                          )}
                        </div>
                        <button 
                          onClick={() => {
                            localStorage.setItem('prescription_view_item', JSON.stringify(p));
                            setActiveTab('prescriptions');
                          }}
                          className="text-xs font-bold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>{language === 'bn' ? 'ভিউ / প্রিন্ট' : 'View Rx'}</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: PAYMENTS & DUE COLLECTION */}
            {activeTabSection === 'payments' && (
              <div className="space-y-5 animate-fade-in">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                  <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-4">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      {language === 'bn' ? 'মোট বিল' : 'Total Billed'}
                    </span>
                    <p className="text-xl font-extrabold text-slate-800 mt-1">{formatBDT(totalBillCost)}</p>
                  </div>
                  <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-4">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      {language === 'bn' ? 'মোট পরিশোধ' : 'Total Paid'}
                    </span>
                    <p className="text-xl font-extrabold text-emerald-700 mt-1">{formatBDT(totalPaidSum)}</p>
                  </div>
                  <div className={`rounded-2xl p-4 border ${totalDueAmount > 0 ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/40 border-emerald-100'}`}>
                    <span className={`text-[10px] font-bold uppercase block ${totalDueAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {language === 'bn' ? 'বর্তমান বকেয়া' : 'Remaining Due'}
                    </span>
                    <p className={`text-xl font-extrabold mt-1 ${totalDueAmount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatBDT(totalDueAmount)}
                    </p>
                  </div>
                </div>

                {totalDueAmount > 0 ? (
                  <div className="bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-emerald-950">
                        {language === 'bn' ? 'সরাসরি বকেয়া পেমেন্ট গ্রহণ করুন' : 'Collect Patient Due Payment'}
                      </h4>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        {language === 'bn'
                          ? 'পেমেন্ট নেওয়ার সাথে সাথেই এটি আয় রিপোর্টে যোগ হবে ও রসিদ প্রিন্ট করা যাবে।'
                          : 'Payments are immediately recorded in the Income Report with a printable receipt.'}
                      </p>
                    </div>
                    {canCollectPayment && (
                      <button
                        type="button"
                        onClick={() => openReceiveDueModal()}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        {language === 'bn' ? 'বকেয়া পেমেন্ট নিন' : 'Receive Due Payment'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="bg-emerald-50/40 border border-emerald-100 rounded-2xl p-3.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{language === 'bn' ? 'এই রোগীর কোনো বকেয়া নেই।' : 'All treatment bills are settled.'}</span>
                  </div>
                )}

                {/* Treatment-wise Balances */}
                <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/60 border-b border-slate-100 flex justify-between items-center">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      {language === 'bn' ? 'ট্রিটমেন্ট-ভিত্তিক হিসাব' : 'Treatment Balances'}
                    </h4>
                  </div>
                  {patientTreatments.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-400">
                      {language === 'bn' ? 'কোনো ট্রিটমেন্ট বিল এখনো নেই।' : 'No treatments billed yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {patientTreatments.map((tr) => {
                        const due = getTreatmentDue(tr);
                        return (
                          <div key={tr.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-slate-800">{tr.treatmentName}</div>
                              <div className="text-[11px] text-slate-500">
                                {tr.date} {tr.toothNumber ? `· Tooth #${tr.toothNumber}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 tabular-nums">
                              <div className="text-right">
                                <div className="font-bold text-slate-700">
                                  {formatBDT(tr.paidAmount)} / {formatBDT(tr.cost)}
                                </div>
                                <div className={`text-[11px] font-extrabold ${due > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {due > 0 ? `Due ${formatBDT(due)}` : (language === 'bn' ? 'পরিশোধিত' : 'Paid')}
                                </div>
                              </div>
                              {due > 0 && canCollectPayment && (
                                <button
                                  type="button"
                                  onClick={() => openReceiveDueModal(tr)}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  {language === 'bn' ? 'পেমেন্ট নিন' : 'Pay'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Payment History & Printable Receipts */}
                {(() => {
                  const patientPaymentEntries = patientTreatments.flatMap((tr) =>
                    (tr.paymentHistory || []).map((entry) => ({
                      ...entry,
                      treatmentName: tr.treatmentName,
                    }))
                  );
                  const txEntries = transactions
                    .filter((tx) => tx.type === 'income' && tx.patientId === activePatient.id)
                    .map((tx) => ({
                      id: tx.id,
                      date: tx.date,
                      amount: tx.amount,
                      method: tx.paymentMethod || 'Cash',
                      note: tx.description,
                      receivedByName: tx.recordedByName || 'Staff',
                      treatmentName: tx.category,
                    }));
                  const combinedHistory = patientPaymentEntries.length > 0 ? patientPaymentEntries : txEntries;

                  return (
                    <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden">
                      <div className="px-4 py-3 bg-slate-50/60 border-b border-slate-100 flex justify-between items-center">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          {language === 'bn' ? 'পেমেন্ট হিস্ট্রি ও রসিদ' : 'Payment History & Receipts'}
                        </h4>
                        {patientTreatments.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const html = buildPatientPaymentReceiptHtml({
                                clinicSettings,
                                patient: activePatient,
                                treatments: patientTreatments,
                                paymentAmount: totalPaidSum,
                                paymentMethod: 'Summary Statement',
                                paymentDate: getTodayLocalDate(),
                                receiptNo: `STM-${activePatient.id.slice(0, 6).toUpperCase()}`,
                                receivedBy: currentUser?.name || 'Clinic Desk',
                                language,
                              });
                              printHtmlViaIframe(html);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>{language === 'bn' ? 'সম্পূর্ণ স্টেটমেন্ট প্রিন্ট' : 'Print Statement'}</span>
                          </button>
                        )}
                      </div>
                      {combinedHistory.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-400">
                          {language === 'bn' ? 'এখনো কোনো পেমেন্ট হিস্ট্রি রেকর্ড হয়নি।' : 'No payment receipts recorded yet.'}
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 text-xs">
                          {combinedHistory
                            .sort((a, b) => b.date.localeCompare(a.date))
                            .map((p, idx) => (
                              <div key={`${p.id}-${idx}`} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <div className="font-bold text-slate-800">
                                    {p.treatmentName} · <span className="text-emerald-700">{p.method}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {p.date} · {p.receivedByName} {p.note ? `· ${p.note}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 tabular-nums">
                                  <span className="font-extrabold text-emerald-700">{formatBDT(p.amount)}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const html = buildPatientPaymentReceiptHtml({
                                        clinicSettings,
                                        patient: activePatient,
                                        treatments: patientTreatments,
                                        paymentAmount: p.amount,
                                        paymentMethod: p.method || 'Cash',
                                        paymentDate: p.date,
                                        receiptNo: p.id,
                                        receivedBy: p.receivedByName || 'Staff',
                                        note: p.note,
                                        language,
                                      });
                                      printHtmlViaIframe(html);
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                    title={language === 'bn' ? 'রসিদ প্রিন্ট' : 'Print Receipt'}
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 8: DOCUMENTS & X-RAYS */}
            {activeTabSection === 'documents' && (
              <div className="space-y-4 animate-fade-in">
                <div className="bg-white border border-slate-100 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      {language === 'bn' ? 'ক্লিনিক্যাল ছবি, এক্স-রে ও কনসেন্ট ডকুমেন্ট' : 'Clinical Images, X-Rays & Documents'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {patientDocs.length} file(s) stored across {patientClinicalLogs.length} treatment log(s)
                    </p>
                  </div>
                  <select
                    value={docFilterType}
                    onChange={(e) => setDocFilterType(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="all">All Types</option>
                    <option value="before_image">Before Images</option>
                    <option value="after_image">After Images</option>
                    <option value="xray">Dental X-Rays</option>
                    <option value="lab_report">Lab Reports</option>
                    <option value="consent_form">Consent Forms</option>
                  </select>
                </div>

                {canTreat && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center gap-2 text-xs">
                    {patientClinicalLogs.length > 0 && (
                      <select
                        value={docUploadLogId || patientClinicalLogs[0]?.id || ''}
                        onChange={(e) => setDocUploadLogId(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 max-w-[210px]"
                      >
                        {patientClinicalLogs.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.logNumber} — {l.treatmentName}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      value={docUploadType}
                      onChange={(e) => setDocUploadType(e.target.value as AttachmentType)}
                      className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5"
                    >
                      <option value="xray">X-Ray</option>
                      <option value="before_image">Before Photo</option>
                      <option value="after_image">After Photo</option>
                      <option value="lab_report">Lab Report</option>
                      <option value="consent_form">Consent Form</option>
                    </select>
                    <input
                      type="text"
                      value={docUploadTitle}
                      onChange={(e) => setDocUploadTitle(e.target.value)}
                      placeholder="Document title..."
                      className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 flex-1 min-w-[140px]"
                    />
                    <label className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{docUploading ? 'Uploading...' : 'Upload File'}</span>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        disabled={docUploading}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const targetLog = docUploadLogId || patientClinicalLogs[0]?.id || 'general';
                          setDocUploading(true);
                          try {
                            const compressed = await compressClinicalFile(file);
                            await addTreatmentAttachment({
                              treatmentLogId: targetLog,
                              patientId: activePatient.id,
                              title: docUploadTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
                              attachmentType: docUploadType,
                              fileName: compressed.fileName,
                              mimeType: compressed.mimeType,
                              url: compressed.dataUrl,
                              notes: '',
                            });
                            setDocUploadTitle('');
                            showFeedback('success', language === 'bn' ? 'ডকুমেন্ট আপলোড হয়েছে।' : 'Document uploaded.');
                          } catch (err: any) {
                            showFeedback('error', err?.message || 'Could not upload file.');
                          } finally {
                            setDocUploading(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                )}

                {(() => {
                  const visibleDocs = patientDocs.filter((d) => docFilterType === 'all' || d.attachmentType === docFilterType);
                  if (visibleDocs.length === 0) {
                    return (
                      <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                        {language === 'bn' ? 'কোনো ক্লিনিক্যাল ছবি বা ডকুমেন্ট পাওয়া যায়নি।' : 'No clinical documents attached yet.'}
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {visibleDocs.map((docItem) => (
                        <button
                          key={docItem.id}
                          type="button"
                          onClick={() => setLightboxDoc(docItem)}
                          className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-3 text-left space-y-2 transition cursor-pointer"
                        >
                          {docItem.mimeType?.startsWith('image/') ? (
                            <img
                              src={docItem.url}
                              alt={docItem.title}
                              className="w-full h-36 object-cover rounded-xl bg-slate-100"
                            />
                          ) : (
                            <div className="w-full h-36 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500">
                              <FileText className="w-8 h-8" />
                            </div>
                          )}
                          <div>
                            <span className="text-[10px] font-bold uppercase text-blue-600 block">
                              {docItem.attachmentType.replace('_', ' ')}
                            </span>
                            <div className="text-xs font-bold text-slate-800 truncate">{docItem.title}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{docItem.createdAt.slice(0, 10)}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Documents tab ends */}

          </div>
        )}
      </div>

      {/* 3. Register Patient Modal Form */}
      {isAddModalOpen && (
        <ModalPortal>
          <div
            id="patient-modal"
            onClick={() => setIsAddModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden my-auto animate-scale-up"
            >
              <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 bg-slate-50/70 shrink-0">
                <h3 className="text-base font-extrabold text-slate-800">{t('addPatient')}</h3>
                <button 
                  id="btn-close-patient-modal"
                  type="button"
                  onClick={() => setIsAddModalOpen(false)} 
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/50 outline-none transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRegisterPatient} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {patientFormError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{patientFormError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="p-name" className="block text-xs font-semibold text-slate-500 mb-1">{t('patientName')} *</label>
                      <input
                        id="p-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={language === 'bn' ? 'পেশেন্টের পুরো নাম লিখুন' : 'Full Name'}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label htmlFor="p-phone" className="block text-xs font-semibold text-slate-500 mb-1">{t('phone')} *</label>
                      <input
                        id="p-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (patientFormError) setPatientFormError('');
                        }}
                        placeholder="01XXXXXXXXX"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                      {(() => {
                        const existingMatch = findPatientByPhone(patients, phone);
                        if (!existingMatch) return null;
                        return (
                          <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-amber-900 truncate">
                              {language === 'bn'
                                ? `ইতিমধ্যে আছে: ${existingMatch.name}`
                                : `Already exists: ${existingMatch.name}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddModalOpen(false);
                                setPatientFormError('');
                                setPhone('');
                                setSelectedPatientId(existingMatch.id);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {language === 'bn' ? 'প্রোফাইল খুলুন' : 'Open Profile'}
                            </button>
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <label htmlFor="p-age" className="block text-xs font-semibold text-slate-500 mb-1">{t('age')} *</label>
                      <input
                        id="p-age"
                        type="number"
                        required
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder={language === 'bn' ? 'যেমন: ৩৫' : 'e.g., 35'}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label htmlFor="p-gender" className="block text-xs font-semibold text-slate-500 mb-1">{t('gender')}</label>
                      <select
                        id="p-gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                      >
                        <option value="Male">{t('male')}</option>
                        <option value="Female">{t('female')}</option>
                        <option value="Other">{t('other')}</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="p-blood" className="block text-xs font-semibold text-slate-500 mb-1">{t('bloodGroup')}</label>
                      <select
                        id="p-blood"
                        value={bloodGroup}
                        onChange={(e) => setBloodGroup(e.target.value)}
                        className="w-full border border-slate-250 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                      >
                        <option value="A+">A+</option>
                        <option value="A-">A-</option>
                        <option value="B+">B+</option>
                        <option value="B-">B-</option>
                        <option value="O+">O+</option>
                        <option value="O-">O-</option>
                        <option value="AB+">AB+</option>
                        <option value="AB-">AB-</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="p-address" className="block text-xs font-semibold text-slate-500 mb-1">{t('address')}</label>
                      <input
                        id="p-address"
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder={language === 'bn' ? 'যেমন: ধানমন্ডি, ঢাকা' : 'e.g. Dhanmondi, Dhaka'}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label htmlFor="p-primary-doc" className="block text-xs font-semibold text-slate-500 mb-1">
                        {language === 'bn' ? 'প্রাথমিক ডক্টর (ঐচ্ছিক)' : 'Primary Doctor (Optional)'}
                      </label>
                      <select
                        id="p-primary-doc"
                        value={primaryDoctorId}
                        onChange={(e) => setPrimaryDoctorId(e.target.value)}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                      >
                        <option value="">-- Unassigned --</option>
                        {doctors.filter((d) => d.accountStatus === 'Active').map((d) => (
                          <option key={d.id} value={d.id}>
                            Dr. {d.fullName.replace(/^Dr\.\s*/i, '')} ({d.specialization})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="p-allergies" className="block text-xs font-semibold text-slate-500 mb-1">
                        {language === 'bn' ? 'অ্যালার্জি' : 'Known Allergies'}
                      </label>
                      <input
                        id="p-allergies"
                        type="text"
                        value={allergies}
                        onChange={(e) => setAllergies(e.target.value)}
                        placeholder="e.g. Penicillin, Lidocaine"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="p-dental-hist" className="block text-xs font-semibold text-slate-500 mb-1">
                      {language === 'bn' ? 'পূর্ববর্তী ডেন্টাল হিস্ট্রি' : 'Prior Dental History'}
                    </label>
                    <input
                      id="p-dental-hist"
                      type="text"
                      value={dentalHistory}
                      onChange={(e) => setDentalHistory(e.target.value)}
                      placeholder="e.g. Prior RCT on #16, orthodontic retainer"
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                    />
                  </div>

                  {/* Medical History Section Multi choices */}
                  <div>
                    <span className="block text-xs font-semibold text-slate-500 mb-2">{t('medicalHistory')}</span>
                    <div className="grid grid-cols-2 gap-2">
                      {medicalPresets.map(item => (
                        <label 
                          key={item.id} 
                          className={`flex items-center space-x-2 p-2 rounded-xl border text-xs font-medium cursor-pointer transition ${
                            medicalConditions.includes(item.id)
                              ? 'border-rose-500 bg-rose-50/55 text-rose-700'
                              : 'border-slate-100 bg-slate-50 text-slate-600 hover:border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={medicalConditions.includes(item.id)}
                            onChange={() => handleToggleCondition(item.id)}
                            className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          />
                          <span>{language === 'bn' ? item.bn.split(' (')[0] : item.en}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end space-x-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    id="btn-save-patient"
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer"
                  >
                    {t('save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* 4. Log Treatment Record Modal Form */}
      {isTreatmentModalOpen && activePatient && (
        <ModalPortal>
          <div
            id="treatment-modal"
            onClick={() => setIsTreatmentModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden my-auto animate-scale-up"
            >
              <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 bg-slate-50/70 shrink-0">
                <h3 className="text-base font-extrabold text-slate-850">
                  {t('addTreatment')}
                </h3>
                <button 
                  id="btn-close-treatment-modal"
                  type="button"
                  onClick={() => setIsTreatmentModalOpen(false)} 
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/50 outline-none transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddTreatmentRecord} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {treatmentFormError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{treatmentFormError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-100">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">{language === 'bn' ? 'রোগী' : 'Patient'}</span>
                      <p className="text-sm font-extrabold text-slate-800">{activePatient.name}</p>
                    </div>
                    {doctors.length > 0 && (
                      <select
                        value={treatmentDoctorId || currentUser?.linkedDoctorId || activePatient.primaryDoctorId || ''}
                        onChange={(e) => setTreatmentDoctorId(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="">{currentUser?.name || 'Attending Doctor'}</option>
                        {doctors.filter((d) => d.accountStatus === 'Active').map((d) => (
                          <option key={d.id} value={d.id}>
                            Dr. {d.fullName.replace(/^Dr\.\s*/i, '')}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Quick Dental Presets */}
                  {configuredQuickPresets.length > 0 && (
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1.5">
                        {language === 'bn' ? 'দ্রুত ট্রিটমেন্ট বেছে নিন' : 'Quick Treatment Presets'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {configuredQuickPresets.map((preset) => {
                          const label = language === 'bn' ? preset.bn : preset.en;
                          const isSelected = treatmentName === label;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setTreatmentName(label);
                                if (preset.defaultCost > 0) setCost(String(preset.defaultCost));
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="t-name" className="block text-xs font-semibold text-slate-500 mb-1">{t('treatmentName')} *</label>
                    <input
                      id="t-name"
                      type="text"
                      required
                      value={treatmentName}
                      onChange={(e) => setTreatmentName(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: রুট ক্যানেল, দাঁত বাঁধানো, স্কেলিং' : 'e.g. Scaling, Root Canal, Composite Filling'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="t-tooth" className="block text-xs font-semibold text-slate-500 mb-1">{t('toothNumber')}</label>
                      <input
                        id="t-tooth"
                        type="text"
                        value={selectedTooth}
                        onChange={(e) => setSelectedTooth(e.target.value)}
                        placeholder={language === 'bn' ? 'যেমন: 36 বা 11, 21' : 'e.g., 36, upper arch'}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-status" className="block text-xs font-semibold text-slate-500 mb-1">{t('status')}</label>
                      <select
                        id="t-status"
                        value={treatmentStatus}
                        onChange={(e) => setTreatmentStatus(e.target.value)}
                        className="w-full border border-slate-250 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                      >
                        {configuredStatuses.map((st) => (
                          <option key={st} value={st}>
                            {formatStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="t-cost" className="block text-xs font-semibold text-slate-500 mb-1">{t('cost')}</label>
                      <input
                        id="t-cost"
                        type="number"
                        min={0}
                        value={cost}
                        onChange={(e) => setCost(e.target.value)}
                        placeholder="2500"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-paid" className="block text-xs font-semibold text-slate-500 mb-1">{t('paidAmount')}</label>
                      <input
                        id="t-paid"
                        type="number"
                        min={0}
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        placeholder="1500"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-emerald-500 outline-none transition tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-method" className="block text-xs font-semibold text-slate-500 mb-1">{language === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Method'}</label>
                      <select
                        id="t-method"
                        value={treatmentPaymentMethod}
                        onChange={(e) => setTreatmentPaymentMethod(e.target.value)}
                        className="w-full border border-slate-205 rounded-xl px-2.5 py-2 text-xs font-semibold bg-white outline-none"
                      >
                        {configuredPaymentMethods.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {Number(cost) > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 px-3 py-2 rounded-xl">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPaidAmount(cost)}
                          className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                        >
                          {language === 'bn' ? 'সম্পূর্ণ পরিশোধ' : 'Full Paid'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaidAmount('0')}
                          className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold cursor-pointer"
                        >
                          {language === 'bn' ? 'সব বকেয়া' : 'Full Due'}
                        </button>
                      </div>
                      <span className="font-bold text-slate-600 tabular-nums">
                        {language === 'bn' ? 'বকেয়া:' : 'Due:'} {formatBDT(Math.max(0, (Number(cost) || 0) - (Number(paidAmount) || 0)))}
                      </span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="t-notes" className="block text-xs font-semibold text-slate-500 mb-1">{t('notes')}</label>
                    <textarea
                      id="t-notes"
                      rows={2}
                      value={treatmentNotes}
                      onChange={(e) => setTreatmentNotes(e.target.value)}
                      placeholder={language === 'bn' ? 'চিকিৎসা সম্পর্কিত অতিরিক্ত কোনো তথ্য' : 'Clinical notes or follow-up reminder'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                    />
                  </div>
                </div>

                <div className="flex justify-end space-x-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsTreatmentModalOpen(false)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    id="btn-save-treatment-record"
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer"
                  >
                    {t('save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Receive Patient Due Modal */}
      {isReceiveDueModalOpen && activePatient && (
        <ModalPortal>
          <div
            onClick={() => {
              setIsReceiveDueModalOpen(false);
              setDueReceiveAmount('');
              setDueTargetTreatmentId('');
              setDueFormError('');
            }}
            className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 my-auto animate-scale-up"
            >
              
              {/* Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
                <h3 className="text-sm font-extrabold text-slate-800 tracking-tight flex items-center gap-1.5">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  {language === 'bn' ? 'বকেয়া পেমেন্ট সংগ্রহ' : 'Receive Patient Due Amount'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsReceiveDueModalOpen(false);
                    setDueReceiveAmount('');
                    setDueTargetTreatmentId('');
                    setDueFormError('');
                  }}
                  className="p-1.5 hover:bg-slate-200/50 text-slate-450 hover:text-slate-850 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Content & Form */}
              <form onSubmit={handleReceiveDue} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {dueFormError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{dueFormError}</span>
                    </div>
                  )}

                  {/* Patient Quick Details Card */}
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100/80 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'রোগী' : 'Patient'}</span>
                      <span className="text-xs font-extrabold text-slate-850">{activePatient.name}</span>
                    </div>
                    {activePatient.phone && (
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'মোবাইল' : 'Phone'}</span>
                        <span className="text-xs font-semibold text-slate-650">{activePatient.phone}</span>
                      </div>
                    )}
                    <div className="border-t border-slate-200/60 pt-2 flex justify-between items-center tabular-nums">
                      <span className="text-[10px] text-rose-800 font-bold uppercase tracking-wider">{language === 'bn' ? 'সর্বমোট বকেয়া পাওনা' : 'Total Outstanding Due'}</span>
                      <span className="text-sm font-black text-rose-600">{formatBDT(totalDueAmount)}</span>
                    </div>
                  </div>

                  {/* Target Treatment Optional Selector */}
                  <div>
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">
                      {language === 'bn' ? 'কোন ট্রিটমেন্টের বকেয়া?' : 'Apply Payment To'}
                    </label>
                    <select
                      value={dueTargetTreatmentId}
                      onChange={(e) => {
                        const tid = e.target.value;
                        setDueTargetTreatmentId(tid);
                        if (tid) {
                          const target = patientTreatments.find((t) => t.id === tid);
                          if (target) setDueReceiveAmount(String(getTreatmentDue(target)));
                          setDueSplitMap({});
                        } else {
                          setDueReceiveAmount(String(totalDueAmount));
                          setDueSplitMap(buildFifoSplitMap(totalDueAmount));
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold"
                    >
                      <option value="">
                        {language === 'bn' ? 'সব বকেয়া (এক পেমেন্টে ভাগ করে সমন্বয়)' : 'Split Across Unpaid Treatments'}
                      </option>
                      {patientTreatments
                        .filter((t) => getTreatmentDue(t) > 0)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.treatmentName} ({t.date}) — Due {formatBDT(getTreatmentDue(t))}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* Amount & Payment Method */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block">{language === 'bn' ? 'সংগৃহীত টাকা (৳)' : 'Amount (৳)'}</label>
                      <input
                        type="number"
                        min={1}
                        value={dueReceiveAmount}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDueReceiveAmount(val);
                          if (!dueTargetTreatmentId) {
                            setDueSplitMap(buildFifoSplitMap(Number(val) || 0));
                          }
                        }}
                        max={totalDueAmount}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition tabular-nums"
                        placeholder={language === 'bn' ? 'টাকার পরিমাণ' : 'Enter amount'}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block">{language === 'bn' ? 'মাধ্যম' : 'Method'}</label>
                      <select
                        value={duePaymentMethod}
                        onChange={(e) => setDuePaymentMethod(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                      >
                        {configuredPaymentMethods.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (dueTargetTreatmentId) {
                          const t = patientTreatments.find((item) => item.id === dueTargetTreatmentId);
                          if (t) setDueReceiveAmount(String(getTreatmentDue(t)));
                        } else {
                          setDueReceiveAmount(totalDueAmount.toString());
                          setDueSplitMap(buildFifoSplitMap(totalDueAmount));
                        }
                      }}
                      className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                    >
                      {language === 'bn' ? 'সম্পূর্ণ বকেয়া পরিশোধ' : 'Pay Full Due'}
                    </button>
                    {!dueTargetTreatmentId && patientTreatments.filter((t) => getTreatmentDue(t) > 0).length >= 2 && (
                      <button
                        type="button"
                        onClick={() => setDueSplitMap(buildFifoSplitMap(Number(dueReceiveAmount) || 0))}
                        className="text-[10px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                      >
                        {language === 'bn' ? 'অটো ভাগ (পুরাতন আগে)' : 'Auto Split (Oldest First)'}
                      </button>
                    )}
                  </div>

                  {/* Interactive Multi-Treatment Split Breakdown */}
                  {!dueTargetTreatmentId && (() => {
                    const unpaidRows = patientTreatments
                      .filter((t) => getTreatmentDue(t) > 0)
                      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
                    if (unpaidRows.length < 2) return null;
                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                          <span>{language === 'bn' ? 'কোন ট্রিটমেন্টে কত টাকা জমা হবে' : 'Split Across Unpaid Treatments'}</span>
                          <span className="tabular-nums text-emerald-700">
                            {formatBDT(Number(dueReceiveAmount) || 0)}
                          </span>
                        </div>
                        <div className="space-y-2 max-h-44 overflow-y-auto pr-0.5">
                          {unpaidRows.map((tr) => {
                            const maxDue = getTreatmentDue(tr);
                            return (
                              <div key={tr.id} className="bg-white border border-slate-200/80 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-slate-800 truncate">{tr.treatmentName}</p>
                                  <p className="text-[10px] text-slate-500 tabular-nums">
                                    {tr.date} · {language === 'bn' ? 'বকেয়া' : 'Due'} {formatBDT(maxDue)}
                                  </p>
                                </div>
                                <input
                                  type="number"
                                  min={0}
                                  max={maxDue}
                                  step="any"
                                  value={dueSplitMap[tr.id] ?? ''}
                                  onChange={(e) => {
                                    const rawVal = e.target.value;
                                    const clamped = rawVal === '' ? '' : String(Math.min(maxDue, Math.max(0, Number(rawVal) || 0)));
                                    const nextMap = { ...dueSplitMap, [tr.id]: clamped };
                                    setDueSplitMap(nextMap);
                                    const sumPaisa = unpaidRows.reduce(
                                      (acc, row) => acc + Math.max(0, toPaisa(nextMap[row.id] || 0)),
                                      0
                                    );
                                    setDueReceiveAmount(sumPaisa > 0 ? String(fromPaisa(sumPaisa)) : '');
                                  }}
                                  placeholder="0"
                                  className="w-24 border border-slate-200 rounded-lg px-2 py-1 text-right text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{language === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'}</label>
                    <input
                      type="text"
                      value={dueNote}
                      onChange={(e) => setDueNote(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: ডিসকাউন্ট বাদে বা রেফারেন্স নম্বর' : 'e.g., Counter cash or bKash ref'}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Form Buttons */}
                <div className="flex flex-wrap justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsReceiveDueModalOpen(false);
                      setDueReceiveAmount('');
                      setDueTargetTreatmentId('');
                      setDueFormError('');
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
                  >
                    {language === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingDue}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-60"
                  >
                    {isSubmittingDue ? '...' : (language === 'bn' ? 'পেমেন্ট সেভ করুন' : 'Confirm Payment')}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingDue}
                    onClick={() => executeCollectDue(true)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-sm transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'সেভ ও রসিদ প্রিন্ট' : 'Save & Print'}</span>
                  </button>
                </div>
              </form>

            </div>
          </div>
        </ModalPortal>
      )}

      {lightboxDoc && (
        <ModalPortal>
          <div
            onClick={() => setLightboxDoc(null)}
            className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 my-auto"
            >
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                    {lightboxDoc.attachmentType.replace('_', ' ')}
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-800 truncate">{lightboxDoc.title}</h3>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={lightboxDoc.url}
                    download={lightboxDoc.fileName || `${lightboxDoc.title || 'document'}`}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition whitespace-nowrap"
                  >
                    {language === 'bn' ? 'ডাউনলোড' : 'Download'}
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxDoc(null)}
                    className="p-1.5 rounded-lg bg-slate-200/70 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-5 overflow-auto flex-1 flex flex-col items-center justify-center bg-slate-900/5">
                {lightboxDoc.mimeType?.startsWith('image/') ? (
                  <img
                    src={lightboxDoc.url}
                    alt={lightboxDoc.title}
                    className="max-h-[68vh] w-auto object-contain rounded-xl shadow-sm"
                  />
                ) : (
                  <div className="p-8 text-center space-y-3">
                    <FileText className="w-12 h-12 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">{lightboxDoc.fileName}</p>
                    <p className="text-[11px] text-slate-500">
                      {language === 'bn' ? 'প্রিভিউ অনুপলব্ধ — ডাউনলোড করে দেখুন।' : 'Use Download above to open this document.'}
                    </p>
                  </div>
                )}
                {lightboxDoc.notes && (
                  <p className="mt-3 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-3.5 py-2 w-full">
                    {lightboxDoc.notes}
                  </p>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmId)}
        title={language === 'bn' ? 'রোগী ডিলিট নিশ্চিত করুন' : 'Delete Patient Profile'}
        message={language === 'bn' ? 'আপনি কি নিশ্চিতভাবে এই পেশেন্টটি ডিলিট করতে চান?' : 'Are you sure you want to delete this patient profile?'}
        confirmLabel={language === 'bn' ? 'ডিলিট করুন' : 'Delete'}
        cancelLabel={language === 'bn' ? 'বাতিল' : 'Cancel'}
        onConfirm={confirmDeletePatient}
        onCancel={() => setDeleteConfirmId(null)}
      />

    </div>
  );
};
