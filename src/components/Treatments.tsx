import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ModalPortal, ConfirmDialog } from './ModalPortal';
import { Treatment } from '../types';
import {
  Activity,
  Search,
  Trash2,
  CheckCircle,
  AlertCircle,
  CheckCircle2,
  Plus,
  User,
  Banknote,
  Printer,
  X,
  Check,
  Clock,
  Layers,
} from 'lucide-react';
import {
  FDI_LOWER_LEFT,
  FDI_LOWER_RIGHT,
  FDI_UPPER_LEFT,
  FDI_UPPER_RIGHT,
  formatBDT,
  fromPaisa,
  getEffectivePermissions,
  getTodayLocalDate,
  printHtmlViaIframe,
  toPaisa,
} from '../utils/clinicalBilling';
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

interface TreatmentsProps {
  selectedPatientId?: string;
  setSelectedPatientId?: (id: string | undefined) => void;
}

const UPPER_TEETH = [...FDI_UPPER_RIGHT, ...FDI_UPPER_LEFT];
const LOWER_TEETH = [...FDI_LOWER_RIGHT, ...FDI_LOWER_LEFT];

export const Treatments: React.FC<TreatmentsProps> = ({
  selectedPatientId: propPatientId,
  setSelectedPatientId: propSetPatientId,
}) => {
  const {
    patients,
    treatments,
    doctors,
    appointments,
    clinicSettings,
    addTreatment,
    updateTreatment,
    deleteTreatment,
    addTransaction,
    language,
    t,
    currentUser,
    activeBranchId,
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const canManage = Boolean(effPerms.canManageTreatments || currentUser?.role === 'admin');
  const canReceivePayment = Boolean(
    effPerms.canRecordPayments || effPerms.canManageTransactions || effPerms.canManageTreatments || currentUser?.role === 'admin'
  );

  // Patient selection state (synced with App if provided, or local)
  const [localPatientId, setLocalPatientId] = useState<string | undefined>(propPatientId);
  useEffect(() => {
    if (propPatientId !== undefined) {
      setLocalPatientId(propPatientId);
    }
  }, [propPatientId]);

  const activePatientId = propPatientId !== undefined ? propPatientId : localPatientId;
  const selectPatient = (id: string | undefined) => {
    setLocalPatientId(id);
    if (propSetPatientId) propSetPatientId(id);
  };

  // Left-panel patient filters
  const [patientSearch, setPatientSearch] = useState('');
  const [patientListFilter, setPatientListFilter] = useState<'all' | 'hasDue' | 'activeTreat'>('all');

  // Right-panel treatment filters
  const [treatmentSearch, setTreatmentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ongoing' | 'completed' | 'due'>('all');

  // Page feedback & delete confirmation
  const [pageFeedback, setPageFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Add New Treatment Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formPatientId, setFormPatientId] = useState('');
  const [formPatientSearch, setFormPatientSearch] = useState('');
  const [formDoctorId, setFormDoctorId] = useState('');
  const [formTreatmentName, setFormTreatmentName] = useState('');
  const [formToothNumbers, setFormToothNumbers] = useState<string[]>([]);
  const [formShowTeethMap, setFormShowTeethMap] = useState(true);
  const [formStatus, setFormStatus] = useState<string>('In Progress');
  const [formCost, setFormCost] = useState('');
  const [formPaidNow, setFormPaidNow] = useState('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>('Cash');
  const [formNotes, setFormNotes] = useState('');
  const [addFormError, setAddFormError] = useState('');
  const [isSavingTreatment, setIsSavingTreatment] = useState(false);

  // Receive Due Modal State (supports specific treatment OR patient-wide FIFO)
  const [dueModalContext, setDueModalContext] = useState<{
    patientId: string;
    patientName: string;
    treatment?: Treatment;
    maxDue: number;
  } | null>(null);
  const [duePayAmount, setDuePayAmount] = useState('');
  const [duePayMethod, setDuePayMethod] = useState<string>('Cash');
  const [duePayNote, setDuePayNote] = useState('');
  const [isSubmittingDue, setIsSubmittingDue] = useState(false);
  const [dueError, setDueError] = useState('');

  const configuredStatuses = useMemo(
    () => getConfiguredTreatmentStatuses(clinicSettings),
    [clinicSettings]
  );
  const configuredPaymentMethods = useMemo(
    () => getConfiguredPaymentMethods(clinicSettings),
    [clinicSettings]
  );
  const configuredQuickPresets = useMemo(
    () => getConfiguredQuickTreatmentPresets(clinicSettings),
    [clinicSettings]
  );

  const formatStatusLabel = (status: string) => {
    if (status === 'Completed') return t('completed');
    if (status === 'In Progress') return t('inProgress');
    if (status === 'Planned') return t('planned');
    return status;
  };

  const showFeedback = (type: 'success' | 'error', msg: string) => {
    setPageFeedback({ type, msg });
    setTimeout(() => setPageFeedback(null), 4000);
  };

  // Pre-compute treatment stats per patient
  const patientStatsMap = useMemo(() => {
    const map: Record<
      string,
      {
        count: number;
        ongoingCount: number;
        completedCount: number;
        totalCost: number;
        totalPaid: number;
        totalDue: number;
        lastDate: string;
      }
    > = {};

    treatments.forEach((tr) => {
      if (!tr.patientId) return;
      if (!map[tr.patientId]) {
        map[tr.patientId] = {
          count: 0,
          ongoingCount: 0,
          completedCount: 0,
          totalCost: 0,
          totalPaid: 0,
          totalDue: 0,
          lastDate: '',
        };
      }
      const entry = map[tr.patientId];
      entry.count += 1;
      if (isTreatmentStatusCompleted(tr.status)) entry.completedCount += 1;
      else entry.ongoingCount += 1;

      const cPaisa = toPaisa(tr.cost);
      const pPaisa = toPaisa(tr.paidAmount);
      entry.totalCost = fromPaisa(toPaisa(entry.totalCost) + cPaisa);
      entry.totalPaid = fromPaisa(toPaisa(entry.totalPaid) + pPaisa);
      entry.totalDue = Math.max(0, fromPaisa(toPaisa(entry.totalCost) - toPaisa(entry.totalPaid)));
      if (tr.date && tr.date > entry.lastDate) {
        entry.lastDate = tr.date;
      }
    });

    return map;
  }, [treatments]);

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    return patients
      .filter((p) => {
        const stats = patientStatsMap[p.id];
        if (patientListFilter === 'hasDue' && (!stats || stats.totalDue <= 0)) return false;
        if (patientListFilter === 'activeTreat' && (!stats || stats.ongoingCount <= 0)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.phone.includes(q) ||
          (p.patientCode && p.patientCode.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const statA = patientStatsMap[a.id];
        const statB = patientStatsMap[b.id];
        const dateA = statA?.lastDate || a.registeredAt || '';
        const dateB = statB?.lastDate || b.registeredAt || '';
        return dateB.localeCompare(dateA);
      });
  }, [patients, patientSearch, patientListFilter, patientStatsMap]);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === activePatientId) || null,
    [patients, activePatientId]
  );

  // Today's patient quick suggestion if no patient selected yet
  const todayStr = getTodayLocalDate();
  const todayPatientIds = useMemo(() => {
    const set = new Set<string>();
    appointments
      .filter((a) => a.date === todayStr && a.status !== 'Cancelled')
      .forEach((a) => set.add(a.patientId));
    return set;
  }, [appointments, todayStr]);

  // Scoped treatments (either for selected patient or all clinic treatments)
  const scopedTreatments = useMemo(() => {
    const base = activePatient ? treatments.filter((tItem) => tItem.patientId === activePatient.id) : treatments;
    const q = treatmentSearch.trim().toLowerCase();

    return base
      .filter((entry) => {
        const due = getTreatmentDue(entry);
        const completed = isTreatmentStatusCompleted(entry.status);
        if (statusFilter === 'ongoing' && completed) return false;
        if (statusFilter === 'completed' && !completed) return false;
        if (statusFilter === 'due' && due <= 0) return false;
        if (!q) return true;
        return (
          entry.treatmentName.toLowerCase().includes(q) ||
          entry.patientName.toLowerCase().includes(q) ||
          (entry.toothNumber && entry.toothNumber.toLowerCase().includes(q)) ||
          (entry.notes && entry.notes.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  }, [treatments, activePatient, treatmentSearch, statusFilter]);

  const activePatientTotals = useMemo(() => {
    if (!activePatient) return { totalCost: 0, totalPaid: 0, totalDue: 0, ongoing: 0, completed: 0 };
    const st = patientStatsMap[activePatient.id];
    return {
      totalCost: st?.totalCost || 0,
      totalPaid: st?.totalPaid || 0,
      totalDue: st?.totalDue || 0,
      ongoing: st?.ongoingCount || 0,
      completed: st?.completedCount || 0,
    };
  }, [activePatient, patientStatsMap]);

  const openNewTreatmentModal = (preselectedPatientId?: string) => {
    const targetPid = preselectedPatientId || activePatient?.id || '';
    const targetPatient = patients.find((p) => p.id === targetPid);
    const defaultDocId =
      currentUser?.linkedDoctorId ||
      targetPatient?.primaryDoctorId ||
      doctors.find((d) => d.accountStatus === 'Active')?.id ||
      '';

    setFormPatientId(targetPid);
    setFormPatientSearch('');
    setFormDoctorId(defaultDocId);
    setFormTreatmentName('');
    setFormToothNumbers([]);
    setFormStatus(
      configuredStatuses.includes('In Progress')
        ? 'In Progress'
        : configuredStatuses[0] || 'In Progress'
    );
    setFormCost('');
    setFormPaidNow('');
    setFormPaymentMethod(configuredPaymentMethods[0] || 'Cash');
    setFormNotes('');
    setAddFormError('');
    setIsAddModalOpen(true);
  };

  const handleToggleFormTooth = (tooth: string) => {
    setFormToothNumbers((prev) =>
      prev.includes(tooth) ? prev.filter((item) => item !== tooth) : [...prev, tooth].sort((a, b) => Number(a) - Number(b))
    );
  };

  const handleSaveNewTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddFormError('');

    const targetPatient = patients.find((p) => p.id === formPatientId);
    if (!targetPatient) {
      setAddFormError(language === 'bn' ? 'দয়া করে একজন রোগী নির্বাচন করুন।' : 'Please select a patient.');
      return;
    }
    if (!formTreatmentName.trim()) {
      setAddFormError(language === 'bn' ? 'ট্রিটমেন্টের নাম লিখুন বা তালিকা থেকে বেছে নিন।' : 'Please enter or choose a treatment name.');
      return;
    }

    const costNum = Number(formCost || 0);
    const paidNum = Number(formPaidNow || 0);
    if (isNaN(costNum) || costNum < 0) {
      setAddFormError(language === 'bn' ? 'সঠিক ট্রিটমেন্ট ফি লিখুন।' : 'Please enter a valid treatment cost.');
      return;
    }
    if (isNaN(paidNum) || paidNum < 0 || (costNum > 0 && paidNum > costNum)) {
      setAddFormError(
        language === 'bn'
          ? 'জমা টাকার পরিমাণ মোট ফির চেয়ে বেশি হতে পারবে না।'
          : 'Paid amount cannot exceed total treatment cost.'
      );
      return;
    }

    const chosenDoctor = doctors.find((d) => d.id === formDoctorId);
    setIsSavingTreatment(true);
    try {
      await recordTreatmentWithPayment({
        addTreatment,
        addTransaction,
        patient: targetPatient,
        treatmentName: formTreatmentName.trim(),
        toothNumber: formToothNumbers.join(', '),
        notes: formNotes.trim(),
        cost: costNum,
        paidNow: paidNum,
        paymentMethod: formPaymentMethod,
        status: formStatus,
        doctorId: chosenDoctor?.id || currentUser?.linkedDoctorId || '',
        doctorName: chosenDoctor?.fullName || currentUser?.name || clinicSettings?.doctorName || 'Doctor',
        branchId: activeBranchId !== 'all' ? activeBranchId : targetPatient.branchId || 'branch_main',
        currentUser,
        language,
      });

      selectPatient(targetPatient.id);
      setIsAddModalOpen(false);
      showFeedback(
        'success',
        language === 'bn'
          ? 'নতুন ট্রিটমেন্ট যুক্ত হয়েছে এবং পেমেন্ট থাকলে আয় হিসাবে সংরক্ষিত হয়েছে!'
          : 'Treatment added and payment synced to Income Report!'
      );
    } catch (err: any) {
      console.error(err);
      setAddFormError(err?.message || (language === 'bn' ? 'ট্রিটমেন্ট সেভ করতে সমস্যা হয়েছে।' : 'Failed to save treatment.'));
    } finally {
      setIsSavingTreatment(false);
    }
  };

  const handleChangeStatus = async (entry: Treatment, nextStatus: string) => {
    if (!canManage || !nextStatus) return;
    try {
      await updateTreatment(entry.id, { status: nextStatus });
    } catch (err) {
      console.error(err);
      showFeedback('error', language === 'bn' ? 'স্ট্যাটাস আপডেট করা যায়নি।' : 'Could not update status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await deleteTreatment(deleteTargetId);
      setDeleteTargetId(null);
      showFeedback('success', language === 'bn' ? 'ট্রিটমেন্ট রেকর্ড মুছে ফেলা হয়েছে।' : 'Treatment record deleted.');
    } catch (err) {
      console.error(err);
      showFeedback('error', language === 'bn' ? 'রেকর্ড ডিলিট করতে সমস্যা হয়েছে।' : 'Could not delete treatment record.');
    } finally {
      setIsDeleting(false);
    }
  };

  const openDueModal = (patientId: string, patientName: string, maxDue: number, treatment?: Treatment) => {
    setDueError('');
    setDuePayAmount(maxDue.toString());
    setDuePayMethod(configuredPaymentMethods[0] || 'Cash');
    setDuePayNote('');
    setDueModalContext({ patientId, patientName, treatment, maxDue });
  };

  const handleSubmitDuePayment = async (e: React.FormEvent, shouldPrint = false) => {
    e.preventDefault();
    if (!dueModalContext) return;
    setDueError('');

    const amt = Number(duePayAmount);
    if (isNaN(amt) || amt <= 0) {
      setDueError(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকার পরিমাণ লিখুন।' : 'Please enter a valid payment amount.');
      return;
    }

    setIsSubmittingDue(true);
    try {
      const res = await collectTreatmentDuePayment({
        treatments,
        updateTreatment,
        addTransaction,
        patientId: dueModalContext.patientId,
        patientName: dueModalContext.patientName,
        amount: amt,
        paymentMethod: duePayMethod,
        note: duePayNote,
        targetTreatmentId: dueModalContext.treatment?.id,
        branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
        currentUser,
        language,
      });

      const targetPatientObj = patients.find((p) => p.id === dueModalContext.patientId);
      if (shouldPrint && targetPatientObj) {
        const updatedPatientTreats = treatments
          .filter((tItem) => tItem.patientId === targetPatientObj.id)
          .map((tItem) =>
            dueModalContext.treatment && tItem.id === dueModalContext.treatment.id
              ? { ...tItem, paidAmount: Number(tItem.paidAmount || 0) + res.appliedAmount }
              : tItem
          );
        const html = buildPatientPaymentReceiptHtml({
          clinicSettings,
          patient: targetPatientObj,
          treatments: updatedPatientTreats,
          paymentAmount: res.appliedAmount,
          paymentMethod: duePayMethod,
          paymentDate: todayStr,
          receiptNo: res.receiptCode,
          receivedBy: currentUser?.name || 'Reception',
          note: duePayNote,
          language,
        });
        printHtmlViaIframe(html);
      }

      setDueModalContext(null);
      setDuePayAmount('');
      setDuePayNote('');
      showFeedback(
        'success',
        language === 'bn'
          ? `${formatBDT(res.appliedAmount)} বকেয়া গ্রহণ হয়েছে ও ইনকাম রিপোর্টে যোগ হয়েছে!`
          : `Collected ${formatBDT(res.appliedAmount)} and added to Income Report!`
      );
    } catch (err: any) {
      console.error(err);
      setDueError(err?.message || (language === 'bn' ? 'পেমেন্ট গ্রহণ করতে সমস্যা হয়েছে।' : 'Failed to collect payment.'));
    } finally {
      setIsSubmittingDue(false);
    }
  };

  const formCostNum = Number(formCost || 0);
  const formPaidNum = Number(formPaidNow || 0);
  const formCalculatedDue = Math.max(0, fromPaisa(toPaisa(formCostNum) - toPaisa(formPaidNum)));

  const modalFilteredPatients = useMemo(() => {
    const q = formPatientSearch.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        (p.patientCode && p.patientCode.toLowerCase().includes(q))
    );
  }, [patients, formPatientSearch]);

  return (
    <div className="space-y-5 font-sans">
      {/* Top Bar Contract */}
      <div className="bg-white border border-slate-200 rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-600 shrink-0" />
            <span>{language === 'bn' ? 'ট্রিটমেন্ট ও রোগীর চিকিৎসা তালিকা' : 'Patient Treatments & History'}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn'
              ? 'রোগী নির্বাচন করে পূর্বের ও চলমান সব ট্রিটমেন্ট দেখুন, নতুন ট্রিটমেন্ট দিন এবং পেমেন্ট ট্র্যাক করুন'
              : 'Select any patient to inspect past and ongoing treatments, add new procedures, and track balances'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {pageFeedback && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                pageFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {pageFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{pageFeedback.msg}</span>
            </div>
          )}

          {canManage && (
            <button
              id="btn-new-treatment"
              type="button"
              onClick={() => openNewTreatmentModal()}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'bn' ? 'নতুন ট্রিটমেন্ট দিন' : 'New Treatment'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Patient-Centric Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Patient Picker */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col max-h-[720px]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-4 h-4 text-blue-600" />
              <span>{language === 'bn' ? 'রোগী নির্বাচন করুন' : 'Select Patient'}</span>
            </h2>
            <button
              type="button"
              onClick={() => selectPatient(undefined)}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                !activePatient
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {language === 'bn' ? 'সকল রোগী' : 'All Patients'}
            </button>
          </div>

          <div className="relative mt-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              placeholder={language === 'bn' ? 'নাম বা ফোন দিয়ে খুঁজুন...' : 'Search name, phone, ID...'}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs outline-none focus:bg-white focus:border-blue-500 transition"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mt-2.5">
            {(
              [
                { id: 'all', bn: 'সবাই', en: 'All' },
                { id: 'activeTreat', bn: 'চলমান', en: 'Ongoing' },
                { id: 'hasDue', bn: 'বকেয়া আছে', en: 'Due' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPatientListFilter(tab.id)}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  patientListFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {language === 'bn' ? tab.bn : tab.en}
              </button>
            ))}
          </div>

          <div className="mt-3 flex-1 overflow-y-auto divide-y divide-slate-100 pr-0.5">
            {filteredPatients.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                {language === 'bn' ? 'কোনো রোগী পাওয়া যায়নি।' : 'No matching patients found.'}
              </div>
            ) : (
              filteredPatients.map((p) => {
                const stats = patientStatsMap[p.id];
                const isSelected = activePatient?.id === p.id;
                const isTodayApp = todayPatientIds.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPatient(p.id)}
                    className={`w-full text-left py-3 px-3 rounded-xl transition flex items-start justify-between gap-2 cursor-pointer ${
                      isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-extrabold truncate ${isSelected ? 'text-blue-800' : 'text-slate-800'}`}>
                          {p.name}
                        </span>
                        {isTodayApp && (
                          <span className="text-[10px] font-bold text-teal-700 shrink-0">
                            · {language === 'bn' ? 'আজকের ভিজিট' : 'Today'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate tabular-nums">
                        {p.phone} · {stats ? `${stats.count} ${language === 'bn' ? 'টি ট্রিটমেন্ট' : 'treatments'}` : language === 'bn' ? 'ট্রিটমেন্ট নেই' : 'No treatments'}
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      {stats && stats.totalDue > 0 ? (
                        <span className="text-[11px] font-extrabold text-rose-600 block">
                          {language === 'bn' ? 'বকেয়া' : 'Due'} {formatBDT(stats.totalDue)}
                        </span>
                      ) : stats && stats.count > 0 ? (
                        <span className="text-[11px] font-bold text-emerald-700 block">
                          {language === 'bn' ? 'পরিশোধিত' : 'Settled'}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Patient Treatments Timeline OR Clinic-wide Treatments */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          {activePatient ? (
            <>
              {/* Active Patient Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-blue-700">
                      {activePatient.patientCode || activePatient.id.slice(0, 6).toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{activePatient.phone}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activePatient.age} {language === 'bn' ? 'বছর' : 'yrs'} · {activePatient.gender}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1 truncate">
                    {activePatient.name}
                  </h2>
                  {(activePatient.allergies || (activePatient.medicalHistory && activePatient.medicalHistory.length > 0)) && (
                    <p className="text-[11px] font-semibold text-rose-700 mt-1">
                      {language === 'bn' ? 'সতর্কতা:' : 'Medical Alert:'}{' '}
                      {[activePatient.allergies, ...(activePatient.medicalHistory || [])].filter(Boolean).join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canReceivePayment && activePatientTotals.totalDue > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        openDueModal(activePatient.id, activePatient.name, activePatientTotals.totalDue)
                      }
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Banknote className="w-4 h-4" />
                      <span>
                        {language === 'bn'
                          ? `বকেয়া নিন (${formatBDT(activePatientTotals.totalDue)})`
                          : `Receive Due (${formatBDT(activePatientTotals.totalDue)})`}
                      </span>
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openNewTreatmentModal(activePatient.id)}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{language === 'bn' ? 'নতুন ট্রিটমেন্ট' : 'Add Treatment'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 3 Clean Summary Metrics */}
              <div className="grid grid-cols-3 gap-3">
                <div className="border border-slate-200 rounded-xl p-3.5">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {language === 'bn' ? 'মোট ট্রিটমেন্ট বিল' : 'Total Billed'}
                  </span>
                  <span className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 block">
                    {formatBDT(activePatientTotals.totalCost)}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-xl p-3.5">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {language === 'bn' ? 'মোট পরিশোধ' : 'Total Paid'}
                  </span>
                  <span className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5 block">
                    {formatBDT(activePatientTotals.totalPaid)}
                  </span>
                </div>
                <div
                  className={`border rounded-xl p-3.5 ${
                    activePatientTotals.totalDue > 0 ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200'
                  }`}
                >
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {language === 'bn' ? 'বকেয়া পাওনা' : 'Remaining Due'}
                  </span>
                  <span
                    className={`text-lg font-extrabold tabular-nums mt-0.5 block ${
                      activePatientTotals.totalDue > 0 ? 'text-rose-700' : 'text-slate-700'
                    }`}
                  >
                    {formatBDT(activePatientTotals.totalDue)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>{language === 'bn' ? 'সকল রোগীর ট্রিটমেন্ট তালিকা' : 'All Clinic Treatments'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {language === 'bn'
                    ? 'কোনো রোগীর নামের উপর ক্লিক করলে তার সম্পূর্ণ ট্রিটমেন্ট ইতিহাস দেখতে পারবেন'
                    : 'Click any patient from the list or table below to see their full treatment timeline'}
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                {scopedTreatments.length} {language === 'bn' ? 'টি রেকর্ড' : 'records'}
              </span>
            </div>
          )}

          {/* Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {(
                [
                  { id: 'all', bn: 'সবগুলো', en: 'All' },
                  { id: 'ongoing', bn: 'চলমান / প্ল্যানড', en: 'Ongoing' },
                  { id: 'completed', bn: 'সম্পন্ন', en: 'Completed' },
                  { id: 'due', bn: 'বকেয়া আছে', en: 'Due Pending' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {language === 'bn' ? f.bn : f.en}
                </button>
              ))}
            </div>

            <div className="relative sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                id="treat-search-input"
                type="text"
                value={treatmentSearch}
                onChange={(e) => setTreatmentSearch(e.target.value)}
                placeholder={language === 'bn' ? 'ট্রিটমেন্ট বা দাঁত খুঁজুন...' : 'Filter treatment or tooth...'}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs outline-none focus:bg-white focus:border-blue-500 transition"
              />
            </div>
          </div>

          {/* Treatment List */}
          {scopedTreatments.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-slate-200 rounded-2xl space-y-3">
              <Activity className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-semibold text-slate-500">
                {activePatient
                  ? language === 'bn'
                    ? `${activePatient.name}-এর জন্য কোনো ট্রিটমেন্ট এখনো যুক্ত করা হয়নি।`
                    : `No treatments recorded for ${activePatient.name} yet.`
                  : language === 'bn'
                  ? 'কোনো ট্রিটমেন্ট রেকর্ড পাওয়া যায়নি।'
                  : 'No treatment records match your current filter.'}
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => openNewTreatmentModal(activePatient?.id)}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'প্রথম ট্রিটমেন্ট যুক্ত করুন' : 'Log First Treatment'}</span>
                </button>
              )}
            </div>
          ) : activePatient ? (
            /* Patient-Scoped Clean Chronological Cards */
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
              {scopedTreatments.map((entry) => {
                const isCompleted = isTreatmentStatusCompleted(entry.status);
                const dueAmount = getTreatmentDue(entry);
                const statusOptions = configuredStatuses.includes(entry.status)
                  ? configuredStatuses
                  : [entry.status, ...configuredStatuses];

                return (
                  <div key={entry.id} className="p-4 hover:bg-slate-50/70 transition space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{entry.date}</span>
                          {(entry.doctorName || entry.performedByName) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Dr. {(entry.doctorName || entry.performedByName || '').replace(/^Dr\.\s*/i, '')}</span>
                            </>
                          )}
                          {entry.toothNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-blue-700">
                                {language === 'bn' ? `দাঁত #${entry.toothNumber}` : `Tooth #${entry.toothNumber}`}
                              </span>
                            </>
                          )}
                        </div>

                        <h3 className="text-sm font-extrabold text-slate-900">{entry.treatmentName}</h3>

                        {entry.notes && (
                          <p className="text-xs text-slate-600 leading-relaxed">{entry.notes}</p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-sm font-extrabold text-slate-900">{formatBDT(entry.cost)}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className="text-emerald-700 font-semibold">
                              {language === 'bn' ? 'জমা' : 'Paid'} {formatBDT(entry.paidAmount)}
                            </span>
                            {dueAmount > 0 && (
                              <span className="text-rose-600 font-bold">
                                {' '}
                                · {language === 'bn' ? 'বকেয়া' : 'Due'} {formatBDT(dueAmount)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {canManage ? (
                            <select
                              id={`select-treat-status-${entry.id}`}
                              value={entry.status}
                              onChange={(e) => handleChangeStatus(entry, e.target.value)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition outline-none cursor-pointer ${
                                isCompleted
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-blue-50 border-blue-200 text-blue-800'
                              }`}
                            >
                              {statusOptions.map((st) => (
                                <option key={st} value={st}>
                                  {formatStatusLabel(st)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                                isCompleted
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-blue-50 border-blue-200 text-blue-800'
                              }`}
                            >
                              {isCompleted ? <CheckCircle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                              <span>{formatStatusLabel(entry.status)}</span>
                            </span>
                          )}

                          {canReceivePayment && dueAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => openDueModal(entry.patientId, entry.patientName, dueAmount, entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {language === 'bn' ? 'বকেয়া নিন' : 'Receive Due'}
                            </button>
                          )}

                          {canManage && (
                            <button
                              id={`btn-delete-treat-${entry.id}`}
                              type="button"
                              onClick={() => setDeleteTargetId(entry.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                              title={t('delete')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {entry.paymentHistory && entry.paymentHistory.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        {entry.paymentHistory.map((ph, idx) => (
                          <span key={ph.id || idx} className="tabular-nums">
                            {ph.date} · {formatBDT(ph.amount)} ({ph.method})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Clinic-Wide Table when "All Patients" is selected */
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="px-4 py-3">{t('patientName')}</th>
                    <th className="px-4 py-3">{t('treatmentName')}</th>
                    <th className="px-4 py-3 text-right">{language === 'bn' ? 'বিল / পরিশোধ / বকেয়া' : 'Billing'}</th>
                    <th className="px-4 py-3">{t('status')}</th>
                    <th className="px-4 py-3 text-right">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {scopedTreatments.map((entry) => {
                    const isCompleted = isTreatmentStatusCompleted(entry.status);
                    const dueAmount = getTreatmentDue(entry);
                    const statusOptions = configuredStatuses.includes(entry.status)
                      ? configuredStatuses
                      : [entry.status, ...configuredStatuses];
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => selectPatient(entry.patientId)}
                            className="font-bold text-blue-700 hover:underline text-left cursor-pointer"
                          >
                            {entry.patientName}
                          </button>
                          <div className="text-[11px] text-slate-400 tabular-nums">{entry.date}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800">{entry.treatmentName}</div>
                          {entry.toothNumber && (
                            <div className="text-[11px] text-slate-500">Tooth #{entry.toothNumber}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="font-extrabold text-slate-900">{formatBDT(entry.cost)}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className="text-emerald-700">{formatBDT(entry.paidAmount)}</span>
                            {dueAmount > 0 && <span className="text-rose-600 font-bold"> · Due {formatBDT(dueAmount)}</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {canManage ? (
                            <select
                              id={`select-treat-status-${entry.id}`}
                              value={entry.status}
                              onChange={(e) => handleChangeStatus(entry, e.target.value)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border outline-none cursor-pointer ${
                                isCompleted
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-blue-50 border-blue-200 text-blue-800'
                              }`}
                            >
                              {statusOptions.map((st) => (
                                <option key={st} value={st}>
                                  {formatStatusLabel(st)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap ${
                                isCompleted
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-blue-50 border-blue-200 text-blue-800'
                              }`}
                            >
                              {formatStatusLabel(entry.status)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canReceivePayment && dueAmount > 0 && (
                              <button
                                type="button"
                                onClick={() => openDueModal(entry.patientId, entry.patientName, dueAmount, entry)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                              >
                                {language === 'bn' ? 'বকেয়া নিন' : 'Receive'}
                              </button>
                            )}
                            {canManage && (
                              <button
                                id={`btn-delete-treat-${entry.id}`}
                                type="button"
                                onClick={() => setDeleteTargetId(entry.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                title={t('delete')}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ADD NEW TREATMENT MODAL */}
      {isAddModalOpen && (
        <ModalPortal>
          <div
            onClick={() => setIsAddModalOpen(false)}
            className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden my-auto animate-scale-up"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {language === 'bn' ? 'নতুন ট্রিটমেন্ট যুক্ত করুন' : 'Add New Treatment'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {language === 'bn'
                      ? 'প্রক্রিয়া, দাঁত ও পেমেন্ট একসাথে সেভ করুন'
                      : 'Log clinical treatment and initial payment in one simple step'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNewTreatment} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {addFormError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{addFormError}</span>
                    </div>
                  )}

                  {/* Patient + Dentist Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'রোগী নির্বাচন করুন *' : 'Select Patient *'}
                      </label>
                      {patients.length > 8 && (
                        <input
                          type="text"
                          value={formPatientSearch}
                          onChange={(e) => setFormPatientSearch(e.target.value)}
                          placeholder={language === 'bn' ? 'রোগীর নাম/ফোন ফিল্টার...' : 'Quick filter patient...'}
                          className="w-full mb-1.5 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] bg-slate-50 outline-none focus:bg-white focus:border-blue-500"
                        />
                      )}
                      <select
                        required
                        value={formPatientId}
                        onChange={(e) => setFormPatientId(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white font-semibold outline-none focus:border-blue-500"
                      >
                        <option value="">{language === 'bn' ? '-- রোগী বেছে নিন --' : '-- Choose Patient --'}</option>
                        {modalFilteredPatients.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.phone})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {language === 'bn' ? 'চিকিৎসক (Doctor)' : 'Attending Dentist'}
                      </label>
                      <select
                        value={formDoctorId}
                        onChange={(e) => setFormDoctorId(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white font-semibold outline-none focus:border-blue-500"
                      >
                        <option value="">{currentUser?.name || 'Clinic Doctor'}</option>
                        {doctors
                          .filter((d) => d.accountStatus === 'Active')
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              Dr. {d.fullName.replace(/^Dr\.\s*/i, '')} ({d.specialization})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick Dental Procedure Presets */}
                  {configuredQuickPresets.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">
                        {language === 'bn' ? 'দ্রুত ট্রিটমেন্ট বেছে নিন' : 'Quick Treatment Presets'}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {configuredQuickPresets.map((preset) => {
                          const label = language === 'bn' ? preset.bn : preset.en;
                          const active = formTreatmentName === label;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setFormTreatmentName(label);
                                if (preset.defaultCost > 0) setFormCost(String(preset.defaultCost));
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition whitespace-nowrap cursor-pointer ${
                                active
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-blue-300'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Treatment Name & Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        {t('treatmentName')} *
                      </label>
                      <input
                        type="text"
                        required
                        value={formTreatmentName}
                        onChange={(e) => setFormTreatmentName(e.target.value)}
                        placeholder={language === 'bn' ? 'যেমন: রুট ক্যানেল (RCT)' : 'e.g. Root Canal, Composite Filling'}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">{t('status')}</label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white font-semibold outline-none focus:border-blue-500"
                      >
                        {configuredStatuses.map((st) => (
                          <option key={st} value={st}>
                            {formatStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Tooth Selector (FDI) */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {language === 'bn' ? 'দাঁতের নম্বর (FDI — ঐচ্ছিক)' : 'Tooth Number (FDI — Optional)'}
                        {formToothNumbers.length > 0 && (
                          <span className="text-blue-700 ml-2 font-mono">#{formToothNumbers.join(', ')}</span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        {formToothNumbers.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFormToothNumbers([])}
                            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            {language === 'bn' ? 'মুছুন' : 'Clear'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setFormShowTeethMap((v) => !v)}
                          className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          {formShowTeethMap
                            ? language === 'bn'
                              ? 'লুকান'
                              : 'Hide'
                            : language === 'bn'
                            ? 'দাঁত দেখুন'
                            : 'Show Map'}
                        </button>
                      </div>
                    </div>

                    {formShowTeethMap && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1">
                          {UPPER_TEETH.map((tooth) => {
                            const selected = formToothNumbers.includes(tooth);
                            return (
                              <button
                                key={tooth}
                                type="button"
                                onClick={() => handleToggleFormTooth(tooth)}
                                className={`w-7 h-7 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400'
                                }`}
                              >
                                {tooth}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {LOWER_TEETH.map((tooth) => {
                            const selected = formToothNumbers.includes(tooth);
                            return (
                              <button
                                key={tooth}
                                type="button"
                                onClick={() => handleToggleFormTooth(tooth)}
                                className={`w-7 h-7 rounded-md text-[11px] font-bold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400'
                                }`}
                              >
                                {tooth}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Billing & Initial Payment */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {language === 'bn' ? 'মোট ট্রিটমেন্ট ফি (৳)' : 'Total Fee (৳)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formCost}
                          onChange={(e) => setFormCost(e.target.value)}
                          placeholder="0"
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {language === 'bn' ? 'আজকে পরিশোধ (৳)' : 'Paid Today (৳)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={formCostNum > 0 ? formCostNum : undefined}
                          value={formPaidNow}
                          onChange={(e) => setFormPaidNow(e.target.value)}
                          placeholder="0"
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums outline-none focus:border-emerald-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {language === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
                        </label>
                        <select
                          value={formPaymentMethod}
                          onChange={(e) => setFormPaymentMethod(e.target.value)}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white font-semibold outline-none focus:border-blue-500"
                        >
                          {configuredPaymentMethods.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {formCostNum > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => setFormPaidNow(String(formCostNum))}
                              className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer"
                            >
                              {language === 'bn' ? 'সম্পূর্ণ পরিশোধ' : 'Full Paid'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormPaidNow(String(Math.round(formCostNum / 2)))}
                              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                            >
                              50%
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormPaidNow('0')}
                              className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold cursor-pointer"
                            >
                              {language === 'bn' ? 'পুরোটাই বকেয়া' : 'Full Due'}
                            </button>
                          </>
                        )}
                      </div>

                      <div className="text-xs font-bold tabular-nums">
                        <span className="text-slate-500">{language === 'bn' ? 'বাকি থাকবে:' : 'Remaining Due:'} </span>
                        <span className={formCalculatedDue > 0 ? 'text-rose-600' : 'text-emerald-700'}>
                          {formatBDT(formCalculatedDue)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clinical Notes */}
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {language === 'bn' ? 'ক্লিনিক্যাল নোট / মন্তব্য' : 'Clinical Notes'}
                    </label>
                    <textarea
                      rows={2}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder={language === 'bn' ? 'চিকিৎসা সম্পর্কিত জরুরি নোট লিখুন...' : 'Diagnosis, procedure details, next visit plan...'}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingTreatment}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {isSavingTreatment
                        ? t('loading')
                        : language === 'bn'
                        ? 'ট্রিটমেন্ট সেভ করুন'
                        : 'Save Treatment'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* RECEIVE DUE PAYMENT MODAL */}
      {dueModalContext && (
        <ModalPortal>
          <div
            onClick={() => setDueModalContext(null)}
            className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden my-auto animate-scale-up"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-600" />
                  <span>{language === 'bn' ? 'বকেয়া পেমেন্ট গ্রহণ' : 'Receive Due Payment'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setDueModalContext(null)}
                  className="p-1.5 hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={(e) => handleSubmitDuePayment(e, false)} className="p-6 space-y-4 overflow-y-auto">
                {dueError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700">
                    {dueError}
                  </div>
                )}

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{language === 'bn' ? 'রোগী:' : 'Patient:'}</span>
                    <strong className="text-slate-900">{dueModalContext.patientName}</strong>
                  </div>
                  {dueModalContext.treatment && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">{language === 'bn' ? 'ট্রিটমেন্ট:' : 'Treatment:'}</span>
                      <strong className="text-slate-800">{dueModalContext.treatment.treatmentName}</strong>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-slate-200">
                    <span className="text-rose-700 font-bold">{language === 'bn' ? 'বকেয়া পাওনা:' : 'Outstanding Due:'}</span>
                    <strong className="text-rose-700 tabular-nums">{formatBDT(dueModalContext.maxDue)}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {language === 'bn' ? 'প্রাপ্ত টাকা (৳)' : 'Amount (৳)'}
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      max={dueModalContext.maxDue}
                      value={duePayAmount}
                      onChange={(e) => setDuePayAmount(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      {language === 'bn' ? 'মাধ্যম' : 'Method'}
                    </label>
                    <select
                      value={duePayMethod}
                      onChange={(e) => setDuePayMethod(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white font-semibold outline-none focus:border-emerald-500"
                    >
                      {configuredPaymentMethods.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setDuePayAmount(String(dueModalContext.maxDue))}
                    className="text-[11px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold cursor-pointer"
                  >
                    {language === 'bn' ? 'সম্পূর্ণ বকেয়া পরিশোধ' : 'Pay Full Due'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {language === 'bn' ? 'মন্তব্য (ঐচ্ছিক)' : 'Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={duePayNote}
                    onChange={(e) => setDuePayNote(e.target.value)}
                    placeholder={language === 'bn' ? 'যেমন: রিসিপশনে নগদ জমা' : 'e.g. Paid at reception desk'}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setDueModalContext(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingDue}
                    onClick={(e) => handleSubmitDuePayment(e as any, true)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'সেভ ও প্রিন্ট' : 'Save & Print'}</span>
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingDue}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSubmittingDue ? '...' : language === 'bn' ? 'পেমেন্ট কনফার্ম' : 'Confirm Payment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        title={language === 'bn' ? 'ট্রিটমেন্ট রেকর্ড মুছে ফেলুন' : 'Delete Treatment Record'}
        message={language === 'bn' ? 'আপনি কি নিশ্চিত যে এই ট্রিটমেন্ট রেকর্ড ডিলিট করতে চান?' : 'Are you sure you want to delete this treatment record?'}
        confirmLabel={isDeleting ? t('loading') : language === 'bn' ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete'}
        cancelLabel={t('cancel')}
        isProcessing={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
};
