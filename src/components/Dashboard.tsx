import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  Users, 
  CalendarClock, 
  Activity, 
  CircleDollarSign, 
  TrendingUp, 
  PlusCircle, 
  Clock, 
  ShieldAlert,
  ShieldCheck,
  ArrowRight,
  ClipboardList,
  UserPlus,
  Check,
  Printer,
  FileText,
  CheckCircle2,
  CalendarDays,
  UserCheck,
  Plus,
  Trash2,
  X,
  DollarSign,
  Percent,
  HeartPulse,
  Sparkles,
  Wallet,
  ChevronRight,
  AlertCircle,
  UserX,
  RotateCcw,
  MessageCircle,
  MessageSquare,
  Copy,
  Phone
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import {
  AppointmentSlotPicker,
  TimeSlotSelection,
  ALL_CHAMBER_TIMES,
  formatTime12h,
  getLocalDateStr,
  getActiveAppointmentForSlot
} from './AppointmentSlotPicker';
import type { Appointment } from '../types';
import { DoctorWorkspace } from './DoctorWorkspace';
import { formatBDT, getEffectivePermissions } from '../utils/clinicalBilling';
import { getUnsyncedLegacyTreatmentPaid } from '../utils/treatmentPaymentSync';
import {
  buildFollowUpQueue,
  buildFollowUpReminderMessage,
  findPatientByPhone,
  FollowUpBucket,
  toWhatsAppPhone,
} from '../utils/patientProfile';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';

interface DashboardProps {
  setActiveTab: (tab: string) => void;
  setSelectedPatientId?: (id: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ setActiveTab, setSelectedPatientId }) => {
  const { 
    patients, 
    appointments, 
    treatments, 
    transactions,
    prescriptions,
    treatmentFees,
    maintenanceTickets,
    dentalChairs,
    equipment,
    currentUser, 
    language, 
    t, 
    updateAppointment,
    addPatient,
    addAppointment,
    clinicSettings,
    addTransaction
  } = useApp();

  // Assistant Dashboard Component State
  const [assistantTab, setAssistantTab] = useState<'register' | 'appointment'>(() => {
    return (currentUser?.permissions?.canManagePatients ?? true) ? 'register' : 'appointment';
  });
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAge, setRegAge] = useState('');
  const [regGender, setRegGender] = useState('Male');
  const [regAddress, setRegAddress] = useState('');
  const [regBloodGroup, setRegBloodGroup] = useState('O+');
  const [regMedicalConditions, setRegMedicalConditions] = useState<string[]>([]);
  const [patientSuccess, setPatientSuccess] = useState('');

  const [appPatientId, setAppPatientId] = useState('');
  const [appSlots, setAppSlots] = useState<TimeSlotSelection[]>(() => [
    { date: getLocalDateStr(0), time: '10:00' }
  ]);
  const [appPurpose, setAppPurpose] = useState('');
  const [appNotes, setAppNotes] = useState('');
  const [appSuccess, setAppSuccess] = useState('');
  const [scheduleNotice, setScheduleNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [followUpFilter, setFollowUpFilter] = useState<'all' | FollowUpBucket>('all');
  const [copiedFollowUpId, setCopiedFollowUpId] = useState<string | null>(null);

  const [selectedPrescPatientId, setSelectedPrescPatientId] = useState('');
  const [dispensedMeds, setDispensedMeds] = useState<{ [key: string]: boolean }>({});

  // Fee Collection State
  const [feeModalApp, setFeeModalApp] = useState<any | null>(null);
  const [feeAmount, setFeeAmount] = useState<number>(500);
  const [feeError, setFeeError] = useState('');

  const handleSaveVisitFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeModalApp) return;
    setFeeError('');

    try {
      await updateAppointment(feeModalApp.id, {
        visitFeePaid: true,
        visitFeeAmount: feeAmount
      });

      const txData = {
        type: 'income' as const,
        amount: feeAmount,
        category: language === 'bn' ? 'ডাক্তার ভিজিট ফি' : 'Doctor Consultation Fee',
        date: feeModalApp.date,
        description: language === 'bn' 
          ? `${feeModalApp.patientName} এর পরামর্শ/সিরিয়াল ফি বাবদ জমা` 
          : `Daily visit consultation fee for ${feeModalApp.patientName}`,
        patientName: feeModalApp.patientName,
        relatedId: feeModalApp.id,
        recordedBy: currentUser?.uid || '',
        recordedByName: currentUser?.name || ''
      };
      await addTransaction(txData);

      setFeeModalApp(null);
    } catch (err) {
      console.error(err);
      setFeeError(language === 'bn' ? 'ভিজিট ফি জমা নিতে সমস্যা হয়েছে!' : 'Error collecting visit fee!');
    }
  };

  // Quick Add Patient Modal State & Logic
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickAge, setQuickAge] = useState('');
  const [quickGender, setQuickGender] = useState('Male');
  const [quickBloodGroup, setQuickBloodGroup] = useState('O+');
  const [quickAddress, setQuickAddress] = useState('');
  const [quickSuccess, setQuickSuccess] = useState('');
  const [quickError, setQuickError] = useState('');
  const [patientError, setPatientError] = useState('');
  const [appError, setAppError] = useState('');

  const handleQuickRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError('');
    if (!quickName.trim() || !quickPhone.trim() || !quickAge) {
      setQuickError(language === 'bn' ? 'দয়া করে নাম, বয়স এবং ফোন নম্বর প্রদান করুন।' : 'Please provide Name, Age, and Phone.');
      return;
    }
    const existingByPhone = findPatientByPhone(patients, quickPhone);
    if (existingByPhone) {
      setQuickError(
        language === 'bn'
          ? `এই নম্বর (${existingByPhone.phone}) দিয়ে ইতিমধ্যে "${existingByPhone.name}"-এর প্রোফাইল আছে। নিচের বাটন থেকে প্রোফাইলটি খুলুন।`
          : `Phone ${existingByPhone.phone} is already registered to "${existingByPhone.name}". Open the existing profile below.`
      );
      return;
    }
    try {
      const patientData = {
        name: quickName.trim(),
        phone: quickPhone.trim(),
        age: parseInt(quickAge, 10),
        gender: quickGender,
        address: quickAddress.trim(),
        bloodGroup: quickBloodGroup,
        medicalHistory: []
      };
      const newId = await addPatient(patientData);
      setQuickSuccess(language === 'bn' ? 'সফলভাবে পেশেন্ট রেজিস্টার্ড করা হয়েছে!' : 'Patient registered successfully!');
      
      setQuickName('');
      setQuickPhone('');
      setQuickAge('');
      setQuickGender('Male');
      setQuickAddress('');
      setQuickBloodGroup('O+');
      
      setTimeout(() => {
        setQuickSuccess('');
        setIsQuickAddOpen(false);
        if (setSelectedPatientId) {
          setSelectedPatientId(newId);
        }
        setActiveTab('patients');
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setQuickError(
        err?.message || (language === 'bn' ? 'পেশেন্ট রেজিষ্ট্রেশনে সমস্যা হয়েছে!' : 'Error registering patient!')
      );
    }
  };

  const canAddPatient = currentUser?.role === 'admin' || (currentUser?.permissions?.canManagePatients ?? (currentUser?.role === 'doctor'));

  const renderQuickAddModalAndButton = () => {
    if (!canAddPatient) return null;

    return (
      <ModalPortal>
        {/* Floating Button */}
        <button
          id="floating-quick-add-patient-btn"
          onClick={() => {
            setQuickError('');
            setQuickSuccess('');
            setIsQuickAddOpen(true);
          }}
          className="no-print fixed bottom-6 right-6 z-40 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white p-4 rounded-full shadow-2xl flex items-center justify-center gap-2 group transition-all duration-300 hover:scale-110 cursor-pointer"
          title={language === 'bn' ? 'রোগী যুক্ত করুন' : 'Quick Add Patient'}
        >
          <UserPlus className="w-6 h-6" />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-500 ease-in-out whitespace-nowrap font-bold text-sm">
            {language === 'bn' ? 'রোগী যুক্ত করুন' : 'Quick Add Patient'}
          </span>
        </button>

        {/* Modal Backdrop and Box */}
        {isQuickAddOpen && (
          <div
            onClick={() => setIsQuickAddOpen(false)}
            className="no-print fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-[100] p-4 overflow-y-auto animate-fade-in font-sans"
          >
            <div 
              className="bg-white border border-slate-100 rounded-3xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl relative animate-scale-up text-slate-850 overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2.5 px-6 py-4 bg-slate-50/70 border-b border-slate-100 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-teal-50 text-teal-700 rounded-xl">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-850 text-base">
                      {language === 'bn' ? 'নতুন রোগী যুক্ত করুন' : 'Quick Add Patient'}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {language === 'bn' ? 'মৌলিক তথ্যাদি দিয়ে দ্রুত রোগী নিবন্ধন করুন' : 'Capture basic demographic details'}
                    </p>
                  </div>
                </div>
                <button
                  id="close-quick-add-modal"
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="text-slate-400 hover:text-slate-605 p-1.5 rounded-lg hover:bg-slate-200/50 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleQuickRegisterPatient} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {quickSuccess && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fade-in">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{quickSuccess}</span>
                    </div>
                  )}
                  {quickError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{quickError}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="quick-name" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                      {language === 'bn' ? 'রোগীর নাম' : 'Patient Name'} *
                    </label>
                    <input
                      id="quick-name"
                      type="text"
                      required
                      placeholder={language === 'bn' ? 'যেমন: মোহাম্মদ রাসেল' : 'e.g. Mohammad Russel'}
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                    />
                  </div>

                  <div>
                    <label htmlFor="quick-phone" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                      {language === 'bn' ? 'মোবাইল নম্বর' : 'Phone Number'} *
                    </label>
                    <input
                      id="quick-phone"
                      type="tel"
                      required
                      placeholder="017XXXXXXXX"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                    />
                    {(() => {
                      const dup = findPatientByPhone(patients, quickPhone);
                      if (!dup) return null;
                      return (
                        <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-amber-900 truncate">
                            {language === 'bn'
                              ? `বিদ্যমান প্রোফাইল: ${dup.name}`
                              : `Existing: ${dup.name}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsQuickAddOpen(false);
                              setQuickError('');
                              if (setSelectedPatientId) setSelectedPatientId(dup.id);
                              setActiveTab('patients');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {language === 'bn' ? 'প্রোফাইল খুলুন' : 'Open Profile'}
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="quick-age" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                        {language === 'bn' ? 'বয়স' : 'Age'} *
                      </label>
                      <input
                        id="quick-age"
                        type="number"
                        required
                        placeholder="e.g. 28"
                        min="1"
                        max="120"
                        value={quickAge}
                        onChange={(e) => setQuickAge(e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                      />
                    </div>

                    <div>
                      <label htmlFor="quick-gender" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                        {language === 'bn' ? 'লিঙ্গ' : 'Gender'}
                      </label>
                      <select
                        id="quick-gender"
                        value={quickGender}
                        onChange={(e) => setQuickGender(e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850 cursor-pointer"
                      >
                        <option value="Male">{language === 'bn' ? 'পুরুষ' : 'Male'}</option>
                        <option value="Female">{language === 'bn' ? 'মহিলা' : 'Female'}</option>
                        <option value="Other">{language === 'bn' ? 'অন্য' : 'Other'}</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="quick-blood" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                        {language === 'bn' ? 'রক্তের গ্রুপ' : 'Blood Group'}
                      </label>
                      <select
                        id="quick-blood"
                        value={quickBloodGroup}
                        onChange={(e) => setQuickBloodGroup(e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850 cursor-pointer"
                      >
                        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(bg => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="quick-address" className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                        {language === 'bn' ? 'ঠিকানা' : 'Address'}
                      </label>
                      <input
                        id="quick-address"
                        type="text"
                        placeholder={language === 'bn' ? 'যেমন: ঢাকা' : 'e.g. Dhaka'}
                        value={quickAddress}
                        onChange={(e) => setQuickAddress(e.target.value)}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end px-6 py-4 border-t border-slate-100 bg-slate-50/60 gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsQuickAddOpen(false)}
                    className="border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    {language === 'bn' ? 'বন্ধ করুন' : 'Cancel'}
                  </button>
                  <button
                    id="btn-confirm-quick-add"
                    type="submit"
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition shadow flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{language === 'bn' ? 'সংরক্ষণ করুন' : 'Save Patient'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </ModalPortal>
    );
  };

  const tempMedicalPresets = [
    { id: 'diabetes', bn: 'ডায়াবেটিস (Diabetes)', en: 'Diabetes' },
    { id: 'hypertension', bn: 'উচ্চ রক্তচাপ (Hypertension)', en: 'Hypertension' },
    { id: 'cardiac', bn: 'হৃদরোগ (Cardiac)', en: 'Heart Disease' },
    { id: 'allergy', bn: 'ওষুধে অ্যালার্জি (Drug Allergy)', en: 'Drug Allergy' },
    { id: 'asthma', bn: 'হাপানি (Asthma)', en: 'Asthma' }
  ];

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setPatientError('');
    if (!regName.trim() || !regPhone.trim() || !regAge) {
      setPatientError(language === 'bn' ? 'দয়া করে নাম, বয়স এবং ফোন নম্বর প্রদান করুন।' : 'Please provide Name, Age, and Phone.');
      return;
    }
    const existingByPhone = findPatientByPhone(patients, regPhone);
    if (existingByPhone) {
      setAppPatientId(existingByPhone.id);
      setPatientError(
        language === 'bn'
          ? `এই নম্বর (${existingByPhone.phone}) দিয়ে ইতিমধ্যে "${existingByPhone.name}"-এর প্রোফাইল তৈরি আছে। নতুন প্রোফাইল তৈরি না করে সরাসরি প্রোফাইলটি খুলুন।`
          : `Phone ${existingByPhone.phone} is already registered to "${existingByPhone.name}". Open the existing profile instead.`
      );
      return;
    }
    try {
      const patientData = {
        name: regName.trim(),
        phone: regPhone.trim(),
        age: parseInt(regAge, 10),
        gender: regGender,
        address: regAddress.trim(),
        bloodGroup: regBloodGroup,
        medicalHistory: regMedicalConditions
      };
      const newId = await addPatient(patientData);
      setPatientSuccess(language === 'bn' ? 'সফলভাবে পেশেন্ট রেজিস্টার্ড করা হয়েছে!' : 'Patient registered successfully!');
      // Pre-select this patient in the appointment form
      setAppPatientId(newId);
      // Reset form
      setRegName('');
      setRegPhone('');
      setRegAge('');
      setRegGender('Male');
      setRegAddress('');
      setRegBloodGroup('O+');
      setRegMedicalConditions([]);
      
      setTimeout(() => setPatientSuccess(''), 4000);
    } catch (err: any) {
      console.error(err);
      setPatientError(
        err?.message || (language === 'bn' ? 'পেশেন্ট রেজিষ্ট্রেশনে সমস্যা হয়েছে!' : 'Error registering patient!')
      );
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppError('');
    setAppSuccess('');
    if (!appPatientId) {
      setAppError(language === 'bn' ? 'দয়া করে প্রথমে রোগী নির্বাচন করুন।' : 'Please select a patient first.');
      return;
    }
    if (appSlots.length === 0) {
      setAppError(language === 'bn' ? 'দয়া করে অন্তত একটি সময় স্লট নির্বাচন করুন।' : 'Please select at least one time slot.');
      return;
    }
    const invalidSlot = appSlots.find(s => !s.date || !s.time);
    if (invalidSlot) {
      setAppError(language === 'bn' ? 'দয়া করে সবকটি স্লটের জন্য তারিখ ও সময় নির্বাচন করুন!' : 'Please fill date and time for all slots!');
      return;
    }

    // Check duplicate slots within same booking request
    const seenKeys = new Set<string>();
    for (const slot of appSlots) {
      const key = `${slot.date}__${slot.time}`;
      if (seenKeys.has(key)) {
        setAppError(
          language === 'bn'
            ? `একই তারিখ ও সময় (${slot.date} · ${formatTime12h(slot.time)}) একাধিকবার নির্বাচন করা হয়েছে।`
            : `Duplicate slot selected (${slot.date} · ${formatTime12h(slot.time)}).`
        );
        return;
      }
      seenKeys.add(key);

      const clash = getActiveAppointmentForSlot(appointments, slot.date, slot.time);
      if (clash) {
        setAppError(
          language === 'bn'
            ? `${slot.date} তারিখে ${formatTime12h(slot.time)} স্লটটি ইতিমধ্যে "${clash.patientName}"-এর নামে বুক করা আছে। তিনি আসতে না পারলে স্লটের পাশের "আসবে না?" বাটনে ক্লিক করে স্লটটি ফ্রি করুন।`
            : `${formatTime12h(slot.time)} on ${slot.date} is already booked for "${clash.patientName}". Click "Release" on that slot if the patient cannot attend.`
        );
        return;
      }
    }

    const targetPatient = patients.find(p => p.id === appPatientId);
    if (!targetPatient) {
      setAppError(language === 'bn' ? 'পেশেন্ট খুঁজে পাওয়া যায়নি!' : 'Patient not found!');
      return;
    }
    try {
      for (const slot of appSlots) {
        const appData = {
          patientId: appPatientId,
          patientName: targetPatient.name,
          patientPhone: targetPatient.phone,
          date: slot.date,
          time: slot.time,
          purpose: appPurpose,
          status: 'Scheduled' as const,
          notes: appNotes
        };
        await addAppointment(appData);
      }

      const todayStr = getLocalDateStr(0);
      const justBookedKeys = new Set(appSlots.map(s => `${s.date}__${s.time}`));
      const nextFreeTime =
        ALL_CHAMBER_TIMES.find(
          (time) =>
            !justBookedKeys.has(`${todayStr}__${time}`) &&
            !getActiveAppointmentForSlot(appointments, todayStr, time)
        ) || '10:00';

      setAppSuccess(
        language === 'bn'
          ? 'অ্যাপয়েন্টমেন্ট/পরবর্তী ভিজিট সফলভাবে বুকিং করা হয়েছে!'
          : 'Appointment scheduled successfully!'
      );
      setAppPurpose('');
      setAppNotes('');
      setAppSlots([{ date: todayStr, time: nextFreeTime }]);
      setTimeout(() => setAppSuccess(''), 4000);
    } catch (err) {
      console.error(err);
      setAppError(language === 'bn' ? 'অ্যাপয়েন্টমেন্ট বুকিং ব্যর্থ হয়েছে!' : 'Failed to book appointment!');
    }
  };

  const toggleMedicalCondition = (id: string) => {
    if (regMedicalConditions.includes(id)) {
      setRegMedicalConditions(regMedicalConditions.filter(c => c !== id));
    } else {
      setRegMedicalConditions([...regMedicalConditions, id]);
    }
  };

  const handlePrintLabel = (presc: any) => {
    const esc = (val: unknown) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const medLines = (presc.medicines || []).map((m: any, idx: number) => `
      <tr style="border-bottom: 1px solid #e1e8ed;">
        <td style="padding: 10px 0; font-weight: bold; color: #1a202c;">${idx + 1}. ${esc(m.name)}</td>
        <td style="padding: 10px 0; color: #4a5568;">${esc(m.dosage)}</td>
        <td style="padding: 10px 0; color: #4a5568;">${esc(m.duration)}</td>
        <td style="padding: 10px 0; font-size: 11px; color: #718096; font-style: italic;">${esc(m.instructions)}</td>
      </tr>
    `).join('');

    const slipHtml = `
      <html>
        <head>
          <title>${language === 'bn' ? 'ঔষধ স্লিপ' : 'Medication Slip'} - ${esc(presc.patientName)}</title>
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 32px; color: #2d3748; line-height: 1.5; }
            .header { text-align: center; border-bottom: 2px solid #3182ce; padding-bottom: 15px; margin-bottom: 25px; }
            .clinic-title { font-size: 22px; font-weight: bold; color: #2b6cb0; }
            .meta-grid { display: grid; grid-template-columns: 2fr 1fr; margin-bottom: 20px; font-size: 13px; background: #f7fafc; padding: 15px; border-radius: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { border-bottom: 2px solid #e2e8f0; text-align: left; padding: 8px 0; color: #4a5568; font-size: 12px; text-transform: uppercase; }
            .footer { margin-top: 50px; text-align: center; font-size: 11px; color: #a0aec0; border-top: 1px solid #edf2f7; padding-top: 15px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="clinic-title">${esc(clinicSettings?.clinicName || 'Hasimukh Dental Clinic')}</div>
            <div style="font-size: 12px; color: #718096; margin-top: 5px;">${language === 'bn' ? 'পেশেন্ট মেডিসিন স্লিপ' : 'Patient Medication Slip'}</div>
          </div>
          <div class="meta-grid">
            <div>
              <strong>${language === 'bn' ? 'রোগীর নাম' : 'Patient Name'}:</strong> ${esc(presc.patientName)} <br/>
              <strong>${language === 'bn' ? 'বয়স/লিঙ্গ' : 'Age/Gender'}:</strong> ${esc(presc.patientAge)} Y / ${esc(presc.patientGender)}
            </div>
            <div style="text-align: right;">
              <strong>${language === 'bn' ? 'তারিখ' : 'Date'}:</strong> ${esc(presc.date)} <br/>
              <strong>${language === 'bn' ? 'ডাক্তার' : 'Prescribed By'}:</strong> ${esc(clinicSettings?.doctorName || presc.doctorName || 'Dental Surgeon')}
            </div>
          </div>
          <h3>${language === 'bn' ? 'নির্ধারিত ঔষধসমূহ' : 'Prescribed Medicines'}</h3>
          <table>
            <thead>
              <tr>
                <th style="width: 40%;">${language === 'bn' ? 'ঔষধের নাম' : 'Medicine'}</th>
                <th style="width: 20%;">${language === 'bn' ? 'মাত্রা' : 'Dosage'}</th>
                <th style="width: 15%;">${language === 'bn' ? 'স্থায়িত্ব' : 'Duration'}</th>
                <th style="width: 25%;">${language === 'bn' ? 'নির্দেশনা' : 'Instructions'}</th>
              </tr>
            </thead>
            <tbody>
              ${medLines}
            </tbody>
          </table>
          <div class="footer">
            <p>${language === 'bn' ? 'নিয়মিত ঔষধ সেবন করুন। যেকোনো সমস্যায় ডাক্তারের পরামর্শ নিন।' : 'Take medicines as directed. Consult the doctor for any issues.'}</p>
          </div>
        </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (frameDoc) {
      frameDoc.open();
      frameDoc.write(slipHtml);
      frameDoc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          iframe.remove();
        }, 1000);
      }, 150);
    } else {
      iframe.remove();
    }
  };

  // Get current local date string
  const todayString = getLocalDateStr(0);

  const effPerms = getEffectivePermissions(currentUser);
  const isAdminOrOwner = currentUser?.role === 'admin' || currentUser?.role === 'clinic_admin';
  const canManagePatients = effPerms.canManagePatients;
  const canManageAppointments = effPerms.canManageAppointments;
  const canManageTreatments = effPerms.canManageTreatments;
  const canManagePrescriptions = effPerms.canManagePrescriptions;
  const canManageTransactions = effPerms.canManageTransactions || effPerms.canViewFinancialReports;

  // Calculations
  const totalPatientsCount = patients.length;
  
  const todayAppointments = appointments.filter(app => app.date === todayString);
  const scheduledToday = todayAppointments.filter(app => app.status === 'Scheduled');
  const completedToday = todayAppointments.filter(app => app.status === 'Completed');
  const cancelledToday = todayAppointments.filter(app => app.status === 'Cancelled');

  const pendingTreatments = treatments.filter(treat => treat.status !== 'Completed');

  const incomeTransactions = transactions.filter((tx) => tx.type === 'income');

  // Total BDT collection (unsynced legacy treatment payments + dated income transactions)
  const totalEarningsAmt =
    treatments.reduce((sum, item) => sum + getUnsyncedLegacyTreatmentPaid(item), 0) +
    incomeTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

  // Today's Work value & Financials
  const todayTreatments = treatments.filter(t => t.date === todayString);
  const todayWorkBilling = todayTreatments.reduce((sum, t) => sum + (Number(t.cost) || 0), 0);
  const todayCashCollection =
    todayTreatments.reduce((sum, t) => sum + getUnsyncedLegacyTreatmentPaid(t), 0) +
    incomeTransactions
      .filter((tx) => tx.date === todayString)
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const todayNewDue = todayTreatments.reduce((sum, t) => sum + Math.max(0, (Number(t.cost) || 0) - (Number(t.paidAmount) || 0)), 0);

  // Overall Practice Financials
  const overallWorkBilled = treatments.reduce((sum, t) => sum + (Number(t.cost) || 0), 0);
  const overallDueOutstanding = treatments.reduce((sum, t) => sum + Math.max(0, (Number(t.cost) || 0) - (Number(t.paidAmount) || 0)), 0);

  // Clinical output today
  const todayPrescriptionsCount = prescriptions.filter(p => p.date === todayString).length;

  // Monthly computations for Recharts
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentMonthStr = String(currentMonth + 1).padStart(2, '0');
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const monthNamesEn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthNamesBn = [
    'জানুয়ারী', 'ফেব্রুয়ারী', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
  ];
  const currentMonthName = language === 'bn' ? monthNamesBn[currentMonth] : monthNamesEn[currentMonth];

  // Populate dynamic daily chart data for current month
  const chartData = Array.from({ length: daysInMonth }, (_, index) => {
    const dayNum = index + 1;
    const dateStr = `${currentYear}-${currentMonthStr}-${String(dayNum).padStart(2, '0')}`;
    return {
      day: dayNum,
      dateStr,
      revenue: 0,
      treatmentsCount: 0,
    };
  });

  let monthlyTreatmentsCount = 0;
  let monthlyRevenue = 0;

  treatments.forEach((treat) => {
    if (treat.date && treat.date.startsWith(`${currentYear}-${currentMonthStr}`)) {
      const legacyPaid = getUnsyncedLegacyTreatmentPaid(treat);
      monthlyTreatmentsCount += 1;
      monthlyRevenue += legacyPaid;

      const dateParts = treat.date.split('-');
      if (dateParts.length === 3) {
        const day = parseInt(dateParts[2], 10);
        if (day >= 1 && day <= daysInMonth) {
          chartData[day - 1].revenue += legacyPaid;
          chartData[day - 1].treatmentsCount += 1;
        }
      }
    }
  });

  incomeTransactions.forEach((tx) => {
    if (tx.date && tx.date.startsWith(`${currentYear}-${currentMonthStr}`)) {
      const amt = Number(tx.amount) || 0;
      monthlyRevenue += amt;
      const dateParts = tx.date.split('-');
      if (dateParts.length === 3) {
        const day = parseInt(dateParts[2], 10);
        if (day >= 1 && day <= daysInMonth) {
          chartData[day - 1].revenue += amt;
        }
      }
    }
  });

  // Take recent 5 patients
  const recentPatients = [...patients]
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
    .slice(0, 5);

  // Take today's appointments
  const todayAppointmentsSorted = [...todayAppointments]
    .sort((a, b) => a.time.localeCompare(b.time));

  // Recent Patient Actions / Activities Logic
  interface ActivityItem {
    id: string;
    type: 'patient' | 'treatment' | 'appointment' | 'prescription';
    title: string;
    description: string;
    date: string;
    patientName: string;
    patientId: string;
    meta?: string;
  }

  const yesterdayString = getLocalDateStr(-1);

  const allActivities: ActivityItem[] = [];

  patients.forEach(p => {
    allActivities.push({
      id: `patient-${p.id}`,
      type: 'patient',
      title: language === 'bn' ? 'নতুন রোগী নিবন্ধিত' : 'New Patient Registered',
      description: language === 'bn' ? `মোবাইল: ${p.phone} | বয়স: ${p.age} বছর` : `Phone: ${p.phone} | Age: ${p.age} yrs`,
      date: p.registeredAt,
      patientName: p.name,
      patientId: p.id,
      meta: language === 'bn' ? 'রেজিস্ট্রেশন' : 'Registration'
    });
  });

  treatments.forEach(t => {
    allActivities.push({
      id: `treatment-${t.id}`,
      type: 'treatment',
      title: language === 'bn' ? 'চিকিৎসা যুক্ত করা হয়েছে' : 'Treatment Logged',
      description: `${t.treatmentName}${t.toothNumber ? ` (${language === 'bn' ? 'দাঁত' : 'Tooth'} ${t.toothNumber})` : ''}`,
      date: t.date,
      patientName: t.patientName,
      patientId: t.patientId,
      meta: `৳ ${t.cost.toLocaleString()} • ${t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : t.status === 'In Progress' ? (language === 'bn' ? 'চলমান' : 'In Progress') : (language === 'bn' ? 'পরিকল্পিত' : 'Planned')}`
    });
  });

  appointments.forEach(a => {
    allActivities.push({
      id: `appointment-${a.id}`,
      type: 'appointment',
      title: language === 'bn' ? 'অ্যাপয়েন্টমেন্ট নির্ধারিত' : 'Appointment Scheduled',
      description: a.purpose || (language === 'bn' ? 'নিয়মিত চেকআপ' : 'Regular Checkup'),
      date: a.date,
      patientName: a.patientName,
      patientId: a.patientId,
      meta: `${a.time} • ${a.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : a.status === 'Cancelled' ? (language === 'bn' ? 'বাতিল' : 'Cancelled') : (language === 'bn' ? 'নির্ধারিত' : 'Scheduled')}`
    });
  });

  prescriptions.forEach(pr => {
    allActivities.push({
      id: `prescription-${pr.id}`,
      type: 'prescription',
      title: language === 'bn' ? 'প্রেসক্রিপশন তৈরি করা হয়েছে' : 'Prescription Written',
      description: pr.medicines && pr.medicines.length > 0 
        ? pr.medicines.map(m => m.name).join(', ')
        : (language === 'bn' ? 'কোনো ওষুধ যোগ করা হয়নি' : 'No medicines specified'),
      date: pr.date,
      patientName: pr.patientName,
      patientId: pr.patientId,
      meta: pr.diagnosis || pr.symptoms || (language === 'bn' ? 'প্রেসক্রিপশন' : 'Rx Pad')
    });
  });

  const recentActivities = allActivities
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 10);

  const formatActivityDate = (dateStr: string) => {
    if (dateStr === todayString) {
      return language === 'bn' ? 'আজ' : 'Today';
    }
    if (dateStr === yesterdayString) {
      return language === 'bn' ? 'গতকাল' : 'Yesterday';
    }
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
        if (!isNaN(dateObj.getTime())) {
          return language === 'bn' 
            ? dateObj.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })
            : dateObj.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
        }
      }
    } catch (e) {
      // fallback
    }
    return dateStr;
  };

  const handleMarkAppCompleted = async (id: string) => {
    try {
      await updateAppointment(id, { status: 'Completed' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleReleaseSlot = async (app: Appointment) => {
    try {
      await updateAppointment(app.id, { status: 'Cancelled' });
      setScheduleNotice({
        type: 'success',
        text: language === 'bn'
          ? `"${app.patientName}"-এর ${formatTime12h(app.time)} (${app.date}) স্লটটি ফ্রি করা হয়েছে। এখন অন্য রোগীর জন্য বুক করা যাবে।`
          : `Released ${formatTime12h(app.time)} on ${app.date} from "${app.patientName}". The slot is now open for booking.`
      });
      setTimeout(() => setScheduleNotice(null), 5000);
    } catch (err) {
      console.error(err);
      setScheduleNotice({
        type: 'error',
        text: language === 'bn' ? 'স্লটটি ফ্রি করতে সমস্যা হয়েছে।' : 'Failed to release slot.'
      });
    }
  };

  const handleRestoreApp = async (app: Appointment) => {
    const clash = getActiveAppointmentForSlot(appointments, app.date, app.time);
    if (clash && clash.id !== app.id) {
      setScheduleNotice({
        type: 'error',
        text: language === 'bn'
          ? `${formatTime12h(app.time)} (${app.date}) স্লটটিতে ইতিমধ্যে "${clash.patientName}" বুক আছেন, তাই পুনরুদ্ধার করা যাচ্ছে না।`
          : `Cannot restore: ${formatTime12h(app.time)} on ${app.date} is already booked by "${clash.patientName}".`
      });
      setTimeout(() => setScheduleNotice(null), 5000);
      return;
    }
    try {
      await updateAppointment(app.id, { status: 'Scheduled' });
      setScheduleNotice({
        type: 'success',
        text: language === 'bn'
          ? `"${app.patientName}"-এর ${formatTime12h(app.time)} অ্যাপয়েন্টমেন্টটি পুনরায় সক্রিয় করা হয়েছে।`
          : `Restored appointment for "${app.patientName}" at ${formatTime12h(app.time)}.`
      });
      setTimeout(() => setScheduleNotice(null), 4000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCancelApp = async (id: string) => {
    const found = appointments.find(a => a.id === id);
    if (found) {
      await handleReleaseSlot(found);
      return;
    }
    try {
      await updateAppointment(id, { status: 'Cancelled' });
    } catch (err) {
      console.error(err);
    }
  };

  if (currentUser?.role === 'doctor') {
    return (
      <DoctorWorkspace
        section="dashboard"
        setActiveTab={setActiveTab}
        setSelectedPatientId={setSelectedPatientId}
      />
    );
  }

  if (currentUser?.role === 'patient') {
    const ownId = currentUser.linkedPatientId || '';
    const myApps = appointments.filter((a) => a.patientId === ownId).sort((a, b) => b.date.localeCompare(a.date));
    const myRxs = prescriptions.filter((p) => p.patientId === ownId).sort((a, b) => b.date.localeCompare(a.date));
    const myFees = treatmentFees.filter((f) => f.patientId === ownId);
    const totalDue = myFees.reduce((s, f) => s + (f.outstandingBalance || 0), 0);

    return (
      <div className="space-y-6 font-sans">
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-3xl p-6 text-white shadow-xl">
          <span className="bg-white/15 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
            {language === 'bn' ? 'রোগী পোর্টাল' : 'Patient Care Portal'}
          </span>
          <h1 className="text-2xl font-extrabold mt-2">{currentUser.name}</h1>
          <p className="text-blue-100 text-xs mt-1">
            {language === 'bn' ? 'আপনার নির্ধারিত অ্যাপয়েন্টমেন্ট, প্রেসক্রিপশন এবং বিলিং তথ্য।' : 'Your personal appointments, prescriptions, and billing status.'}
          </p>
        </div>

        {!ownId ? (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl p-4 text-xs font-bold">
            Your login account is not yet linked to a Patient Profile. Please ask the clinic reception to link your Patient ID.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">My Appointments</div>
              <div className="text-2xl font-black text-slate-800 mt-1 tabular-nums">{myApps.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">Prescriptions</div>
              <div className="text-2xl font-black text-blue-700 mt-1 tabular-nums">{myRxs.length}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase text-slate-400">Outstanding Fee</div>
              <div className="text-2xl font-black text-rose-600 mt-1 tabular-nums">{formatBDT(totalDue)}</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-800">My Appointments</h2>
            {myApps.length === 0 ? (
              <p className="text-xs text-slate-400">No appointments booked yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {myApps.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center text-xs">
                    <div>
                      <div className="font-bold text-slate-800">{a.date} · {formatTime12h(a.time)}</div>
                      <div className="text-slate-500">{a.doctorName || 'Dentist'} — {a.purpose || 'Checkup'}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-800">My Prescriptions & Fees</h2>
            {myRxs.length === 0 && myFees.length === 0 ? (
              <p className="text-xs text-slate-400">No prescriptions or fee records yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {myRxs.map((rx) => (
                  <div key={rx.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-bold text-slate-800">{rx.date} · {rx.doctorName || 'Doctor'}</div>
                    <div className="text-slate-600 mt-0.5">{rx.medicines.map((m) => `${m.name} (${m.dosage})`).join(', ')}</div>
                  </div>
                ))}
                {myFees.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 flex justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800">{f.treatmentName}</div>
                      <div className="text-[10px] text-slate-500">{f.paymentStatus}</div>
                    </div>
                    <div className="font-bold text-slate-800 tabular-nums">{formatBDT(f.finalPayable)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Pharmacist dashboard removed as pharmacy module is disabled

  if (currentUser?.role === 'maintenance_manager' || currentUser?.role === 'technician') {
    const openTickets = maintenanceTickets.filter((m) => m.status !== 'Cancelled' && m.status !== 'Completed');
    const downChairs = dentalChairs.filter((c) => c.availabilityStatus === 'Under Maintenance' || c.maintenanceStatus === 'Out of Service' || c.maintenanceStatus === 'Under Maintenance');
    const repairEquip = equipment.filter((e) => e.condition === 'Under Maintenance' || e.condition === 'Out of Service');
    return (
      <div className="space-y-6 font-sans">
        <div className="bg-gradient-to-br from-slate-800 to-blue-800 rounded-3xl p-6 text-white shadow-xl flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="bg-white/15 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
              {currentUser.role === 'technician' ? 'Biomedical Technician Queue' : 'Clinic Operations & Maintenance'}
            </span>
            <h1 className="text-2xl font-extrabold mt-2">{currentUser.name}</h1>
            <p className="text-blue-100 text-xs mt-1">Track equipment repairs, dental chair downtime, and service tickets.</p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('operations')}
            className="bg-white text-slate-900 font-bold text-xs px-4 py-2.5 rounded-xl shadow cursor-pointer"
          >
            Open Operations & Maintenance →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-slate-400">Active Maintenance Tickets</div>
            <div className="text-2xl font-black text-blue-700 mt-1 tabular-nums">{openTickets.length}</div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-amber-700">Chairs Under Maintenance</div>
            <div className="text-2xl font-black text-amber-800 mt-1 tabular-nums">{downChairs.length}</div>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-rose-700">Equipment Needing Repair</div>
            <div className="text-2xl font-black text-rose-700 mt-1 tabular-nums">{repairEquip.length}</div>
          </div>
        </div>
      </div>
    );
  }

  if (currentUser?.role === 'assistant') {
    const activeAppTodayCount = appointments.filter(a => a.date === todayString && a.status === 'Scheduled').length;
    const futureUpcomingAppCount = appointments.filter(a => a.date >= todayString).length;
    const latestPrescriptionData = prescriptions.filter(p => p.patientId === selectedPrescPatientId)
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    return (
      <div className="space-y-6 font-sans">
        {/* Welcome greeting banner */}
        <div className="bg-gradient-to-br from-teal-600 to-emerald-700 rounded-3xl p-6 text-white shadow-xl shadow-teal-500/10">
          <div className="md:flex justify-between items-center">
            <div>
              <span className="bg-white/15 text-white text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider backdrop-blur-xs">
                {language === 'bn' ? 'সহকারী ড্যাশবোর্ড' : 'Assistant Support Desk'}
              </span>
              <h1 className="text-2xl md:text-3xl font-extrabold mt-2 tracking-tight">
                {language === 'bn' ? 'শুভ দিন,' : 'Good day,'} {currentUser?.name}!
              </h1>
              <p className="text-white/80 text-xs mt-1 max-w-xl font-medium">
                {language === 'bn' 
                  ? 'আপনার সহকারী আইডিতে স্বাগতম। এখান থেকে আপনি দ্রুত পেশেন্টদের রেজিষ্ট্রেশন করতে পারবেন, অ্যাপয়েন্টমেন্ট ও ডক্টরের পরবর্তী সাক্ষাতের ডেট ও সময় সেট করতে পারবেন এবং প্রেসক্রিপশন দেখে ওষুধ বিতরণ চেক করতে পারবেন।' 
                  : 'Welcome to your service desk. From here you can register new patients, schedule appointments/next followups, and view patient prescriptions to manage the medication desk.'}
              </p>
            </div>
            
            <div className="mt-4 md:mt-0 flex gap-2">
              {currentUser?.permissions?.canManagePatients && (
                <button 
                  id="assistant-quick-reg"
                  onClick={() => setAssistantTab('register')}
                  className={`font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition ${
                    assistantTab === 'register' ? 'bg-white text-teal-800 shadow' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{language === 'bn' ? 'রোগী রেজিষ্ট্রেশন' : 'Register Patient'}</span>
                </button>
              )}
              {currentUser?.permissions?.canManageAppointments && (
                <button 
                  id="assistant-quick-app-book"
                  onClick={() => setAssistantTab('appointment')}
                  className={`font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition ${
                    assistantTab === 'appointment' ? 'bg-white text-teal-800 shadow' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>{language === 'bn' ? 'সিরিয়াল বুকিং' : 'Book Appointment'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dashboard Numerical Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {currentUser?.permissions?.canManagePatients && (
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex items-center justify-between bg-white/40 font-bold">
              <div>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'মোট নিবন্ধিত রোগী' : 'Registered Registry'}</span>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{totalPatientsCount}</h3>
                <span className="text-[10px] text-teal-600 font-bold block mt-1">
                  +{(patients.filter(p => p.registeredAt === todayString)).length} {language === 'bn' ? 'জন আজকে যুক্ত হয়েছেন' : 'added today'}
                </span>
              </div>
              <div className="w-12 h-12 bg-teal-100/50 text-teal-700 rounded-2xl flex items-center justify-center border border-teal-200/30">
                <Users className="w-6 h-6" />
              </div>
            </div>
          )}

          {currentUser?.permissions?.canManageAppointments && (
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex items-center justify-between bg-white/40 font-bold">
              <div>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'আজকের মোট সিরিয়াল' : 'Today\'s Schedules'}</span>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">
                  {appointments.filter(a => a.date === todayString).length}
                </h3>
                <span className="text-[10px] text-amber-605 font-bold block mt-1">
                  {activeAppTodayCount} {language === 'bn' ? 'টি অপেক্ষমাণ আছে' : 'pending execution'}
                </span>
              </div>
              <div className="w-12 h-12 bg-amber-100/50 text-amber-600 rounded-2xl flex items-center justify-center border border-amber-200/30">
                <Clock className="w-6 h-6" />
              </div>
            </div>
          )}

          {currentUser?.permissions?.canManageAppointments && (
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex items-center justify-between bg-white/40 font-bold">
              <div>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'মোট আগামী সিরিয়াল' : 'All Upcoming Visits'}</span>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">{futureUpcomingAppCount}</h3>
                <span className="text-[10px] text-blue-600 font-bold block mt-1">
                  {language === 'bn' ? 'অনুসরণীয় পরবর্তী সাক্ষাতসহ' : 'Followup appointments tracker'}
                </span>
              </div>
              <div className="w-12 h-12 bg-blue-100/50 text-blue-700 rounded-2xl flex items-center justify-center border border-blue-200/30">
                <CalendarDays className="w-6 h-6" />
              </div>
            </div>
          )}

          {currentUser?.permissions?.canManagePrescriptions && (
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex items-center justify-between bg-white/40 font-bold">
              <div>
                <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'আজকের ডক্টর্স প্রিসক্রিপশন' : 'Doctor Prescriptions'}</span>
                <h3 className="text-2xl font-extrabold text-slate-800 mt-1">
                  {prescriptions.filter(p => p.date === todayString).length}
                </h3>
                <span className="text-[10px] text-indigo-600 font-bold block mt-1">
                  {language === 'bn' ? 'নতুন ব্যবস্থাপত্র রেকর্ড' : 'ready prescriptions today'}
                </span>
              </div>
              <div className="w-12 h-12 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center border border-indigo-100">
                <FileText className="w-6 h-6" />
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Interactive Bento Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* LEFT CONTAINER: Quick Task Desk (7 or 12 Cols) */}
          <div id="assistant-task-container" className={`${currentUser?.permissions?.canManagePrescriptions ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
            
            {/* 1. Quick Task Form Box */}
            <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm bg-white/70">
              {(!currentUser?.permissions?.canManagePatients && !currentUser?.permissions?.canManageAppointments) ? (
                <div className="text-center py-10 bg-slate-50/55 rounded-2xl border border-dashed border-slate-200">
                  <ShieldCheck className="w-10 h-10 text-slate-350 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-705">{language === 'bn' ? 'কোনো মডিউল অনুমতি সেট করা নেই' : 'No clinical modules assigned'}</p>
                  <p className="text-xs text-slate-400 mt-1">{language === 'bn' ? 'প্রধান ডক্টরের ইউজার ম্যানেজমেন্ট প্যানেল থেকে আপনার রোল ও পারমিশন সেট করুন।' : 'Please ask practice administrator to grant you module rights.'}</p>
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-5">
                    <h2 className="text-xs font-extrabold text-slate-850 flex items-center gap-2">
                      <ClipboardList className="w-5 h-5 text-teal-600" />
                      {language === 'bn' ? 'সহকারী ডেস্ক / Assistant Work Station' : 'Clinical Workspace Input'}
                    </h2>
                    
                    <div className="flex bg-slate-100 p-1 rounded-xl">
                      {currentUser?.permissions?.canManagePatients && (
                        <button
                          id="btn-tab-reg"
                          onClick={() => setAssistantTab('register')}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold transition ${
                            assistantTab === 'register' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-500 hover:text-slate-850'
                          }`}
                        >
                          {language === 'bn' ? '১. নতুন রোগী রেজিষ্ট্রেশন' : '1. Patient Registration'}
                        </button>
                      )}
                      {currentUser?.permissions?.canManageAppointments && (
                        <button
                          id="btn-tab-app"
                          onClick={() => setAssistantTab('appointment')}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold transition ${
                            assistantTab === 'appointment' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-500 hover:text-slate-850'
                          }`}
                        >
                          {language === 'bn' ? '২. সিরিয়াল বুকিং / নেক্সট ভিজিট' : '2. Setup/Fix Next Visit'}
                        </button>
                      )}
                    </div>
                  </div>

              {/* TAB 1: Register Patient form with Guard */}
              {assistantTab === 'register' && (
                <div className="animate-fade-in">
                  {!currentUser.permissions.canManagePatients ? (
                    <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-100">
                      <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">{language === 'bn' ? 'আপনার পেশেন্ট রেজিষ্ট্রেশন করার অনুমতি নেই।' : 'Access restricted by Doctor Admin'}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{language === 'bn' ? 'দয়া করে প্রধান ডক্টরের সাথে যোগাযোগ করুন।' : 'Please contact practice administrator.'}</p>
                    </div>
                  ) : (
                    <form onSubmit={handleRegisterPatient} className="space-y-4">
                      {patientSuccess && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fade-in">
                          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{patientSuccess}</span>
                        </div>
                      )}
                      {patientError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{patientError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'রোগীর সম্পূর্ণ নাম' : 'Patient Name'} *</label>
                          <input
                            type="text"
                            required
                            placeholder={language === 'bn' ? 'যেমন: মোহাম্মদ রাসেল' : 'e.g. Mohammad Russel'}
                            value={regName}
                            onChange={(e) => setRegName(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'মোবাইল নম্বর' : 'Phone Number'} *</label>
                          <input
                            type="tel"
                            required
                            placeholder="017XXXXXXXX"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                          {(() => {
                            const dup = findPatientByPhone(patients, regPhone);
                            if (!dup) return null;
                            return (
                              <div className="mt-2 p-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-amber-900 truncate">
                                  {language === 'bn'
                                    ? `বিদ্যমান প্রোফাইল: ${dup.name}`
                                    : `Existing: ${dup.name}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (setSelectedPatientId) setSelectedPatientId(dup.id);
                                    setActiveTab('patients');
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
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'বয়স' : 'Age'} *</label>
                          <input
                            type="number"
                            required
                            placeholder="e.g. 28"
                            min="1"
                            max="120"
                            value={regAge}
                            onChange={(e) => setRegAge(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'লিঙ্গ' : 'Gender'} *</label>
                          <div className="grid grid-cols-3 gap-2 mt-1">
                            {['Male', 'Female', 'Other'].map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => setRegGender(g)}
                                className={`py-1.5 rounded-lg text-xs font-bold transition border ${
                                  regGender === g 
                                    ? 'bg-teal-50 border-teal-500 text-teal-800 font-extrabold' 
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {g === 'Male' ? (language === 'bn' ? 'পুরুষ' : 'Male') : g === 'Female' ? (language === 'bn' ? 'মহিলা' : 'Female') : (language === 'bn' ? 'অন্য' : 'Other')}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'রক্তের গ্রুপ' : 'Blood Group'}</label>
                          <select
                            value={regBloodGroup}
                            onChange={(e) => setRegBloodGroup(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          >
                            {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(bg => (
                              <option key={bg} value={bg}>{bg}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'স্থায়ী ঠিকানা' : 'Address'}</label>
                          <input
                            type="text"
                            placeholder={language === 'bn' ? 'যেমন: ঢাকা, বাংলাদেশ' : 'e.g. Dhaka, Bangladesh'}
                            value={regAddress}
                            onChange={(e) => setRegAddress(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                        </div>
                      </div>

                      {/* Medical History Section */}
                      <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                        <span className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider mb-2.5">{language === 'bn' ? 'শারীরিক জটিলতা বা মেডিকেল হিস্ট্রি (সিলেক্ট করুন)' : 'Medical History Checkbox'}</span>
                        <div className="grid grid-cols-2 gap-2">
                          {tempMedicalPresets.map((cond) => {
                            const isChecked = regMedicalConditions.includes(cond.id);
                            return (
                              <button
                                key={cond.id}
                                type="button"
                                onClick={() => toggleMedicalCondition(cond.id)}
                                className={`px-2.5 py-2 rounded-xl text-[11px] text-left border font-semibold flex items-center justify-between transition ${
                                  isChecked 
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-850 font-extrabold' 
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                <span>{language === 'bn' ? cond.bn : cond.en}</span>
                                {isChecked && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex justify-end pt-2 border-t border-slate-100">
                        <button
                          type="submit"
                          className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-6 py-2.5 rounded-xl transition shadow flex items-center gap-1.5"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>{language === 'bn' ? 'পেশেন্ট রেজিষ্ট্রেশন সম্পন্ন করুন' : 'Confirm Patient Registry'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* TAB 2: Book Appointment form with Guard */}
              {assistantTab === 'appointment' && (
                <div className="animate-fade-in">
                  {!currentUser.permissions.canManageAppointments ? (
                    <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-100">
                      <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-700">{language === 'bn' ? 'আপনার অ্যাপয়েন্টমেন্ট বা সিরিয়াল বুকিং করার অনুমতি নেই।' : 'Appointment management restricted by Doctor Admin'}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{language === 'bn' ? 'দয়া করে প্রধান ডক্টরের সাথে যোগাযোগ করুন।' : 'Please contact practice administrator.'}</p>
                    </div>
                  ) : (
                    <form onSubmit={handleBookAppointment} className="space-y-4">
                      {appSuccess && (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-bold flex items-center gap-2 animate-fade-in">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{appSuccess}</span>
                        </div>
                      )}
                      {appError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{appError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'রোগী নির্বাচন করুন' : 'Select Patient'} *</label>
                          <select
                            required
                            value={appPatientId}
                            onChange={(e) => setAppPatientId(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          >
                            <option value="">{language === 'bn' ? '-- বেছে নিন --' : '-- Choose Patient --'}</option>
                            {patients.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.phone}) - {language === 'bn' ? `${p.age} বছর` : `${p.age} Old`}
                              </option>
                            ))}
                          </select>
                          <p className="text-[10px] text-slate-400 mt-1 italic">
                            {language === 'bn' ? 'খুঁজে না পেলে প্রথমে রোগী রেজিষ্ট্রেশন ট্যাব থেকে রোগীকে যুক্ত করুন।' : 'If patient not listed, register them first under Register tab.'}
                          </p>
                        </div>

                        <div className="sm:col-span-2">
                          <AppointmentSlotPicker
                            appointments={appointments}
                            selectedSlots={appSlots}
                            onChangeSlots={setAppSlots}
                            language={language}
                            onReleaseSlot={handleReleaseSlot}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'সাক্ষাতের প্রধান উদ্দেশ্য' : 'Purpose / Symptoms'}</label>
                          <input
                            type="text"
                            placeholder={language === 'bn' ? 'যেমন: দাঁতে ব্যথার চেকআপ, স্কেলিং, ফলো-আপ' : 'e.g. Scaling, Root Canal, Pain, Next Routine Visit'}
                            value={appPurpose}
                            onChange={(e) => setAppPurpose(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">{language === 'bn' ? 'মন্তব্য বা গুরুত্বপূর্ণ তথ্য' : 'Special Notes'}</label>
                          <textarea
                            placeholder={language === 'bn' ? 'গুরুত্বপূর্ণ সতর্কতা...' : 'Any medical warnings or assistant notes...'}
                            rows={2}
                            value={appNotes}
                            onChange={(e) => setAppNotes(e.target.value)}
                            className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-teal-500 transition font-medium text-slate-850"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-2 border-t border-slate-100">
                        <button
                          type="submit"
                          className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-6 py-2.5 rounded-xl transition shadow flex items-center gap-1.5"
                        >
                          <CalendarClock className="w-4 h-4" />
                          <span>{language === 'bn' ? 'নতুন সিরিয়াল / পরবর্তী সাক্ষাত বুক করুন' : 'Confirm Booking'}</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
                </>
              )}
            </div>

            {/* 2. Today's and Upcoming Appointments Timeline ("তারা কবে দেখাবে") */}
            {currentUser?.permissions?.canManageAppointments && (
              <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm bg-white/70">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                      <CalendarDays className="w-5 h-5 text-indigo-500" />
                      {language === 'bn' ? 'আসন্ন সিরিয়াল ও স্লট কন্ট্রোল' : 'Clinical Schedule & Slot Control'}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-1">
                      {language === 'bn' ? 'কোনো রোগী আসতে না পারলে "আসতে পারবে না" ক্লিক করলেই সেই সময়টি পুনরায় খালি হবে' : 'Click "Can\'t Come" on any visit to instantly free that time slot for another patient'}
                    </p>
                  </div>
                </div>

                {scheduleNotice && (
                  <div className={`mb-4 p-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                    scheduleNotice.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}>
                    <span>{scheduleNotice.text}</span>
                    <button type="button" onClick={() => setScheduleNotice(null)} className="p-0.5 hover:opacity-70 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1 space-y-2.5">
                {appointments.filter(a => a.date >= todayString).length === 0 ? (
                  <div className="text-center py-10 text-slate-400 font-semibold text-xs bg-slate-50 border border-dashed rounded-2xl">
                    {language === 'bn' ? 'সামনে কোনো রোগীর সিরিয়াল সিডিউল নেই।' : 'No upcoming appointments scheduled yet.'}
                  </div>
                ) : (
                  appointments
                    .filter(a => a.date >= todayString)
                    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
                    .map(item => {
                      const isToday = item.date === todayString;
                      const isReleased = item.status === 'Cancelled';
                      return (
                        <div key={item.id} className={`pt-3 first:pt-0 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${isReleased ? 'opacity-75' : ''}`}>
                          <div className="flex items-start space-x-3">
                            <div className={`px-2.5 py-1.5 rounded-lg flex flex-col items-center justify-center font-bold text-[10px] shrink-0 tabular-nums ${
                              isReleased
                                ? 'bg-slate-100 text-slate-400 line-through'
                                : isToday
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}>
                              <span>{formatTime12h(item.time)}</span>
                              <span className="text-[9px] text-slate-500 font-semibold">{item.date}</span>
                            </div>
                            <div>
                              <h4 className={`font-extrabold text-xs ${isReleased ? 'text-slate-500 line-through' : 'text-slate-705'}`}>
                                {item.patientName}
                              </h4>
                              <p className="text-[10px] text-slate-450 font-medium tabular-nums">{item.patientPhone}</p>
                              <div className="mt-1 flex flex-wrap gap-1 items-center">
                                <span className="inline-block text-[9px] bg-slate-50 border border-slate-100 text-slate-600 font-bold px-1.5 py-0.2 rounded-md">
                                  {item.purpose || (language === 'bn' ? 'ডেন্টাল চেকআপ' : 'Dental Checkup')}
                                </span>
                                {item.visitFeePaid ? (
                                  <span className="inline-flex items-center space-x-0.5 bg-emerald-50 text-emerald-800 border border-emerald-100 px-1.5 py-0.2 rounded text-[8px] font-black">
                                    <span>{language === 'bn' ? `পেইড ৳${item.visitFeeAmount}` : `Paid ৳${item.visitFeeAmount}`}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center space-x-0.5 bg-amber-50 text-amber-800 border border-amber-100 px-1.5 py-0.2 rounded text-[8px] font-black">
                                    <span>{language === 'bn' ? 'আনপেইড' : 'Unpaid'}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5 self-end sm:self-center">
                            {item.status === 'Scheduled' ? (
                              <>
                                {!item.visitFeePaid && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFeeError('');
                                      setFeeModalApp(item);
                                      setFeeAmount(clinicSettings?.defaultVisitFee ?? 500);
                                    }}
                                    className="bg-amber-500 hover:bg-amber-600 text-white text-[10px] px-2.5 py-1 rounded-lg font-black transition flex items-center gap-0.5 shadow-xs cursor-pointer"
                                    title={language === 'bn' ? 'ভিজিট ফি সংগ্রহ করুন' : 'Collect consultation fee'}
                                  >
                                    <span>{language === 'bn' ? 'ফি সংগ্রহ' : 'Collect Fee'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleMarkAppCompleted(item.id)}
                                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] px-2 py-1 rounded-lg font-bold transition flex items-center cursor-pointer"
                                >
                                  {language === 'bn' ? 'সম্পন্ন' : 'Done'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReleaseSlot(item)}
                                  title={language === 'bn' ? 'রোগী আসতে না পারলে ক্লিক করুন — সময়টি আবার ফাঁকা হয়ে যাবে' : 'Patient cannot attend — click to release this slot immediately'}
                                  className="bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] px-2 py-1 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer"
                                >
                                  <UserX className="w-3 h-3" />
                                  <span>{language === 'bn' ? 'আসতে পারবে না' : "Can't Come"}</span>
                                </button>
                              </>
                            ) : item.status === 'Completed' ? (
                              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                                {language === 'bn' ? 'সম্পন্ন' : 'Completed'}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg">
                                  {language === 'bn' ? 'স্লট ফ্রি' : 'Slot Free'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRestoreApp(item)}
                                  title={language === 'bn' ? 'রোগী আসলে পুনরায় নির্ধারিত করুন' : 'Restore appointment if slot is still open'}
                                  className="text-[10px] font-bold text-slate-600 hover:text-indigo-700 bg-slate-100 hover:bg-indigo-50 px-2 py-0.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{language === 'bn' ? 'পুনরায় নিন' : 'Restore'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT CONTAINER: Medicines Dispenser Desk (5 Cols out of 12) */}
        {currentUser?.permissions?.canManagePrescriptions && (
            <div className="lg:col-span-5 space-y-6">
              <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm bg-indigo-50/20">
                <div className="flex items-center gap-2 mb-4">
                  <FileText className="w-5.5 h-5.5 text-indigo-600" />
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-800 tracking-tight">
                      {language === 'bn' ? 'ওষুধ বিতরণ ডেস্ক / Rx Checking' : 'Medicines Dispenser Desk'}
                    </h3>
                    <p className="text-[10px] text-slate-400 font-medium italic">
                      {language === 'bn' ? 'প্রেসক্রিপশন দেখে ওষুধ বুঝিয়ে দিন' : 'Review & checkoff patient medications'}
                    </p>
                  </div>
                </div>

                {!currentUser?.permissions?.canManagePrescriptions ? (
                  <div className="text-center py-6 text-xs text-rose-500 bg-rose-50 border border-dashed rounded-2xl">
                    <p className="font-semibold">
                      {language === 'bn' ? 'আপনার ওষুধ স্লিপ চেক করার অনুমতি নেই।' : 'Rx viewing restricted by Doctor Admin'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Select Patient to see latest Prescription */}
                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-450 uppercase tracking-widest mb-1">
                        {language === 'bn' ? 'রোগী নির্বাচন করুন (আরএক্স লকিং)' : 'Search Patient Rx Record'}
                      </label>
                      <select
                        value={selectedPrescPatientId}
                        onChange={(e) => {
                          setSelectedPrescPatientId(e.target.value);
                          setDispensedMeds({}); // reset checklist
                        }}
                        className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 transition font-medium text-slate-800"
                      >
                        <option value="">{language === 'bn' ? '-- বেছে নিন --' : '-- Choose Patient --'}</option>
                        {/* Only list patients who have prescriptions */}
                        {patients
                          .filter(p => prescriptions.some(pr => pr.patientId === p.id))
                          .map(p => (
                            <option key={p.id} value={p.id}>{p.name} ({p.phone})</option>
                          ))}
                      </select>
                    </div>

                    {/* Display Prescription Box */}
                    {selectedPrescPatientId ? (
                      latestPrescriptionData ? (
                        <div className="bg-white border border-indigo-100 rounded-2xl p-4 space-y-4 shadow-sm animate-fade-in text-slate-800">
                          <div className="flex justify-between items-start border-b border-indigo-50 pb-2.5">
                            <div>
                              <span className="block text-[9px] text-slate-400 font-extrabold uppercase">{language === 'bn' ? 'সর্বশেষ প্রেসক্রিপশন' : 'LATEST RX DETAIL'}</span>
                              <span className="text-[11px] text-slate-500 font-semibold mt-0.5 block">{latestPrescriptionData.date}</span>
                            </div>
                            
                            <button
                              id="btn-print-slip"
                              onClick={() => handlePrintLabel(latestPrescriptionData)}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] px-3 py-1.5 rounded-xl flex items-center gap-1 transition shadow-xs"
                            >
                              <Printer className="w-3.5 h-3.5 mr-1" />
                              <span>{language === 'bn' ? 'প্রিন্ট রশিদ' : 'Print Rx Slip'}</span>
                            </button>
                          </div>

                          {/* Symptoms / Diagnosis */}
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            {latestPrescriptionData.symptoms && (
                              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                                <span className="block text-[8px] font-extrabold text-slate-400 uppercase">{language === 'bn' ? 'লক্ষণ (Symptoms)' : 'Symptoms'}</span>
                                <p className="font-semibold text-slate-700 mt-1">{latestPrescriptionData.symptoms}</p>
                              </div>
                            )}
                            {latestPrescriptionData.diagnosis && (
                              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                                <span className="block text-[8px] font-extrabold text-slate-400 uppercase">{language === 'bn' ? 'ডায়াগনোসিস (Diagnosis)' : 'Diagnosis'}</span>
                                <p className="font-semibold text-slate-700 mt-1">{latestPrescriptionData.diagnosis}</p>
                              </div>
                            )}
                          </div>

                          {/* Prescribed Medicines checklist */}
                          <div className="space-y-2">
                            <span className="block text-[9px] font-extrabold text-slate-450 uppercase tracking-widest">
                              {language === 'bn' ? 'খাওয়ার নিয়ম ও ওষুধ তালিকা (Dispense Checklist)' : 'Prescribed Medications Checkoff'}
                            </span>
                            
                            <div className="space-y-1.5">
                              {latestPrescriptionData.medicines && latestPrescriptionData.medicines.map((m: any, idx: number) => {
                                const isDispensed = !!dispensedMeds[m.name];
                                return (
                                  <div 
                                    key={idx}
                                    onClick={() => setDispensedMeds({ ...dispensedMeds, [m.name]: !isDispensed })}
                                    className={`p-2.5 rounded-xl border cursor-pointer select-none flex items-center justify-between transition ${
                                      isDispensed 
                                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900 opacity-80' 
                                        : 'bg-white border-slate-150 hover:border-indigo-100 text-slate-800'
                                    }`}
                                  >
                                    <div>
                                      <h4 className={`text-xs font-bold ${isDispensed ? 'line-through text-slate-400' : ''}`}>{m.name}</h4>
                                      <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                        {m.dosage} | {m.duration} | <span className="italic text-slate-400 text-[9px] font-medium">{m.instructions}</span>
                                      </p>
                                    </div>
                                    <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                                      isDispensed ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 bg-white'
                                    }`}>
                                      {isDispensed && <Check className="w-3.5 h-3.5" />}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {latestPrescriptionData.advices && (
                            <div className="bg-slate-50 border border-slate-105 p-2.5 rounded-xl text-[11px] text-slate-600 leading-relaxed font-semibold">
                              <strong className="text-slate-800 font-extrabold">{language === 'bn' ? 'পরামর্শ' : 'Advice'}:</strong> {latestPrescriptionData.advices}
                            </div>
                          )}
                          <p className="text-[10px] text-right text-slate-400 font-medium italic">Prescribed By: {latestPrescriptionData.doctorName || 'Dr. Admin'}</p>
                        </div>
                      ) : (
                        <div className="text-center py-8 text-xs text-slate-450 bg-white/50 border border-dashed rounded-2xl">
                          {language === 'bn' ? 'কোনো প্রেসক্রিপশন রেকর্ড নেই।' : 'No prescription found.'}
                        </div>
                      )
                    ) : (
                      <div className="text-center py-8 text-xs text-slate-450 bg-white/50 border border-dashed rounded-2xl">
                        {language === 'bn' ? 'প্রেসক্রিপশন পরীক্ষা করতে রোগীকে সিলেক্ট করুন।' : 'Select a patient to preview clinical record.'}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {renderQuickAddModalAndButton()}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <div className="bg-gradient-to-br from-indigo-600 via-blue-600 to-indigo-700 rounded-3xl p-6 md:p-8 text-white shadow-xl shadow-blue-500/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <span className="bg-white/10 text-white text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider backdrop-blur-xs border border-white/10">
            {language === 'bn' ? 'প্রধান ডক্টর প্যানেল' : 'Practice Administrator & Surgeon Desk'}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold mt-2.5 tracking-tight">
            {language === 'bn' ? 'শুভ দিন,' : 'Good day,'} {currentUser?.name}!
          </h1>
          <p className="text-blue-100 text-xs mt-1.5 max-w-xl font-medium font-sans">
            {language === 'bn'
              ? 'আপনার ক্লিনিক ম্যানেজারে স্বাগতম। এখান থেকে আপনি রিয়েল-টাইমে পেশেন্ট এবং ট্রিটমেন্ট ম্যানেজ করতে পারবেন।' 
              : 'Welcome to your real-time clinic manager. Stay updated with patients checklist, digital prescriptions, and instant schedules.'}
          </p>
        </div>

        <div className="mt-4 md:mt-0 flex space-x-3">
          {canManagePatients && (
            <button 
              id="dash-quick-patient"
              onClick={() => setActiveTab('patients')}
              className="bg-white/10 hover:bg-white/20 text-white font-semibold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition border border-white/10"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{language === 'bn' ? 'নতুন পেশেন্ট' : 'Register Patient'}</span>
            </button>
          )}
          {canManageAppointments && (
            <button 
              id="dash-quick-app"
              onClick={() => setActiveTab('appointments')}
              className="bg-white text-blue-750 hover:bg-slate-50 font-bold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition shadow-md shadow-indigo-900/10"
            >
              <CalendarClock className="w-4 h-4" />
              <span>{language === 'bn' ? 'অ্যাপয়েন্টমেন্ট নিন' : 'Book Appointment'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Practice Executive Cockpit & Financial Hub */}
      <div className="space-y-6 animate-fade-in font-sans">
        
        {/* Row 1: Today's Clinical Performance & Work Payments */}
        <div>
          <div className="flex items-center gap-2 mb-3.5">
            <div className="w-2 h-5 bg-teal-600 rounded-full"></div>
            <h2 className="text-xs font-black text-slate-450 uppercase tracking-widest">
              {language === 'bn' ? 'আজকের ক্লিনিক্যাল ও আর্থিক পারফরম্যান্স' : "Today's Clinical & Financial Pulse"}
            </h2>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            
            {/* Metric A: Today's Appointments with Execution status */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex flex-col justify-between hover:shadow-md transition duration-300">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    {language === 'bn' ? 'আজকের অ্যাপয়েন্টমেন্ট' : "Today's Appointments"}
                  </span>
                  <h3 className="text-3xl font-black text-slate-800 mt-2 font-mono tracking-tight">
                    {todayAppointments.length}
                  </h3>
                </div>
                <div className="w-10 h-10 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center border border-indigo-100/30">
                  <CalendarClock className="w-5 h-5" />
                </div>
              </div>
              
              <div className="mt-4 pt-3.5 border-t border-slate-100/60 flex items-center justify-between gap-1.5 text-[11px]">
                <span className="bg-amber-50 text-amber-800 font-extrabold px-2 py-0.5 rounded-lg flex items-center gap-1 border border-amber-200/50 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                  {scheduledToday.length} {language === 'bn' ? 'বাকি' : 'pending'}
                </span>
                <span className="bg-emerald-50 text-emerald-800 font-extrabold px-2 py-0.5 rounded-lg flex items-center gap-1 border border-emerald-200/50">
                  <Check className="w-3 h-3 text-emerald-600" />
                  {completedToday.length} {language === 'bn' ? 'সম্পন্ন' : 'done'}
                </span>
                {cancelledToday.length > 0 && (
                  <span className="bg-rose-50 text-rose-850 font-extrabold px-2 py-0.5 rounded-lg border border-rose-250/30">
                    {cancelledToday.length} {language === 'bn' ? 'বাতিল' : 'void'}
                  </span>
                )}
              </div>
            </div>

            {/* Metric B: Today's Total Billed Work Value (Work Payments) */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex flex-col justify-between hover:shadow-md transition duration-300">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    {language === 'bn' ? 'আজকের মোট কাজের বিলিং' : "Today's Work Value (Billing)"}
                  </span>
                  <h3 className="text-3xl font-black text-slate-800 mt-2 font-mono tracking-tight text-blue-750">
                    ৳ {todayWorkBilling.toLocaleString()}
                  </h3>
                </div>
                <div className="w-10 h-10 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center border border-blue-100/30">
                  <Activity className="w-5 h-5" />
                </div>
              </div>
              
              <div className="mt-4 pt-3.5 border-t border-slate-100/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-450 font-bold">
                  {language === 'bn' ? 'সম্পাদিত ট্রিটমেন্ট:' : 'Dental procedures:'}
                </span>
                <span className="font-extrabold text-blue-800 bg-blue-50/60 px-2 py-0.5 rounded-md">
                  {todayTreatments.length} {language === 'bn' ? 'টি সেশন' : 'logged'}
                </span>
              </div>
            </div>

            {/* Metric C: Today's Actual Cash Received / Revenue */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex flex-col justify-between hover:shadow-md transition duration-300">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    {language === 'bn' ? 'আজকে সংগৃহীত নগদ টাকা' : "Today's Cash Collection"}
                  </span>
                  <h3 className="text-3xl font-black text-emerald-800 mt-2 font-mono tracking-tight">
                    ৳ {todayCashCollection.toLocaleString()}
                  </h3>
                </div>
                <div className="w-10 h-10 bg-emerald-50 text-emerald-700 rounded-2xl flex items-center justify-center border border-emerald-100/30">
                  <CircleDollarSign className="w-5 h-5" />
                </div>
              </div>
              
              <div className="mt-4 pt-3.5 border-t border-slate-100/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-450 font-bold">
                  {language === 'bn' ? 'পরিশোধের হার:' : 'Collection Rate:'}
                </span>
                <span className="font-extrabold text-emerald-800 bg-emerald-50/60 px-2 py-0.5 rounded-md font-mono">
                  {todayWorkBilling > 0 ? `${Math.round((todayCashCollection / todayWorkBilling) * 100)}%` : '100%'}
                </span>
              </div>
            </div>

            {/* Metric D: Today's Outstanding Dues */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex flex-col justify-between hover:shadow-md transition duration-300">
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    {language === 'bn' ? 'আজকের বকেয়া/নতুন ডিউ' : "Today's Outstanding Due"}
                  </span>
                  <h3 className={`text-3xl font-black mt-2 font-mono tracking-tight ${todayNewDue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                    ৳ {todayNewDue.toLocaleString()}
                  </h3>
                </div>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                  todayNewDue > 0 ? 'bg-rose-50 text-rose-700 border-rose-100/30' : 'bg-slate-50 text-slate-400 border-slate-200/20'
                }`}>
                  <Wallet className="w-5 h-5" />
                </div>
              </div>
              
              <div className="mt-4 pt-3.5 border-t border-slate-100/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-450 font-bold">
                  {language === 'bn' ? 'আজকের প্রেসক্রিপশন:' : 'Today Rx Written:'}
                </span>
                <span className="font-extrabold text-slate-700 bg-slate-100/50 px-2 py-0.5 rounded-md">
                  {todayPrescriptionsCount} {language === 'bn' ? 'টি প্রেসক্রিপশন' : 'written'}
                </span>
              </div>
            </div>

          </div>
        </div>

        {/* Row 2: Practice Database & Lifetime Health Cockpit */}
        <div>
          <div className="flex items-center gap-2 mb-3.5">
            <div className="w-2 h-5 bg-blue-700 rounded-full"></div>
            <h2 className="text-xs font-black text-slate-450 uppercase tracking-widest">
              {language === 'bn' ? 'ক্লিনিকের সার্বিক ডাটাবেজ ও দীর্ঘমেয়াদী হিসাব' : "Clinic Lifetime Registry & Financial Cockpit"}
            </h2>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            
            {/* Metric 1: Total Registered Patients */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex items-center justify-between hover:shadow-md transition duration-300">
              <div>
                <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
                  {language === 'bn' ? 'সর্বমোট নিবন্ধিত রোগী' : "Total Patients Registered"}
                </span>
                <h3 className="text-2xl font-black mt-1.5 text-slate-800 font-mono">
                  {totalPatientsCount}
                </h3>
                <span className="text-[10px] text-teal-600 font-extrabold flex items-center mt-2.5">
                  <TrendingUp className="w-3 h-3 mr-1" />
                  +{(patients.filter(p => p.registeredAt === todayString)).length} {language === 'bn' ? 'আজকে যুক্ত হয়েছে' : 'added today'}
                </span>
              </div>
              <div className="w-12 h-12 bg-teal-50 text-teal-700 rounded-2xl flex items-center justify-center border border-teal-200/30 shadow-2xs">
                <Users className="w-6 h-6" />
              </div>
            </div>

            {/* Metric 2: Care Queue Pipeline */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex items-center justify-between hover:shadow-md transition duration-300">
              <div>
                <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
                  {language === 'bn' ? 'অসম্পূর্ণ ট্রিটমেন্ট পাইপলাইন' : "Care Pipeline Pending"}
                </span>
                <h3 className="text-2xl font-black mt-1.5 text-slate-800 font-mono">
                  {pendingTreatments.length}
                </h3>
                <span className="text-[10px] text-indigo-600 font-extrabold flex items-center mt-2.5">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  {treatments.filter(t => t.status === 'Completed').length} {language === 'bn' ? 'টি সফল সেবা' : 'sessions completed'}
                </span>
              </div>
              <div className="w-12 h-12 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center border border-indigo-200/30 shadow-2xs">
                <Activity className="w-6 h-6" />
              </div>
            </div>

            {/* Metric 3: Lifetime Billed Work Done */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex items-center justify-between hover:shadow-md transition duration-300">
              <div>
                <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
                  {language === 'bn' ? 'সার্বিক কাজের মোট মূল্য' : "Lifetime Work Billed"}
                </span>
                <h3 className="text-2xl font-black mt-1.5 text-blue-800 font-mono">
                  ৳ {overallWorkBilled.toLocaleString()}
                </h3>
                <span className="text-[10px] text-slate-500 font-extrabold flex items-center mt-2.5">
                  <Sparkles className="w-3 h-3 mr-1 text-blue-500" />
                  {language === 'bn' ? 'মোট সেবা রেকর্ড' : 'total billing value'}
                </span>
              </div>
              <div className="w-12 h-12 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center border border-blue-200/30 shadow-2xs">
                <Percent className="w-6 h-6" />
              </div>
            </div>

            {/* Metric 4: Total accounts receivable / Lifetime outstanding dues */}
            <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-xs flex items-center justify-between hover:shadow-md transition duration-300">
              <div>
                <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider block">
                  {language === 'bn' ? 'রোগীদের মোট বকেয়া (অনাদায়ী)' : "Total Outstanding Due"}
                </span>
                <h3 className={`text-2xl font-black mt-1.5 font-mono ${overallDueOutstanding > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                  ৳ {overallDueOutstanding.toLocaleString()}
                </h3>
                <span className="text-[10px] text-emerald-700 font-extrabold flex items-center mt-2.5">
                  <DollarSign className="w-3 h-3 mr-1 text-emerald-500" />
                  ৳ {totalEarningsAmt.toLocaleString()} {language === 'bn' ? 'নগদ সংগ্রহ' : 'cash received'}
                </span>
              </div>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-2xs ${
                overallDueOutstanding > 0 ? 'bg-rose-50 text-rose-600 border-rose-200/30' : 'bg-slate-50 text-slate-400 border-slate-200/30'
              }`}>
                <Wallet className="w-6 h-6" />
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* Monthly Summary & Recharts Analytical Widget */}
      {canManageTransactions && (
        <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/20 pb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-800 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-600" />
                {language === 'bn' 
                  ? `${currentMonthName} ${currentYear} - ট্রিটমেন্ট ও রাজস্ব বিশ্লেষণ` 
                  : `${currentMonthName} ${currentYear} - Treatments & Revenue Analysis`}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {language === 'bn'
                  ? 'চলতি মাসের দৈনিক সম্পাদিত ট্রিটমেন্ট ও রাজস্ব সংগ্রহের প্রবণতা'
                  : 'Daily breakdown of dental treatments and revenue collected during this calendar month'}
              </p>
            </div>
            <div className="flex gap-4">
              <div className="bg-white/40 border border-white/60 px-4 py-2 rounded-2xl">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {language === 'bn' ? 'চলতি মাসের ট্রিটমেন্ট' : 'Monthly Treatments'}
                </span>
                <span className="text-base font-extrabold text-indigo-650">{monthlyTreatmentsCount}</span>
              </div>
              <div className="bg-indigo-50/40 border border-indigo-100/40 px-4 py-2 rounded-2xl">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {language === 'bn' ? 'চলতি মাসের সংগ্রহ' : 'Monthly Revenue'}
                </span>
                <span className="text-base font-extrabold text-indigo-600">{monthlyRevenue.toLocaleString()} ৳</span>
              </div>
            </div>
          </div>

        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 12 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorTreatments" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f1" />
              <XAxis 
                dataKey="day" 
                stroke="#64748b" 
                fontSize={10} 
                tickLine={false}
                axisLine={false}
                dy={8}
                minTickGap={12}
                label={{ 
                  value: language === 'bn' ? 'তারিখ (দিন)' : 'Day of Month', 
                  position: 'insideBottom', 
                  offset: -10, 
                  fill: '#94a3b8', 
                  fontSize: 10,
                  fontWeight: 600
                }}
              />
              <YAxis 
                yAxisId="rev-axis"
                stroke="#4f46e5" 
                fontSize={10}
                tickLine={false}
                axisLine={false}
                dx={-8}
                tickFormatter={(val) => `${val.toLocaleString()} ৳`}
              />
              <YAxis 
                yAxisId="treat-axis"
                orientation="right"
                stroke="#06b6d4" 
                fontSize={10}
                tickLine={false}
                axisLine={false}
                dx={8}
                tickFormatter={(val) => `${val}`}
              />
              <Tooltip 
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-white/95 backdrop-blur-md p-3.5 border border-slate-150 rounded-2xl shadow-xl text-xs font-sans space-y-1">
                        <p className="font-extrabold text-slate-800 mb-1.5 border-b border-slate-100 pb-1 flex justify-between items-center">
                          <span>{language === 'bn' ? `${currentMonthName} ${label} তারিখ` : `${currentMonthName} ${label}`}</span>
                        </p>
                        <p className="text-indigo-650 font-bold flex items-center justify-between gap-4">
                          <span>{language === 'bn' ? 'সংগৃহীত রাজস্ব' : 'Revenue'}:</span>
                          <span className="font-extrabold text-slate-900">{(payload[0].value || 0).toLocaleString()} ৳</span>
                        </p>
                        <p className="text-cyan-600 font-bold flex items-center justify-between gap-4">
                          <span>{language === 'bn' ? 'ট্রিটমেন্ট রেকর্ড' : 'Treatments count'}:</span>
                          <span className="font-extrabold text-slate-900">{payload[1]?.value || 0}</span>
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Legend 
                verticalAlign="top" 
                height={36} 
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 11, fontWeight: 600 }}
              />
              <Area 
                yAxisId="rev-axis"
                type="monotone" 
                dataKey="revenue" 
                stroke="#4f46e5" 
                strokeWidth={2.5}
                fillOpacity={1} 
                fill="url(#colorRevenue)" 
                name={language === 'bn' ? 'রাজস্ব (৳)' : 'Revenue (BDT)'} 
              />
              <Area 
                yAxisId="treat-axis"
                type="monotone" 
                dataKey="treatmentsCount" 
                stroke="#06b6d4" 
                strokeWidth={2.5}
                fillOpacity={1} 
                fill="url(#colorTreatments)" 
                name={language === 'bn' ? 'ট্রিটমেন্ট সংখ্যা' : 'Treatments Total'} 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      )}

      {/* Main split sections */}
      {(canManageAppointments || canManagePatients) ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Col - 2/3: Today's Appointments with states */}
          {canManageAppointments && (
            <div className={`${canManagePatients ? 'lg:col-span-2' : 'lg:col-span-3'} glass-card p-6 rounded-3xl border border-white/60`}>
          <div className="flex justify-between items-center mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-800 flex items-center">
                <CalendarClock className="w-5 h-5 mr-2 text-blue-600" />
                {t('upcomingSchedule')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{language === 'bn' ? 'আজকের রোগীদের সময়সূচী ও সরাসরি অ্যাকশন' : 'Appointment pipeline for today with raw actions'}</p>
            </div>
            <button 
              onClick={() => setActiveTab('appointments')} 
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center space-x-1"
            >
              <span>{language === 'bn' ? 'সব দেখুন' : 'View All'}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {scheduleNotice && (
            <div className={`mb-4 p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              scheduleNotice.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}>
              <span>{scheduleNotice.text}</span>
              <button type="button" onClick={() => setScheduleNotice(null)} className="p-0.5 hover:opacity-70 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="space-y-3.5 max-h-[400px] overflow-y-auto pr-1">
            {todayAppointmentsSorted.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-white/50 rounded-2xl bg-white/30">
                <CalendarClock className="w-10 h-10 text-slate-350 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-500">{language === 'bn' ? 'আজ কোনো অ্যাপয়েন্টমেন্ট নেই' : 'No schedules set for today'}</p>
                <button 
                  onClick={() => setActiveTab('appointments')}
                  className="mt-3 text-xs bg-blue-600 text-white font-semibold px-3 py-1.5 rounded-lg hover:bg-blue-700 transition shadow"
                >
                  {language === 'bn' ? 'অ্যাপয়েন্টমেন্ট যোগ করুন' : 'Schedule Appointment'}
                </button>
              </div>
            ) : (
              todayAppointmentsSorted.map((item) => (
                <div 
                  key={item.id} 
                  className={`p-4 rounded-xl border transition flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                    item.status === 'Completed' 
                      ? 'bg-white/20 border-white/40 opacity-75' 
                      : item.status === 'Cancelled'
                        ? 'bg-slate-50/70 border-slate-200/70 opacity-80'
                        : 'bg-white/50 border-white/70 hover:border-blue-200 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div className={`px-2.5 py-1.5 rounded-lg flex flex-col items-center justify-center font-semibold text-xs tabular-nums ${
                      item.status === 'Completed' 
                        ? 'bg-slate-100 text-slate-600' 
                        : item.status === 'Cancelled'
                          ? 'bg-slate-100 text-slate-400 line-through'
                          : 'bg-blue-100/50 text-blue-700'
                    }`}>
                      <Clock className="w-3.5 h-3.5 mb-0.5" />
                      <span>{formatTime12h(item.time)}</span>
                    </div>
                    <div>
                      <h4 
                        onClick={() => {
                          if (setSelectedPatientId) {
                            setSelectedPatientId(item.patientId);
                            setActiveTab('patients');
                          }
                        }}
                        className={`font-bold hover:text-blue-600 cursor-pointer text-sm ${
                          item.status === 'Cancelled' ? 'text-slate-500 line-through' : 'text-slate-800'
                        }`}
                      >
                        {item.patientName}
                      </h4>
                      <p className="text-xs text-slate-500 tabular-nums">{item.patientPhone}</p>
                      <span className="inline-block mt-1 text-[11px] bg-white/40 border border-white/65 text-slate-600 font-medium px-2 py-0.5 rounded-full">
                        {item.purpose || (language === 'bn' ? 'ডেন্টাল চেকআপ' : 'Dental Checkup')}
                      </span>
                    </div>
                  </div>

                  {item.status === 'Scheduled' && (
                    <div className="flex space-x-1.5 self-end sm:self-center">
                      <button
                        id={`btn-complete-app-${item.id}`}
                        onClick={() => handleMarkAppCompleted(item.id)}
                        className="bg-blue-600/10 hover:bg-blue-600/20 text-blue-750 text-xs px-2.5 py-1.5 rounded-lg font-bold transition flex items-center space-x-1 border border-blue-200/20 cursor-pointer"
                      >
                        <span>✓</span>
                        <span>{language === 'bn' ? 'সম্পন্ন' : 'Complete'}</span>
                      </button>
                      <button
                        id={`btn-cancel-app-${item.id}`}
                        onClick={() => handleReleaseSlot(item)}
                        title={language === 'bn' ? 'রোগী আসতে না পারলে ক্লিক করুন — সময়টি আবার ফাঁকা হয়ে যাবে' : 'Patient cannot attend — click to free this slot'}
                        className="bg-rose-100/60 hover:bg-rose-100 text-rose-700 text-xs px-2.5 py-1.5 rounded-lg font-bold transition flex items-center gap-1 cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'আসতে পারবে না' : "Can't Come"}</span>
                      </button>
                    </div>
                  )}

                  {item.status === 'Completed' && (
                    <div className="text-xs font-semibold text-emerald-600 flex items-center self-end sm:self-center">
                      <span>✓ {t('completed')}</span>
                    </div>
                  )}

                  {item.status === 'Cancelled' && (
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg">
                        {language === 'bn' ? 'স্লট ফ্রি' : 'Slot Free'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRestoreApp(item)}
                        className="text-xs font-semibold text-slate-600 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{language === 'bn' ? 'পুনরায় নিন' : 'Restore'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          </div>
        )}

        {/* Right Col - 1/3: Quick shortcuts and recent Patients list */}
        {canManagePatients && (
          <div className={`${canManageAppointments ? 'lg:col-span-1' : 'lg:col-span-3'} glass-card p-6 rounded-3xl border border-white/60 flex flex-col justify-between`}>
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-slate-800 flex items-center">
                <Users className="w-5 h-5 mr-2 text-blue-600" />
                {t('recentPatients')}
              </h2>
              <button 
                onClick={() => setActiveTab('patients')} 
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 mr-1"
              >
                {language === 'bn' ? 'সব পেশেন্ট' : 'All Patients'}
              </button>
            </div>

            <div className="space-y-3.5 divide-y divide-white/20">
              {recentPatients.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  {language === 'bn' ? 'এখনো কোনো পেশেন্ট যুক্ত করা হয়নি' : 'No patients added yet'}
                </div>
              ) : (
                recentPatients.map((patient, index) => (
                  <div 
                    key={patient.id} 
                    onClick={() => {
                      if (setSelectedPatientId) {
                        setSelectedPatientId(patient.id);
                        setActiveTab('patients');
                      }
                    }}
                    className={`pt-3 flex items-center justify-between cursor-pointer group ${index === 0 ? 'pt-0' : ''}`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-blue-105/50 text-blue-755 flex items-center justify-center font-bold text-xs uppercase group-hover:bg-blue-200">
                        {patient.name.charAt(0)}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-805 text-xs group-hover:text-blue-600 transition">
                          {patient.name}
                        </h4>
                        <p className="text-[10px] text-slate-450 font-semibold">
                          {patient.phone} | {language === 'bn' ? `${patient.age} বছর` : `${patient.age} yrs`}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-blue-700 font-bold bg-blue-100/50 border border-blue-200/20 px-2 py-0.5 rounded-full group-hover:bg-blue-100">
                      {patient.bloodGroup || 'O+'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

            {/* Clinician Medical Advise Warning info banner */}
            <div id="safety-warning-banner" className="mt-6 bg-white/20 backdrop-blur border border-white/50 rounded-2xl p-3.5 flex items-start space-x-2.5">
              <ShieldAlert className="w-4.5 h-4.5 text-blue-600 mt-0.5" />
              <div className="text-[11px] text-slate-550 leading-relaxed">
                <span className="font-extrabold text-slate-705 block mb-0.5">
                  {language === 'bn' ? 'মেডিকেল এলার্ট সিস্টেম' : 'Medical Alert Notice'}
                </span>
                {language === 'bn' 
                  ? 'পেশেন্টের এলার্জি, ডায়াবেটিস অথবা হার্টের সমস্যা থাকলে তার প্রেসক্রিপশনে লাল সতর্কবাণী দেখাবে।' 
                  : 'Patients with history of cardiac issues, drug allergy or diabetes trigger strict highlighted banners.'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Follow-Up Reminders Queue (Prescription & Scheduled Follow-ups with WhatsApp / SMS) */}
      {(canManageAppointments || canManagePatients) && (() => {
        const allFollowUps = buildFollowUpQueue({
          appointments,
          prescriptions,
          patients,
          todayStr: todayString,
          windowDays: 14,
        });
        const todayCount = allFollowUps.filter((f) => f.bucket === 'today').length;
        const overdueCount = allFollowUps.filter((f) => f.bucket === 'overdue').length;
        const upcomingCount = allFollowUps.filter((f) => f.bucket === 'upcoming').length;
        const visibleFollowUps =
          followUpFilter === 'all'
            ? allFollowUps
            : allFollowUps.filter((f) => f.bucket === followUpFilter);

        return (
          <div className="glass-card p-6 rounded-3xl border border-white/60">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-teal-600" />
                  <span>
                    {language === 'bn'
                      ? 'ফলো-আপ রিমাইন্ডার তালিকা (WhatsApp / SMS)'
                      : 'Follow-Up Reminders Queue'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {language === 'bn'
                    ? 'প্রেসক্রিপশন ও নির্ধারিত অ্যাপয়েন্টমেন্ট থেকে আগামী ১৪ দিন ও মেয়াদোত্তীর্ণ ফলো-আপ তালিকা'
                    : 'Prescription follow-ups and scheduled visits due today, overdue, or within 14 days'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', bn: `সব (${allFollowUps.length})`, en: `All (${allFollowUps.length})` },
                    { id: 'today', bn: `আজ (${todayCount})`, en: `Today (${todayCount})` },
                    { id: 'overdue', bn: `বাকি (${overdueCount})`, en: `Overdue (${overdueCount})` },
                    { id: 'upcoming', bn: `আসছে (${upcomingCount})`, en: `Upcoming (${upcomingCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFollowUpFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap tabular-nums ${
                      followUpFilter === tab.id
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'bg-white/60 border border-slate-200/70 text-slate-600 hover:bg-white'
                    }`}
                  >
                    {language === 'bn' ? tab.bn : tab.en}
                  </button>
                ))}
              </div>
            </div>

            {visibleFollowUps.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-2xl bg-white/40 text-xs font-semibold text-slate-400">
                {language === 'bn'
                  ? 'এই ফিল্টারে কোনো ফলো-আপ রিমাইন্ডার নেই।'
                  : 'No follow-up reminders in this view.'}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                {visibleFollowUps.slice(0, 20).map((item) => {
                  const formattedTime = item.time ? formatTime12h(item.time) : '';
                  const reminderMsg = buildFollowUpReminderMessage({
                    patientName: item.patientName,
                    date: item.date,
                    time: formattedTime,
                    doctorName: item.doctorName,
                    clinicName: clinicSettings?.clinicName,
                    reason: item.reason,
                    language,
                  });
                  const waPhone = toWhatsAppPhone(item.patientPhone);
                  const smsHref = item.patientPhone
                    ? `sms:${encodeURIComponent(item.patientPhone.trim())}?body=${encodeURIComponent(reminderMsg)}`
                    : '';
                  const waHref = waPhone
                    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(reminderMsg)}`
                    : '';

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        item.bucket === 'overdue'
                          ? 'bg-rose-50/50 border-rose-200/70'
                          : item.bucket === 'today'
                          ? 'bg-teal-50/60 border-teal-200/80'
                          : 'bg-white/60 border-slate-200/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (setSelectedPatientId && item.patientId) {
                                setSelectedPatientId(item.patientId);
                                setActiveTab('patients');
                              }
                            }}
                            className="font-extrabold text-sm text-slate-800 hover:text-blue-600 cursor-pointer truncate"
                          >
                            {item.patientName}
                          </button>
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md ${
                              item.bucket === 'overdue'
                                ? 'bg-rose-100 text-rose-700'
                                : item.bucket === 'today'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {item.bucket === 'overdue'
                              ? (language === 'bn' ? 'মেয়াদোত্তীর্ণ' : 'Overdue')
                              : item.bucket === 'today'
                              ? (language === 'bn' ? 'আজ' : 'Today')
                              : (language === 'bn' ? 'আগামী' : 'Upcoming')}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">
                            {item.source === 'prescription'
                              ? (language === 'bn' ? 'প্রেসক্রিপশন' : 'From Rx')
                              : (language === 'bn' ? 'অ্যাপয়েন্টমেন্ট' : 'Appointment')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                          <span className="font-bold text-slate-800 inline-flex items-center gap-1">
                            <CalendarDays className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            {item.date}{formattedTime ? ` · ${formattedTime}` : ''}
                          </span>
                          {item.patientPhone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              {item.patientPhone}
                            </span>
                          )}
                          {item.doctorName && <span>{item.doctorName}</span>}
                        </p>
                        {item.reason && (
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">{item.reason}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        {smsHref && (
                          <a
                            href={smsHref}
                            className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>SMS</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(reminderMsg);
                              setCopiedFollowUpId(item.id);
                              setTimeout(() => {
                                setCopiedFollowUpId((prev) => (prev === item.id ? null : prev));
                              }, 2000);
                            } catch {
                              // Clipboard unavailable in restricted context
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          {copiedFollowUpId === item.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{language === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{language === 'bn' ? 'কপি' : 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Recent Activity Panel */}
      <div className="glass-card p-6 rounded-3xl border border-white/60">
        <div className="flex justify-between items-center mb-5 border-b border-white/20 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center">
              <ClipboardList className="w-5 h-5 mr-2 text-blue-600" />
              {language === 'bn' ? 'সাম্প্রতিক ক্রিয়াকলাপ' : 'Recent Patient Activity'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'bn' 
                ? 'ক্লিনিকের শেষ ১০টি রোগীর অ্যাকশন এবং আপডেট' 
                : 'Timeline of the last 10 patient updates, treatments, and scheduled sessions'}
            </p>
          </div>
          <span className="text-[10px] font-extrabold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full uppercase tracking-wider border border-blue-100/30">
            {language === 'bn' ? 'সর্বশেষ ১০টি অ্যাকশন' : 'Last 10 Actions'}
          </span>
        </div>

        <div className="space-y-4">
          {recentActivities.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-white/50 rounded-2xl bg-white/30">
              <ClipboardList className="w-10 h-10 text-slate-350 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-500">
                {language === 'bn' ? 'কোনো সাম্প্রতিক ক্রিয়াকলাপ পাওয়া যায়নি' : 'No recent activities recorded'}
              </p>
            </div>
          ) : (
            <div className="relative pl-4 border-l border-slate-100 space-y-6">
              {recentActivities.map((activity) => {
                let iconColorClass = '';
                let IconComponent = ClipboardList;
                if (activity.type === 'patient') {
                  iconColorClass = 'bg-emerald-50 text-emerald-600 border-emerald-100/40';
                  IconComponent = UserPlus;
                } else if (activity.type === 'treatment') {
                  iconColorClass = 'bg-cyan-50 text-cyan-600 border-cyan-100/40';
                  IconComponent = Activity;
                } else if (activity.type === 'appointment') {
                  iconColorClass = 'bg-indigo-50 text-indigo-600 border-indigo-100/40';
                  IconComponent = CalendarClock;
                } else if (activity.type === 'prescription') {
                  iconColorClass = 'bg-amber-50 text-amber-600 border-amber-100/40';
                  IconComponent = FileText;
                }

                return (
                  <div key={activity.id} className="relative flex flex-col md:flex-row md:items-center justify-between gap-4 group">
                    <div className="absolute -left-[29px] top-1.5 w-6 h-6 rounded-full bg-white border border-slate-100 shadow-2xs flex items-center justify-center text-slate-400 group-hover:scale-110 group-hover:border-blue-200 transition">
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-300 group-hover:bg-blue-500 transition"></div>
                    </div>

                    <div className="flex items-start space-x-3.5 min-w-0">
                      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconColorClass}`}>
                        <IconComponent className="w-5 h-5" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                          <span className="font-bold text-slate-800 text-xs md:text-sm">
                            {activity.title}
                          </span>
                          <span className="text-[10px] bg-slate-50 border border-slate-100 text-slate-450 font-bold px-1.5 py-0.5 rounded-md font-mono">
                            {formatActivityDate(activity.date)}
                          </span>
                        </div>

                        <div className="text-xs text-slate-500 font-medium mt-1">
                          {language === 'bn' ? 'রোগী:' : 'Patient:'}{' '}
                          <button
                            onClick={() => {
                              if (setSelectedPatientId) {
                                setSelectedPatientId(activity.patientId);
                                setActiveTab('patients');
                              }
                            }}
                            className="font-bold text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center"
                          >
                            {activity.patientName}
                          </button>
                          <span className="mx-1.5 text-slate-300">•</span>
                          <span className="text-slate-600 font-semibold italic">{activity.description}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-3.5 self-end md:self-center">
                      {activity.meta && (
                        <span className="text-[10px] md:text-xs font-bold text-slate-550 bg-white/40 border border-slate-150/60 px-2.5 py-1 rounded-xl shadow-3xs max-w-xs truncate">
                          {activity.meta}
                        </span>
                      )}
                      <button
                        onClick={() => {
                          if (setSelectedPatientId) {
                            setSelectedPatientId(activity.patientId);
                            setActiveTab('patients');
                          }
                        }}
                        className="bg-blue-50/60 hover:bg-blue-100 text-blue-755 text-[10px] md:text-xs font-bold px-2.5 py-1.5 rounded-xl border border-blue-200/20 shadow-4xs transition"
                      >
                        {language === 'bn' ? 'প্রোফাইল' : 'Profile'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  ) : (
        <div className="text-center py-12 bg-white/40 border border-dashed border-white/65 rounded-3xl p-8 max-w-lg mx-auto">
          <ShieldAlert className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-extrabold text-slate-700">
            {language === 'bn' ? 'কোনো মডিউল বরাদ্দ নেই' : 'No Modules Assigned'}
          </h3>
          <p className="text-slate-500 text-xs mt-1">
            {language === 'bn' 
              ? 'আপনার অ্যাকাউন্টে কোনো ক্লিনিক্যাল বা অ্যাডমিন মডিউল দেখার অনুমতি দেওয়া হয়নি।' 
              : 'Contact Practice Admin Doctor to assign role features and dashboard widgets.'}
          </p>
        </div>
      )}
      {renderQuickAddModalAndButton()}
      
      {/* Visit Fee Collection Quick Modal */}
      {feeModalApp && (
        <ModalPortal>
          <div
            onClick={() => setFeeModalApp(null)}
            className="no-print fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-[100] overflow-y-auto animate-fade-in font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative overflow-hidden my-auto"
            >
              <div className="flex justify-between items-center border-b border-slate-100 px-6 py-4 bg-slate-50/70 shrink-0">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <CircleDollarSign className="w-5 h-5 text-amber-600" />
                  <span>{language === 'bn' ? 'পরামর্শ / ডেইলী ভিজিট ফি সংগ্রহ' : 'Collect Consultation Fee'}</span>
                </h3>
                <button 
                  type="button"
                  onClick={() => setFeeModalApp(null)} 
                  className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-200/50 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveVisitFee} className="flex flex-col flex-1 min-h-0">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  {feeError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{feeError}</span>
                    </div>
                  )}

                  <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                    <p className="text-xs font-semibold text-slate-500">{language === 'bn' ? 'রোগীর নাম' : 'Patient Name'}</p>
                    <p className="text-sm font-black text-slate-800 mt-0.5">{feeModalApp.patientName}</p>
                    
                    <div className="grid grid-cols-2 gap-3 mt-2.5 pt-2.5 border-t border-slate-200/50">
                      <div>
                        <p className="text-[10px] font-semibold text-slate-500">{language === 'bn' ? 'সাক্ষাতের তারিখ' : 'Visit Date'}</p>
                        <p className="text-xs font-bold text-slate-700 mt-0.5">{feeModalApp.date}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-slate-500">{language === 'bn' ? 'সিরিয়াল সময়' : 'Serial Time'}</p>
                        <p className="text-xs font-bold text-slate-700 mt-0.5">{feeModalApp.time}</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1.5">
                      {language === 'bn' ? 'সংগৃহীত ফি এর পরিমাণ (টাকা ৳)' : 'Collected Fee Amount (৳)'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 font-bold text-slate-400 text-sm">৳</span>
                      <input
                        type="number"
                        required
                        min="0"
                        value={feeAmount}
                        onChange={(e) => setFeeAmount(Number(e.target.value))}
                        className="w-full border border-slate-205 rounded-xl pl-8 pr-4 py-2.5 text-xs font-bold focus:ring-2 focus:ring-amber-500 outline-none transition bg-white text-slate-800"
                      />
                    </div>
                  </div>

                  {/* Suggestions quick pre-fills */}
                  <div className="flex flex-wrap gap-2">
                    {[0, 200, 300, 500, 800, 1000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFeeAmount(val)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                          feeAmount === val 
                            ? 'bg-amber-50 border-amber-400 text-amber-950 font-extrabold shadow-3xs' 
                            : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                        }`}
                      >
                        ৳{val} {val === 0 ? (language === 'bn' ? '(ফ্রি)' : '(Free)') : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end space-x-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFeeModalApp(null)}
                    className="bg-slate-100 hover:bg-slate-205 text-slate-650 font-bold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    {language === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition shadow-lg shadow-amber-200/45 cursor-pointer"
                  >
                    {language === 'bn' ? 'ফি আদায় সম্পন্ন করুন' : 'Confirm & Collect'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
