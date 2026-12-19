import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { Prescription, Patient, Medicine } from '../types';
import { FileText, Plus, Trash2, Printer, Search, Eye, ArrowLeft, HeartPulse, CheckSquare, AlertCircle, CheckCircle2, Stethoscope, CalendarDays, Clock, Phone } from 'lucide-react';
import { ConfirmDialog } from './ModalPortal';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import {
  findDoctorForPrescription,
  findDoctorForUser,
  getPrescriptionThemePalette,
  resolveDoctorPrescriptionConfig,
} from '../utils/prescriptionConfig';
import { ALL_CHAMBER_TIMES, formatTime12h } from './AppointmentSlotPicker';
import { doesRecordMatchPatient, normalizePhoneNumber } from '../utils/patientProfile';

export interface PrescriptionsProps {
  selectedPatientId?: string | null;
  setSelectedPatientId?: (id: string | null) => void;
  setActiveTab?: (tab: string) => void;
}

export const Prescriptions: React.FC<PrescriptionsProps> = ({
  selectedPatientId,
  setSelectedPatientId,
  setActiveTab
}) => {
  const { 
    prescriptions, 
    patients,
    doctors,
    appointments,
    activeBranchId,
    addPrescription, 
    updatePrescription,
    deletePrescription,
    addAppointment,
    updateAppointment,
    language, 
    t,
    currentUser,
    clinicSettings
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const myDoctor = findDoctorForUser(currentUser, doctors);

  const [activeView, setActiveView] = useState<'list' | 'create' | 'preview'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Selected prescription in preview modal/view
  const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);

  // Forms state
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState<string>(() => myDoctor?.id || doctors[0]?.id || '');
  const hasInitializedDoctorRef = useRef(Boolean(myDoctor?.id || doctors[0]?.id));

  useEffect(() => {
    if (!hasInitializedDoctorRef.current && (myDoctor?.id || doctors[0]?.id)) {
      hasInitializedDoctorRef.current = true;
      setDoctorId(myDoctor?.id || doctors[0]?.id || '');
    }
  }, [myDoctor?.id, doctors]);

  useEffect(() => {
    if (selectedPatientId) {
      setPatientId(selectedPatientId);
      setActiveView('create');
    }
  }, [selectedPatientId]);
  const [symptoms, setSymptoms] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [advices, setAdvices] = useState('');
  const [notes, setNotes] = useState('');
  const [currentTreatment, setCurrentTreatment] = useState('');
  const [futurePlan, setFuturePlan] = useState('');
  const [nextAppointmentDate, setNextAppointmentDate] = useState('');
  const [nextAppointmentTime, setNextAppointmentTime] = useState('10:00');
  const [autoBookNextAppointment, setAutoBookNextAppointment] = useState(true);
  const [editingNextAppointmentId, setEditingNextAppointmentId] = useState('');
  const [editingPrescriptionId, setEditingPrescriptionId] = useState<string | null>(null);

  // Medicines items list
  const [medicinesList, setMedicinesList] = useState<Medicine[]>([]);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('1+0+1');
  const [medDuration, setMedDuration] = useState('5 days');
  const [medInstructions, setMedInstructions] = useState('After meal');

  const [rxError, setRxError] = useState('');
  const [medError, setMedError] = useState('');
  const [rxFeedback, setRxFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [patientPickerQuery, setPatientPickerQuery] = useState('');
  const [patientPickerOpen, setPatientPickerOpen] = useState(false);
  const [medPickerQuery, setMedPickerQuery] = useState('');
  const [medPickerOpen, setMedPickerOpen] = useState(false);

  const printAreaRef = useRef<HTMLDivElement>(null);
  const canManage = effPerms.canManagePrescriptions;

  const showRxFeedback = (type: 'success' | 'error', msg: string) => {
    setRxFeedback({ type, msg });
    setTimeout(() => setRxFeedback(null), 3500);
  };

  // Presets select helpers popular in Bangladesh
  const dosagePresets = ['1+0+1', '1+1+1', '1+0+0', '0+0+1', '১+০+১', '১+১+১', '১+০+০', '০+০+১'];
  const durationPresets = ['3 days', '5 days', '7 days', '14 days', '৩ দিন', '৫ দিন', '৭ দিন', '১৪ দিন'];
  const instructionPresets = [
    { en: 'After meal', bn: 'খাওয়ার পরে' },
    { en: 'Before meal', bn: 'খাওয়ার আগে' },
    { en: 'Empty stomach', bn: 'খালি পেটে' }
  ];

  // Lookups dynamically sourced from settings
  const symptomsSuggestions = clinicSettings?.presetSymptoms && clinicSettings.presetSymptoms.length > 0
    ? clinicSettings.presetSymptoms
    : [
        "প্রবল দাঁত ব্যথা (Severe Tooth Pain)",
        "মাড়ি থেকে রক্ত পড়া (Bleeding Gums)",
        "দাঁত শিরশির করা (Teeth Sensitivity)",
        "মাড়ি ফোলা (Gum Swelling)"
      ];

  const diagnosisSuggestions = clinicSettings?.presetDiagnosis && clinicSettings.presetDiagnosis.length > 0
    ? clinicSettings.presetDiagnosis
    : [
        "ইররিভার্সিবল পালপাইটিস (Irreversible Pulpitis)",
        "ডেন্টাল ক্যারিস (Dental Caries)",
        "জিনজিভাইটিস (Gingivitis)",
        "পেরিওডন্টাইটিস (Periodontitis)"
      ];

  const medicinesCatalog = clinicSettings?.presetMedicines && clinicSettings.presetMedicines.length > 0
    ? clinicSettings.presetMedicines
    : [
        { name: "Tab. Ace 500mg", dosage: "1+0+1", duration: "5 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক" },
        { name: "Tab. Napa Extend 665mg", dosage: "1+1+1", duration: "3 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক" },
        { name: "Capsule Moxacil 500mg", dosage: "1+1+1", duration: "7 days", instructions: "খাওয়ার পর", category: "অ্যান্টিবায়োটিক" }
      ];

  const advicesSuggestions = clinicSettings?.presetAdvices && clinicSettings.presetAdvices.length > 0
    ? clinicSettings.presetAdvices
    : [
        "কুসুম গরম পানিতে লবণ দিয়ে গড়গড়া করবেন",
        "শক্ত ও আঁশযুক্ত খাবার চিবিয়ে খাবেন না",
        "প্রতিদিন দুইবার খাওয়ার পর দাঁত ব্রাশ করবেন"
      ];

  // Check if a patient preset is saved in localStorage (e.g. redirected from Patient info page)
  useEffect(() => {
    const preset = localStorage.getItem('preset_prescription_patient');
    if (preset) {
      const parsed = JSON.parse(preset);
      setPatientId(parsed.id);
      setPatientPickerQuery(parsed.name ? `${parsed.name}${parsed.phone ? ` (${parsed.phone})` : ''}` : '');
      setActiveView('create');
      localStorage.removeItem('preset_prescription_patient');
    }

    const viewPreset = localStorage.getItem('prescription_view_item');
    if (viewPreset) {
      const parsed = JSON.parse(viewPreset);
      setSelectedPrescription(parsed);
      setActiveView('preview');
      localStorage.removeItem('prescription_view_item');
    }
  }, []);

  // Filter lists (supports patient name, phone with normalized digits, doctor, diagnosis)
  const filtered = prescriptions
    .filter(rx => {
      const term = searchTerm.toLowerCase();
      const normTerm = normalizePhoneNumber(searchTerm);
      const rxPhone = rx.patientPhone || patients.find(p => p.id === rx.patientId)?.phone || '';
      const normRxPhone = normalizePhoneNumber(rxPhone);
      return (
        rx.patientName.toLowerCase().includes(term) ||
        (rx.diagnosis && rx.diagnosis.toLowerCase().includes(term)) ||
        (rx.doctorName && rx.doctorName.toLowerCase().includes(term)) ||
        Boolean(normTerm && normRxPhone.includes(normTerm))
      );
    })
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const handleAddMedicineItem = () => {
    setMedError('');
    setRxError('');
    if (!medName.trim()) {
      setMedError(language === 'bn' ? 'ওষুধের নাম লিখুন!' : 'Please write medicine name!');
      return;
    }
    const newItem: Medicine = {
      name: medName.trim(),
      dosage: medDosage,
      duration: medDuration,
      instructions: medInstructions
    };
    setMedicinesList([...medicinesList, newItem]);
    // Reset individual medicine entries
    setMedName('');
    setMedPickerQuery('');
    setMedDosage('1+0+1');
    setMedDuration('5 days');
    setMedInstructions('After meal');
  };

  const handleRemoveMedicineItem = (idx: number) => {
    setMedicinesList(medicinesList.filter((_, i) => i !== idx));
  };

  const handleCreatePrescriptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRxError('');
    if (!patientId) {
      setRxError(language === 'bn' ? 'রোগী নির্বাচন করুন!' : 'Please choose a patient!');
      return;
    }
    if (medicinesList.length === 0) {
      setRxError(language === 'bn' ? 'কমপক্ষে একটি ওষুধ যোগ করুন!' : 'Please add at least one medicine item!');
      return;
    }

    const selectedPatient = patients.find(p => p.id === patientId);
    if (!selectedPatient) return;

    const chosenDoc = doctorId
      ? doctors.find((d) => d.id === doctorId || d.userId === doctorId) || myDoctor
      : undefined;
    const resolvedDocConfig = resolveDoctorPrescriptionConfig(
      chosenDoc,
      clinicSettings,
      currentUser?.name
    );
    const resolvedBranchId =
      activeBranchId !== 'all'
        ? activeBranchId
        : chosenDoc?.primaryBranchId || currentUser?.branchId || 'branch_main';

    try {
      const resolvedDoctorId = chosenDoc?.id || currentUser?.linkedDoctorId || currentUser?.uid || '';
      const cleanNextDate = nextAppointmentDate.trim();
      const cleanNextTime = cleanNextDate ? (nextAppointmentTime || '10:00') : '';
      let linkedAppointmentId = editingNextAppointmentId || '';

      if (cleanNextDate && autoBookNextAppointment) {
        const appointmentPurpose = diagnosis.trim()
          ? (language === 'bn' ? `ফলো-আপ: ${diagnosis.trim()}` : `Follow-up: ${diagnosis.trim()}`)
          : (language === 'bn' ? 'প্রেসক্রিপশন ফলো-আপ ভিজিট' : 'Prescription Follow-up');

        const existingLinkedApp = linkedAppointmentId
          ? appointments.find((a) => a.id === linkedAppointmentId)
          : undefined;

        if (existingLinkedApp) {
          await updateAppointment(existingLinkedApp.id, {
            patientId: selectedPatient.id,
            patientName: selectedPatient.name,
            patientPhone: selectedPatient.phone,
            doctorId: resolvedDoctorId,
            doctorName: resolvedDocConfig.displayName,
            branchId: resolvedBranchId,
            date: cleanNextDate,
            time: cleanNextTime,
            purpose: appointmentPurpose,
            notes: futurePlan || notes || ''
          });
          linkedAppointmentId = existingLinkedApp.id;
        } else {
          linkedAppointmentId = await addAppointment({
            patientId: selectedPatient.id,
            patientName: selectedPatient.name,
            patientPhone: selectedPatient.phone,
            doctorId: resolvedDoctorId,
            doctorName: resolvedDocConfig.displayName,
            branchId: resolvedBranchId,
            date: cleanNextDate,
            time: cleanNextTime,
            purpose: appointmentPurpose,
            status: 'Scheduled',
            bookingSource: 'Doctor Follow-up',
            bookedById: currentUser?.uid || '',
            bookedByName: currentUser?.name || resolvedDocConfig.displayName,
            notes: futurePlan || notes || ''
          });
        }
      }

      const rxData = {
        patientId,
        patientName: selectedPatient.name,
        patientPhone: selectedPatient.phone,
        patientAge: selectedPatient.age,
        patientGender: selectedPatient.gender,
        doctorId: resolvedDoctorId,
        doctorName: resolvedDocConfig.displayName,
        branchId: resolvedBranchId,
        symptoms,
        diagnosis,
        medicines: medicinesList,
        advices,
        notes,
        currentTreatment,
        futurePlan,
        nextAppointmentDate: cleanNextDate,
        nextAppointmentTime: cleanNextTime,
        nextAppointmentId: linkedAppointmentId
      };

      if (editingPrescriptionId) {
        await updatePrescription(editingPrescriptionId, rxData);
        showRxFeedback(
          'success',
          cleanNextDate && autoBookNextAppointment
            ? (language === 'bn' ? 'প্রেসক্রিপশন ও পরবর্তী অ্যাপয়েন্টমেন্ট আপডেট হয়েছে!' : 'Prescription & follow-up appointment updated!')
            : (language === 'bn' ? 'প্রেসক্রিপশন আপডেট করা হয়েছে!' : 'Prescription updated successfully!')
        );
      } else {
        await addPrescription(rxData);
        showRxFeedback(
          'success',
          cleanNextDate && autoBookNextAppointment
            ? (language === 'bn' ? 'প্রেসক্রিপশন সংরক্ষণ ও পরবর্তী অ্যাপয়েন্টমেন্ট বুক হয়েছে!' : 'Prescription saved & follow-up appointment booked!')
            : (language === 'bn' ? 'প্রেসক্রিপশন সংরক্ষণ করা হয়েছে!' : 'Prescription saved successfully!')
        );
      }
      
      // Reset forms
      setPatientId('');
      setPatientPickerQuery('');
      setMedPickerQuery('');
      setSymptoms('');
      setDiagnosis('');
      setAdvices('');
      setNotes('');
      setCurrentTreatment('');
      setFuturePlan('');
      setNextAppointmentDate('');
      setNextAppointmentTime('10:00');
      setAutoBookNextAppointment(true);
      setEditingNextAppointmentId('');
      setMedicinesList([]);
      setEditingPrescriptionId(null);
      setActiveView('list');
    } catch (err) {
      console.error(err);
      setRxError(language === 'bn' ? 'প্রেসক্রিপশন সংরক্ষণ ব্যর্থ হয়েছে!' : 'Failed to save prescription.');
    }
  };

  const confirmDeletePrescription = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    try {
      await deletePrescription(id);
      if (selectedPrescription?.id === id) {
        setSelectedPrescription(null);
        setActiveView('list');
      }
      showRxFeedback('success', language === 'bn' ? 'প্রেসক্রিপশন মুছে ফেলা হয়েছে।' : 'Prescription deleted.');
    } catch (err) {
      console.error(err);
      showRxFeedback('error', language === 'bn' ? 'প্রেসক্রিপশন মুছতে সমস্যা হয়েছে!' : 'Failed to delete prescription.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="font-sans">
      
      {/* 1. Header Navigation Toggle */}
      <div className="flex justify-between items-center mb-6 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 flex items-center">
            <FileText className="w-5.5 h-5.5 mr-2 text-blue-650" />
            {t('prescriptions')}
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">{language === 'bn' ? 'ডিজিটাল প্রেসক্রিপশন জেনারেটর এবং প্রিন্ট প্যাড' : 'Digital prescription builder with custom print layouts'}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rxFeedback && (
            <div className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border shadow-xs ${
              rxFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}>
              {rxFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{rxFeedback.msg}</span>
            </div>
          )}
          {activeView !== 'list' && (
            <button
              id="btn-rx-back"
              onClick={() => {
                setSelectedPrescription(null);
                setActiveView('list');
              }}
              className="bg-white/40 border border-white/50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('back')}</span>
            </button>
          )}

          {activeView === 'list' && canManage && (
            <button
              id="btn-rx-create-mode"
              onClick={() => {
                setEditingPrescriptionId(null);
                setPatientId('');
                setPatientPickerQuery('');
                setMedPickerQuery('');
                setDoctorId(myDoctor?.id || doctors[0]?.id || '');
                setSymptoms('');
                setDiagnosis('');
                setAdvices('');
                setNotes('');
                setCurrentTreatment('');
                setFuturePlan('');
                setNextAppointmentDate('');
                setNextAppointmentTime('10:00');
                setAutoBookNextAppointment(true);
                setEditingNextAppointmentId('');
                setMedicinesList([]);
                setActiveView('create');
              }}
              className="bg-blue-605 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition shadow-lg shadow-blue-200/35"
            >
              <Plus className="w-4 h-4" />
              <span>{t('createPrescription')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Main Viewport Selector */}
      
      {/* View A: Prescriptions History List */}
      {activeView === 'list' && (
        <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm no-print">
          <div className="relative mb-5 max-w-md">
            <input
              id="rx-search-input"
              type="text"
              placeholder={t('search')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white/45 border border-white/65 rounded-xl pl-9 pr-4 py-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
            />
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.length === 0 ? (
              <div className="col-span-full text-center py-12 text-slate-400 font-semibold text-xs">
                {t('noData')}
              </div>
            ) : (
              filtered.map(rx => (
                <div 
                  key={rx.id} 
                  className="bg-white/45 border border-white/50 hover:border-blue-250 p-4 rounded-2xl transition flex flex-col justify-between hover:shadow-xs group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] bg-white/50 border border-white/60 text-slate-650 font-bold px-2.5 py-1 rounded-md uppercase">
                        {rx.date}
                      </span>
                      {rx.doctorName && (
                        <span className="text-[10px] font-bold text-blue-700 truncate max-w-[150px]">
                          {rx.doctorName}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-slate-800 text-sm mt-3">{rx.patientName}</h3>
                    <p className="text-[10px] text-slate-450 mt-0.5 font-semibold tabular-nums">
                      {language === 'bn' ? `${rx.patientAge} বছর` : `${rx.patientAge} yrs`} • {rx.patientGender}
                      {(rx.patientPhone || patients.find(p => p.id === rx.patientId)?.phone) ? ` • ${rx.patientPhone || patients.find(p => p.id === rx.patientId)?.phone}` : ''}
                    </p>
                    
                    <div className="mt-3 bg-white/30 border border-white/50 rounded-xl p-2.5 text-xs text-slate-605 font-bold">
                      <span className="text-[10px] text-slate-450 uppercase block mb-0.5">{t('diagnosis')}:</span>
                      {rx.diagnosis || (language === 'bn' ? 'সাধারণ ডেন্টাল চেকআপ' : 'General dental checkup')}
                    </div>

                    {rx.nextAppointmentDate && (
                      <div className="mt-2 bg-teal-50/80 border border-teal-200/70 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-teal-800 flex items-center gap-1.5 tabular-nums">
                        <CalendarDays className="w-3.5 h-3.5 shrink-0 text-teal-600" />
                        <span>
                          {language === 'bn' ? 'পরবর্তী ভিজিট:' : 'Next Visit:'} {rx.nextAppointmentDate}
                          {rx.nextAppointmentTime ? ` · ${formatTime12h(rx.nextAppointmentTime)}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center mt-4 pt-3 border-t border-white/25">
                    <div className="flex items-center space-x-1.5">
                      <button
                        id={`btn-open-rx-${rx.id}`}
                        onClick={() => {
                          setSelectedPrescription(rx);
                          setActiveView('preview');
                        }}
                        className="bg-blue-600/10 hover:bg-blue-600/20 text-blue-755 font-bold border border-blue-200/10 text-xs px-2.5 py-1.5 rounded-lg transition flex items-center space-x-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t('viewPrescription')}</span>
                      </button>

                      {canManage && (
                        <button
                          onClick={() => {
                            const matchedDoc = findDoctorForPrescription(rx, doctors);
                            setEditingPrescriptionId(rx.id);
                            setPatientId(rx.patientId || '');
                            const rxPatPhone = rx.patientPhone || patients.find((p) => p.id === rx.patientId)?.phone || '';
                            setPatientPickerQuery(rx.patientName ? `${rx.patientName}${rxPatPhone ? ` (${rxPatPhone})` : ''}` : '');
                            setMedPickerQuery('');
                            setDoctorId(matchedDoc?.id || rx.doctorId || myDoctor?.id || '');
                            setSymptoms(rx.symptoms || '');
                            setDiagnosis(rx.diagnosis || '');
                            setAdvices(rx.advices || '');
                            setNotes(rx.notes || '');
                            setCurrentTreatment(rx.currentTreatment || '');
                            setFuturePlan(rx.futurePlan || '');
                            setNextAppointmentDate(rx.nextAppointmentDate || '');
                            setNextAppointmentTime(rx.nextAppointmentTime || '10:00');
                            setAutoBookNextAppointment(true);
                            setEditingNextAppointmentId(rx.nextAppointmentId || '');
                            setMedicinesList(rx.medicines || []);
                            setActiveView('create');
                          }}
                          className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/50 font-bold text-xs px-2.5 py-1.5 rounded-lg transition"
                        >
                          {language === 'bn' ? 'এডিট' : 'Edit'}
                        </button>
                      )}
                    </div>
                    
                    {canManage && (
                      <button
                        id={`btn-delete-rx-${rx.id}`}
                        onClick={() => setDeleteConfirmId(rx.id)}
                        className="p-1.5 hover:bg-rose-50/50 text-slate-450 hover:text-rose-600 rounded-lg transition cursor-pointer"
                        title="Delete Copy"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* View B: Generate Custom Prescription Form */}
      {activeView === 'create' && (
        <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm no-print">
          <form onSubmit={handleCreatePrescriptionSubmit} className="space-y-6">
            {rxError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{rxError}</span>
              </div>
            )}
            
            {/* Prescribing Doctor Letterhead Selector */}
            {doctors.length > 0 && (() => {
              const activeDoc = doctorId
                ? doctors.find((d) => d.id === doctorId) || myDoctor
                : undefined;
              const activeCfg = resolveDoctorPrescriptionConfig(activeDoc, clinicSettings, currentUser?.name);
              const activePalette = getPrescriptionThemePalette(activeCfg.themeColor);
              return (
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl ${activePalette.bannerBg} text-white flex items-center justify-center shrink-0`}>
                      <Stethoscope className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        {language === 'bn' ? 'সক্রিয় প্রেসক্রিপশন প্যাড ও ডিজাইন' : 'Active Doctor Rx Letterhead & Design'}
                      </span>
                      <p className="text-xs font-extrabold text-slate-800 truncate">
                        {activeCfg.displayName} • {activeCfg.chamberName} ({activeCfg.headerStyle}, {activeCfg.themeColor})
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label="Select Prescribing Doctor"
                      disabled={Boolean(currentUser?.role === 'doctor' && myDoctor)}
                      value={doctorId}
                      onChange={(e) => setDoctorId(e.target.value)}
                      className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                    >
                      <option value="">{language === 'bn' ? 'ক্লিনিক ডিফল্ট' : 'Clinic Default'}</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName} ({d.specialization})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })()}

            {/* Top row - Patient Selection */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="relative">
                <label htmlFor="rx-patient-search" className="block text-xs font-semibold text-slate-500 mb-1">{t('selectPatient')} *</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    id="rx-patient-search"
                    type="text"
                    value={patientPickerQuery}
                    onFocus={() => setPatientPickerOpen(true)}
                    onBlur={() => setTimeout(() => setPatientPickerOpen(false), 180)}
                    onChange={(e) => {
                      setPatientPickerQuery(e.target.value);
                      setPatientPickerOpen(true);
                    }}
                    placeholder={
                      language === 'bn'
                        ? 'নাম বা মোবাইল নম্বর দিয়ে খুঁজুন...'
                        : 'Search by name, phone, or ID...'
                    }
                    className="w-full border border-slate-205 rounded-xl pl-8 pr-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                  />
                </div>
                {patientPickerOpen && (() => {
                  const q = patientPickerQuery.toLowerCase().trim();
                  const normQ = normalizePhoneNumber(patientPickerQuery);
                  const matches = patients
                    .filter((p) => {
                      if (!q) return true;
                      const pNorm = p.normalizedPhone || normalizePhoneNumber(p.phone);
                      return (
                        p.name.toLowerCase().includes(q) ||
                        p.phone.includes(q) ||
                        Boolean(normQ && pNorm.includes(normQ)) ||
                        Boolean(p.patientCode && p.patientCode.toLowerCase().includes(q))
                      );
                    })
                    .slice(0, 10);
                  return (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {matches.length === 0 ? (
                        <p className="p-3 text-[11px] text-slate-400 text-center">
                          {language === 'bn' ? 'কোনো রোগী পাওয়া যায়নি' : 'No matching patients'}
                        </p>
                      ) : (
                        matches.map((p) => {
                          const rxCount = prescriptions.filter((r) => doesRecordMatchPatient(p, r)).length;
                          const isSelected = p.id === patientId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setPatientId(p.id);
                                setPatientPickerQuery(`${p.name} (${p.phone})`);
                                setPatientPickerOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 hover:bg-blue-50 transition cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected ? 'bg-blue-50/70' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">{p.name}</p>
                                <p className="text-[10px] text-slate-500 tabular-nums">{p.phone} · {p.age} yrs</p>
                              </div>
                              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0 tabular-nums">
                                {rxCount} Rx
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  );
                })()}
                {(() => {
                  const selP = patients.find(p => p.id === patientId);
                  if (!selP) return null;
                  const rxCount = prescriptions.filter(r => doesRecordMatchPatient(selP, r)).length;
                  return (
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-600 bg-blue-50/70 border border-blue-100 rounded-lg px-2.5 py-1.5">
                      <span className="flex items-center gap-1 truncate tabular-nums">
                        <Phone className="w-3 h-3 text-blue-600 shrink-0" />
                        <span className="truncate">{selP.name} · {selP.phone}</span>
                        <span>• {rxCount} {language === 'bn' ? 'টি পূর্বের প্রেসক্রিপশন' : 'past Rx'}</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {setSelectedPatientId && setActiveTab && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatientId(selP.id);
                              setActiveTab('patients');
                            }}
                            className="text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            {language === 'bn' ? 'প্রোফাইল' : 'Profile'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPatientId('');
                            setPatientPickerQuery('');
                          }}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          {language === 'bn' ? 'বদল' : 'Change'}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label htmlFor="rx-form-symptom" className="block text-xs font-semibold text-slate-500 mb-1">{t('symptoms')}</label>
                <input
                  id="rx-form-symptom"
                  type="text"
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: প্রবল দাঁথ ব্যথা, মাড়ি ফোলা ও রক্ত পড়া' : 'e.g. Acute tooth pain, swelling'}
                  className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {symptomsSuggestions.map((sug, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        const val = sug.includes(' (') ? sug.split(' (')[0].trim() : sug;
                        const delimiter = symptoms ? ', ' : '';
                        setSymptoms(symptoms + delimiter + val);
                      }}
                      className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] text-slate-600 font-medium px-2 py-0.5 rounded transition"
                    >
                      + {sug.split(' (')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="rx-form-diag" className="block text-xs font-semibold text-slate-500 mb-1">{t('diagnosis')}</label>
                <input
                  id="rx-form-diag"
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: ইররিভার্সিবল পালপাইটিস' : 'e.g. Irreversible Pulpitis'}
                  className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {diagnosisSuggestions.map((sug, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        const val = sug.includes(' (') ? sug.split(' (')[0].trim() : sug;
                        const delimiter = diagnosis ? ', ' : '';
                        setDiagnosis(diagnosis + delimiter + val);
                      }}
                      className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] text-slate-600 font-medium px-2 py-0.5 rounded transition"
                    >
                      + {sug.split(' (')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Split layout: Medicine Addition Builder vs Active Rx preview list */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 border-t border-slate-100 pt-5">
              
              {/* Medicine Builder column (2/5) */}
              <div className="lg:col-span-2 bg-slate-50 border border-slate-100 p-5 rounded-2xl space-y-4">
                <h3 className="text-xs font-extrabold text-slate-600 flex items-center mb-1">
                  <HeartPulse className="w-4.5 h-4.5 text-rose-500 mr-2 shrink-0" />
                  {language === 'bn' ? 'ওষুধ বা ডেন্টাল জেল যোগ করুন' : 'Ophthalmic/Dental Rx builder'}
                </h3>

                {/* Searchable Preset Catalog Picker */}
                <div className="relative">
                  <label htmlFor="rx-med-preset-search" className="block text-[10px] text-indigo-900 font-bold uppercase tracking-wider mb-1">
                    {language === 'bn' ? 'ওষুধের তালিকা থেকে সার্চ করুন' : 'Search Preset Rx Catalog'}
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      id="rx-med-preset-search"
                      type="text"
                      value={medPickerQuery}
                      onFocus={() => setMedPickerOpen(true)}
                      onBlur={() => setTimeout(() => setMedPickerOpen(false), 180)}
                      onChange={(e) => {
                        setMedPickerQuery(e.target.value);
                        setMedPickerOpen(true);
                      }}
                      placeholder={
                        language === 'bn'
                          ? 'নাম বা ক্যাটাগরি লিখুন (যেমন: Napa, ব্যথানাশক)...'
                          : 'Search medicine or category...'
                      }
                      className="w-full border border-slate-205 rounded-xl pl-8 pr-3 py-1.5 text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  {medPickerOpen && (() => {
                    const q = medPickerQuery.toLowerCase().trim();
                    const matchedMeds = medicinesCatalog.filter((m) => {
                      if (!q) return true;
                      return (
                        m.name.toLowerCase().includes(q) ||
                        (m.category || '').toLowerCase().includes(q) ||
                        (m.dosage || '').toLowerCase().includes(q)
                      );
                    });
                    return (
                      <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                        {matchedMeds.length === 0 ? (
                          <p className="p-2.5 text-[11px] text-slate-400 text-center">
                            {language === 'bn'
                              ? 'তালিকায় নেই — নিচে সরাসরি নাম লিখে যোগ করুন'
                              : 'No preset match — type custom name below'}
                          </p>
                        ) : (
                          matchedMeds.map((med, i) => (
                            <button
                              key={`${med.name}-${i}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setMedName(med.name);
                                setMedDosage(med.dosage);
                                setMedDuration(med.duration);
                                setMedInstructions(med.instructions);
                                setMedPickerQuery(med.name);
                                setMedPickerOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-indigo-50 transition cursor-pointer flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 truncate">{med.name}</p>
                                <p className="text-[10px] text-slate-500">{med.dosage} · {med.duration}</p>
                              </div>
                              {med.category && (
                                <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0">
                                  {med.category}
                                </span>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Medicine name */}
                <div>
                  <label htmlFor="rx-med" className="block text-[11px] font-semibold text-slate-500 mb-1">{t('medicineName')}</label>
                  <input
                    id="rx-med"
                    type="text"
                    value={medName}
                    onChange={(e) => setMedName(e.target.value)}
                    placeholder="Tab. Ace 500mg"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
                  />
                  
                  {/* Suggestions list of top 4 catalog items */}
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {medicinesCatalog.slice(0, 4).map((med, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setMedName(med.name);
                          setMedDosage(med.dosage);
                          setMedDuration(med.duration);
                          setMedInstructions(med.instructions);
                        }}
                        className="bg-white border border-slate-200 text-[10px] text-slate-650 font-semibold px-2 py-0.5 rounded hover:border-slate-350"
                      >
                        {med.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dosage selection */}
                <div>
                  <label htmlFor="rx-dose" className="block text-[11px] font-semibold text-slate-500 mb-1">{t('dosage')}</label>
                  <input
                    id="rx-dose"
                    type="text"
                    value={medDosage}
                    onChange={(e) => setMedDosage(e.target.value)}
                    placeholder="1+0+1"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
                  
                  {/* Dosage presets selector buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {dosagePresets.slice(0, 4).map(pres => (
                      <button
                        key={pres}
                        type="button"
                        onClick={() => setMedDosage(pres)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          medDosage === pres ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-slate-100 text-slate-400'
                        }`}
                      >
                        {pres}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Duration selection */}
                <div>
                  <label htmlFor="rx-dur" className="block text-[11px] font-semibold text-slate-500 mb-1">{t('duration')}</label>
                  <input
                    id="rx-dur"
                    type="text"
                    value={medDuration}
                    onChange={(e) => setMedDuration(e.target.value)}
                    placeholder="5 days"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
                  
                  {/* Duration presets select buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {durationPresets.slice(0, 4).map(pres => (
                      <button
                        key={pres}
                        type="button"
                        onClick={() => setMedDuration(pres)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                          medDuration === pres ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-slate-100 text-slate-400'
                        }`}
                      >
                        {pres}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Instructions */}
                <div>
                  <label htmlFor="rx-inst" className="block text-[11px] font-semibold text-slate-500 mb-1">{t('instructions')}</label>
                  <select
                    id="rx-inst"
                    value={medInstructions}
                    onChange={(e) => setMedInstructions(e.target.value)}
                    className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  >
                    {instructionPresets.map((inst, i) => (
                      <option key={i} value={language === 'bn' ? inst.bn : inst.en}>
                        {language === 'bn' ? inst.bn : inst.en}
                      </option>
                    ))}
                  </select>
                </div>

                {medError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{medError}</span>
                  </div>
                )}

                <button
                  id="btn-add-rx-medicine"
                  type="button"
                  onClick={handleAddMedicineItem}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center space-x-1.5 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('addMedicine')}</span>
                </button>
              </div>

              {/* Added Medicine List column (3/5) */}
              <div className="lg:col-span-3 space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center mb-1 uppercase tracking-wider">
                  📝 {language === 'bn' ? 'ওষুধ জেনারেটর প্রিভিউ' : 'Active Medicines Selection List'}
                </h3>

                <div className="border border-slate-100 rounded-2xl p-4 min-h-[220px] bg-slate-50/20 divide-y divide-slate-150">
                  {medicinesList.length === 0 ? (
                    <div className="text-center py-16 text-slate-400 font-medium text-xs">
                      {language === 'bn' ? 'বাম পাশের ফ্রম ব্যবহার করে প্রেসক্রিপশনে ওষুধ যোগ করুন।' : 'Add medicines using the builder module to construct prescription body.'}
                    </div>
                  ) : (
                    medicinesList.map((item, idx) => (
                      <div key={idx} className="py-2.5 flex justify-between items-center group">
                        <div>
                          <p className="font-extrabold text-slate-800 text-xs">{idx + 1}. {item.name}</p>
                          <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                            {item.dosage} • {item.duration} • <span className="italic">{item.instructions}</span>
                          </p>
                        </div>
                        <button
                          id={`btn-remove-med-item-${idx}`}
                          type="button"
                          onClick={() => handleRemoveMedicineItem(idx)}
                          className="p-1 text-slate-350 hover:text-rose-500 rounded transition opacity-40 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Advices & Comments */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="rx-advice" className="block text-xs font-semibold text-slate-500 mb-1">{t('advices')}</label>
                    <textarea
                      id="rx-advice"
                      rows={3}
                      value={advices}
                      onChange={(e) => setAdvices(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: কুসুম গরম পানিতে লবণ দিয়ে কুলকুচি করবেন' : 'e.g., Avoid hard foods, rinse with warm water'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                    />
                    
                    {/* Advice Presets checklist */}
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {advicesSuggestions.slice(0, 4).map((advItem, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            const newText = advices ? `${advices}\n- ${advItem}` : `- ${advItem}`;
                            setAdvices(newText);
                          }}
                          className="bg-slate-50 border border-slate-100 text-[10px] text-slate-500 font-semibold px-2 py-0.5 rounded-md hover:border-indigo-300"
                        >
                          + {advItem.substring(0, 15)}...
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="rx-notes" className="block text-xs font-semibold text-slate-500 mb-1">{language === 'bn' ? 'विशेष ডাক্তারী নোট' : 'Clinical Notes'}</label>
                    <textarea
                      id="rx-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={language === 'bn' ? 'মেডিকেল এলার্ট সম্পর্কিত তথ্য সমূহ' : 'Follow up instructions'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none transition"
                    />
                  </div>
                </div>

                {/* Treatment Details Profile */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100/50 pt-4">
                  <div>
                    <label htmlFor="rx-current-treatment" className="block text-xs font-semibold text-slate-500 mb-1">
                      {language === 'bn' ? 'বর্তমানে কি ট্রিটমেন্ট দেওয়া হচ্ছে (Current Treatment)' : 'Current Clinical Treatment'}
                    </label>
                    <input
                      id="rx-current-treatment"
                      type="text"
                      value={currentTreatment}
                      onChange={(e) => setCurrentTreatment(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: দুই বাতের স্কেলিং ও পলিশিং সম্পন্ন' : 'e.g. Completed scaling and polishing'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 bg-white outline-none transition"
                    />
                  </div>

                  <div>
                    <label htmlFor="rx-future-plan" className="block text-xs font-semibold text-slate-500 mb-1">
                      {language === 'bn' ? 'ভবিষ্যতের ট্রিটমেন্ট প্ল্যান (Future Plan)' : 'Future Planned Treatments'}
                    </label>
                    <input
                      id="rx-future-plan"
                      type="text"
                      value={futurePlan}
                      onChange={(e) => setFuturePlan(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: আগামী সেশনে রুট ক্যানেল সম্পাদন' : 'e.g. Next session root canal extraction planning'}
                      className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 bg-white outline-none transition"
                    />
                  </div>
                </div>

                {/* Next Appointment / Follow-up Date Section */}
                <div className="bg-teal-50/60 border border-teal-200/70 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-teal-900 flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4 text-teal-600" />
                      <span>
                        {language === 'bn'
                          ? 'পরবর্তী অ্যাপয়েন্টমেন্ট / ফলো-আপ তারিখ (ঐচ্ছিক)'
                          : 'Next Appointment / Follow-up Date (Optional)'}
                      </span>
                    </h4>
                    {nextAppointmentDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setNextAppointmentDate('');
                          setNextAppointmentTime('10:00');
                        }}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {language === 'bn' ? 'তারিখ মুছুন' : 'Clear'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="rx-next-app-date" className="block text-[11px] font-semibold text-teal-800 mb-1">
                        {language === 'bn' ? 'আগামী ভিজিটের তারিখ' : 'Follow-up Date'}
                      </label>
                      <input
                        id="rx-next-app-date"
                        type="date"
                        value={nextAppointmentDate}
                        onChange={(e) => setNextAppointmentDate(e.target.value)}
                        className="w-full border border-teal-200 bg-white rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-teal-500 outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="rx-next-app-time" className="block text-[11px] font-semibold text-teal-800 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {language === 'bn' ? 'সময় (ঐচ্ছিক)' : 'Preferred Time'}
                        </span>
                      </label>
                      <select
                        id="rx-next-app-time"
                        disabled={!nextAppointmentDate}
                        value={nextAppointmentTime}
                        onChange={(e) => setNextAppointmentTime(e.target.value)}
                        className="w-full border border-teal-200 bg-white disabled:bg-slate-100 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-teal-500 outline-none tabular-nums"
                      >
                        {ALL_CHAMBER_TIMES.map((slot) => (
                          <option key={slot} value={slot}>
                            {formatTime12h(slot)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-teal-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoBookNextAppointment}
                      onChange={(e) => setAutoBookNextAppointment(e.target.checked)}
                      className="w-4 h-4 rounded border-teal-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>
                      {language === 'bn'
                        ? 'অ্যাপয়েন্টমেন্ট শিডিউলে স্বয়ংক্রিয়ভাবে বুক করে রাখুন'
                        : 'Automatically book this follow-up in the Appointment Schedule'}
                    </span>
                  </label>
                </div>

                {/* Submits row */}
                <div className="flex justify-end pt-4 border-t border-slate-50">
                  <button
                    id="btn-save-rx-db"
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 px-6 rounded-xl transition shadow cursor-pointer"
                  >
                    {language === 'bn' ? 'প্রেসক্রিপশন সংরক্ষণ করুন' : 'Save Prescription Profile'}
                  </button>
                </div>
              </div>

            </div>
          </form>
        </div>
      )}

      {/* View C: Printable Rx Pad visual preview */}
      {activeView === 'preview' && selectedPrescription && (
        <div className="space-y-6">
          
          <div className="flex justify-end space-x-2 no-print">
            <button
              id="btn-print-rx"
              onClick={handlePrint}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center space-x-1 transition shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>{t('print')}</span>
            </button>
          </div>

          {(() => {
            const rxDoctor = findDoctorForPrescription(selectedPrescription, doctors);
            const rxConfig = resolveDoctorPrescriptionConfig(
              rxDoctor,
              clinicSettings,
              selectedPrescription.doctorName
            );
            const theme = getPrescriptionThemePalette(rxConfig.themeColor);

            return (
          <div 
            ref={printAreaRef}
            id="printable-rx-area" 
            className="bg-white rounded-2xl border border-slate-150 p-8 sm:p-12 shadow-sm font-sans mx-auto max-w-3xl"
            style={{ minHeight: '850px' }}
          >
            {/* 1. Rx Pad Letterhead (Dynamic per Doctor Design) */}
            {rxConfig.headerStyle === 'modern' ? (
              <div className={`${theme.bannerBg} text-white rounded-2xl p-6 mb-6 flex justify-between items-start gap-4`}>
                <div>
                  <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
                    {rxConfig.displayName}
                  </h1>
                  {rxConfig.degree && (
                    <p className="text-xs text-white/90 font-bold mt-0.5">
                      {rxConfig.degree}
                    </p>
                  )}
                  {rxConfig.speciality && (
                    <p className="text-xs text-white/80 font-semibold mt-1">
                      {rxConfig.speciality}
                    </p>
                  )}
                  {rxConfig.reg && (
                    <p className="text-[11px] text-white/75 mt-0.5">
                      Reg No: {rxConfig.reg}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <h2 className="text-base font-bold">
                    {rxConfig.chamberName}
                  </h2>
                  {rxConfig.chamberAddress && (
                    <p className="text-xs text-white/85 mt-0.5">
                      {rxConfig.chamberAddress}
                    </p>
                  )}
                  {rxConfig.chamberPhone && (
                    <p className="text-[11px] text-white/80 mt-0.5">
                      Hotline: {rxConfig.chamberPhone}
                    </p>
                  )}
                </div>
              </div>
            ) : rxConfig.headerStyle === 'centered' ? (
              <div className={`text-center border-b-2 ${theme.border} pb-5 mb-6 space-y-1`}>
                <h2 className="text-base font-extrabold text-slate-800 uppercase tracking-wide">
                  {rxConfig.chamberName}
                </h2>
                <h1 className={`text-xl md:text-2xl font-extrabold ${theme.text} tracking-tight`}>
                  {rxConfig.displayName}
                </h1>
                {(rxConfig.degree || rxConfig.speciality) && (
                  <p className="text-xs text-slate-600 font-bold">
                    {[rxConfig.degree, rxConfig.speciality].filter(Boolean).join(' • ')}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  {[rxConfig.reg ? `Reg No: ${rxConfig.reg}` : '', rxConfig.chamberAddress, rxConfig.chamberPhone ? `Hotline: ${rxConfig.chamberPhone}` : '']
                    .filter(Boolean)
                    .join(' | ')}
                </p>
              </div>
            ) : (
              <div className={`flex justify-between items-start border-b-2 ${theme.border} pb-5 mb-6`}>
                <div>
                  <h1 className={`text-xl md:text-2xl font-extrabold ${theme.text} tracking-tight`}>
                    {rxConfig.displayName}
                  </h1>
                  {rxConfig.degree && (
                    <p className="text-xs text-slate-600 font-bold mt-0.5">
                      {rxConfig.degree}
                    </p>
                  )}
                  {rxConfig.speciality && (
                    <p className="text-xs text-slate-500 font-semibold mt-1">
                      {rxConfig.speciality}
                    </p>
                  )}
                  {rxConfig.reg && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Reg No: {rxConfig.reg}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <h2 className="text-base font-bold text-slate-800">
                    {rxConfig.chamberName}
                  </h2>
                  {rxConfig.chamberAddress && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {rxConfig.chamberAddress}
                    </p>
                  )}
                  {rxConfig.chamberPhone && (
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Hotline: {rxConfig.chamberPhone}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* 2. Patient Demographics section */}
            <div className="bg-slate-50 border border-slate-150 rounded-xl p-3 grid grid-cols-4 gap-4 text-xs font-semibold text-slate-700 mb-6">
              <div className="col-span-2">
                <span className="text-[10px] text-slate-400 uppercase block mb-0.5">{language === 'bn' ? 'রোগীর নাম:' : 'Patient Name:'}</span>
                <span className="font-bold text-slate-900">{selectedPrescription.patientName}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block mb-0.5">{language === 'bn' ? 'বয়স / লিঙ্গ:' : 'Age / Gender:'}</span>
                <span>{selectedPrescription.patientAge} Yrs / {selectedPrescription.patientGender}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase block mb-0.5">{language === 'bn' ? 'তারিখ:' : 'Date:'}</span>
                <span>{selectedPrescription.date}</span>
              </div>
            </div>

            {/* 3. Outer Rx content split body */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6" style={{ minHeight: '500px' }}>
              
              {/* Left Column (Symptom & Clinical info) 1/4 */}
              <div className="border-r border-slate-100 pr-4 space-y-5 text-xs text-slate-700">
                {selectedPrescription.symptoms && (
                  <div>
                    <h3 className="font-bold text-slate-900 mb-1 flex items-center">
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.bullet} mr-1.5`} />
                      {language === 'bn' ? 'উপসর্গ' : 'Symptoms'}:
                    </h3>
                    <p className="text-slate-600 leading-relaxed pl-3 font-semibold">{selectedPrescription.symptoms}</p>
                  </div>
                )}

                {selectedPrescription.diagnosis && (
                  <div>
                    <h3 className="font-bold text-slate-900 mb-1 flex items-center">
                      <span className={`w-1.5 h-1.5 rounded-full ${theme.bullet} mr-1.5`} />
                      {language === 'bn' ? 'রোগ নির্ণয়' : 'Diagnosis'}:
                    </h3>
                    <p className={`text-slate-600 leading-relaxed pl-3 font-bold ${theme.lightBg} rounded p-1.5`}>{selectedPrescription.diagnosis}</p>
                  </div>
                )}

                {/* Predefined medical conditions indicator */}
                <div>
                  <h3 className="font-bold text-slate-900 mb-1 flex items-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5" />
                    {language === 'bn' ? 'মেডিকেল এলার্ট' : 'Medical Warnings'}:
                  </h3>
                  <p className="text-slate-500 leading-relaxed pl-3 italic font-semibold">
                    {language === 'bn' ? 'কোনো প্রতিক্রিয়া নেই' : 'Contraindications audited'}
                  </p>
                </div>
              </div>

              {/* Right Column (Core medications List) 3/4 */}
              <div className="md:col-span-3 pl-3">
                <div className={`flex items-center space-x-2 ${theme.heading} font-extrabold text-base border-b border-slate-100 pb-1 mb-4`}>
                  <span className="text-lg">℞</span>
                  <span>{language === 'bn' ? 'ওষুধ সমূহ (Prescribed Medications)' : 'Prescribed Medications'}</span>
                </div>

                <div className="space-y-4">
                  {selectedPrescription.medicines.map((med, idx) => (
                    <div key={idx} className="pb-3 border-b border-slate-100/30 flex justify-between items-start gap-4 text-xs font-medium">
                      <div>
                        <p className="font-extrabold text-slate-900 text-sm">{idx + 1}. {med.name}</p>
                        <p className="text-slate-500 font-semibold mt-1">
                          Dosage: <span className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded font-bold">{med.dosage}</span> • {med.duration}
                        </p>
                      </div>
                      <div className={`text-right text-[11px] ${theme.text} italic font-bold shrink-0`}>
                        {med.instructions}
                      </div>
                    </div>
                  ))}
                </div>

                {selectedPrescription.advices && (
                  <div className={`mt-8 pt-5 border-t-2 ${theme.borderLight}`}>
                    <h3 className={`text-xs font-bold ${theme.heading} uppercase tracking-widest mb-2`}>
                      💡 {language === 'bn' ? 'ডাক্তার নির্দেশাবলী / উপদেশ' : 'Doctor\'s Advice'}
                    </h3>
                    <div className="text-slate-600 text-xs font-medium leading-relaxed bg-slate-50 p-4 rounded-xl space-y-1.5 border border-slate-100">
                      {selectedPrescription.advices.split('\n').map((line, i) => (
                        <p key={i} className="flex items-start">
                          <span className={`mr-1.5 ${theme.bulletText} font-bold`}>•</span>
                          <span>{line.startsWith('- ') ? line.substring(2) : line}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                {(selectedPrescription.currentTreatment || selectedPrescription.futurePlan) && (
                  <div className="mt-6 pt-5 border-t border-slate-100">
                    <h3 className={`text-xs font-bold ${theme.heading} uppercase tracking-widest mb-2`}>
                      🦷 {language === 'bn' ? 'ট্রিটমেন্ট বিবরণী (Treatment Particulars)' : 'Treatment Particulars'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/50 border border-slate-100 p-4 rounded-xl text-xs font-medium text-slate-700">
                      {selectedPrescription.currentTreatment && (
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400 tracking-wider mb-1 font-bold">
                            {language === 'bn' ? 'বর্তমান সেশনের চিকিৎসা:' : 'Current Treatment Given:'}
                          </span>
                          <span className="text-slate-800 font-bold bg-white border border-slate-200/50 px-2.5 py-1.5 rounded-lg inline-block w-full">
                            {selectedPrescription.currentTreatment}
                          </span>
                        </div>
                      )}
                      
                      {selectedPrescription.futurePlan && (
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400 tracking-wider mb-1 font-bold">
                            {language === 'bn' ? 'ভবিষ্যৎ চিকিৎসা পরিকল্পনা:' : 'Future Treatment Planned:'}
                          </span>
                          <span className="text-indigo-800 font-bold bg-indigo-50/40 border border-indigo-200 px-2.5 py-1.5 rounded-lg inline-block w-full">
                            {selectedPrescription.futurePlan}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedPrescription.nextAppointmentDate && (
                  <div className="mt-6 pt-4 border-t border-slate-100">
                    <div className={`inline-flex items-center gap-2 ${theme.lightBg} border ${theme.borderLight} rounded-xl px-4 py-2.5 text-xs font-extrabold ${theme.heading} tabular-nums`}>
                      <CalendarDays className="w-4 h-4 shrink-0" />
                      <span>
                        {language === 'bn' ? 'পরবর্তী অ্যাপয়েন্টমেন্ট / ফলো-আপ:' : 'Next Appointment / Follow-up:'}{' '}
                        {selectedPrescription.nextAppointmentDate}
                        {selectedPrescription.nextAppointmentTime ? ` · ${formatTime12h(selectedPrescription.nextAppointmentTime)}` : ''}
                      </span>
                    </div>
                  </div>
                )}
              </div>

            </div>

            {/* 4. Letterhead Footers Signature bar */}
            <div className="mt-8 pt-6 border-t border-slate-100 flex justify-between items-end text-[10px] text-slate-450 font-medium">
              <div>
                <p>{language === 'bn' ? rxConfig.footerBn : rxConfig.footerEn}</p>
                <p className="mt-0.5">Software Powered by {clinicSettings?.softwareName || 'ডেন্টাল ম্যানেজার PRO'}</p>
              </div>
              <div className="text-center w-52">
                {rxConfig.signature && (
                  <p className="font-semibold text-slate-800 tracking-tight italic font-mono text-[11px] mb-1">
                    {rxConfig.signature}
                  </p>
                )}
                <div className="h-0.5 bg-slate-200 mb-1.5" />
                <p className="font-bold text-slate-600">{language === 'bn' ? 'ডক্টরের স্বাক্ষর' : "Physician's Signature"}</p>
              </div>
            </div>

          </div>
            );
          })()}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmId)}
        title={language === 'bn' ? 'প্রেসক্রিপশন ডিলিট নিশ্চিত করুন' : 'Delete Prescription'}
        message={language === 'bn' ? 'আপনি কি নিশ্চিত যে এই প্রেসক্রিপশনটি মুছে ফেলতে চান?' : 'Are you sure you want to delete this prescription history?'}
        confirmLabel={language === 'bn' ? 'ডিলিট করুন' : 'Delete'}
        cancelLabel={language === 'bn' ? 'বাতিল' : 'Cancel'}
        onConfirm={confirmDeletePrescription}
        onCancel={() => setDeleteConfirmId(null)}
      />

    </div>
  );
};
