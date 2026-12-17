import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ConfirmDialog, ModalPortal } from './ModalPortal';
import { sanitizeImageSrc } from '../utils/imageHelper';
import { compressClinicalFile, formatBDT, getEffectivePermissions, getTodayLocalDate, TREATMENT_CATEGORIES } from '../utils/clinicalBilling';
import { createDefaultWeeklySchedule, DOCTOR_SPECIALIZATIONS, WEEKDAY_ORDER } from '../utils/operationsService';
import { DoctorDaySchedule, DoctorProfile, WeekdayKey } from '../types';
import {
  UserPlus,
  Search,
  Stethoscope,
  Building2,
  ShieldCheck,
  Clock,
  Eye,
  Edit3,
  Power,
  Trash2,
  Upload,
  X,
  CheckCircle2,
  CalendarClock,
  Users,
  ClipboardList,
  Phone,
  Mail,
  Award,
} from 'lucide-react';

export const DoctorManagement: React.FC = () => {
  const {
    currentUser,
    language,
    doctors,
    branches,
    rooms,
    dentalChairs,
    appointments,
    clinicalLogs,
    patients,
    patientAssignments,
    commissionRules,
    registerDoctorAccount,
    updateDoctorProfile,
    deleteDoctorProfile,
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const canEdit = Boolean(effPerms.canManageDoctors || currentUser?.role === 'admin' || currentUser?.role === 'clinic_admin');

  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [specFilter, setSpecFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<DoctorProfile | null>(null);
  const [viewingDoctor, setViewingDoctor] = useState<DoctorProfile | null>(null);
  const [doctorToDelete, setDoctorToDelete] = useState<DoctorProfile | null>(null);
  const [deletingDoctor, setDeletingDoctor] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Registration / Edit Form State
  const [fullName, setFullName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [qualifications, setQualifications] = useState('BDS');
  const [specialization, setSpecialization] = useState(DOCTOR_SPECIALIZATIONS[0]);
  const [experienceYears, setExperienceYears] = useState(3);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'Pending' | 'Verified' | 'Expired'>('Verified');
  const [address, setAddress] = useState('');
  const [consultationFee, setConsultationFee] = useState(500);
  const [joiningDate, setJoiningDate] = useState(getTodayLocalDate());
  const [primaryBranchId, setPrimaryBranchId] = useState(branches[0]?.id || 'branch_main');
  const [assignedBranchIds, setAssignedBranchIds] = useState<string[]>([branches[0]?.id || 'branch_main']);
  const [assignedRoomIds, setAssignedRoomIds] = useState<string[]>([]);
  const [assignedChairIds, setAssignedChairIds] = useState<string[]>([]);
  const [workingStatus, setWorkingStatus] = useState<DoctorProfile['workingStatus']>('Active');
  const [accountStatus, setAccountStatus] = useState<'Active' | 'Inactive'>('Active');
  const [defaultSlotDurationMinutes, setDefaultSlotDurationMinutes] = useState(30);
  const [signatureStamp, setSignatureStamp] = useState('');
  const [weeklySchedule, setWeeklySchedule] = useState<Record<WeekdayKey, DoctorDaySchedule>>(() =>
    createDefaultWeeklySchedule(branches[0]?.id || 'branch_main')
  );
  const [treatmentPermissions, setTreatmentPermissions] = useState<string[]>(TREATMENT_CATEGORIES);

  const openCreateModal = () => {
    setEditingDoctor(null);
    const defBranch = branches[0]?.id || 'branch_main';
    setFullName('');
    setPhotoUrl('');
    setGender('Male');
    setDateOfBirth('');
    setPhone('');
    setEmail('');
    setPassword('');
    setMustChangePassword(true);
    setQualifications('BDS');
    setSpecialization(DOCTOR_SPECIALIZATIONS[0]);
    setExperienceYears(3);
    setRegistrationNumber('');
    setVerificationStatus('Verified');
    setAddress('');
    setConsultationFee(500);
    setJoiningDate(getTodayLocalDate());
    setPrimaryBranchId(defBranch);
    setAssignedBranchIds([defBranch]);
    setAssignedRoomIds([]);
    setAssignedChairIds([]);
    setWorkingStatus('Active');
    setAccountStatus('Active');
    setDefaultSlotDurationMinutes(30);
    setSignatureStamp('');
    setWeeklySchedule(createDefaultWeeklySchedule(defBranch));
    setTreatmentPermissions([...TREATMENT_CATEGORIES]);
    setFeedback(null);
    setIsModalOpen(true);
  };

  const openEditModal = (doc: DoctorProfile) => {
    setEditingDoctor(doc);
    setFullName(doc.fullName);
    setPhotoUrl(doc.photoUrl || '');
    setGender(doc.gender || 'Male');
    setDateOfBirth(doc.dateOfBirth || '');
    setPhone(doc.phone);
    setEmail(doc.email);
    setPassword('');
    setQualifications(doc.qualifications);
    setSpecialization(doc.specialization);
    setExperienceYears(doc.experienceYears || 0);
    setRegistrationNumber(doc.registrationNumber);
    setVerificationStatus(doc.verificationStatus);
    setAddress(doc.address || '');
    setConsultationFee(doc.consultationFee || 0);
    setJoiningDate(doc.joiningDate || getTodayLocalDate());
    setPrimaryBranchId(doc.primaryBranchId || branches[0]?.id || 'branch_main');
    setAssignedBranchIds(doc.assignedBranchIds?.length ? doc.assignedBranchIds : [doc.primaryBranchId || 'branch_main']);
    setAssignedRoomIds(doc.assignedRoomIds || []);
    setAssignedChairIds(doc.assignedChairIds || []);
    setWorkingStatus(doc.workingStatus);
    setAccountStatus(doc.accountStatus);
    setDefaultSlotDurationMinutes(doc.defaultSlotDurationMinutes || 30);
    setSignatureStamp(doc.signatureStamp || doc.fullName);
    setWeeklySchedule(doc.weeklySchedule || createDefaultWeeklySchedule(doc.primaryBranchId));
    setTreatmentPermissions(doc.treatmentPermissions?.length ? doc.treatmentPermissions : [...TREATMENT_CATEGORIES]);
    setFeedback(null);
    setIsModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressClinicalFile(file);
      setPhotoUrl(compressed.dataUrl);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Could not process photo.' });
    }
  };

  const toggleIdInList = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const updateDaySchedule = (day: WeekdayKey, patch: Partial<DoctorDaySchedule>) => {
    setWeeklySchedule((prev) => ({
      ...prev,
      [day]: { ...prev[day], ...patch },
    }));
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      if (editingDoctor) {
        await updateDoctorProfile(editingDoctor.id, {
          fullName: fullName.trim(),
          photoUrl,
          gender,
          dateOfBirth,
          phone: phone.trim(),
          qualifications: qualifications.trim(),
          specialization: specialization.trim(),
          experienceYears: Number(experienceYears || 0),
          registrationNumber: registrationNumber.trim(),
          verificationStatus,
          address: address.trim(),
          consultationFee: Number(consultationFee || 0),
          joiningDate,
          primaryBranchId,
          assignedBranchIds: assignedBranchIds.includes(primaryBranchId)
            ? assignedBranchIds
            : [primaryBranchId, ...assignedBranchIds],
          assignedRoomIds,
          assignedChairIds,
          workingStatus,
          accountStatus,
          defaultSlotDurationMinutes,
          signatureStamp: signatureStamp.trim() || fullName.trim(),
          weeklySchedule,
          treatmentPermissions,
        });
        setFeedback({ type: 'success', msg: `Updated Dr. ${fullName} successfully.` });
      } else {
        const res = await registerDoctorAccount({
          fullName,
          email,
          password,
          mustChangePassword,
          phone,
          gender,
          dateOfBirth,
          photoUrl,
          qualifications,
          specialization,
          experienceYears,
          registrationNumber,
          verificationStatus,
          address,
          consultationFee,
          joiningDate,
          primaryBranchId,
          assignedBranchIds: assignedBranchIds.includes(primaryBranchId)
            ? assignedBranchIds
            : [primaryBranchId, ...assignedBranchIds],
          assignedRoomIds,
          assignedChairIds,
          workingStatus,
          accountStatus,
          defaultSlotDurationMinutes,
          weeklySchedule,
          treatmentPermissions,
          signatureStamp,
        });
        setFeedback({
          type: 'success',
          msg: `Doctor registered (${res.doctorCode}) with dedicated login ${email}.`,
        });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to save doctor profile.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAccountStatus = async (doc: DoctorProfile) => {
    try {
      const nextStatus = doc.accountStatus === 'Active' ? 'Inactive' : 'Active';
      await updateDoctorProfile(doc.id, {
        accountStatus: nextStatus,
        workingStatus: nextStatus === 'Inactive' ? 'Suspended' : 'Active',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to toggle doctor account.' });
    }
  };

  const handleConfirmDeleteDoctor = async () => {
    if (!doctorToDelete || deletingDoctor) return;
    const target = doctorToDelete;
    setDeletingDoctor(true);
    setFeedback(null);
    try {
      await deleteDoctorProfile(target.id);
      if (viewingDoctor?.id === target.id) setViewingDoctor(null);
      if (editingDoctor?.id === target.id) {
        setEditingDoctor(null);
        setIsModalOpen(false);
      }
      setDoctorToDelete(null);
      setFeedback({
        type: 'success',
        msg:
          language === 'bn'
            ? `${target.fullName} (${target.doctorCode}) ডিরেক্টরি থেকে ডিলিট করা হয়েছে।`
            : `Deleted ${target.fullName} (${target.doctorCode}) from the directory.`,
      });
    } catch (err: any) {
      setDoctorToDelete(null);
      setFeedback({
        type: 'error',
        msg:
          err?.message ||
          (language === 'bn' ? 'ডক্টর ডিলিট করা যায়নি।' : 'Failed to delete doctor profile.'),
      });
    } finally {
      setDeletingDoctor(false);
    }
  };

  const filteredDoctors = useMemo(() => {
    return doctors.filter((d) => {
      if (branchFilter && d.primaryBranchId !== branchFilter && !d.assignedBranchIds?.includes(branchFilter)) {
        return false;
      }
      if (specFilter && d.specialization !== specFilter) return false;
      if (statusFilter && d.workingStatus !== statusFilter && d.accountStatus !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const match =
          d.fullName.toLowerCase().includes(q) ||
          d.doctorCode.toLowerCase().includes(q) ||
          d.specialization.toLowerCase().includes(q) ||
          d.phone.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          d.registrationNumber.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [doctors, branchFilter, specFilter, statusFilter, searchTerm]);

  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b.name])), [branches]);

  const doctorStats = useMemo(() => {
    const active = doctors.filter((d) => d.accountStatus === 'Active' && d.workingStatus === 'Active').length;
    const onLeave = doctors.filter((d) => d.workingStatus === 'On Leave').length;
    const verified = doctors.filter((d) => d.verificationStatus === 'Verified').length;
    return { total: doctors.length, active, onLeave, verified };
  }, [doctors]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-blue-600" />
            <span>{language === 'bn' ? 'মাল্টি-ডক্টর ডিরেক্টরি ও ব্যবস্থাপনা' : 'Multi-Doctor Directory & Management'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {language === 'bn'
              ? 'প্রতিটি ডাক্তারের স্বতন্ত্র অ্যাকাউন্ট, চেম্বার সময়সূচী, ব্রাঞ্চ ও রুম বরাদ্দ পরিচালনা করুন।'
              : 'Manage individual doctor accounts, credentials, specializations, consultation fees, weekly schedules & branches.'}
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{language === 'bn' ? 'নতুন ডক্টর যোগ করুন' : 'Register New Doctor'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/85 backdrop-blur border border-slate-200/70 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Total Doctors</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{doctorStats.total}</p>
        </div>
        <div className="bg-white/85 backdrop-blur border border-emerald-200/70 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-bold text-emerald-700 uppercase">Active On Duty</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{doctorStats.active}</p>
        </div>
        <div className="bg-white/85 backdrop-blur border border-amber-200/70 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-bold text-amber-700 uppercase">On Leave</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{doctorStats.onLeave}</p>
        </div>
        <div className="bg-white/85 backdrop-blur border border-blue-200/70 rounded-2xl p-4 shadow-xs">
          <p className="text-[11px] font-bold text-blue-700 uppercase">Verified Licenses</p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">{doctorStats.verified}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white/85 backdrop-blur border border-slate-200/70 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, ID, BMDC, phone..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={specFilter}
          onChange={(e) => setSpecFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Specializations</option>
          {DOCTOR_SPECIALIZATIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Visiting">Visiting</option>
          <option value="On Leave">On Leave</option>
          <option value="Suspended">Suspended</option>
        </select>
      </div>

      {/* Doctor Cards Grid */}
      {filteredDoctors.length === 0 ? (
        <div className="bg-white/85 border border-slate-200 rounded-2xl p-10 text-center">
          <Stethoscope className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">No doctors registered matching these filters.</p>
          <p className="text-xs text-slate-500 mt-1">
            Register doctors with unique IDs, individual credentials, weekly hours, and room assignments.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDoctors.map((doc) => {
            const safePhoto = sanitizeImageSrc(doc.photoUrl);
            const activeAppts = appointments.filter(
              (a) => a.doctorId === doc.id && a.status !== 'Cancelled' && a.status !== 'Completed'
            ).length;
            const totalLogs = clinicalLogs.filter((l) => l.dentistId === doc.id || l.dentistId === doc.userId).length;
            const activeRule = commissionRules.find((r) => r.doctorId === doc.id && r.isActive);

            return (
              <div
                key={doc.id}
                className="bg-white/90 backdrop-blur border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {safePhoto ? (
                        <img
                          src={safePhoto}
                          alt={doc.fullName}
                          className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 font-extrabold text-base flex items-center justify-center shrink-0">
                          {doc.fullName.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono font-bold text-blue-700 tabular-nums">{doc.doctorCode}</p>
                        <h3 className="text-sm font-extrabold text-slate-900 truncate">{doc.fullName}</h3>
                        <p className="text-xs font-semibold text-slate-600 truncate">{doc.specialization}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        doc.accountStatus === 'Inactive' || doc.workingStatus === 'Suspended'
                          ? 'bg-rose-100 text-rose-800'
                          : doc.workingStatus === 'On Leave'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {doc.accountStatus === 'Inactive' ? 'Inactive' : doc.workingStatus}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2 truncate">
                      <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {doc.qualifications} · {doc.experienceYears} yrs · Reg #{doc.registrationNumber || 'N/A'} ({doc.verificationStatus})
                      </span>
                    </p>
                    <p className="flex items-center gap-2 truncate">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{branchMap.get(doc.primaryBranchId) || doc.primaryBranchId}</span>
                    </p>
                    <p className="flex items-center gap-2 truncate">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="tabular-nums">{doc.phone}</span>
                    </p>
                    <p className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{doc.email}</span>
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Visit Fee</p>
                      <p className="text-xs font-extrabold text-slate-800 tabular-nums">{formatBDT(doc.consultationFee)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Queued Appts</p>
                      <p className="text-xs font-extrabold text-blue-700 tabular-nums">{activeAppts}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Treatments</p>
                      <p className="text-xs font-extrabold text-teal-700 tabular-nums">{totalLogs}</p>
                    </div>
                  </div>
                  {activeRule && (
                    <p className="text-[11px] text-slate-500 mt-2">
                      Pay Model: <strong className="text-slate-700">{activeRule.model}</strong> ({activeRule.treatmentCommissionPercent}%)
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setViewingDoctor(doc)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>360° View</span>
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(doc)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{language === 'bn' ? 'এডিট' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleAccountStatus(doc)}
                        title={doc.accountStatus === 'Active' ? 'Deactivate Account' : 'Activate Account'}
                        className={`p-2 rounded-xl cursor-pointer ${
                          doc.accountStatus === 'Active'
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-700'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        id={`btn-delete-doctor-${doc.id}`}
                        type="button"
                        disabled={doc.id === currentUser?.linkedDoctorId || doc.userId === currentUser?.uid}
                        onClick={() => setDoctorToDelete(doc)}
                        title={
                          doc.id === currentUser?.linkedDoctorId || doc.userId === currentUser?.uid
                            ? (language === 'bn' ? 'নিজের অ্যাকাউন্ট ডিলিট করা যাবে না' : 'Cannot delete your own signed-in account')
                            : (language === 'bn' ? 'ডক্টর ডিলিট করুন' : 'Delete Doctor')
                        }
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Register / Edit Doctor Modal */}
      {isModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white max-w-4xl w-full max-h-[92vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-5 my-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-blue-600" />
                  <span>{editingDoctor ? `Edit Doctor (${editingDoctor.doctorCode})` : 'Register New Doctor & Credentials'}</span>
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {feedback && feedback.type === 'error' && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs font-bold">
                  {feedback.msg}
                </div>
              )}

              <form onSubmit={handleSaveDoctor} className="space-y-6">
                {/* Identity & Photo */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Dr. Farhana Yasmin"
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Gender *</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as any)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Phone Number *</label>
                      <input
                        type="text"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+88017..."
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Date of Birth (Optional)</label>
                      <input
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center border border-dashed border-slate-300 rounded-2xl p-3 bg-slate-50">
                    {sanitizeImageSrc(photoUrl) ? (
                      <img src={sanitizeImageSrc(photoUrl)} alt="Preview" className="w-16 h-16 rounded-2xl object-cover mb-2 border border-slate-200" />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-2 font-extrabold">
                        DOC
                      </div>
                    )}
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-100">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                {/* Individual Login Credentials */}
                {!editingDoctor && (
                  <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 space-y-3">
                    <h4 className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      <span>Dedicated Individual Login Credentials (Never Shared)</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Login Email *</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="doctor@clinic.com"
                          className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Initial Password *</label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mustChangePassword}
                            onChange={(e) => setMustChangePassword(e.target.checked)}
                            className="rounded"
                          />
                          <span>Require password update on first login</span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Clinical Qualifications & Fees */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Qualifications *</label>
                    <input
                      type="text"
                      required
                      value={qualifications}
                      onChange={(e) => setQualifications(e.target.value)}
                      placeholder="BDS, FCPS, MS"
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Primary Specialization *</label>
                    <select
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    >
                      {DOCTOR_SPECIALIZATIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Experience (Years)</label>
                    <input
                      type="number"
                      min={0}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">BMDC / Registration No *</label>
                    <input
                      type="text"
                      required
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value)}
                      placeholder="BMDC-A-12345"
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">License Verification</label>
                    <select
                      value={verificationStatus}
                      onChange={(e) => setVerificationStatus(e.target.value as any)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="Verified">Verified</option>
                      <option value="Pending">Pending</option>
                      <option value="Expired">Expired</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Consultation Fee (BDT)</label>
                    <input
                      type="number"
                      min={0}
                      value={consultationFee}
                      onChange={(e) => setConsultationFee(Number(e.target.value))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Joining Date</label>
                    <input
                      type="date"
                      value={joiningDate}
                      onChange={(e) => setJoiningDate(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Working Status</label>
                    <select
                      value={workingStatus}
                      onChange={(e) => setWorkingStatus(e.target.value as any)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="Active">Active</option>
                      <option value="Visiting">Visiting Consultant</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Default Slot Duration (Min)</label>
                    <select
                      value={defaultSlotDurationMinutes}
                      onChange={(e) => setDefaultSlotDurationMinutes(Number(e.target.value))}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    >
                      <option value={15}>15 mins</option>
                      <option value={20}>20 mins</option>
                      <option value={30}>30 mins</option>
                      <option value={45}>45 mins</option>
                      <option value={60}>60 mins</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Address</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Digital Signature Stamp</label>
                    <input
                      type="text"
                      value={signatureStamp}
                      onChange={(e) => setSignatureStamp(e.target.value)}
                      placeholder="Auto-fills with Full Name if blank"
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Branches, Rooms & Dental Chairs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-2xl p-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Primary Branch *</label>
                    <select
                      value={primaryBranchId}
                      onChange={(e) => setPrimaryBranchId(e.target.value)}
                      className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs mb-2"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] font-bold text-slate-500 mb-1">Allowed Branches:</p>
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {branches.map((b) => (
                        <label key={b.id} className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={assignedBranchIds.includes(b.id)}
                            onChange={() => toggleIdInList(assignedBranchIds, b.id, setAssignedBranchIds)}
                          />
                          <span>{b.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-1.5">Assigned Dental Rooms</p>
                    <div className="space-y-1 max-h-32 overflow-y-auto bg-white border border-slate-200 rounded-xl p-2.5">
                      {rooms.length === 0 ? (
                        <p className="text-[11px] text-slate-400">No rooms configured yet.</p>
                      ) : (
                        rooms.map((r) => (
                          <label key={r.id} className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={assignedRoomIds.includes(r.id)}
                              onChange={() => toggleIdInList(assignedRoomIds, r.id, setAssignedRoomIds)}
                            />
                            <span>
                              {r.name} ({r.assetCode})
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-1.5">Assigned Dental Chairs</p>
                    <div className="space-y-1 max-h-32 overflow-y-auto bg-white border border-slate-200 rounded-xl p-2.5">
                      {dentalChairs.length === 0 ? (
                        <p className="text-[11px] text-slate-400">No chairs configured yet.</p>
                      ) : (
                        dentalChairs.map((ch) => (
                          <label key={ch.id} className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={assignedChairIds.includes(ch.id)}
                              onChange={() => toggleIdInList(assignedChairIds, ch.id, setAssignedChairIds)}
                            />
                            <span>
                              {ch.name} ({ch.roomName})
                            </span>
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Weekly Schedule Editor */}
                <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5">
                  <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600" />
                    <span>Weekly Working Hours & Break Schedule</span>
                  </h4>
                  <div className="space-y-2">
                    {WEEKDAY_ORDER.map(({ key, label }) => {
                      const d = weeklySchedule[key];
                      return (
                        <div key={key} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center text-xs bg-slate-50 px-3 py-2 rounded-xl">
                          <label className="flex items-center gap-2 font-bold text-slate-700">
                            <input
                              type="checkbox"
                              checked={d.enabled}
                              onChange={(e) => updateDaySchedule(key, { enabled: e.target.checked })}
                            />
                            <span>{label}</span>
                          </label>
                          <input
                            type="time"
                            disabled={!d.enabled}
                            value={d.startTime}
                            onChange={(e) => updateDaySchedule(key, { startTime: e.target.value })}
                            className="border border-slate-200 bg-white rounded-lg px-2 py-1 disabled:opacity-40"
                          />
                          <input
                            type="time"
                            disabled={!d.enabled}
                            value={d.endTime}
                            onChange={(e) => updateDaySchedule(key, { endTime: e.target.value })}
                            className="border border-slate-200 bg-white rounded-lg px-2 py-1 disabled:opacity-40"
                          />
                          <input
                            type="time"
                            disabled={!d.enabled}
                            value={d.breakStart || ''}
                            onChange={(e) => updateDaySchedule(key, { breakStart: e.target.value })}
                            title="Break Start"
                            className="border border-slate-200 bg-white rounded-lg px-2 py-1 disabled:opacity-40"
                          />
                          <input
                            type="time"
                            disabled={!d.enabled}
                            value={d.breakEnd || ''}
                            onChange={(e) => updateDaySchedule(key, { breakEnd: e.target.value })}
                            title="Break End"
                            className="border border-slate-200 bg-white rounded-lg px-2 py-1 disabled:opacity-40"
                          />
                          <select
                            disabled={!d.enabled}
                            value={d.branchId || primaryBranchId}
                            onChange={(e) => updateDaySchedule(key, { branchId: e.target.value })}
                            className="border border-slate-200 bg-white rounded-lg px-2 py-1 disabled:opacity-40"
                          >
                            {branches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Treatment Permissions */}
                <div className="border border-slate-200 rounded-2xl p-4">
                  <p className="text-xs font-extrabold text-slate-800 mb-2">Authorized Treatment Categories</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {TREATMENT_CATEGORIES.map((cat) => (
                      <label key={cat} className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={treatmentPermissions.includes(cat)}
                          onChange={() => toggleIdInList(treatmentPermissions, cat, setTreatmentPermissions)}
                        />
                        <span>{cat}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submitting ? 'Saving...' : editingDoctor ? 'Save Changes' : 'Create Doctor Account'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Doctor 360 View Modal */}
      {viewingDoctor && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-5 my-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold text-blue-700">{viewingDoctor.doctorCode}</span>
                  <h3 className="text-lg font-extrabold text-slate-900">{viewingDoctor.fullName} — 360° Clinical Profile</h3>
                  <p className="text-xs text-slate-500">
                    {viewingDoctor.qualifications} · {viewingDoctor.specialization} · Reg #{viewingDoctor.registrationNumber}
                  </p>
                </div>
                <button type="button" onClick={() => setViewingDoctor(null)} className="p-1.5 text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-blue-50 rounded-2xl p-3.5">
                  <p className="text-[11px] font-bold text-blue-700 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Assigned Patients
                  </p>
                  <p className="text-xl font-extrabold text-blue-900 mt-1 tabular-nums">
                    {
                      new Set([
                        ...patients.filter((p) => p.primaryDoctorId === viewingDoctor.id).map((p) => p.id),
                        ...patientAssignments.filter((a) => a.doctorId === viewingDoctor.id && a.isActive).map((a) => a.patientId),
                      ]).size
                    }
                  </p>
                </div>
                <div className="bg-teal-50 rounded-2xl p-3.5">
                  <p className="text-[11px] font-bold text-teal-700 flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5" /> Appointments
                  </p>
                  <p className="text-xl font-extrabold text-teal-900 mt-1 tabular-nums">
                    {appointments.filter((a) => a.doctorId === viewingDoctor.id).length}
                  </p>
                </div>
                <div className="bg-indigo-50 rounded-2xl p-3.5">
                  <p className="text-[11px] font-bold text-indigo-700 flex items-center gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5" /> Clinical Logs
                  </p>
                  <p className="text-xl font-extrabold text-indigo-900 mt-1 tabular-nums">
                    {clinicalLogs.filter((l) => l.dentistId === viewingDoctor.id || l.dentistId === viewingDoctor.userId).length}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-extrabold text-slate-800 mb-2">Weekly Chamber Schedule</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {WEEKDAY_ORDER.map(({ key, label }) => {
                    const s = viewingDoctor.weeklySchedule?.[key];
                    return (
                      <div key={key} className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-xl text-xs">
                        <span className="font-bold text-slate-700">{label}</span>
                        {s?.enabled ? (
                          <span className="font-mono text-slate-700 tabular-nums">
                            {s.startTime}–{s.endTime} {s.breakStart ? `(Break ${s.breakStart}–${s.breakEnd})` : ''}
                          </span>
                        ) : (
                          <span className="text-rose-600 font-semibold">Off</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-extrabold text-slate-800 mb-2">Recent Appointments</h4>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {appointments
                    .filter((a) => a.doctorId === viewingDoctor.id)
                    .slice(0, 10)
                    .map((a) => (
                      <div key={a.id} className="flex items-center justify-between px-3 py-2 border border-slate-100 rounded-xl text-xs">
                        <div>
                          <span className="font-bold text-slate-800">{a.patientName}</span>
                          <span className="text-slate-500 ml-2">{a.purpose}</span>
                        </div>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {a.date} {a.time} · {a.status}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        isOpen={Boolean(doctorToDelete)}
        title={language === 'bn' ? 'ডক্টর ডিলিট নিশ্চিত করুন' : 'Confirm Delete Doctor'}
        message={
          doctorToDelete
            ? language === 'bn'
              ? `আপনি কি নিশ্চিত যে ${doctorToDelete.fullName} (${doctorToDelete.doctorCode}) এবং তাঁর লগইন অ্যাকাউন্টটি ডিলিট করতে চান? পূর্বের রোগী, অ্যাপয়েন্টমেন্ট ও ট্রিটমেন্ট ইতিহাস সংরক্ষিত থাকবে।`
              : `Are you sure you want to delete ${doctorToDelete.fullName} (${doctorToDelete.doctorCode}) and their dedicated login account? Past patients, appointments, and clinical records will remain intact.`
            : ''
        }
        confirmLabel={
          deletingDoctor
            ? (language === 'bn' ? 'ডিলিট হচ্ছে...' : 'Deleting...')
            : (language === 'bn' ? 'হ্যাঁ, ডিলিট করুন' : 'Delete Doctor')
        }
        cancelLabel={language === 'bn' ? 'বাতিল' : 'Cancel'}
        isProcessing={deletingDoctor}
        onConfirm={handleConfirmDeleteDoctor}
        onCancel={() => {
          if (!deletingDoctor) setDoctorToDelete(null);
        }}
      />
    </div>
  );
};
