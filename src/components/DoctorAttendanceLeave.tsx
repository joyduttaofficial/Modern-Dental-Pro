import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ModalPortal } from './ModalPortal';
import { getEffectivePermissions, getTodayLocalDate } from '../utils/clinicalBilling';
import { AttendanceStatus, DoctorLeaveRequest, LeaveType } from '../types';
import {
  CalendarCheck2,
  Clock,
  LogIn,
  LogOut,
  Plus,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CalendarOff,
  Trash2,
  X,
} from 'lucide-react';

interface DoctorAttendanceLeaveProps {
  onOpenAppointments?: () => void;
  initialTab?: 'attendance' | 'leave' | 'holidays';
}

export const DoctorAttendanceLeave: React.FC<DoctorAttendanceLeaveProps> = ({
  onOpenAppointments,
  initialTab = 'attendance',
}) => {
  const {
    currentUser,
    doctors,
    branches,
    appointments,
    doctorAttendance,
    doctorLeaves,
    clinicHolidays,
    recordDoctorAttendance,
    submitDoctorLeave,
    reviewDoctorLeave,
    addClinicHoliday,
    deleteClinicHoliday,
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const canManageAll = Boolean(effPerms.canManageDoctors || effPerms.canManageDoctorSchedules || currentUser?.role === 'admin');
  const myDoctor = useMemo(
    () => doctors.find((d) => d.id === currentUser?.linkedDoctorId || d.userId === currentUser?.uid),
    [doctors, currentUser]
  );

  const [tab, setTab] = useState<'attendance' | 'leave' | 'holidays'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [monthFilter, setMonthFilter] = useState(getTodayLocalDate().slice(0, 7));
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'warning'; msg: string; hasAffected?: boolean } | null>(null);

  // Leave modal state
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveDoctorId, setLeaveDoctorId] = useState(myDoctor?.id || doctors[0]?.id || '');
  const [leaveType, setLeaveType] = useState<LeaveType>('Personal Leave');
  const [startDate, setStartDate] = useState(getTodayLocalDate());
  const [endDate, setEndDate] = useState(getTodayLocalDate());
  const [leaveReason, setLeaveReason] = useState('');

  // Holiday modal state
  const [isHolidayModalOpen, setIsHolidayModalOpen] = useState(false);
  const [holTitle, setHolTitle] = useState('');
  const [holDate, setHolDate] = useState(getTodayLocalDate());
  const [holBranchId, setHolBranchId] = useState('');
  const [holNotes, setHolNotes] = useState('');

  const today = getTodayLocalDate();

  const visibleDoctors = useMemo(() => {
    if (!canManageAll && myDoctor) return [myDoctor];
    return doctors;
  }, [doctors, canManageAll, myDoctor]);

  const todayAttendanceMap = useMemo(() => {
    const map = new Map<string, (typeof doctorAttendance)[0]>();
    doctorAttendance.filter((r) => r.date === today).forEach((r) => map.set(r.doctorId, r));
    return map;
  }, [doctorAttendance, today]);

  const handleAttendanceAction = async (
    doctorId: string,
    mode: 'check_in' | 'check_out' | 'manual_status',
    manualStatus?: AttendanceStatus
  ) => {
    const docObj = doctors.find((d) => d.id === doctorId);
    if (!docObj) return;
    setFeedback(null);
    try {
      await recordDoctorAttendance({
        doctor: docObj,
        branchId: docObj.primaryBranchId || 'branch_main',
        mode,
        manualStatus,
      });
      setFeedback({ type: 'success', msg: `Attendance updated for ${docObj.fullName}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Could not update attendance.' });
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = leaveDoctorId || myDoctor?.id || doctors[0]?.id;
    const docObj = doctors.find((d) => d.id === targetId);
    if (!docObj) return;
    setFeedback(null);
    try {
      await submitDoctorLeave({
        doctorId: docObj.id,
        doctorName: docObj.fullName,
        branchId: docObj.primaryBranchId,
        leaveType,
        startDate,
        endDate,
        reason: leaveReason,
      });
      setIsLeaveModalOpen(false);
      setLeaveReason('');
      setFeedback({ type: 'success', msg: `Leave request submitted for ${docObj.fullName}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to submit leave request.' });
    }
  };

  const handleReviewLeave = async (leave: DoctorLeaveRequest, decision: 'Approved' | 'Rejected') => {
    setFeedback(null);
    try {
      const res = await reviewDoctorLeave(leave, decision, `${decision} via Leave Desk`);
      if (decision === 'Approved' && res.affectedAppointments.length > 0) {
        setFeedback({
          type: 'warning',
          msg: `Leave approved for ${leave.doctorName}. ${res.affectedAppointments.length} existing appointment(s) were preserved and flagged for rescheduling.`,
          hasAffected: true,
        });
      } else {
        setFeedback({ type: 'success', msg: `Leave ${decision.toLowerCase()} for ${leave.doctorName}.` });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Could not process leave decision.' });
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await addClinicHoliday({ title: holTitle, date: holDate, branchId: holBranchId, notes: holNotes });
      setIsHolidayModalOpen(false);
      setHolTitle('');
      setHolNotes('');
      setFeedback({ type: 'success', msg: 'Clinic holiday added.' });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to save holiday.' });
    }
  };

  const monthlyRecords = useMemo(() => {
    return doctorAttendance.filter((r) => {
      if (!canManageAll && myDoctor && r.doctorId !== myDoctor.id) return false;
      return r.date.startsWith(monthFilter);
    });
  }, [doctorAttendance, monthFilter, canManageAll, myDoctor]);

  const visibleLeaves = useMemo(() => {
    if (!canManageAll && myDoctor) return doctorLeaves.filter((l) => l.doctorId === myDoctor.id);
    return doctorLeaves;
  }, [doctorLeaves, canManageAll, myDoctor]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarCheck2 className="w-6 h-6 text-blue-600" />
            <span>Doctor Attendance, Leave & Holidays</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Daily shift check-in/out, leave approval with automatic appointment preservation, and clinic holidays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLeaveDoctorId(myDoctor?.id || doctors[0]?.id || '');
              setIsLeaveModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Apply Leave</span>
          </button>
          {canManageAll && (
            <button
              type="button"
              onClick={() => setIsHolidayModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <CalendarOff className="w-4 h-4 text-rose-600" />
              <span>Add Holiday</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === 'warning'
              ? 'bg-amber-50 text-amber-900 border border-amber-200'
              : feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{feedback.msg}</span>
          <div className="flex items-center gap-2">
            {feedback.hasAffected && onOpenAppointments && (
              <button
                type="button"
                onClick={onOpenAppointments}
                className="px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Open Appointments to Reschedule
              </button>
            )}
            <button type="button" onClick={() => setFeedback(null)}><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'attendance', label: 'Daily Attendance & History' },
          { id: 'leave', label: `Leave Requests (${visibleLeaves.filter((l) => l.status === 'Pending').length} Pending)` },
          { id: 'holidays', label: `Clinic Holidays (${clinicHolidays.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === item.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'attendance' && (
        <div className="space-y-6">
          <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <span>Today&apos;s Doctor Duty Roster ({today})</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {visibleDoctors.map((docObj) => {
                const rec = todayAttendanceMap.get(docObj.id);
                return (
                  <div key={docObj.id} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">{docObj.fullName}</p>
                        <p className="text-[11px] text-slate-500">{docObj.specialization}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          rec?.status === 'Present'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rec?.status === 'Late'
                            ? 'bg-amber-100 text-amber-800'
                            : rec?.status === 'Absent' || rec?.status === 'On Leave'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {rec?.status || 'Not Checked In'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex items-center justify-between tabular-nums">
                      <span>In: <strong>{rec?.checkInTime || '--:--'}</strong></span>
                      <span>Out: <strong>{rec?.checkOutTime || '--:--'}</strong></span>
                      {rec?.lateMinutes ? <span className="text-amber-700 font-bold">+{rec.lateMinutes}m late</span> : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAttendanceAction(docObj.id, 'check_in')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <LogIn className="w-3 h-3" /> Check In
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAttendanceAction(docObj.id, 'check_out')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" /> Check Out
                      </button>
                      {canManageAll && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) handleAttendanceAction(docObj.id, 'manual_status', e.target.value as AttendanceStatus);
                          }}
                          className="px-2 py-1.5 border border-slate-200 bg-white rounded-lg text-[11px] font-semibold"
                        >
                          <option value="">Set Status...</option>
                          <option value="Present">Present</option>
                          <option value="Late">Late</option>
                          <option value="Half Day">Half Day</option>
                          <option value="On Leave">On Leave</option>
                          <option value="Absent">Absent</option>
                        </select>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-800">Monthly Attendance Log</h3>
              <input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-semibold"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-3">Doctor</th>
                    <th className="py-2 px-3">Scheduled</th>
                    <th className="py-2 px-3">Check-In</th>
                    <th className="py-2 px-3">Check-Out</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 pl-3">Late</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyRecords.length === 0 ? (
                    <tr><td colSpan={7} className="py-6 text-center text-slate-400">No attendance logs for {monthFilter}.</td></tr>
                  ) : (
                    monthlyRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 pr-3 font-mono tabular-nums">{r.date}</td>
                        <td className="py-2 px-3 font-bold">{r.doctorName}</td>
                        <td className="py-2 px-3 font-mono">{r.scheduledStart || '-'}</td>
                        <td className="py-2 px-3 font-mono">{r.checkInTime || '-'}</td>
                        <td className="py-2 px-3 font-mono">{r.checkOutTime || '-'}</td>
                        <td className="py-2 px-3 font-bold">{r.status}</td>
                        <td className="py-2 pl-3 tabular-nums">{r.lateMinutes ? `${r.lateMinutes}m` : '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'leave' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
          {visibleLeaves.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No leave requests submitted.</p>
          ) : (
            <div className="space-y-3">
              {visibleLeaves.map((lv) => {
                const affectedNow = appointments.filter(
                  (a) =>
                    a.doctorId === lv.doctorId &&
                    a.status !== 'Cancelled' &&
                    a.status !== 'Completed' &&
                    a.date >= lv.startDate &&
                    a.date <= lv.endDate
                );
                return (
                  <div key={lv.id} className="border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{lv.doctorName}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{lv.leaveType}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            lv.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : lv.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {lv.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-600 tabular-nums">
                        {lv.startDate} to {lv.endDate} · Reason: {lv.reason}
                      </p>
                      {affectedNow.length > 0 && (
                        <p className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{affectedNow.length} scheduled appointment(s) in this range (preserved for rescheduling)</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canManageAll && lv.status === 'Pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv, 'Approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewLeave(lv, 'Rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {lv.status === 'Approved' && affectedNow.length > 0 && onOpenAppointments && (
                        <button
                          type="button"
                          onClick={onOpenAppointments}
                          className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
                        >
                          Reschedule ({affectedNow.length})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'holidays' && (
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
          {clinicHolidays.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No clinic holidays configured.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {clinicHolidays.map((h) => (
                <div key={h.id} className="border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono font-bold text-rose-700 tabular-nums">{h.date}</p>
                    <p className="text-sm font-extrabold text-slate-900 mt-0.5">{h.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {h.branchId ? branches.find((b) => b.id === h.branchId)?.name || h.branchId : 'All Clinic Branches'}
                    </p>
                  </div>
                  {canManageAll && (
                    <button
                      type="button"
                      onClick={() => deleteClinicHoliday(h.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Apply Leave Modal */}
      {isLeaveModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">Submit Doctor Leave Request</h3>
                <button type="button" onClick={() => setIsLeaveModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleSubmitLeave} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Doctor *</label>
                  <select
                    value={leaveDoctorId}
                    disabled={!canManageAll && Boolean(myDoctor)}
                    onChange={(e) => setLeaveDoctorId(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  >
                    {visibleDoctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Leave Type *</label>
                  <select value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Personal Leave">Personal Leave</option>
                    <option value="Emergency Leave">Emergency Leave</option>
                    <option value="Vacation">Vacation</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Start Date *</label>
                    <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">End Date *</label>
                    <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Reason *</label>
                  <textarea required rows={2} value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsLeaveModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">Submit Leave</button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Holiday Modal */}
      {isHolidayModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">Configure Clinic Holiday</h3>
                <button type="button" onClick={() => setIsHolidayModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleAddHoliday} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Holiday Title *</label>
                  <input type="text" required value={holTitle} onChange={(e) => setHolTitle(e.target.value)} placeholder="e.g. Eid / National Holiday" className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Date *</label>
                  <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Branch Scope</label>
                  <select value={holBranchId} onChange={(e) => setHolBranchId(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <option value="">All Branches</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Notes</label>
                  <input type="text" value={holNotes} onChange={(e) => setHolNotes(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsHolidayModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">Save Holiday</button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
