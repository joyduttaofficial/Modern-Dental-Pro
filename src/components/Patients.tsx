import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Patient, Treatment, Prescription, Appointment } from '../types';
import { 
  Plus, 
  Search, 
  User, 
  Phone, 
  Heart, 
  Trash2, 
  Edit, 
  FileText, 
  PlusCircle, 
  X, 
  Activity, 
  Calendar,
  Layers,
  MapPin,
  CalendarDays,
  FileSpreadsheet,
  History,
  Stethoscope,
  AlertTriangle,
  CheckSquare
} from 'lucide-react';

interface PatientsProps {
  selectedPatientId?: string;
  setSelectedPatientId: (id: string | undefined) => void;
  setActiveTab: (tab: string) => void;
}

export const Patients: React.FC<PatientsProps> = ({ selectedPatientId, setSelectedPatientId, setActiveTab }) => {
  const { 
    patients, 
    treatments, 
    prescriptions, 
    appointments,
    addPatient, 
    updatePatient, 
    deletePatient, 
    addTreatment,
    updateTreatment,
    language, 
    t,
    currentUser
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [activeTabSection, setActiveTabSection] = useState<'history' | 'profile' | 'dental' | 'prescriptions'>('history');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTreatmentModalOpen, setIsTreatmentModalOpen] = useState(false);
  const [selectedTooth, setSelectedTooth] = useState<string>('');

  // Auto-open and save patient file logic for smooth doctor sessions
  useEffect(() => {
    // 1. Save selectedPatientId to localStorage whenever it is actively selected
    if (selectedPatientId) {
      localStorage.setItem('last_viewed_patient_id', selectedPatientId);
    }
  }, [selectedPatientId]);

  useEffect(() => {
    // 2. Look for any preset patient redirect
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

    // 3. Auto-load logic if NO patient is currently selected:
    // Prefer Today's appointed patients (Scheduled/Checked-In) so the file automatically opens when they visit!
    if (!selectedPatientId && patients.length > 0) {
      const todayStr = new Date().toISOString().split('T')[0];
      const todayAppointments = appointments.filter(a => a.date === todayStr);
      
      if (todayAppointments.length > 0) {
        // Sort/prioritize Scheduled/Checked-In or just take the first one
        const activeApp = todayAppointments.find(a => a.status === 'Scheduled') || todayAppointments[0];
        if (activeApp && activeApp.patientId && patients.some(p => p.id === activeApp.patientId)) {
          setSelectedPatientId(activeApp.patientId);
          return;
        }
      }

      // Fallback: Auto-load the last viewed patient if they are coming back
      const lastViewedId = localStorage.getItem('last_viewed_patient_id');
      if (lastViewedId && patients.some(p => p.id === lastViewedId)) {
        setSelectedPatientId(lastViewedId);
      }
    }
  }, [selectedPatientId, appointments, patients, setSelectedPatientId]);

  // Patient Outstanding Dues states
  const [isReceiveDueModalOpen, setIsReceiveDueModalOpen] = useState(false);
  const [dueReceiveAmount, setDueReceiveAmount] = useState('');
  const [isSubmittingDue, setIsSubmittingDue] = useState(false);

  // New Patient Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [address, setAddress] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [medicalConditions, setMedicalConditions] = useState<string[]>([]);

  // New Treatment Form state
  const [treatmentName, setTreatmentName] = useState('');
  const [cost, setCost] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [treatmentStatus, setTreatmentStatus] = useState<'Planned' | 'In Progress' | 'Completed'>('Completed');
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
  const canManage = currentUser?.role === 'admin' || (currentUser?.permissions?.canManagePatients ?? (currentUser?.role === 'doctor'));
  const canTreat = currentUser?.role === 'admin' || (currentUser?.permissions?.canManageTreatments ?? (currentUser?.role === 'doctor'));

  // Filter patients
  const filteredPatients = patients.filter(patient => {
    const term = searchTerm.toLowerCase();
    return (
      patient.name.toLowerCase().includes(term) ||
      patient.phone.includes(term) ||
      (patient.address && patient.address.toLowerCase().includes(term))
    );
  });

  const activePatient = patients.find(p => p.id === selectedPatientId);
  const patientTreatments = treatments.filter(t => t.patientId === selectedPatientId);
  const patientPrescriptions = prescriptions.filter(p => p.patientId === selectedPatientId);
  const patientAppointments = appointments.filter(a => a.patientId === selectedPatientId);

  // Math for Billing
  const totalBillCost = patientTreatments.reduce((sum, t) => sum + (Number(t.cost) || 0), 0);
  const totalPaidSum = patientTreatments.reduce((sum, t) => sum + (Number(t.paidAmount) || 0), 0);
  const totalDueAmount = totalBillCost - totalPaidSum;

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
    if (!name || !phone || !age) {
      alert(language === 'bn' ? 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং বয়স দিন!' : 'Please fill patient name, phone and age!');
      return;
    }

    try {
      const patientData = {
        name,
        phone,
        age: parseInt(age),
        gender,
        address,
        bloodGroup,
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
      setMedicalConditions([]);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddTreatmentRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient) return;
    if (!treatmentName) {
      alert(language === 'bn' ? 'ট্রিটমেন্টের নাম দিন!' : 'Please provide treatment type!');
      return;
    }

    try {
      const rec = {
        patientId: activePatient.id,
        patientName: activePatient.name,
        treatmentName,
        toothNumber: selectedTooth,
        notes: treatmentNotes,
        cost: Number(cost) || 0,
        paidAmount: Number(paidAmount) || 0,
        status: treatmentStatus,
        performedBy: currentUser?.uid || 'default'
      };

      await addTreatment(rec);
      setIsTreatmentModalOpen(false);
      // Reset form
      setTreatmentName('');
      setCost('');
      setPaidAmount('');
      setSelectedTooth('');
      setTreatmentNotes('');
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeletePatient = async (id: string) => {
    if (window.confirm(language === 'bn' ? 'আপনি কি নিশ্চিতভাবে এই পেশেন্টটি ডিলিট করতে চান?' : 'Are you sure you want to delete this patient profile?')) {
      try {
        await deletePatient(id);
        setSelectedPatientId(undefined);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleReceiveDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !dueReceiveAmount) return;
    const amountToApply = Number(dueReceiveAmount);
    if (isNaN(amountToApply) || amountToApply <= 0) {
      alert(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকা দিন!' : 'Please enter a valid payment amount!');
      return;
    }

    setIsSubmittingDue(true);
    try {
      // Get all unpaid treatments for this active patient
      const patientUnpaidTreatments = treatments
        .filter(t => t.patientId === activePatient.id)
        .map(t => ({
          ...t,
          due: (Number(t.cost) || 0) - (Number(t.paidAmount) || 0)
        }))
        .filter(t => t.due > 0)
        .sort((a, b) => a.date.localeCompare(b.date)); // Oldest first

      let remaining = amountToApply;
      for (const t of patientUnpaidTreatments) {
        if (remaining <= 0) break;
        const pay = Math.min(remaining, t.due);
        const nextPaid = (Number(t.paidAmount) || 0) + pay;
        
        await updateTreatment(t.id, {
          paidAmount: nextPaid,
          status: nextPaid >= t.cost ? 'Completed' : t.status
        });
        remaining -= pay;
      }

      setIsReceiveDueModalOpen(false);
      setDueReceiveAmount('');
      alert(language === 'bn' ? 'বকেয়া পেমেন্ট সফলভাবে গ্রহণ করা হয়েছে!' : 'Due payment received and logged successfully!');
    } catch (err) {
      console.error(err);
      alert(language === 'bn' ? 'ত্রুটি ঘটেছে, আবার চেষ্টা করুন।' : 'Error receiving due, please try again.');
    } finally {
      setIsSubmittingDue(false);
    }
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
              onClick={() => setIsAddModalOpen(true)}
              className="bg-blue-605 hover:bg-blue-700 text-white p-2 rounded-xl flex items-center justify-center transition shadow-lg shadow-blue-200/30 font-bold"
              title={t('addPatient')}
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>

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
                  <h4 className="font-bold text-slate-800 text-xs truncate">{patient.name}</h4>
                  <p className="text-[10px] text-slate-500 font-semibold mt-0.5 flex items-center">
                    <Phone className="w-3 h-3 mr-1 text-slate-450" />
                    {patient.phone}
                  </p>
                  <p className="text-[10px] text-slate-450 font-semibold mt-0.5">
                    {language === 'bn' ? `${patient.age} বছর` : `${patient.age} yrs`} • {patient.gender === 'Male' || patient.gender === 'পুরুষ' ? (language === 'bn' ? 'পুরুষ' : 'Male') : (language === 'bn' ? 'মহিলা' : 'Female')}
                  </p>
                </div>
                
                {patient.medicalHistory && patient.medicalHistory.length > 0 && (
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 mr-2 shrink-0 animate-pulse" title="High Risk Clinical History" />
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
                <div className="flex items-center space-x-2">
                  <span className="bg-blue-105 text-blue-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-blue-200/40">
                    ID: {activePatient.id.substring(0, 6).toUpperCase()}
                  </span>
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
                    onClick={() => handleDeletePatient(activePatient.id)}
                    className="p-2 border border-white/60 text-rose-500 hover:bg-rose-50/50 rounded-xl transition cursor-pointer"
                    title={t('delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                
                {canTreat && (
                  <button
                    id="btn-add-treatment-shortcut"
                    onClick={() => setIsTreatmentModalOpen(true)}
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
                      age: activePatient.age,
                      gender: activePatient.gender
                    }));
                    setActiveTab('prescriptions');
                  }}
                  className="bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-805 text-white font-bold text-xs px-3 py-2 rounded-xl flex items-center space-x-1.5 transition shadow-md shadow-blue-250/20 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>{language === 'bn' ? '+ প্রেসক্রিপশন' : '+ Prescription'}</span>
                </button>
              </div>
            </div>

            {/* Custom Interactive Tab Bar Selection */}
            <div className="flex border-b border-slate-100 pb-0.5 gap-2 shrink-0 overflow-x-auto no-scrollbar">
              <button
                id="tab-btn-patient-history"
                onClick={() => setActiveTabSection('history')}
                className={`pb-2.5 px-3 text-xs font-bold transition-all relative cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeTabSection === 'history' 
                    ? 'text-blue-600 font-extrabold' 
                    : 'text-slate-400 hover:text-slate-650'
                }`}
              >
                <Stethoscope className="w-4 h-4 text-blue-600 shrink-0" />
                <span>{language === 'bn' ? 'ক্লিনিক্যাল হিস্ট্রি ও কেস ফাইল' : 'Clinical History & Case File'}</span>
                {activeTabSection === 'history' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
              </button>

              <button
                id="tab-btn-patient-profile"
                onClick={() => setActiveTabSection('profile')}
                className={`pb-2.5 px-2 text-xs font-bold transition-all relative cursor-pointer ${
                  activeTabSection === 'profile' 
                    ? 'text-blue-600 font-extrabold' 
                    : 'text-slate-400 hover:text-slate-650'
                }`}
              >
                <span>{language === 'bn' ? 'রোগী প্রোফাইল ও হিসাব' : 'Profile & Ledger'}</span>
                {activeTabSection === 'profile' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
              </button>

              <button
                id="tab-btn-patient-dental"
                onClick={() => setActiveTabSection('dental')}
                className={`pb-2.5 px-2 text-xs font-bold transition-all relative cursor-pointer ${
                  activeTabSection === 'dental' 
                    ? 'text-blue-600 font-extrabold' 
                    : 'text-slate-400 hover:text-slate-650'
                }`}
              >
                <span>{language === 'bn' ? 'দাঁতের ম্যাপ ও চিকিৎসা' : 'Tooth Chart & Actions'}</span>
                {activeTabSection === 'dental' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
              </button>

              <button
                id="tab-btn-patient-prescriptions"
                onClick={() => setActiveTabSection('prescriptions')}
                className={`pb-2.5 px-2 text-xs font-bold transition-all relative cursor-pointer ${
                  activeTabSection === 'prescriptions' 
                    ? 'text-blue-600 font-extrabold' 
                    : 'text-slate-400 hover:text-slate-650'
                }`}
              >
                <span>{language === 'bn' ? 'প্রেসক্রিপশন রেকর্ড' : 'Prescription Records'}</span>
                {activeTabSection === 'prescriptions' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
              </button>
            </div>

            {/* Render Tab Contents */}

            {/* TAB 0: CLINICAL HISTORY & CASE FILE */}
            {activeTabSection === 'history' && (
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
                      {(() => {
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

                  {/* Symptoms Summary Section */}
                  <div className="bg-teal-50/30 rounded-2xl p-4 border border-teal-100 shadow-3xs flex flex-col justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-teal-800 mb-2.5 flex items-center">
                        <Activity className="w-4.5 h-4.5 text-teal-600 mr-1.5 shrink-0" />
                        {language === 'bn' ? 'প্রধান উপসর্গ ও লক্ষণ সমূহ' : 'Chief Symptoms / Complaints'}
                      </h3>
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
                        return <p className="text-xs text-teal-600/60 italic font-medium">{language === 'bn' ? 'কোনো উপসর্গের রেকর্ড পাওয়া যায়নি' : 'No symptoms logged'}</p>;
                      })()}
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
                              t.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100/40' : 'bg-amber-50 text-amber-700 border border-amber-100/40'
                            }`}>
                              {t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : (language === 'bn' ? 'চলমান' : 'In Progress')}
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
                                            t.status === 'Completed' ? 'bg-emerald-50 text-emerald-750' : 'bg-amber-50 text-amber-750'
                                          }`}>
                                            {t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : (language === 'bn' ? 'চলমান' : 'In Progress')}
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

            {/* TAB 1: PROFILE & ACCOUNTS */}
            {activeTabSection === 'profile' && (
              <div className="space-y-6">
                
                {/* Medical History Section */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <h3 className="text-xs font-bold text-slate-600 mb-2 flex items-center">
                    <Heart className="w-4.5 h-4.5 text-rose-500 mr-1.5 shrink-0" />
                    {t('medicalHistory')}
                  </h3>
                  {activePatient.medicalHistory && activePatient.medicalHistory.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {activePatient.medicalHistory.map((cond, idx) => {
                        const presetMatch = medicalPresets.find(p => p.id === cond);
                        return (
                          <span 
                            key={idx} 
                            className="bg-rose-50 border border-rose-100 text-rose-700 text-[10px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-wide flex items-center shrink-0"
                          >
                            ⚠️ {presetMatch ? (language === 'bn' ? presetMatch.bn : presetMatch.en) : cond}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic font-medium">{t('noMedicalHistory')}</p>
                  )}
                </div>

                {/* Lifetime Visit Statistics Badges */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-gradient-to-br from-blue-50/50 to-indigo-50/50 border border-blue-100/40 p-4 rounded-2xl text-center shadow-xs">
                    <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider block">
                      {language === 'bn' ? 'মোট সাক্ষাৎ (Visits)' : 'Total Visits'}
                    </span>
                    <p className="text-2xl font-black text-blue-950 mt-1">
                      {(() => {
                        const dates = new Set<string>();
                        patientPrescriptions.forEach(p => p.date && dates.add(p.date));
                        patientTreatments.forEach(t => t.date && dates.add(t.date));
                        patientAppointments.filter(a => a.status === 'Completed').forEach(a => a.date && dates.add(a.date));
                        return dates.size > 0 ? dates.size : (patientPrescriptions.length > 0 ? patientPrescriptions.length : 1);
                      })()}
                    </p>
                  </div>

                  <div className="bg-gradient-to-br from-emerald-50/50 to-teal-50/50 border border-emerald-100/40 p-4 rounded-2xl text-center shadow-xs">
                    <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider block">
                      {language === 'bn' ? 'মোট চিকিৎসা (Treatments)' : 'Treatments Logged'}
                    </span>
                    <p className="text-2xl font-black text-emerald-950 mt-1">{patientTreatments.length}</p>
                  </div>

                  <div className="bg-gradient-to-br from-purple-50/50 to-fuchsia-50/50 border border-purple-100/40 p-4 rounded-2xl text-center shadow-xs">
                    <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wider block">
                      {language === 'bn' ? 'মোট প্রেসক্রিপশন' : 'Prescriptions'}
                    </span>
                    <p className="text-2xl font-black text-purple-950 mt-1">{patientPrescriptions.length}</p>
                  </div>
                </div>

                {/* Billing and Due outstanding statistics */}
                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4.5 h-4.5 text-blue-600" />
                    {language === 'bn' ? 'আর্থিক বিবরণী ও খতিয়ান' : 'Clinical Billing Ledger'}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-emerald-50/40 border border-emerald-100/60 p-4 rounded-2xl text-center">
                      <span className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider">{t('totalBill')}</span>
                      <p className="text-lg font-extrabold text-slate-800 mt-1">{totalBillCost.toLocaleString()} ৳</p>
                    </div>
                    <div className="bg-sky-50/40 border border-sky-100/60 p-4 rounded-2xl text-center">
                      <span className="text-[10px] text-sky-850 font-bold uppercase tracking-wider">{t('totalPaid')}</span>
                      <p className="text-lg font-extrabold text-sky-700 mt-1">{totalPaidSum.toLocaleString()} ৳</p>
                    </div>
                    <div className={`p-4 rounded-2xl text-center border flex flex-col justify-between items-center ${totalDueAmount > 0 ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50/50 border-slate-100'}`}>
                      <div>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${totalDueAmount > 0 ? 'text-rose-800' : 'text-slate-500'}`}>{t('dueAmount')}</span>
                        <p className={`text-lg font-extrabold mt-1 ${totalDueAmount > 0 ? 'text-rose-750 font-black' : 'text-slate-650'}`}>{totalDueAmount.toLocaleString()} ৳</p>
                      </div>
                      {totalDueAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDueReceiveAmount(totalDueAmount.toString());
                            setIsReceiveDueModalOpen(true);
                          }}
                          className="mt-2 text-[10px] bg-rose-600 hover:bg-rose-750 text-white font-extrabold px-3 py-1 rounded-lg transition transform hover:scale-105 shadow-xs cursor-pointer"
                        >
                          {language === 'bn' ? 'বকেয়া গ্রহণ' : 'Receive Due'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Patient Specific Treatment Fee statement Table */}
                  {patientTreatments.length > 0 && (
                    <div className="border border-slate-100 rounded-2xl overflow-hidden bg-white mt-4">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-100 flex justify-between items-center text-[10px] font-black text-slate-500 uppercase tracking-wider">
                        <span>{language === 'bn' ? 'চিকিৎসা ও বিল ট্র্যাকার' : 'Treatment Protocols'}</span>
                        <span>{language === 'bn' ? 'হিসাব (৳)' : 'Ledger (৳)'}</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {patientTreatments.map(t => {
                          const itemDue = (Number(t.cost) || 0) - (Number(t.paidAmount) || 0);
                          return (
                            <div key={t.id} className="p-4 flex flex-col sm:flex-row justify-between sm:items-center hover:bg-slate-50/20 transition gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-800 text-xs">{t.treatmentName}</span>
                                  {t.toothNumber && <span className="bg-slate-105 text-slate-600 text-[9px] font-bold px-1.5 py-0.5 rounded">Tooth {t.toothNumber}</span>}
                                </div>
                                <p className="text-[10px] text-slate-400 font-semibold">{t.date} {t.notes ? `• ${t.notes}` : ''}</p>
                              </div>
                              <div className="flex items-center gap-4 text-right justify-between sm:justify-end">
                                <div>
                                  <p className="text-xs font-black text-slate-800">{t.cost.toLocaleString()} ৳</p>
                                  <p className="text-[10px] text-emerald-600 font-semibold">
                                    {t.paidAmount.toLocaleString()} ৳ {language === 'bn' ? 'পরিশোধিত' : 'Paid'}
                                  </p>
                                  {itemDue > 0 && (
                                    <p className="text-[10px] text-rose-600 font-bold">
                                      {itemDue.toLocaleString()} ৳ {language === 'bn' ? 'ডিউ' : 'Due'}
                                    </p>
                                  )}
                                </div>
                                <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                                  t.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-amber-50 text-amber-700 border border-amber-100'
                                }`}>
                                  {t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : (language === 'bn' ? 'চলমান' : 'In Progress')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Patient Visits History Timeline (সাক্ষাৎ ইতিহাস) */}
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <CalendarDays className="w-4.5 h-4.5 text-blue-600" />
                    {language === 'bn' ? 'ডাক্তার দেখানোর বিবরণী ও সাক্ষাৎ ইতিহাস' : 'Clinical Visit Timeline'}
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
                                            t.status === 'Completed' ? 'bg-emerald-50 text-emerald-750' : 'bg-amber-50 text-amber-750'
                                          }`}>
                                            {t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : (language === 'bn' ? 'চলমান' : 'In Progress')}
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

            {/* TAB 2: DENTAL CHART & TREATMENTS */}
            {activeTabSection === 'dental' && (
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

                {/* Treatments Performed History list */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700 mb-3 uppercase tracking-wider">
                    💊 {language === 'bn' ? 'ট্রিটমেন্টের বিস্তারিত বিবরণ ও ফি' : 'Treatment Protocols & Payments History'}
                  </h3>
                  <div className="space-y-2.5 max-h-[250px] overflow-y-auto">
                    {patientTreatments.length === 0 ? (
                      <p className="text-slate-400 text-xs italic font-medium py-2">{language === 'bn' ? 'কোনো ট্রিটমেন্ট রেকর্ড নেই' : 'No treatment logs found'}</p>
                    ) : (
                      patientTreatments.map(t => (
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
                              t.status === 'Completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                            }`}>
                              {t.status === 'Completed' ? (language === 'bn' ? 'সম্পন্ন' : 'Completed') : (language === 'bn' ? 'চলমান' : 'In Progress')}
                            </span>
                            <p className="text-xs font-bold text-slate-800">
                              {t.cost} ৳ {language === 'bn' ? 'বিল' : 'Bill'}
                            </p>
                            <p className="text-[10px] text-emerald-600 font-bold">
                              {t.paidAmount} ৳ {language === 'bn' ? 'পরিশোধিত' : 'Paid'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PRESCRIPTIONS LIST */}
            {activeTabSection === 'prescriptions' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700 mb-3 uppercase tracking-wider">
                    📄 {language === 'bn' ? 'প্রদত্ত প্রেসক্রিপশন সমূহ' : 'Issued Prescriptions'}
                  </h3>
                  <div className="space-y-2 max-h-[450px] overflow-y-auto">
                    {patientPrescriptions.length === 0 ? (
                      <p className="text-slate-400 text-xs italic font-medium py-1">{language === 'bn' ? 'কোনো প্রেসক্রিপশন এখনো তৈরি করেননি' : 'No prescriptions issued for this patient'}</p>
                    ) : (
                      patientPrescriptions.map(p => (
                        <div key={p.id} className="p-3 border border-slate-100 bg-slate-50/50 rounded-xl flex justify-between items-center">
                          <div>
                            <h4 className="font-bold text-slate-700 text-xs truncate">Rx: {p.diagnosis || (language === 'bn' ? 'সাধারণ ডেন্টাল চেকআপ' : 'General checkup')}</h4>
                            <p className="text-[10px] text-slate-400 font-medium">{p.date} • {p.medicines.length} {language === 'bn' ? 'টি ওষুধ' : 'medicine(s)'}</p>
                          </div>
                          <button 
                            onClick={() => {
                              localStorage.setItem('prescription_view_item', JSON.stringify(p));
                              setActiveTab('prescriptions');
                            }}
                            className="text-xs font-bold text-teal-600 hover:text-teal-700 flex items-center space-x-1 cursor-pointer"
                          >
                            <span>{language === 'bn' ? 'প্রেসক্রিপশন ভিউ' : 'View Rx'}</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </div>

      {/* 3. Register Patient Modal Form */}
      {isAddModalOpen && (
        <div id="patient-modal" className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col p-6 shadow-xl border border-slate-100">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-4 shrink-0">
              <h3 className="text-lg font-bold text-slate-800">{t('addPatient')}</h3>
              <button 
                id="btn-close-patient-modal"
                onClick={() => setIsAddModalOpen(false)} 
                className="text-slate-400 hover:text-slate-600 outline-none"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterPatient} className="space-y-4 overflow-y-auto flex-1 pr-1.5">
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
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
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

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  id="btn-save-patient"
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Log Treatment Record Modal Form */}
      {isTreatmentModalOpen && activePatient && (
        <div id="treatment-modal" className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col p-6 shadow-xl border border-slate-100">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-4 shrink-0">
              <h3 className="text-lg font-bold text-slate-850">
                {t('addTreatment')}
              </h3>
              <button 
                id="btn-close-treatment-modal"
                onClick={() => setIsTreatmentModalOpen(false)} 
                className="text-slate-400 hover:text-slate-600 outline-none"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddTreatmentRecord} className="space-y-4 overflow-y-auto flex-1 pr-1.5">
              <div>
                <span className="block text-[11px] font-semibold text-slate-400">{language === 'bn' ? 'রোগীর নাম:' : 'Patient Name:'}</span>
                <p className="text-sm font-bold text-slate-800">{activePatient.name}</p>
              </div>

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
                    placeholder={language === 'bn' ? 'যেমন: ৩৬ বা ৩8' : 'e.g., 36, upper arch'}
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
                </div>

                <div>
                  <label htmlFor="t-status" className="block text-xs font-semibold text-slate-500 mb-1">{t('status')}</label>
                  <select
                    id="t-status"
                    value={treatmentStatus}
                    onChange={(e: any) => setTreatmentStatus(e.target.value)}
                    className="w-full border border-slate-250 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none bg-white transition"
                  >
                    <option value="Completed">{t('completed')}</option>
                    <option value="In Progress">{t('inProgress')}</option>
                    <option value="Planned">{t('planned')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="t-cost" className="block text-xs font-semibold text-slate-500 mb-1">{t('cost')}</label>
                  <input
                    id="t-cost"
                    type="number"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="2500"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
                </div>

                <div>
                  <label htmlFor="t-paid" className="block text-xs font-semibold text-slate-500 mb-1">{t('paidAmount')}</label>
                  <input
                    id="t-paid"
                    type="number"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="1500"
                    className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="t-notes" className="block text-xs font-semibold text-slate-500 mb-1">{t('notes')}</label>
                <textarea
                  id="t-notes"
                  rows={2}
                  value={treatmentNotes}
                  onChange={(e) => setTreatmentNotes(e.target.value)}
                  placeholder={language === 'bn' ? 'চিকিৎসা সম্পর্কিত অতিরিক্ত কোনো তথ্য বা ড্রাগ প্রতিক্রিয়া' : 'Describe therapeutic progress, allergies or medical notes'}
                  className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsTreatmentModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition"
                >
                  {t('cancel')}
                </button>
                <button
                  id="btn-save-treatment-record"
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition shadow-xs"
                >
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive Patient Due Modal */}
      {isReceiveDueModalOpen && activePatient && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-150">
            
            {/* Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
              <h3 className="text-sm font-extrabold text-slate-800 tracking-tight flex items-center gap-1.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                {language === 'bn' ? 'বকেয়া পেমেন্ট সংগ্রহ' : 'Receive Patient Due Amount'}
              </h3>
              <button
                onClick={() => {
                  setIsReceiveDueModalOpen(false);
                  setDueReceiveAmount('');
                }}
                className="p-1.5 hover:bg-slate-200/50 text-slate-450 hover:text-slate-850 rounded-lg transition"
              >
                ✕
              </button>
            </div>

            {/* Content & Form */}
            <form onSubmit={handleReceiveDue} className="p-6 space-y-4 overflow-y-auto flex-1">
              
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
                <div className="border-t border-slate-200/60 pt-2 flex justify-between items-center">
                  <span className="text-[10px] text-rose-800 font-bold uppercase tracking-wider">{language === 'bn' ? 'সর্বমোট বকেয়া পাওনা' : 'Total Outstanding Due'}</span>
                  <span className="text-sm font-black text-rose-600">৳ {totalDueAmount.toLocaleString()}</span>
                </div>
              </div>

              {/* Amount Input */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block">{language === 'bn' ? 'সংগৃহীত টাকা (৳)' : 'Amount Received (৳)'}</label>
                <input
                  type="number"
                  value={dueReceiveAmount}
                  onChange={(e) => setDueReceiveAmount(e.target.value)}
                  max={totalDueAmount}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                  placeholder={language === 'bn' ? 'টাকার পরিমাণ লিখুন' : 'Enter received amount'}
                  required
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDueReceiveAmount(totalDueAmount.toString())}
                    className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                  >
                    {language === 'bn' ? 'সম্পূর্ণ বকেয়া পরিষদ' : 'Receive Full Outstanding'}
                  </button>
                </div>
              </div>

              {/* Real-time Ledger Simulation / Auto distribution */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h4 className="text-[10px] font-bold text-slate-450 uppercase tracking-widest">{language === 'bn' ? 'অটো-বিতরণ বিবরণী' : 'Payment Distribution Breakdown'}</h4>
                
                <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl bg-slate-50/30 overflow-hidden text-xs">
                  {patientTreatments
                    .map(t => ({
                      ...t,
                      due: (Number(t.cost) || 0) - (Number(t.paidAmount) || 0)
                    }))
                    .filter(t => t.due > 0)
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((t, idx, arr) => {
                      // Calculate simulation
                      let cumulativeInput = Number(dueReceiveAmount) || 0;
                      // Subtract previous payments
                      for (let i = 0; i < idx; i++) {
                        const prevDue = arr[i].due;
                        cumulativeInput = Math.max(0, cumulativeInput - prevDue);
                      }
                      const paidThisTime = Math.min(cumulativeInput, t.due);
                      const nextDue = t.due - paidThisTime;

                      return (
                        <div key={t.id} className="p-3 flex justify-between items-center hover:bg-white transition gap-2">
                          <div>
                            <p className="font-bold text-slate-800">{t.treatmentName}</p>
                            <p className="text-[9px] text-slate-400 font-semibold">{t.date}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-medium text-slate-500">
                              {language === 'bn' ? 'বকেয়া ছিল:' : 'Due:'} ৳ {t.due.toLocaleString()}
                            </p>
                            {paidThisTime > 0 && (
                              <p className="text-[10px] text-emerald-600 font-extrabold">
                                {language === 'bn' ? 'জমা:' : 'Paid:'} +৳ {paidThisTime.toLocaleString()}
                              </p>
                            )}
                            <p className="text-[10px] text-slate-650 font-bold">
                              {language === 'bn' ? 'নতুন বকেয়া:' : 'Remaining:'} ৳ {nextDue.toLocaleString()}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsReceiveDueModalOpen(false);
                    setDueReceiveAmount('');
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDue}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer flex items-center gap-1"
                >
                  {isSubmittingDue ? '...' : (language === 'bn' ? 'পেমেন্ট কনফার্ম করুন' : 'Confirm & Log Payment')}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};
