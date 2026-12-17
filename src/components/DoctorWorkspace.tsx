import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatBDT, getTodayLocalDate, printHtmlViaIframe, toPaisa, fromPaisa } from '../utils/clinicalBilling';
import { WEEKDAY_ORDER } from '../utils/operationsService';
import { sanitizeImageSrc } from '../utils/imageHelper';
import {
  Stethoscope,
  CalendarClock,
  Users,
  CheckCircle2,
  Clock,
  Activity,
  TrendingUp,
  AlertCircle,
  LogIn,
  LogOut,
  FileText,
  Image as ImageIcon,
  Award,
  Printer,
  Download,
  Key,
  Save,
} from 'lucide-react';

export type DoctorWorkspaceSection =
  | 'dashboard'
  | 'profile'
  | 'followups'
  | 'planning'
  | 'imaging'
  | 'reports'
  | 'settings';

interface DoctorWorkspaceProps {
  section?: DoctorWorkspaceSection;
  setActiveTab: (tab: string) => void;
  setSelectedPatientId?: (id: string) => void;
}

export const DoctorWorkspace: React.FC<DoctorWorkspaceProps> = ({
  section = 'dashboard',
  setActiveTab,
  setSelectedPatientId,
}) => {
  const {
    currentUser,
    language,
    doctors,
    branches,
    patients,
    appointments,
    clinicalLogs,
    treatmentFees,
    treatmentAttachments,
    patientAssignments,
    doctorReferrals,
    commissionLedger,
    doctorAttendance,
    recordDoctorAttendance,
    updateDoctorProfile,
    changeOwnPassword,
    clinicSettings,
  } = useApp();

  const today = getTodayLocalDate();
  const thisMonth = today.slice(0, 7);

  const doctorProfile = useMemo(
    () => doctors.find((d) => d.id === currentUser?.linkedDoctorId || d.userId === currentUser?.uid),
    [doctors, currentUser]
  );

  const docId = doctorProfile?.id || currentUser?.linkedDoctorId || currentUser?.uid || '';
  const docUserId = doctorProfile?.userId || currentUser?.uid || '';

  const isMineDoc = (candidateId?: string) =>
    Boolean(candidateId && (candidateId === docId || candidateId === docUserId));

  // Scoped doctor records
  const myAppointments = useMemo(
    () => appointments.filter((a) => isMineDoc(a.doctorId)),
    [appointments, docId, docUserId]
  );
  const myLogs = useMemo(
    () => clinicalLogs.filter((l) => isMineDoc(l.dentistId)),
    [clinicalLogs, docId, docUserId]
  );
  const myFees = useMemo(
    () => treatmentFees.filter((f) => isMineDoc(f.dentistId)),
    [treatmentFees, docId, docUserId]
  );
  const myAssignedPatientIds = useMemo(() => {
    const ids = new Set<string>();
    patients.filter((p) => isMineDoc(p.primaryDoctorId)).forEach((p) => ids.add(p.id));
    patientAssignments.filter((a) => isMineDoc(a.doctorId) && a.isActive).forEach((a) => ids.add(a.patientId));
    myAppointments.forEach((a) => ids.add(a.patientId));
    myLogs.forEach((l) => ids.add(l.patientId));
    return ids;
  }, [patients, patientAssignments, myAppointments, myLogs, docId, docUserId]);

  const myTodayAppts = useMemo(
    () => myAppointments.filter((a) => a.date === today && a.status !== 'Cancelled'),
    [myAppointments, today]
  );
  const myUpcomingAppts = useMemo(
    () => myAppointments.filter((a) => a.date > today && a.status !== 'Cancelled'),
    [myAppointments, today]
  );
  const myCompletedToday = useMemo(
    () => myLogs.filter((l) => l.treatmentDate === today && l.treatmentStatus === 'Completed'),
    [myLogs, today]
  );
  const myPendingLogs = useMemo(
    () => myLogs.filter((l) => l.treatmentStatus === 'Planned' || l.treatmentStatus === 'Pending'),
    [myLogs]
  );
  const myOngoingLogs = useMemo(
    () => myLogs.filter((l) => l.treatmentStatus === 'In Progress'),
    [myLogs]
  );
  const myFollowUps = useMemo(
    () => myLogs.filter((l) => l.followUpDate && l.followUpDate >= today && l.treatmentStatus !== 'Cancelled'),
    [myLogs, today]
  );
  const myFollowUpPatients = useMemo(() => new Set(myFollowUps.map((f) => f.patientId)).size, [myFollowUps]);

  // Scoped doctor-only revenue (never exposes other doctors or clinic-wide cashbook)
  const todayConsultRev = useMemo(() => {
    const visitFees = myTodayAppts.reduce((s, a) => s + (a.visitFeePaid ? Number(a.visitFeeAmount || 0) : 0), 0);
    const consultLogs = myFees
      .filter((f) => f.treatmentDate === today && f.treatmentCategory === 'General Consultation')
      .reduce((s, f) => s + toPaisa(f.verifiedPaidAmount), 0);
    return visitFees + fromPaisa(consultLogs);
  }, [myTodayAppts, myFees, today]);

  const monthlyTreatmentRev = useMemo(() => {
    const paisa = myFees
      .filter((f) => f.treatmentDate.startsWith(thisMonth))
      .reduce((s, f) => s + toPaisa(f.verifiedPaidAmount), 0);
    return fromPaisa(paisa);
  }, [myFees, thisMonth]);

  const myOutstandingDues = useMemo(() => {
    return fromPaisa(myFees.reduce((s, f) => s + toPaisa(f.outstandingBalance), 0));
  }, [myFees]);

  const myMonthlyCommission = useMemo(() => {
    return fromPaisa(
      commissionLedger
        .filter((c) => isMineDoc(c.doctorId) && c.periodMonth === thisMonth)
        .reduce((s, c) => s + toPaisa(c.doctorShare), 0)
    );
  }, [commissionLedger, thisMonth, docId, docUserId]);

  const myIncomingReferrals = useMemo(
    () => doctorReferrals.filter((r) => isMineDoc(r.toDoctorId) && r.status === 'Pending'),
    [doctorReferrals, docId, docUserId]
  );

  const todayAttendance = useMemo(
    () => doctorAttendance.find((r) => isMineDoc(r.doctorId) && r.date === today),
    [doctorAttendance, today, docId, docUserId]
  );

  // Settings / Profile editing state
  const [stampInput, setStampInput] = useState(doctorProfile?.signatureStamp || currentUser?.name || '');
  const [phoneInput, setPhoneInput] = useState(doctorProfile?.phone || '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const myImagingAttachments = useMemo(() => {
    const myLogIds = new Set(myLogs.map((l) => l.id));
    return treatmentAttachments.filter(
      (att) => myLogIds.has(att.treatmentLogId) || myAssignedPatientIds.has(att.patientId)
    );
  }, [treatmentAttachments, myLogs, myAssignedPatientIds]);

  const handleShiftCheck = async (mode: 'check_in' | 'check_out') => {
    if (!doctorProfile) return;
    try {
      await recordDoctorAttendance({
        doctor: doctorProfile,
        branchId: doctorProfile.primaryBranchId || 'branch_main',
        mode,
      });
      setMsg({ type: 'success', text: mode === 'check_in' ? 'Checked in for duty.' : 'Checked out successfully.' });
    } catch (e: any) {
      setMsg({ type: 'error', text: e?.message || 'Could not update attendance.' });
    }
  };

  const handleSaveDoctorProfileSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorProfile) return;
    setMsg(null);
    try {
      await updateDoctorProfile(doctorProfile.id, {
        signatureStamp: stampInput.trim(),
        phone: phoneInput.trim() || doctorProfile.phone,
      });
      if (curPw && newPw) {
        await changeOwnPassword(curPw, newPw);
        setCurPw('');
        setNewPw('');
      }
      setMsg({ type: 'success', text: 'Doctor account settings updated.' });
    } catch (err: any) {
      setMsg({ type: 'error', text: err?.message || 'Failed to update settings.' });
    }
  };

  const handleExportMyReportsCsv = () => {
    const headers = ['Log ID', 'Date', 'Patient', 'Treatment', 'Teeth', 'Status', 'Total Fee', 'Verified Paid', 'Balance'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = myLogs.map((l) => {
      const fee = myFees.find((f) => f.treatmentLogId === l.id);
      return [
        l.logNumber,
        l.treatmentDate,
        l.patientName,
        l.treatmentName,
        l.toothNumberDisplay || '',
        l.treatmentStatus,
        fee?.finalPayable ?? 0,
        fee?.verifiedPaidAmount ?? 0,
        fee?.outstandingBalance ?? 0,
      ];
    });
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-doctor-report-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintMyReport = () => {
    const rowsHtml = myLogs
      .slice(0, 50)
      .map((l) => `<tr><td>${l.logNumber}</td><td>${l.treatmentDate}</td><td>${l.patientName}</td><td>${l.treatmentName}</td><td>${l.treatmentStatus}</td></tr>`)
      .join('');
    printHtmlViaIframe(`<!DOCTYPE html><html><head><title>Doctor Performance Report</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}
      th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left}
      th{background:#f1f5f9}
    </style></head><body>
      <h2>${clinicSettings?.clinicName || 'Modern Dental Pro'} — Individual Doctor Report</h2>
      <p><strong>Doctor:</strong> ${doctorProfile?.fullName || currentUser?.name} (${doctorProfile?.doctorCode || 'DOC'})</p>
      <p><strong>Monthly Verified Treatment Revenue:</strong> ${formatBDT(monthlyTreatmentRev)} · <strong>My Commission (${thisMonth}):</strong> ${formatBDT(myMonthlyCommission)} · <strong>Assigned Patients:</strong> ${myAssignedPatientIds.size}</p>
      <table><thead><tr><th>Log ID</th><th>Date</th><th>Patient</th><th>Procedure</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table>
    </body></html>`);
  };

  return (
    <div className="space-y-6">
      {/* Doctor Header Banner */}
      <div className="bg-gradient-to-br from-blue-700 via-indigo-700 to-teal-700 rounded-3xl p-6 text-white shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {sanitizeImageSrc(doctorProfile?.photoUrl) ? (
            <img
              src={sanitizeImageSrc(doctorProfile?.photoUrl)}
              alt={doctorProfile?.fullName}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-white/40 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center text-xl font-extrabold shrink-0">
              {(doctorProfile?.fullName || currentUser?.name || 'D').charAt(0)}
            </div>
          )}
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-blue-100">
              {doctorProfile?.doctorCode || 'DOCTOR PORTAL'} · {doctorProfile?.specialization || currentUser?.designation || 'Dental Surgeon'}
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight mt-0.5">
              {language === 'bn' ? 'স্বাগতম,' : 'Welcome,'} {doctorProfile?.fullName || currentUser?.name}
            </h1>
            <p className="text-xs text-blue-100 mt-1">
              {doctorProfile ? `${doctorProfile.qualifications} · Reg #${doctorProfile.registrationNumber}` : 'Individual Doctor Clinical Workspace'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doctorProfile && (
            <>
              <button
                type="button"
                onClick={() => handleShiftCheck('check_in')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{todayAttendance?.checkInTime ? `Checked In (${todayAttendance.checkInTime})` : 'Check In Duty'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleShiftCheck('check_out')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{todayAttendance?.checkOutTime ? `Out (${todayAttendance.checkOutTime})` : 'Check Out'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('appointments')}
            className="px-3.5 py-2 rounded-xl bg-white text-blue-800 text-xs font-bold cursor-pointer"
          >
            My Schedule ({myTodayAppts.length})
          </button>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs font-bold ${msg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {msg.text}
        </div>
      )}

      {/* SECTION: DASHBOARD OVERVIEW */}
      {section === 'dashboard' && (
        <div className="space-y-6">
          {/* Required Doctor Dashboard Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Today&apos;s Appointments</p>
              <p className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">{myTodayAppts.length}</p>
            </div>
            <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Upcoming Appointments</p>
              <p className="text-2xl font-extrabold text-indigo-700 mt-1 tabular-nums">{myUpcomingAppts.length}</p>
            </div>
            <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Total Assigned Patients</p>
              <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{myAssignedPatientIds.size}</p>
            </div>
            <div className="bg-white/90 border border-emerald-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-emerald-700 uppercase">Completed Today</p>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{myCompletedToday.length}</p>
            </div>
            <div className="bg-white/90 border border-amber-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-amber-700 uppercase">Pending / Ongoing</p>
              <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                {myPendingLogs.length} / {myOngoingLogs.length}
              </p>
            </div>
            <div className="bg-white/90 border border-teal-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-teal-700 uppercase">Follow-up Patients</p>
              <p className="text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">{myFollowUpPatients}</p>
            </div>
            <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Today&apos;s Consultation Rev</p>
              <p className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatBDT(todayConsultRev)}</p>
            </div>
            <div className="bg-white/90 border border-blue-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-blue-700 uppercase">Monthly Treatment Rev</p>
              <p className="text-xl font-extrabold text-blue-700 mt-1 tabular-nums">{formatBDT(monthlyTreatmentRev)}</p>
            </div>
            <div className="bg-white/90 border border-rose-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-rose-700 uppercase">Outstanding Patient Dues</p>
              <p className="text-xl font-extrabold text-rose-700 mt-1 tabular-nums">{formatBDT(myOutstandingDues)}</p>
            </div>
            <div className="bg-white/90 border border-emerald-200 rounded-2xl p-4">
              <p className="text-[11px] font-bold text-emerald-700 uppercase">My Earned Commission ({thisMonth})</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatBDT(myMonthlyCommission)}</p>
            </div>
          </div>

          {myIncomingReferrals.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="text-xs text-amber-900">
                <strong>{myIncomingReferrals.length} Pending Specialist Referral(s)</strong> assigned to you for consultation.
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('patients')}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                Review Patients
              </button>
            </div>
          )}

          {/* Today's Appointments & Recent Clinical Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-blue-600" />
                  <span>My Today&apos;s Queue ({myTodayAppts.length})</span>
                </h3>
                <button type="button" onClick={() => setActiveTab('appointments')} className="text-xs font-bold text-blue-600 cursor-pointer">
                  Open Schedule →
                </button>
              </div>
              {myTodayAppts.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No appointments scheduled for you today.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {myTodayAppts.map((a) => (
                    <div
                      key={a.id}
                      onClick={() => {
                        if (setSelectedPatientId) setSelectedPatientId(a.patientId);
                        setActiveTab('patients');
                      }}
                      className="p-3 rounded-xl border border-slate-100 hover:border-blue-200 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">{a.patientName}</p>
                        <p className="text-[11px] text-slate-500">{a.purpose} {a.chairName ? `· ${a.chairName}` : ''}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">{a.time}</span>
                        <span className="block text-[10px] font-bold text-slate-500">{a.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  <span>Recent Clinical Activities</span>
                </h3>
                <button type="button" onClick={() => setActiveTab('treatments')} className="text-xs font-bold text-blue-600 cursor-pointer">
                  All Treatments →
                </button>
              </div>
              {myLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No clinical logs recorded under your ID yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {myLogs.slice(0, 8).map((l) => (
                    <div key={l.id} className="p-3 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-800">
                          <span className="font-mono text-blue-700 mr-1.5">{l.logNumber}</span>
                          {l.treatmentName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {l.patientName} · {l.treatmentDate} {l.toothNumberDisplay ? `· #${l.toothNumberDisplay}` : ''}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {l.treatmentStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: MY PROFILE */}
      {section === 'profile' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-5">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-blue-600" />
            <span>My Clinical Profile & Weekly Shifts</span>
          </h3>
          {doctorProfile ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2">
                <p><span className="text-slate-500">Doctor ID:</span> <strong className="font-mono">{doctorProfile.doctorCode}</strong></p>
                <p><span className="text-slate-500">Qualifications:</span> <strong>{doctorProfile.qualifications}</strong></p>
                <p><span className="text-slate-500">Specialization:</span> <strong>{doctorProfile.specialization}</strong></p>
                <p><span className="text-slate-500">Registration:</span> <strong>{doctorProfile.registrationNumber} ({doctorProfile.verificationStatus})</strong></p>
                <p><span className="text-slate-500">Consultation Fee:</span> <strong>{formatBDT(doctorProfile.consultationFee)}</strong></p>
                <p><span className="text-slate-500">Primary Branch:</span> <strong>{branches.find((b) => b.id === doctorProfile.primaryBranchId)?.name || doctorProfile.primaryBranchId}</strong></p>
              </div>
              <div className="space-y-1.5">
                {WEEKDAY_ORDER.map(({ key, label }) => {
                  const s = doctorProfile.weeklySchedule?.[key];
                  return (
                    <div key={key} className="flex justify-between px-3 py-1.5 bg-slate-50 rounded-xl">
                      <span className="font-bold">{label}</span>
                      <span className="font-mono">{s?.enabled ? `${s.startTime}–${s.endTime}` : 'Off'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No extended doctor registry record linked to this user yet.</p>
          )}
        </div>
      )}

      {/* SECTION: FOLLOW-UP MANAGEMENT */}
      {section === 'followups' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900">Upcoming Follow-Up Patients</h3>
          {myFollowUps.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No follow-up dates scheduled from your clinical treatment logs.</p>
          ) : (
            <div className="space-y-2">
              {myFollowUps.map((f) => (
                <div key={f.id} className="p-3.5 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <p className="font-extrabold text-slate-800">{f.patientName} · <span className="font-mono text-blue-700">{f.logNumber}</span></p>
                    <p className="text-slate-500">{f.treatmentName} · {f.postTreatmentInstructions || 'Routine review'}</p>
                  </div>
                  <div className="text-right">
                    <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-mono font-bold">Follow-Up: {f.followUpDate}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: TREATMENT PLANNING */}
      {section === 'planning' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900">Active Treatment Plans (Planned / Pending / Ongoing)</h3>
            <button type="button" onClick={() => setActiveTab('treatments')} className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer">
              + Add Treatment
            </button>
          </div>
          {[...myPendingLogs, ...myOngoingLogs].length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No planned or ongoing treatment plans right now.</p>
          ) : (
            <div className="space-y-2">
              {[...myPendingLogs, ...myOngoingLogs].map((l) => (
                <div key={l.id} className="p-3.5 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <p className="font-extrabold text-slate-800">{l.patientName} — {l.treatmentName}</p>
                    <p className="text-slate-500">Teeth: {l.toothNumberDisplay || 'General'} · Diagnosis: {l.clinicalDiagnosis || 'N/A'}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold">{l.treatmentStatus}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: X-RAY & IMAGING */}
      {section === 'imaging' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-blue-600" />
            <span>Patient X-Rays & Clinical Before/After Imaging ({myImagingAttachments.length})</span>
          </h3>
          {myImagingAttachments.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No clinical imaging or attachments uploaded for your cases yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {myImagingAttachments.map((att) => (
                <div key={att.id} className="border border-slate-200 rounded-2xl p-3 space-y-2">
                  {att.mimeType?.startsWith('image/') && sanitizeImageSrc(att.url) && (
                    <img src={sanitizeImageSrc(att.url)} alt={att.title} className="w-full h-36 object-cover rounded-xl bg-slate-100" />
                  )}
                  <p className="text-xs font-extrabold text-slate-800 truncate">{att.title}</p>
                  <p className="text-[11px] text-slate-500 uppercase">{att.attachmentType.replace('_', ' ')} · {att.createdAt.slice(0, 10)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: MY REPORTS */}
      {section === 'reports' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-extrabold text-slate-900">My Clinical & Earnings Summary Report</h3>
            <div className="flex gap-2">
              <button type="button" onClick={handleExportMyReportsCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={handlePrintMyReport} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print Report
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-3.5 rounded-xl">
              <span className="text-slate-500 block">Total Logs</span>
              <strong className="text-lg tabular-nums">{myLogs.length}</strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl">
              <span className="text-slate-500 block">Verified Monthly Rev</span>
              <strong className="text-lg tabular-nums">{formatBDT(monthlyTreatmentRev)}</strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl">
              <span className="text-slate-500 block">Commission ({thisMonth})</span>
              <strong className="text-lg tabular-nums">{formatBDT(myMonthlyCommission)}</strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl">
              <span className="text-slate-500 block">Outstanding Patient Dues</span>
              <strong className="text-lg tabular-nums">{formatBDT(myOutstandingDues)}</strong>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: ACCOUNT SETTINGS */}
      {section === 'settings' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-6 max-w-xl space-y-4">
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Key className="w-5 h-5 text-blue-600" />
            <span>Doctor Account & Signature Settings</span>
          </h3>
          <form onSubmit={handleSaveDoctorProfileSettings} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-600 mb-1">Digital Signature Stamp</label>
              <input type="text" value={stampInput} onChange={(e) => setStampInput(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="block font-bold text-slate-600 mb-1">Contact Phone</label>
              <input type="text" value={phoneInput} onChange={(e) => setPhoneInput(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
            </div>
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Current Password (optional)</label>
                <input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">New Password (min 6 chars)</label>
                <input type="password" minLength={6} value={newPw} onChange={(e) => setNewPw(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              </div>
            </div>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white font-bold cursor-pointer">
              <Save className="w-4 h-4" /> Save Account Settings
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
