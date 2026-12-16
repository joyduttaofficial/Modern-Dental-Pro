import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Appointment } from '../types';
import { 
  Calendar, 
  Clock, 
  Plus, 
  Search, 
  Trash2, 
  Check, 
  X, 
  Phone, 
  User, 
  Tag, 
  FileText, 
  HeartPulse, 
  Sparkles, 
  AlertCircle, 
  ArrowRight,
  CircleDollarSign 
} from 'lucide-react';

interface AppointmentsProps {
  selectedPatientId?: string | null;
  setSelectedPatientId?: (id: string | null) => void;
  setActiveTab?: (tab: string) => void;
}

export const Appointments: React.FC<AppointmentsProps> = ({
  selectedPatientId,
  setSelectedPatientId,
  setActiveTab
}) => {
  const { 
    appointments, 
    patients, 
    treatments,
    prescriptions,
    addAppointment, 
    updateAppointment, 
    deleteAppointment, 
    language, 
    t,
    currentUser,
    clinicSettings,
    addTransaction
  } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAppointmentForHub, setSelectedAppointmentForHub] = useState<Appointment | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Fee Collection State
  const [feeModalApp, setFeeModalApp] = useState<Appointment | null>(null);
  const [feeAmount, setFeeAmount] = useState<number>(500);
  
  // Appointment Form state
  const [patientId, setPatientId] = useState('');
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [showPatientSuggestions, setShowPatientSuggestions] = useState(false);
  const [slots, setSlots] = useState<{ date: string; time: string }[]>([
    { date: new Date().toISOString().split('T')[0], time: '10:00' }
  ]);
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');

  const canManage = currentUser?.role === 'admin' || (currentUser?.permissions?.canManageAppointments ?? (currentUser?.role === 'doctor'));

  // Filter appointments
  const filteredAppointments = appointments.filter(app => {
    const term = searchTerm.toLowerCase();
    return (
      app.patientName.toLowerCase().includes(term) ||
      app.patientPhone.includes(term) ||
      (app.purpose && app.purpose.toLowerCase().includes(term))
    );
  });

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) {
      alert(language === 'bn' ? 'দয়া করে রোগী নির্বাচন করুন!' : 'Please select patient!');
      return;
    }

    const invalidSlot = slots.find(s => !s.date || !s.time);
    if (invalidSlot) {
      alert(language === 'bn' ? 'দয়া করে সবকটি স্লটের জন্য তারিখ ও সময় নির্বাচন করুন!' : 'Please fill date and time for all slots!');
      return;
    }

    const selectedPatient = patients.find(p => p.id === patientId);
    if (!selectedPatient) return;

    try {
      for (const slot of slots) {
        const appData = {
          patientId,
          patientName: selectedPatient.name,
          patientPhone: selectedPatient.phone,
          date: slot.date,
          time: slot.time,
          purpose,
          status: 'Scheduled' as const,
          notes
        };
        await addAppointment(appData);
      }

      setIsModalOpen(false);
      // Reset form fields
      setPatientId('');
      setPatientSearchQuery('');
      setShowPatientSuggestions(false);
      setSlots([{ date: new Date().toISOString().split('T')[0], time: '10:00' }]);
      setPurpose('');
      setNotes('');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteAppointment = async (id: string) => {
    if (window.confirm(language === 'bn' ? 'আপনি কি নিশ্চিত যে এই অ্যাপয়েন্টমেন্ট বাতিল করে ডিলিট করতে চান?' : 'Are you sure you want to delete this appointment booking?')) {
      try {
        await deleteAppointment(id);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateStatus = async (id: string, status: 'Scheduled' | 'Completed' | 'Cancelled') => {
    try {
      await updateAppointment(id, { status });
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveVisitFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeModalApp) return;

    try {
      // 1. Update appointment payment status
      await updateAppointment(feeModalApp.id, {
        visitFeePaid: true,
        visitFeeAmount: feeAmount
      });

      // 2. Log transaction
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
      alert(language === 'bn' ? 'ভিজিট ফি জমা নিতে সমস্যা হয়েছে!' : 'Error collecting visit fee!');
    }
  };

  // Find all appointments scheduled on the currently selected slot dates to help show user other bookings
  const selectedDates = Array.from(new Set(slots.map(s => s.date).filter(Boolean)));
  const existingBookingsOnDates = appointments.filter(app => 
    app.status !== 'Cancelled' && selectedDates.includes(app.date)
  ).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.time.localeCompare(b.time);
  });

  return (
    <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm font-sans">
      
      {/* Header and Add button */}
      <div className="sm:flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 flex items-center">
            <Calendar className="w-5 h-5 mr-2 text-blue-650" />
            {t('appointments')}
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">{language === 'bn' ? 'রোগীদের রিয়েল-টাইম সিরিয়াল ও সরাসরি ট্র্যাকিং উইজেট' : 'Schedule lists and realtime slot status trackers'}</p>
        </div>

        {canManage && (
          <button
            id="btn-open-appointment-modal"
            onClick={() => {
              setPatientId('');
              setPatientSearchQuery('');
              setShowPatientSuggestions(false);
              setSlots([{ date: new Date().toISOString().split('T')[0], time: '10:00' }]);
              setPurpose('');
              setNotes('');
              setIsModalOpen(true);
            }}
            className="mt-3 sm:mt-0 bg-blue-605 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition shadow-lg shadow-blue-200/35"
          >
            <Plus className="w-4 h-4" />
            <span>{t('addAppointment')}</span>
          </button>
        )}
      </div>

      {/* Filter and Search */}
      <div className="relative mb-5 max-w-md">
        <input
          id="app-search-input"
          type="text"
          placeholder={t('search')}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-white/45 border border-white/65 rounded-xl pl-9 pr-4 py-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
        />
        <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
      </div>

      {/* Grid display / Table */}
      <div className="overflow-x-auto rounded-2xl border border-white/50 bg-white/10 backdrop-blur-xs">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-white/30 text-[11px] font-bold text-slate-600 uppercase tracking-wider border-b border-white/40">
              <th className="px-5 py-3">{t('patientName')}</th>
              <th className="px-5 py-3">{t('date')} & {t('time')}</th>
              <th className="px-5 py-3">{t('purpose')}</th>
              <th className="px-5 py-3">{language === 'bn' ? 'ডেইলী ভিজিট ফি' : 'Daily Visit Fee'}</th>
              <th className="px-5 py-3">{t('status')}</th>
              {canManage && <th className="px-5 py-3 text-right">{t('actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/20 text-xs">
            {filteredAppointments.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-12 text-slate-400 font-semibold">
                  {t('noData')}
                </td>
              </tr>
            ) : (
              filteredAppointments.map(app => (
                <tr key={app.id} className="hover:bg-white/20 transition">
                  <td className="px-5 py-4">
                    <button
                       type="button"
                       onClick={() => setSelectedAppointmentForHub(app)}
                       className="font-bold text-slate-800 hover:text-blue-600 transition hover:underline text-left cursor-pointer focus:outline-none"
                    >
                      {app.patientName}
                    </button>
                    <p className="text-[10px] text-slate-450 mt-0.5 flex items-center font-semibold">
                      <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" /> {app.patientPhone}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center space-x-2">
                      <span className="bg-white/40 border border-white/50 text-slate-700 px-2.5 py-1 rounded-md text-[10px] font-semibold flex items-center">
                        <Calendar className="w-3 h-3 mr-1 text-blue-600" /> {app.date}
                      </span>
                      <span className="bg-blue-105 text-blue-800 px-2.5 py-1 rounded-md text-[10px] font-bold flex items-center border border-blue-200/20">
                        <Clock className="w-3 h-3 mr-1 text-blue-600" /> {app.time}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-750">{app.purpose || (language === 'bn' ? 'চেকআপ' : 'Checkup')}</p>
                    {app.notes && (
                      <p className="text-[10px] text-slate-450 italic max-w-xs truncate">{app.notes}</p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    {app.visitFeePaid ? (
                      <span className="inline-flex items-center space-x-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl text-[10px] font-extrabold shadow-3xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>{language === 'bn' ? `পরিশোধিত ৳${app.visitFeeAmount}` : `Paid ৳${app.visitFeeAmount}`}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setFeeModalApp(app);
                          setFeeAmount(clinicSettings?.defaultVisitFee ?? 500);
                        }}
                        className="bg-amber-55/75 hover:bg-amber-100/90 text-amber-900 border border-amber-300/40 px-2.5 py-1 rounded-xl text-[10px] font-extrabold transition flex items-center space-x-1 cursor-pointer shadow-3xs"
                      >
                        <span>{language === 'bn' ? 'ফি সংগ্রহ ৳' : 'Collect Fee ৳'}</span>
                        <span>{clinicSettings?.defaultVisitFee ?? 500}</span>
                      </button>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-block text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                      app.status === 'Completed' ? 'bg-emerald-100/70 border border-emerald-300/30 text-emerald-800' :
                      app.status === 'Cancelled' ? 'bg-rose-100/70 border border-rose-300/30 text-rose-800' :
                      'bg-blue-100/70 border border-blue-300/30 text-blue-800'
                    }`}>
                      {app.status === 'Completed' ? t('completed') :
                       app.status === 'Cancelled' ? t('cancelled') :
                       t('scheduled')}
                    </span>
                  </td>
                  
                  {canManage && (
                    <td className="px-5 py-4 text-right">
                      <div className="flex justify-end items-center space-x-1.5">
                        <button
                          id={`btn-tbl-hub-${app.id}`}
                          onClick={() => setSelectedAppointmentForHub(app)}
                          className="p-1 px-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200/50 rounded-lg text-[10px] font-extrabold transition flex items-center space-x-1 cursor-pointer"
                          title={language === 'bn' ? 'ক্লিনিক্যাল ফাইল ও হিস্ট্রি দেখুন' : 'View connected treatments, prescriptions & clinical files'}
                        >
                          <FileText className="w-3.5 h-3.5 text-teal-600" />
                          <span>{language === 'bn' ? 'ক্লিনিক্যাল ফাইল' : 'Clinical File'}</span>
                        </button>

                        {app.status === 'Scheduled' && (
                          <>
                            <button
                              id={`btn-tbl-complete-${app.id}`}
                              onClick={() => handleUpdateStatus(app.id, 'Completed')}
                              className="p-1 px-2.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-750 border border-blue-200/20 rounded-lg text-[10px] font-extrabold transition flex items-center"
                              title="Mark Completed"
                            >
                              <Check className="w-3.5 h-3.5 mr-0.5" />
                              <span>{t('completed')}</span>
                            </button>
                            <button
                              id={`btn-tbl-cancel-${app.id}`}
                              onClick={() => handleUpdateStatus(app.id, 'Cancelled')}
                              className="p-1 px-2.5 bg-rose-100/50 hover:bg-rose-100 text-rose-600 rounded-lg text-[10px] font-bold transition flex items-center"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5 mr-0.5" />
                              <span>{t('cancelled')}</span>
                            </button>
                          </>
                        )}
                        <button
                          id={`btn-tbl-delete-${app.id}`}
                          onClick={() => handleDeleteAppointment(app.id)}
                          className="p-1.5 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition"
                          title="Delete Record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Book Appointment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto animate-fade-in">
          <div className="bg-white max-w-lg w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col p-5 sm:p-6 shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative overflow-hidden">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-3 shrink-0">
              <h3 className="text-base font-black text-slate-800 uppercase tracking-wide">{t('addAppointment')}</h3>
              <button 
                id="btn-close-app-modal"
                onClick={() => setIsModalOpen(false)} 
                className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-50 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookAppointment} className="space-y-4 overflow-y-auto flex-1 pr-1">
              
              {/* Searchable Autocomplete Patient Selector */}
              <div className="relative">
                <label className="block text-xs font-bold text-slate-500 mb-1.5">{t('selectPatient')} *</label>
                
                {patientId ? (
                  (() => {
                    const selectedPatient = patients.find(p => p.id === patientId);
                    return selectedPatient ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex justify-between items-center">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-emerald-950 truncate">{selectedPatient.name}</p>
                          <p className="text-[10px] text-emerald-700 font-bold mt-0.5">{selectedPatient.phone}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPatientId('');
                            setPatientSearchQuery('');
                          }}
                          className="p-1.5 text-emerald-600 hover:text-emerald-900 hover:bg-emerald-100/75 rounded-lg transition shrink-0 cursor-pointer"
                          title={language === 'bn' ? 'পরিবর্তন করুন' : 'Change Patient'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : null;
                  })()
                ) : (
                  <div className="relative">
                    <input
                      type="text"
                      value={patientSearchQuery}
                      onChange={(e) => {
                        setPatientSearchQuery(e.target.value);
                        setShowPatientSuggestions(true);
                      }}
                      onFocus={() => setShowPatientSuggestions(true)}
                      placeholder={language === 'bn' ? 'রোগীর নাম অথবা মোবাইল নম্বর লিখে খুঁজুন...' : 'Search patient name or mobile number...'}
                      className="w-full border border-slate-205 rounded-xl px-3.5 py-2.5 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition font-semibold"
                      required
                    />
                    
                    {showPatientSuggestions && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-44 overflow-y-auto divide-y divide-slate-100">
                        {(() => {
                          const query = patientSearchQuery.toLowerCase().trim();
                          const filtered = patients.filter(p => 
                            p.name.toLowerCase().includes(query) || 
                            p.phone.includes(query)
                          );
                          
                          if (filtered.length === 0) {
                            return (
                              <div className="p-3 text-xs text-slate-400 font-semibold italic text-center">
                                {language === 'bn' ? 'কোনো রোগী পাওয়া যায়নি!' : 'No patient found!'}
                              </div>
                            );
                          }
                          
                          return filtered.slice(0, 5).map(p => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setPatientId(p.id);
                                setPatientSearchQuery(p.name);
                                setShowPatientSuggestions(false);
                              }}
                              className="w-full text-left p-2.5 hover:bg-slate-50 transition flex justify-between items-center gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-800 truncate">{p.name}</p>
                                <p className="text-[10px] text-slate-450 font-bold mt-0.5">{p.phone}</p>
                              </div>
                              <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-100 px-2.5 py-1 rounded-lg font-bold shrink-0">
                                {language === 'bn' ? 'বেছে নিন' : 'Select'}
                              </span>
                            </button>
                          ));
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Dates & Times Slot Adder */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-500">{language === 'bn' ? 'সাক্ষাতের তারিখ ও সময় (একাধিক যোগ করতে পারেন)' : 'Appointment Dates & Times (Can add multiple)'} *</label>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {slots.map((slot, index) => (
                    <div key={index} className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-150 relative">
                      <div className="grid grid-cols-2 gap-2 flex-1">
                        <div>
                          <label className="block text-[9px] font-black text-slate-400 mb-0.5 uppercase tracking-wide">{t('date')}</label>
                          <input
                            type="date"
                            required
                            value={slot.date}
                            onChange={(e) => {
                              const newSlots = [...slots];
                              newSlots[index].date = e.target.value;
                              setSlots(newSlots);
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold focus:ring-1 focus:ring-emerald-500 outline-none transition"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-black text-slate-400 mb-0.5 uppercase tracking-wide">{t('time')}</label>
                          <input
                            type="time"
                            required
                            value={slot.time}
                            onChange={(e) => {
                              const newSlots = [...slots];
                              newSlots[index].time = e.target.value;
                              setSlots(newSlots);
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold focus:ring-1 focus:ring-emerald-500 outline-none transition"
                          />
                        </div>
                      </div>
                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlots(slots.filter((_, i) => i !== index));
                          }}
                          className="self-end mb-1 p-1.5 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition cursor-pointer"
                          title={language === 'bn' ? 'বাদ দিন' : 'Remove Slot'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                
                <button
                  type="button"
                  onClick={() => {
                    const lastSlot = slots[slots.length - 1] || { date: new Date().toISOString().split('T')[0], time: '10:00' };
                    setSlots([...slots, { date: lastSlot.date, time: lastSlot.time }]);
                  }}
                  className="w-full py-2 border border-dashed border-slate-300 hover:border-emerald-500 rounded-xl text-[11px] font-bold text-slate-500 hover:text-emerald-600 transition flex items-center justify-center gap-1 bg-white/50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? '+ আরেকটি তারিখ ও সময় যোগ করুন' : '+ Add Another Date & Time'}</span>
                </button>
              </div>

              {/* Dynamic Day Schedule / Free Time Slots Checker */}
              {selectedDates.length > 0 && (
                <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 text-xs space-y-2">
                  <h4 className="font-extrabold text-slate-700 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-blue-650 animate-pulse" />
                      {language === 'bn' ? 'নির্বাচিত তারিখের অন্যান্য বুকিং সমূহ:' : 'Other Bookings on Selected Date(s):'}
                    </span>
                    <span className="bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded-full text-[9px]">
                      {existingBookingsOnDates.length}
                    </span>
                  </h4>

                  {existingBookingsOnDates.length === 0 ? (
                    <div className="text-emerald-600 font-bold text-[11px] bg-emerald-50/50 p-2.5 rounded-xl border border-emerald-150 flex items-center gap-1.5">
                      <span className="text-sm">✓</span>
                      {language === 'bn' ? 'এই তারিখে কোনো বুকিং নেই! সম্পূর্ণ ফ্রি স্লট।' : 'No other appointments on these dates. All times are free!'}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                      {existingBookingsOnDates.map(app => {
                        // Check if exact same date and time conflicts with one of our entered slots
                        const isExactConflict = slots.some(s => s.date === app.date && s.time === app.time);
                        return (
                          <div 
                            key={app.id} 
                            className={`flex justify-between items-center p-2 rounded-xl border transition ${
                              isExactConflict 
                                ? 'bg-rose-50 border-rose-200 text-rose-900 font-black animate-pulse shadow-sm' 
                                : 'bg-white border-slate-200/60 text-slate-750'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-extrabold flex items-center gap-1 text-[11px] truncate">
                                <span className={isExactConflict ? 'text-rose-700 font-black' : 'text-slate-800 font-bold'}>
                                  {app.patientName}
                                </span>
                                {isExactConflict && (
                                  <span className="bg-rose-600 text-white text-[8px] font-black uppercase px-1 py-0.5 rounded shrink-0">
                                    {language === 'bn' ? 'সময় বুকড!' : 'Time Clash!'}
                                  </span>
                                )}
                              </p>
                              <p className="text-[9px] text-slate-400 font-semibold mt-0.5 truncate">{app.purpose || (language === 'bn' ? 'চেকআপ' : 'Checkup')}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={`inline-block font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                                isExactConflict ? 'bg-rose-100 text-rose-850' : 'bg-slate-100 text-slate-705'
                              }`}>
                                {app.time}
                              </span>
                              <p className="text-[8px] text-slate-400 font-semibold mt-0.5">{app.date}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="app-purpose" className="block text-xs font-semibold text-slate-500 mb-1">{t('purpose')}</label>
                <input
                  id="app-purpose"
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: রুট ক্যানেল দ্বিতীয় সেশন / চেকআপ' : 'e.g. RCT 2nd Session, Custom Crowns'}
                  className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition font-semibold"
                />
              </div>

              <div>
                <label htmlFor="app-notes" className="block text-xs font-semibold text-slate-500 mb-1">{t('notes')}</label>
                <textarea
                  id="app-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={language === 'bn' ? 'রোগীর কোনো অতিরিক্ত লক্ষণ বা মন্তব্য' : 'Allergy warnings, clinical logs'}
                  className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition font-semibold"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  id="btn-confirm-app"
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clinical Connection Hub Modal */}
      {selectedAppointmentForHub && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto animate-fade-in font-sans">
          <div className="bg-slate-50 max-w-4xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative overflow-hidden text-left">
            
            {/* Modal Header */}
            <div className="bg-white border-b border-slate-200/60 px-5 sm:px-6 py-4 flex justify-between items-center shrink-0">
              <div className="flex items-center space-x-2 text-teal-800">
                <HeartPulse className="w-5 h-5 text-teal-600 animate-pulse" />
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wide">
                  {language === 'bn' ? 'ক্লিনিক্যাল ফাইল ও কানেকশন হাব' : 'Patient Clinical Hub & History'}
                </h3>
              </div>
              <button 
                onClick={() => setSelectedAppointmentForHub(null)} 
                className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
              
              {/* 1. Patient Profile Summary Card */}
              {(() => {
                const p = patients.find(pat => pat.id === selectedAppointmentForHub.patientId);
                if (!p) {
                  return (
                    <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-2xl text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{language === 'bn' ? 'রোগীর বিস্তারিত প্রোফাইল পাওয়া যায়নি!' : 'Patient details not found!'}</span>
                    </div>
                  );
                }
                return (
                  <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/60 shadow-sm">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base sm:text-lg font-black text-slate-800">{p.name}</h4>
                          {p.bloodGroup && (
                            <span className="bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-lg">
                              {p.bloodGroup}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-500 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                          <span>{language === 'bn' ? 'বয়স' : 'Age'}: {p.age}</span>
                          <span>•</span>
                          <span>{language === 'bn' ? 'লিঙ্গ' : 'Gender'}: {p.gender === 'Male' ? (language === 'bn' ? 'পুরুষ' : 'Male') : (language === 'bn' ? 'নারী' : 'Female')}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1 text-slate-600 font-bold"><Phone className="w-3.5 h-3.5 text-slate-400" /> {p.phone}</span>
                        </p>
                        {p.address && (
                          <p className="text-[11px] text-slate-500 font-semibold mt-1">{language === 'bn' ? 'ঠিকানা' : 'Address'}: {p.address}</p>
                        )}
                      </div>
                      
                      {/* Medical History Badges */}
                      <div className="w-full md:w-auto md:max-w-md">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">{language === 'bn' ? 'মেডিকেল হিস্ট্রি ও সতর্কতা' : 'Medical History & Warnings'}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {p.medicalHistory && p.medicalHistory.length > 0 ? (
                            p.medicalHistory.map((hist, i) => (
                              <span key={i} className="bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-extrabold px-2.5 py-1 rounded-lg shadow-2xs">
                                {hist}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400 italic font-semibold">{language === 'bn' ? 'কোনো ক্রনিক বা এলার্জি সমস্যা নেই।' : 'No chronic conditions or allergies.'}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2. Treatments and Prescriptions Connected Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                
                {/* Column A: Dental Treatments */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/60 shadow-sm flex flex-col h-[300px]">
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-2.5 shrink-0">
                    <h5 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      {language === 'bn' ? 'ট্রিটমেন্ট রেকর্ডস' : 'Dental Treatments'}
                    </h5>
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                      {treatments.filter(t => t.patientId === selectedAppointmentForHub.patientId).length}
                    </span>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
                    {(() => {
                      const hubTreatments = treatments.filter(t => t.patientId === selectedAppointmentForHub.patientId);
                      if (hubTreatments.length === 0) {
                        return (
                          <div className="text-center py-16 text-xs text-slate-400 italic font-semibold">
                            {language === 'bn' ? 'কোনো ট্রিটমেন্ট রেকর্ড নেই!' : 'No treatment logs found.'}
                          </div>
                        );
                      }
                      return hubTreatments.map((tr) => (
                        <div key={tr.id} className="p-3 bg-slate-50/55 border border-slate-150 rounded-xl hover:border-slate-200 transition">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="text-xs font-extrabold text-slate-800">{tr.treatmentName}</p>
                              {tr.toothNumber && (
                                <p className="text-[10px] text-slate-500 font-bold mt-0.5">
                                  {language === 'bn' ? `দাঁত নম্বর: ${tr.toothNumber}` : `Tooth Number: ${tr.toothNumber}`}
                                </p>
                              )}
                              <p className="text-[9px] text-slate-400 mt-1 font-semibold">{tr.date}</p>
                            </div>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                              tr.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' :
                              tr.status === 'In Progress' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                              'bg-amber-50 text-amber-700 border border-amber-100'
                            }`}>
                              {tr.status}
                            </span>
                          </div>
                          <div className="mt-2.5 pt-2 border-t border-slate-100 flex justify-between items-center text-[10px] font-bold">
                            <span className="text-slate-500">{language === 'bn' ? `মোট বিল: ৳${tr.cost}` : `Bill: ৳${tr.cost}`}</span>
                            <span className="text-emerald-700">{language === 'bn' ? `পরিশোধিত: ৳${tr.paidAmount}` : `Paid: ৳${tr.paidAmount}`}</span>
                            {tr.cost - tr.paidAmount > 0 && (
                              <span className="text-rose-600 font-black">{language === 'bn' ? `বকেয়া: ৳${tr.cost - tr.paidAmount}` : `Due: ৳${tr.cost - tr.paidAmount}`}</span>
                            )}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

                {/* Column B: Prescriptions */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200/60 shadow-sm flex flex-col h-[300px]">
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-2.5 shrink-0">
                    <h5 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-blue-500" />
                      {language === 'bn' ? 'প্রেসক্রিপশন / ওষুধপত্র' : 'Rx Prescriptions'}
                    </h5>
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                      {prescriptions.filter(p => p.patientId === selectedAppointmentForHub.patientId).length}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
                    {(() => {
                      const hubPrescriptions = prescriptions.filter(p => p.patientId === selectedAppointmentForHub.patientId);
                      if (hubPrescriptions.length === 0) {
                        return (
                          <div className="text-center py-16 text-xs text-slate-400 italic font-semibold">
                            {language === 'bn' ? 'কোনো প্রেসক্রিপশন তৈরি করা হয়নি!' : 'No prescriptions recorded.'}
                          </div>
                        );
                      }
                      return hubPrescriptions.map((rx) => (
                        <div key={rx.id} className="p-3 bg-slate-50/55 border border-slate-150 rounded-xl hover:border-slate-200 transition">
                          <div className="flex justify-between items-center mb-1.5">
                            <span className="text-[9px] font-black text-blue-800 bg-blue-50 px-2 py-0.5 rounded-md">{rx.date}</span>
                            {rx.doctorName && <span className="text-[9px] text-slate-450 font-bold">{rx.doctorName}</span>}
                          </div>
                          
                          {(rx.symptoms || rx.diagnosis) && (
                            <p className="text-[10px] text-slate-600 font-bold mb-1.5">
                              {rx.symptoms && <span>{language === 'bn' ? `লক্ষণ: ${rx.symptoms}` : `Sym: ${rx.symptoms}`}</span>}
                              {rx.symptoms && rx.diagnosis && <span> | </span>}
                              {rx.diagnosis && <span>{language === 'bn' ? `রোগনির্ণয়: ${rx.diagnosis}` : `Diag: ${rx.diagnosis}`}</span>}
                            </p>
                          )}

                          <div className="space-y-1">
                            {rx.medicines.map((m, i) => (
                              <div key={i} className="text-[10px] font-semibold text-slate-800 flex justify-between gap-2 pl-1.5 border-l-2 border-blue-200">
                                <span className="font-bold">{m.name}</span>
                                <span className="text-slate-500 font-mono text-[9px] shrink-0">
                                  {m.dosage} • {m.duration}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

              </div>

              {/* 3. Appointment History Section */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/60 shadow-sm">
                <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-2.5">
                  <h5 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-indigo-500" />
                    {language === 'bn' ? 'অন্যান্য সাক্ষাতসমূহ' : 'Other Visits History'}
                  </h5>
                  <span className="bg-slate-100 text-slate-600 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full">
                    {appointments.filter(a => a.patientId === selectedAppointmentForHub.patientId && a.id !== selectedAppointmentForHub.id).length}
                  </span>
                </div>

                <div className="max-h-28 overflow-y-auto pr-1 space-y-2">
                  {(() => {
                    const otherApps = appointments.filter(a => a.patientId === selectedAppointmentForHub.patientId && a.id !== selectedAppointmentForHub.id);
                    if (otherApps.length === 0) {
                      return (
                        <div className="text-[11px] text-slate-400 italic font-semibold text-center py-2">
                          {language === 'bn' ? 'অন্য কোনো সাক্ষাত পাওয়া যায়নি।' : 'No other appointments recorded.'}
                        </div>
                      );
                    }
                    return otherApps.map((ah) => (
                      <div key={ah.id} className="flex justify-between items-center text-xs p-2 bg-slate-50/50 rounded-xl border border-slate-100">
                        <div>
                          <p className="font-extrabold text-slate-800">{ah.purpose || (language === 'bn' ? 'চেকআপ' : 'Checkup')}</p>
                          <p className="text-[10px] text-slate-450 font-bold mt-0.5">{ah.date} • {ah.time}</p>
                        </div>
                        <span className={`text-[9px] font-black uppercase px-2.5 py-1 rounded ${
                          ah.status === 'Completed' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' :
                          ah.status === 'Cancelled' ? 'bg-rose-50 text-rose-800 border border-rose-100' :
                          'bg-blue-50 text-blue-800 border border-blue-100'
                        }`}>
                          {ah.status === 'Completed' ? t('completed') : ah.status === 'Cancelled' ? t('cancelled') : t('scheduled')}
                        </span>
                      </div>
                    ));
                  })()}
                </div>
              </div>

            </div>

            {/* Modal Footer with interactive deep-linking shortcuts */}
            <div className="bg-white border-t border-slate-200/60 px-5 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 shrink-0">
              
              <button
                type="button"
                onClick={() => {
                  if (setSelectedPatientId && setActiveTab) {
                    setSelectedPatientId(selectedAppointmentForHub.patientId);
                    setActiveTab('patients');
                    setSelectedAppointmentForHub(null);
                  }
                }}
                className="bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-center space-x-1.5 transition cursor-pointer"
              >
                <span>{language === 'bn' ? 'রোগীর বিস্তারিত ফাইল' : 'Go to Patient File'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (setSelectedPatientId && setActiveTab) {
                      setSelectedPatientId(selectedAppointmentForHub.patientId);
                      setActiveTab('prescriptions');
                      setSelectedAppointmentForHub(null);
                    }
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-center space-x-1.5 transition shadow-lg shadow-blue-250/30 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'প্রেসক্রিপশন লিখুন' : 'Write Rx Prescription'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (setSelectedPatientId && setActiveTab) {
                      setSelectedPatientId(selectedAppointmentForHub.patientId);
                      setActiveTab('patients');
                      setSelectedAppointmentForHub(null);
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center justify-center space-x-1.5 transition shadow-lg shadow-emerald-250/30 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'ট্রিটমেন্ট রেকর্ড করুন' : 'Log Treatment'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedAppointmentForHub(null)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl transition cursor-pointer text-center"
                >
                  {language === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Visit Fee Collection Quick Modal */}
      {feeModalApp && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white max-w-md w-full p-6 shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <CircleDollarSign className="w-5 h-5 text-amber-600" />
                <span>{language === 'bn' ? 'পরামর্শ / ডেইলী ভিজিট ফি সংগ্রহ' : 'Collect Consultation Fee'}</span>
              </h3>
              <button 
                type="button"
                onClick={() => setFeeModalApp(null)} 
                className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-50 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVisitFee} className="space-y-4">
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

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100">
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
      )}

    </div>
  );
};

