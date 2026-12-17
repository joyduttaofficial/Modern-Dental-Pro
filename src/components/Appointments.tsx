import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Appointment, AppointmentBookingSource } from '../types';
import { ModalPortal, ConfirmDialog } from './ModalPortal';
import {
  AppointmentSlotPicker,
  CHAMBER_SESSIONS,
  ALL_CHAMBER_TIMES,
  TimeSlotSelection,
  formatTime12h,
  getLocalDateStr,
  getActiveAppointmentForSlot
} from './AppointmentSlotPicker';
import {
  Calendar,
  Clock,
  Plus,
  Search,
  Trash2,
  Check,
  X,
  Phone,
  FileText,
  HeartPulse,
  Sparkles,
  AlertCircle,
  ArrowRight,
  CircleDollarSign,
  CheckCircle2,
  RotateCcw,
  UserX,
  CalendarCheck,
  Lock,
  Building2,
  Stethoscope,
  Armchair,
  ShieldAlert,
  CalendarRange,
  Columns,
  ListChecks
} from 'lucide-react';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import {
  addMinutesToTime,
  checkAppointmentConflicts,
  logSystemAudit
} from '../utils/operationsService';

interface AppointmentsProps {
  selectedPatientId?: string | null;
  setSelectedPatientId?: (id: string | null) => void;
  setActiveTab?: (tab: string) => void;
}

type StatusFilter = 'all' | 'today' | 'Scheduled' | 'Checked-In' | 'In Chair' | 'Completed' | 'Cancelled' | 'Waitlist';
type CalendarViewMode = 'board' | 'doctorColumns' | 'weekly' | 'monthly' | 'waitlist';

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
    branches,
    doctors,
    doctorLeaves,
    clinicHolidays,
    rooms,
    dentalChairs,
    equipment,
    activeBranchId,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    dispatchClinicNotification,
    language,
    t,
    currentUser,
    clinicSettings,
    addTransaction
  } = useApp();

  const todayStr = getLocalDateStr(0);
  const tomorrowStr = getLocalDateStr(1);
  const dayAfterStr = getLocalDateStr(2);

  const effPerms = getEffectivePermissions(currentUser);
  const canManage = effPerms.canManageAppointments;
  const canOverride = effPerms.canOverrideScheduling;
  const isDoctorUser = currentUser?.role === 'doctor' && Boolean(currentUser?.linkedDoctorId);

  // Board & Filter state
  const [calendarView, setCalendarView] = useState<CalendarViewMode>('board');
  const [boardDate, setBoardDate] = useState<string>(todayStr);
  const [showSlotBoard, setShowSlotBoard] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [filterBranchId, setFilterBranchId] = useState<string>(activeBranchId || 'all');
  const [filterDoctorId, setFilterDoctorId] = useState<string>(
    isDoctorUser ? currentUser?.linkedDoctorId || 'all' : 'all'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    setFilterBranchId(activeBranchId || 'all');
  }, [activeBranchId]);

  useEffect(() => {
    if (isDoctorUser && currentUser?.linkedDoctorId) {
      setFilterDoctorId(currentUser.linkedDoctorId);
    }
  }, [isDoctorUser, currentUser?.linkedDoctorId]);

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rescheduleTargetApp, setRescheduleTargetApp] = useState<Appointment | null>(null);
  const [selectedAppointmentForHub, setSelectedAppointmentForHub] = useState<Appointment | null>(null);
  const [deleteTargetApp, setDeleteTargetApp] = useState<Appointment | null>(null);
  const [isDeletingApp, setIsDeletingApp] = useState(false);

  // Fee Collection State
  const [feeModalApp, setFeeModalApp] = useState<Appointment | null>(null);
  const [feeAmount, setFeeAmount] = useState<number>(500);
  const [feeError, setFeeError] = useState('');

  // Multi-Doctor Booking Form state
  const [patientId, setPatientId] = useState('');
  const [patientSearchQuery, setPatientSearchQuery] = useState('');
  const [showPatientSuggestions, setShowPatientSuggestions] = useState(false);
  const [bookingBranchId, setBookingBranchId] = useState<string>('branch_main');
  const [bookingDoctorId, setBookingDoctorId] = useState<string>('');
  const [bookingRoomId, setBookingRoomId] = useState<string>('');
  const [bookingChairId, setBookingChairId] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [bookingSource, setBookingSource] = useState<AppointmentBookingSource>('Reception');
  const [bookAsWaitlist, setBookAsWaitlist] = useState<boolean>(false);
  const [overrideConflict, setOverrideConflict] = useState<boolean>(false);
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [slots, setSlots] = useState<TimeSlotSelection[]>([{ date: todayStr, time: '10:00' }]);
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  const showNotice = (type: 'success' | 'error', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4500);
  };

  const activeDoctors = useMemo(
    () => doctors.filter((d) => d.accountStatus === 'Active'),
    [doctors]
  );

  // Scoped appointments based on selected Branch & Doctor filters
  const scopedAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (filterBranchId !== 'all' && a.branchId && a.branchId !== filterBranchId) return false;
      if (filterDoctorId !== 'all' && a.doctorId !== filterDoctorId) return false;
      return true;
    });
  }, [appointments, filterBranchId, filterDoctorId]);

  const boardDayAppointments = useMemo(() => {
    return scopedAppointments
      .filter((a) => a.date === boardDate)
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [scopedAppointments, boardDate]);

  const activeBoardMap = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const app of boardDayAppointments) {
      if (app.status !== 'Cancelled' && app.status !== 'Waitlist' && !map.has(app.time)) {
        map.set(app.time, app);
      }
    }
    return map;
  }, [boardDayAppointments]);

  const boardStats = useMemo(() => {
    const bookedCount = boardDayAppointments.filter(
      (a) => a.status !== 'Cancelled' && a.status !== 'Waitlist'
    ).length;
    const completedCount = boardDayAppointments.filter((a) => a.status === 'Completed').length;
    const releasedCount = boardDayAppointments.filter((a) => a.status === 'Cancelled').length;
    const waitlistCount = scopedAppointments.filter((a) => a.status === 'Waitlist').length;
    const freeCount = ALL_CHAMBER_TIMES.filter((time) => !activeBoardMap.has(time)).length;
    return { bookedCount, completedCount, releasedCount, waitlistCount, freeCount };
  }, [boardDayAppointments, activeBoardMap, scopedAppointments]);

  // Branch-filtered resources in modal
  const branchRooms = useMemo(
    () => rooms.filter((r) => !bookingBranchId || r.branchId === bookingBranchId),
    [rooms, bookingBranchId]
  );

  const branchChairs = useMemo(
    () =>
      dentalChairs.filter(
        (c) =>
          (!bookingBranchId || c.branchId === bookingBranchId) &&
          (!bookingRoomId || c.roomId === bookingRoomId)
      ),
    [dentalChairs, bookingBranchId, bookingRoomId]
  );

  const selectedDocObj = useMemo(
    () => doctors.find((d) => d.id === bookingDoctorId),
    [doctors, bookingDoctorId]
  );

  // Live conflict evaluation for all selected slots
  const liveConflicts = useMemo(() => {
    if (!isModalOpen || slots.length === 0) {
      return { hasConflict: false, blockers: [] as string[], warnings: [] as string[] };
    }
    const allBlockers: string[] = [];
    const allWarnings: string[] = [];
    for (const slot of slots) {
      const res = checkAppointmentConflicts({
        date: slot.date,
        startTime: slot.time,
        durationMinutes,
        doctor: selectedDocObj,
        branchId: bookingBranchId,
        roomId: bookingRoomId || undefined,
        chairId: bookingChairId || undefined,
        excludeAppointmentId: rescheduleTargetApp?.id,
        appointments,
        leaves: doctorLeaves,
        holidays: clinicHolidays,
        rooms,
        chairs: dentalChairs,
        equipment
      });
      res.blockers.forEach((b) => {
        if (!allBlockers.includes(b)) allBlockers.push(b);
      });
      res.warnings.forEach((w) => {
        if (!allWarnings.includes(w)) allWarnings.push(w);
      });
    }
    return {
      hasConflict: allBlockers.length > 0,
      blockers: allBlockers,
      warnings: allWarnings
    };
  }, [
    isModalOpen,
    slots,
    durationMinutes,
    selectedDocObj,
    bookingBranchId,
    bookingRoomId,
    bookingChairId,
    rescheduleTargetApp?.id,
    appointments,
    doctorLeaves,
    clinicHolidays,
    rooms,
    dentalChairs,
    equipment
  ]);

  const openNewBookingModal = (presetDate?: string, presetTime?: string, presetDoctorId?: string) => {
    const targetDate = presetDate || boardDate || todayStr;
    const defaultBranch =
      filterBranchId !== 'all'
        ? filterBranchId
        : currentUser?.branchId || branches[0]?.id || 'branch_main';
    const defaultDocId =
      presetDoctorId ||
      (filterDoctorId !== 'all'
        ? filterDoctorId
        : isDoctorUser
        ? currentUser?.linkedDoctorId || ''
        : activeDoctors[0]?.id || '');

    const docMatch = doctors.find((d) => d.id === defaultDocId);
    let targetTime = presetTime;
    if (!targetTime) {
      const nextFree = ALL_CHAMBER_TIMES.find(
        (tm) => !getActiveAppointmentForSlot(appointments, targetDate, tm, defaultDocId || undefined)
      );
      targetTime = nextFree || '10:00';
    }

    setRescheduleTargetApp(null);
    setPatientId(selectedPatientId || '');
    if (selectedPatientId) {
      const prePatient = patients.find((p) => p.id === selectedPatientId);
      setPatientSearchQuery(prePatient?.name || '');
    } else {
      setPatientSearchQuery('');
    }
    setBookingBranchId(defaultBranch);
    setBookingDoctorId(defaultDocId);
    setBookingRoomId(docMatch?.assignedRoomIds?.[0] || '');
    setBookingChairId(docMatch?.assignedChairIds?.[0] || '');
    setDurationMinutes(docMatch?.defaultSlotDurationMinutes || 30);
    setBookingSource(isDoctorUser ? 'Doctor Follow-up' : 'Reception');
    setBookAsWaitlist(false);
    setOverrideConflict(false);
    setOverrideReason('');
    setShowPatientSuggestions(false);
    setSlots([{ date: targetDate, time: targetTime }]);
    setPurpose('');
    setNotes('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openRescheduleModal = (app: Appointment) => {
    setRescheduleTargetApp(app);
    setPatientId(app.patientId);
    setPatientSearchQuery(app.patientName);
    setBookingBranchId(app.branchId || branches[0]?.id || 'branch_main');
    setBookingDoctorId(app.doctorId || '');
    setBookingRoomId(app.roomId || '');
    setBookingChairId(app.chairId || '');
    setDurationMinutes(app.durationMinutes || 30);
    setBookingSource(app.bookingSource || 'Reception');
    setBookAsWaitlist(false);
    setOverrideConflict(false);
    setOverrideReason('');
    setShowPatientSuggestions(false);
    setSlots([{ date: app.date, time: app.time }]);
    setPurpose(app.purpose || '');
    setNotes(app.notes || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleDoctorSelectionChange = (newDocId: string) => {
    setBookingDoctorId(newDocId);
    const docMatch = doctors.find((d) => d.id === newDocId);
    if (docMatch) {
      if (docMatch.defaultSlotDurationMinutes) {
        setDurationMinutes(docMatch.defaultSlotDurationMinutes);
      }
      if (docMatch.assignedRoomIds?.length) {
        setBookingRoomId(docMatch.assignedRoomIds[0]);
      }
      if (docMatch.assignedChairIds?.length) {
        setBookingChairId(docMatch.assignedChairIds[0]);
      }
    }
    setFormError('');
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!patientId) {
      setFormError(
        language === 'bn'
          ? 'দয়া করে তালিকা থেকে একজন রোগী নির্বাচন করুন!'
          : 'Please select a patient from the list!'
      );
      return;
    }

    if (slots.length === 0 || slots.some((s) => !s.date || !s.time)) {
      setFormError(
        language === 'bn'
          ? 'দয়া করে কমপক্ষে একটি তারিখ ও সময় নির্বাচন করুন!'
          : 'Please select at least one date and time slot!'
      );
      return;
    }

    if (!bookAsWaitlist && liveConflicts.hasConflict) {
      if (!canOverride || !overrideConflict) {
        setFormError(liveConflicts.blockers[0] || 'Scheduling conflict detected.');
        return;
      }
      if (!overrideReason.trim()) {
        setFormError(
          language === 'bn'
            ? 'কনফ্লিক্ট ওভাররাইড করার কারণ লিখুন!'
            : 'Please enter a reason to override this scheduling conflict.'
        );
        return;
      }
    }

    const selectedPatient = patients.find((p) => p.id === patientId);
    if (!selectedPatient) {
      setFormError(
        language === 'bn' ? 'নির্বাচিত রোগীর তথ্য পাওয়া যায়নি!' : 'Selected patient record not found!'
      );
      return;
    }

    const branchObj = branches.find((b) => b.id === bookingBranchId);
    const roomObj = rooms.find((r) => r.id === bookingRoomId);
    const chairObj = dentalChairs.find((c) => c.id === bookingChairId);
    const targetStatus: Appointment['status'] = bookAsWaitlist ? 'Waitlist' : 'Scheduled';

    setIsSubmittingBooking(true);
    try {
      if (rescheduleTargetApp) {
        const slot = slots[0];
        const endTime = addMinutesToTime(slot.time, durationMinutes);
        await updateAppointment(rescheduleTargetApp.id, {
          branchId: bookingBranchId,
          branchName: branchObj?.name || 'Main Clinic',
          doctorId: selectedDocObj?.id || '',
          doctorName: selectedDocObj ? `Dr. ${selectedDocObj.fullName.replace(/^Dr\.\s*/i, '')}` : '',
          specialization: selectedDocObj?.specialization || '',
          roomId: roomObj?.id || '',
          roomName: roomObj?.name || '',
          chairId: chairObj?.id || '',
          chairName: chairObj?.name || '',
          date: slot.date,
          time: slot.time,
          endTime,
          durationMinutes,
          purpose: purpose.trim(),
          notes: notes.trim(),
          status: targetStatus,
          bookingSource,
          isEmergency: bookingSource === 'Emergency',
          isWalkIn: bookingSource === 'Walk-in',
          ...(overrideConflict && liveConflicts.hasConflict
            ? { overrideReason: overrideReason.trim(), overriddenBy: currentUser?.name || '' }
            : {})
        });

        if (overrideConflict && liveConflicts.hasConflict && currentUser) {
          await logSystemAudit({
            category: 'SCHEDULING_OVERRIDE',
            action: 'SCHEDULING_CONFLICT_OVERRIDDEN',
            entityType: 'appointments',
            entityId: rescheduleTargetApp.id,
            actorId: currentUser.uid,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            branchId: bookingBranchId,
            details: `Reschedule override for ${selectedPatient.name} (${slot.date} ${slot.time}): ${overrideReason.trim()}`
          });
        }

        await dispatchClinicNotification({
          category: 'APPOINTMENT_RESCHEDULED',
          title: `Appointment Rescheduled: ${selectedPatient.name}`,
          message: `Moved to ${slot.date} at ${formatTime12h(slot.time)}${selectedDocObj ? ` with Dr. ${selectedDocObj.fullName}` : ''}.`,
          severity: 'info',
          targetRoles: ['admin', 'clinic_admin', 'doctor', 'receptionist'],
          targetUserId: selectedDocObj?.userId,
          branchId: bookingBranchId,
          relatedEntityType: 'appointments',
          relatedEntityId: rescheduleTargetApp.id
        });
      } else {
        for (const slot of slots) {
          const endTime = addMinutesToTime(slot.time, durationMinutes);
          const createdId = await addAppointment({
            patientId,
            patientName: selectedPatient.name,
            patientPhone: selectedPatient.phone,
            branchId: bookingBranchId,
            branchName: branchObj?.name || 'Main Clinic',
            doctorId: selectedDocObj?.id || '',
            doctorName: selectedDocObj ? `Dr. ${selectedDocObj.fullName.replace(/^Dr\.\s*/i, '')}` : '',
            specialization: selectedDocObj?.specialization || '',
            roomId: roomObj?.id || '',
            roomName: roomObj?.name || '',
            chairId: chairObj?.id || '',
            chairName: chairObj?.name || '',
            date: slot.date,
            time: slot.time,
            endTime,
            durationMinutes,
            purpose: purpose.trim(),
            status: targetStatus,
            bookingSource,
            bookedById: currentUser?.uid || '',
            bookedByName: currentUser?.name || '',
            isEmergency: bookingSource === 'Emergency',
            isWalkIn: bookingSource === 'Walk-in',
            notes: notes.trim(),
            ...(overrideConflict && liveConflicts.hasConflict
              ? { overrideReason: overrideReason.trim(), overriddenBy: currentUser?.name || '' }
              : {})
          });

          if (overrideConflict && liveConflicts.hasConflict && currentUser) {
            await logSystemAudit({
              category: 'SCHEDULING_OVERRIDE',
              action: 'SCHEDULING_CONFLICT_OVERRIDDEN',
              entityType: 'appointments',
              entityId: createdId,
              actorId: currentUser.uid,
              actorName: currentUser.name,
              actorRole: currentUser.role,
              branchId: bookingBranchId,
              details: `Booking override for ${selectedPatient.name} (${slot.date} ${slot.time}): ${overrideReason.trim()}`
            });
          }
        }

        await dispatchClinicNotification({
          category: 'NEW_APPOINTMENT',
          title: bookAsWaitlist
            ? `Waitlist Added: ${selectedPatient.name}`
            : `New Appointment: ${selectedPatient.name}`,
          message: `${slots[0].date} at ${formatTime12h(slots[0].time)}${
            selectedDocObj ? ` · Dr. ${selectedDocObj.fullName}` : ''
          } (${bookingSource})`,
          severity: bookingSource === 'Emergency' ? 'critical' : 'info',
          targetRoles: ['admin', 'clinic_admin', 'doctor', 'receptionist'],
          targetUserId: selectedDocObj?.userId,
          branchId: bookingBranchId
        });
      }

      const bookedFirst = slots[0];
      setIsModalOpen(false);
      setRescheduleTargetApp(null);
      setFormError('');
      setPatientId('');
      setPatientSearchQuery('');
      setShowPatientSuggestions(false);
      setPurpose('');
      setNotes('');
      setBoardDate(bookedFirst.date);
      showNotice(
        'success',
        bookAsWaitlist
          ? `Added ${selectedPatient.name} to Waiting List (${bookedFirst.date}).`
          : language === 'bn'
          ? `${selectedPatient.name} এর অ্যাপয়েন্টমেন্ট (${bookedFirst.date} · ${formatTime12h(bookedFirst.time)}) নিশ্চিত হয়েছে!`
          : `Appointment confirmed for ${selectedPatient.name} (${bookedFirst.date} · ${formatTime12h(bookedFirst.time)})!`
      );
    } catch (err) {
      console.error(err);
      setFormError(
        language === 'bn'
          ? 'অ্যাপয়েন্টমেন্ট সংরক্ষণে সমস্যা হয়েছে!'
          : 'Could not save appointment. Please try again.'
      );
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  // Mark as "Patient Can't Come / Cancel" -> releases time slot automatically
  const handleReleaseSlot = async (app: Appointment) => {
    try {
      await updateAppointment(app.id, { status: 'Cancelled' });
      await dispatchClinicNotification({
        category: 'APPOINTMENT_CANCELLED',
        title: `Appointment Released: ${app.patientName}`,
        message: `${app.date} ${formatTime12h(app.time)} slot is now available.`,
        severity: 'warning',
        targetRoles: ['doctor', 'receptionist', 'clinic_admin'],
        branchId: app.branchId,
        relatedEntityType: 'appointments',
        relatedEntityId: app.id
      });
      showNotice(
        'success',
        language === 'bn'
          ? `${app.patientName} আসতে না পারায় ${app.date} (${formatTime12h(app.time)}) স্লটটি পুনরায় ফ্রি হয়েছে!`
          : `Slot ${app.date} · ${formatTime12h(app.time)} released and available for new booking.`
      );
    } catch (err) {
      console.error(err);
      showNotice(
        'error',
        language === 'bn'
          ? 'স্লটটি পরিবর্তন করতে সমস্যা হয়েছে!'
          : 'Failed to release appointment slot.'
      );
    }
  };

  // Restore a cancelled appointment ONLY if no conflict exists
  const handleRestoreAppointment = async (app: Appointment) => {
    const docMatch = doctors.find((d) => d.id === app.doctorId);
    const conflictRes = checkAppointmentConflicts({
      date: app.date,
      startTime: app.time,
      durationMinutes: app.durationMinutes || 30,
      doctor: docMatch,
      branchId: app.branchId,
      roomId: app.roomId,
      chairId: app.chairId,
      excludeAppointmentId: app.id,
      appointments,
      leaves: doctorLeaves,
      holidays: clinicHolidays,
      rooms,
      chairs: dentalChairs,
      equipment
    });

    if (conflictRes.hasConflict) {
      showNotice('error', conflictRes.blockers[0]);
      return;
    }

    try {
      await updateAppointment(app.id, { status: 'Scheduled' });
      showNotice(
        'success',
        language === 'bn'
          ? `${app.patientName} এর ${formatTime12h(app.time)} স্লটটি পুনরায় সক্রিয় করা হয়েছে!`
          : `Appointment for ${app.patientName} at ${formatTime12h(app.time)} restored.`
      );
    } catch (err) {
      console.error(err);
      showNotice(
        'error',
        language === 'bn' ? 'পুনরায় সক্রিয় করা যায়নি।' : 'Could not restore appointment.'
      );
    }
  };

  const handleUpdateStatus = async (app: Appointment, nextStatus: Appointment['status']) => {
    try {
      await updateAppointment(app.id, {
        status: nextStatus,
        ...(nextStatus === 'Checked-In' ? { checkedInAt: new Date().toISOString() } : {})
      });
      showNotice('success', `${app.patientName} updated to "${nextStatus}".`);
    } catch (err) {
      console.error(err);
      showNotice('error', 'Failed to update appointment status.');
    }
  };

  const handleConfirmDeleteAppointment = async () => {
    if (!deleteTargetApp) return;
    setIsDeletingApp(true);
    try {
      await deleteAppointment(deleteTargetApp.id);
      showNotice(
        'success',
        language === 'bn' ? 'অ্যাপয়েন্টমেন্ট রেকর্ডটি মুছে ফেলা হয়েছে।' : 'Appointment deleted.'
      );
      setDeleteTargetApp(null);
    } catch (err) {
      console.error(err);
      showNotice(
        'error',
        language === 'bn' ? 'ডিলিট করতে সমস্যা হয়েছে!' : 'Failed to delete appointment.'
      );
    } finally {
      setIsDeletingApp(false);
    }
  };

  const handleSaveVisitFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeModalApp) return;
    setFeeError('');

    try {
      await updateAppointment(feeModalApp.id, {
        visitFeePaid: true,
        visitFeeAmount: feeAmount
      });

      await addTransaction({
        type: 'income',
        amount: feeAmount,
        category: language === 'bn' ? 'ডাক্তার ভিজিট ফি' : 'Doctor Consultation Fee',
        date: feeModalApp.date,
        description:
          language === 'bn'
            ? `${feeModalApp.patientName} এর পরামর্শ/সিরিয়াল ফি বাবদ জমা`
            : `Daily visit consultation fee for ${feeModalApp.patientName}`,
        patientName: feeModalApp.patientName,
        relatedId: feeModalApp.id,
        branchId: feeModalApp.branchId || activeBranchId || 'branch_main',
        doctorId: feeModalApp.doctorId || '',
        recordedBy: currentUser?.uid || '',
        recordedByName: currentUser?.name || ''
      });

      setFeeModalApp(null);
      showNotice(
        'success',
        language === 'bn' ? 'ডেইলী ভিজিট ফি সফলভাবে জমা নেওয়া হয়েছে।' : 'Consultation fee recorded!'
      );
    } catch (err) {
      console.error(err);
      setFeeError(
        language === 'bn' ? 'ভিজিট ফি জমা নিতে সমস্যা হয়েছে!' : 'Error collecting visit fee!'
      );
    }
  };

  const filteredAppointments = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return scopedAppointments
      .filter((app) => {
        if (statusFilter === 'today' && app.date !== todayStr) return false;
        if (
          statusFilter !== 'all' &&
          statusFilter !== 'today' &&
          app.status !== statusFilter
        ) {
          return false;
        }
        if (!term) return true;
        return (
          app.patientName.toLowerCase().includes(term) ||
          app.patientPhone.includes(term) ||
          (app.doctorName && app.doctorName.toLowerCase().includes(term)) ||
          (app.purpose && app.purpose.toLowerCase().includes(term))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time));
  }, [scopedAppointments, searchTerm, statusFilter, todayStr]);

  // Weekly dates around boardDate
  const weekDays = useMemo(() => {
    const parts = boardDate.split('-').map(Number);
    const base =
      parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
    const list: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      list.push(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`
      );
    }
    return list;
  }, [boardDate]);

  // Monthly grid dates for month of boardDate
  const monthGridDays = useMemo(() => {
    const parts = boardDate.split('-').map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = (parts[1] || new Date().getMonth() + 1) - 1;
    const totalDays = new Date(y, m + 1, 0).getDate();
    const out: string[] = [];
    for (let day = 1; day <= totalDays; day++) {
      out.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    }
    return out;
  }, [boardDate]);

  const waitlistApps = useMemo(
    () =>
      scopedAppointments
        .filter((a) => a.status === 'Waitlist')
        .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)),
    [scopedAppointments]
  );

  const doctorsForColumns = useMemo(() => {
    if (filterDoctorId !== 'all') {
      return activeDoctors.filter((d) => d.id === filterDoctorId);
    }
    if (filterBranchId !== 'all') {
      return activeDoctors.filter(
        (d) => d.primaryBranchId === filterBranchId || d.assignedBranchIds.includes(filterBranchId)
      );
    }
    return activeDoctors;
  }, [activeDoctors, filterDoctorId, filterBranchId]);

  return (
    <div className="space-y-6 font-sans">
      {/* 1. Top Header & Multi-Doctor Filter Bar */}
      <div className="glass-card p-5 sm:p-6 rounded-3xl border border-white/60 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2 tracking-tight">
              <CalendarCheck className="w-5 h-5 text-blue-600 shrink-0" />
              <span>{t('appointments')}</span>
            </h2>
            <p className="text-slate-500 text-xs mt-1">
              {language === 'bn'
                ? 'মাল্টি-ডক্টর ও ব্রাঞ্চ সিডিউলিং, রুম/চেয়ার কনফ্লিক্ট প্রিভেনশন এবং স্লট ম্যানেজমেন্ট'
                : 'Multi-doctor & multi-branch scheduling, chair/room conflict prevention & instant slot release'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {feedback && (
              <div
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.msg}</span>
              </div>
            )}

            {canManage && (
              <button
                id="btn-open-appointment-modal"
                onClick={() => openNewBookingModal(boardDate)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t('addAppointment')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Multi-Doctor, Branch & View Mode Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <select
                value={filterBranchId}
                onChange={(e) => setFilterBranchId(e.target.value)}
                className="font-bold text-slate-700 outline-none bg-transparent"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {!isDoctorUser && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                <Stethoscope className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <select
                  value={filterDoctorId}
                  onChange={(e) => setFilterDoctorId(e.target.value)}
                  className="font-bold text-slate-700 outline-none bg-transparent"
                >
                  <option value="all">All Doctors ({activeDoctors.length})</option>
                  {activeDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.fullName.replace(/^Dr\.\s*/i, '')} ({d.specialization})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {(
              [
                { id: 'board', label: 'Slot Board', icon: Clock },
                { id: 'doctorColumns', label: 'Doctor Columns', icon: Columns },
                { id: 'weekly', label: 'Weekly', icon: CalendarRange },
                { id: 'monthly', label: 'Monthly', icon: Calendar },
                { id: 'waitlist', label: `Waitlist (${boardStats.waitlistCount})`, icon: ListChecks }
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setCalendarView(v.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition ${
                    calendarView === v.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Date Control Bar */}
        <div className="bg-white/80 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-800 mr-1">
                {language === 'bn' ? 'দৈনিক সময়সূচি:' : 'Schedule Date:'}
              </span>
              {[
                { d: todayStr, bn: 'আজ', en: 'Today' },
                { d: tomorrowStr, bn: 'আগামীকাল', en: 'Tomorrow' },
                { d: dayAfterStr, bn: 'পরশু', en: '+2 Days' }
              ].map((pill) => (
                <button
                  key={pill.d}
                  type="button"
                  onClick={() => setBoardDate(pill.d)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                    boardDate === pill.d
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {language === 'bn' ? pill.bn : pill.en}
                </button>
              ))}
              <input
                type="date"
                value={boardDate}
                onChange={(e) => e.target.value && setBoardDate(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 tabular-nums"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
              <span className="text-emerald-700 font-bold">
                {language === 'bn' ? `ফাঁকা: ${boardStats.freeCount}` : `Free: ${boardStats.freeCount}`}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-blue-700 font-bold">
                {language === 'bn' ? `বুকড: ${boardStats.bookedCount}` : `Booked: ${boardStats.bookedCount}`}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500">
                {language === 'bn'
                  ? `ফ্রি হওয়া স্লট: ${boardStats.releasedCount}`
                  : `Released: ${boardStats.releasedCount}`}
              </span>
              {calendarView === 'board' && (
                <button
                  type="button"
                  onClick={() => setShowSlotBoard(!showSlotBoard)}
                  className="ml-auto lg:ml-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  {showSlotBoard
                    ? language === 'bn'
                      ? 'বোর্ড লুকান'
                      : 'Hide Board'
                    : language === 'bn'
                    ? 'স্লট বোর্ড দেখুন'
                    : 'Show Slot Board'}
                </button>
              )}
            </div>
          </div>

          {/* VIEW A: DAILY SLOT BOARD */}
          {calendarView === 'board' && showSlotBoard && (
            <div className="space-y-4">
              {CHAMBER_SESSIONS.map((session) => (
                <div key={session.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold text-slate-600">
                      {language === 'bn' ? session.labelBn : session.labelEn}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {session.times.map((time) => {
                      const activeApp = activeBoardMap.get(time);

                      if (!activeApp) {
                        return (
                          <button
                            key={time}
                            type="button"
                            disabled={!canManage}
                            onClick={() => canManage && openNewBookingModal(boardDate, time)}
                            className="rounded-xl border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 hover:border-emerald-500 px-2.5 py-2 text-left transition cursor-pointer flex flex-col justify-between disabled:opacity-60 disabled:cursor-default"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-extrabold text-slate-800 font-mono tabular-nums">
                                {formatTime12h(time)}
                              </span>
                              <Plus className="w-3 h-3 text-emerald-600 shrink-0" />
                            </div>
                            <span className="text-[10px] font-bold text-emerald-700 mt-1">
                              {language === 'bn' ? 'ফাঁকা · বুক' : 'Free · Book'}
                            </span>
                          </button>
                        );
                      }

                      const isDone = activeApp.status === 'Completed';
                      return (
                        <div
                          key={time}
                          className={`rounded-xl border px-2.5 py-2 flex flex-col justify-between ${
                            isDone
                              ? 'border-slate-200 bg-slate-50'
                              : activeApp.status === 'In Chair'
                              ? 'border-teal-300 bg-teal-50/70'
                              : activeApp.status === 'Checked-In'
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-blue-200 bg-blue-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-extrabold text-slate-900 font-mono tabular-nums">
                              {formatTime12h(time)}
                            </span>
                            {isDone ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Lock className="w-3 h-3 text-blue-600 shrink-0" />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedAppointmentForHub(activeApp)}
                            className="text-[11px] font-bold text-slate-800 hover:text-blue-700 truncate text-left mt-0.5 cursor-pointer"
                            title={activeApp.patientName}
                          >
                            {activeApp.patientName}
                          </button>

                          {activeApp.doctorName && (
                            <span className="text-[9px] text-slate-500 truncate">
                              {activeApp.doctorName}
                              {activeApp.chairName ? ` · ${activeApp.chairName}` : ''}
                            </span>
                          )}

                          {canManage && !isDone ? (
                            <div className="flex items-center justify-between gap-1 mt-1.5 pt-1 border-t border-blue-200/50">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateStatus(
                                    activeApp,
                                    activeApp.status === 'Scheduled'
                                      ? 'Checked-In'
                                      : activeApp.status === 'Checked-In'
                                      ? 'In Chair'
                                      : 'Completed'
                                  )
                                }
                                className="text-[9px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                              >
                                {activeApp.status === 'Scheduled'
                                  ? 'Check-In'
                                  : activeApp.status === 'Checked-In'
                                  ? 'In Chair'
                                  : 'Done'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReleaseSlot(activeApp)}
                                className="text-[9px] font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                              >
                                {language === 'bn' ? 'আসবে না' : 'Absent'}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-700 mt-1">
                              {language === 'bn' ? 'সাক্ষাৎ সম্পন্ন' : 'Completed'}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* VIEW B: DOCTOR-WISE COLUMN VIEW */}
          {calendarView === 'doctorColumns' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {doctorsForColumns.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs text-slate-400">
                  No active doctors registered for this filter. Register doctors inside Doctor Management first.
                </div>
              ) : (
                doctorsForColumns.map((docItem) => {
                  const docApps = boardDayAppointments.filter(
                    (a) => a.doctorId === docItem.id && a.status !== 'Cancelled' && a.status !== 'Waitlist'
                  );
                  const onLeave = doctorLeaves.find(
                    (l) =>
                      l.doctorId === docItem.id &&
                      l.status === 'Approved' &&
                      boardDate >= l.startDate &&
                      boardDate <= l.endDate
                  );
                  return (
                    <div key={docItem.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                        <div>
                          <div className="text-xs font-extrabold text-slate-800">
                            Dr. {docItem.fullName.replace(/^Dr\.\s*/i, '')}
                          </div>
                          <div className="text-[10px] text-slate-500 font-semibold">
                            {docItem.specialization} · ৳{docItem.consultationFee}
                          </div>
                        </div>
                        {canManage && !onLeave && (
                          <button
                            type="button"
                            onClick={() => openNewBookingModal(boardDate, undefined, docItem.id)}
                            className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                          >
                            + Book
                          </button>
                        )}
                      </div>

                      {onLeave && (
                        <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                          On {onLeave.leaveType} ({onLeave.startDate} – {onLeave.endDate})
                        </div>
                      )}

                      {docApps.length === 0 ? (
                        <p className="text-xs text-slate-400 py-4 text-center">No active bookings on {boardDate}.</p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {docApps.map((app) => (
                            <div
                              key={app.id}
                              className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-mono font-bold text-blue-700 text-[11px]">
                                  {formatTime12h(app.time)}
                                  {app.endTime ? ` – ${formatTime12h(app.endTime)}` : ''}
                                </div>
                                <div className="font-bold text-slate-800 truncate">{app.patientName}</div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {app.purpose || 'Checkup'}
                                  {app.chairName ? ` · ${app.chairName}` : ''}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0">
                                {app.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW C: WEEKLY CALENDAR */}
          {calendarView === 'weekly' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
              {weekDays.map((dayStr) => {
                const dayApps = scopedAppointments
                  .filter((a) => a.date === dayStr && a.status !== 'Cancelled' && a.status !== 'Waitlist')
                  .sort((a, b) => a.time.localeCompare(b.time));
                const holiday = clinicHolidays.find((h) => h.date === dayStr);
                return (
                  <div
                    key={dayStr}
                    className={`rounded-2xl border p-3 space-y-2 ${
                      dayStr === boardDate ? 'border-blue-400 bg-blue-50/40' : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setBoardDate(dayStr)}
                      className="w-full text-left flex items-center justify-between text-xs font-extrabold text-slate-800 cursor-pointer"
                    >
                      <span className="font-mono">{dayStr.slice(5)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px]">
                        {dayApps.length}
                      </span>
                    </button>
                    {holiday && (
                      <div className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-1 rounded">
                        Holiday: {holiday.title}
                      </div>
                    )}
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {dayApps.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAppointmentForHub(a)}
                          className="w-full text-left p-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-[10px] cursor-pointer"
                        >
                          <div className="font-mono font-bold text-blue-700">{formatTime12h(a.time)}</div>
                          <div className="font-bold text-slate-800 truncate">{a.patientName}</div>
                          {a.doctorName && <div className="text-slate-500 truncate">{a.doctorName}</div>}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW D: MONTHLY CALENDAR */}
          {calendarView === 'monthly' && (
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {monthGridDays.map((dayStr) => {
                const count = scopedAppointments.filter(
                  (a) => a.date === dayStr && a.status !== 'Cancelled' && a.status !== 'Waitlist'
                ).length;
                const holiday = clinicHolidays.find((h) => h.date === dayStr);
                return (
                  <button
                    key={dayStr}
                    type="button"
                    onClick={() => {
                      setBoardDate(dayStr);
                      setCalendarView('board');
                    }}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      dayStr === boardDate
                        ? 'border-blue-600 bg-blue-50'
                        : holiday
                        ? 'border-rose-200 bg-rose-50/50'
                        : 'border-slate-200 bg-white hover:border-blue-300'
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs font-extrabold text-slate-800 tabular-nums">
                      <span>{dayStr.slice(8)}</span>
                      {count > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px]">
                          {count}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate mt-1">
                      {holiday ? holiday.title : count > 0 ? `${count} booked` : 'Open'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* VIEW E: WAITING LIST QUEUE */}
          {calendarView === 'waitlist' && (
            <div className="space-y-2.5">
              {waitlistApps.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Waiting list is empty. You can place overflow requests on Waitlist inside the New Appointment form.
                </div>
              ) : (
                waitlistApps.map((w) => (
                  <div
                    key={w.id}
                    className="p-3 rounded-2xl border border-amber-200 bg-amber-50/50 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-slate-800">
                        {w.patientName} <span className="text-slate-500 font-mono">({w.patientPhone})</span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Preferred: {w.date} {formatTime12h(w.time)} · {w.doctorName || 'Any Doctor'} · {w.purpose || 'Checkup'}
                      </div>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(w)}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                        >
                          Assign Slot
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReleaseSlot(w)}
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-rose-700 font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Appointments Registry Table */}
      <div className="glass-card p-5 sm:p-6 rounded-3xl border border-white/60 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
          {/* Segmented Status Filter */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white/60 border border-slate-200/70 rounded-xl">
            {(
              [
                { id: 'all', bn: 'সকল', en: 'All' },
                { id: 'today', bn: 'আজকের', en: 'Today' },
                { id: 'Scheduled', bn: 'নির্ধারিত', en: 'Scheduled' },
                { id: 'Checked-In', bn: 'চেক-ইন', en: 'Checked-In' },
                { id: 'In Chair', bn: 'চেয়ারে', en: 'In Chair' },
                { id: 'Completed', bn: 'সম্পন্ন', en: 'Completed' },
                { id: 'Waitlist', bn: 'ওয়েটলিস্ট', en: 'Waitlist' },
                { id: 'Cancelled', bn: 'আসতে পারেনি', en: 'Released' }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {language === 'bn' ? tab.bn : tab.en}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-72">
            <input
              id="app-search-input"
              type="text"
              placeholder={t('search')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
            />
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-slate-50/90 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                <th className="px-4 py-3">{t('patientName')}</th>
                <th className="px-4 py-3">Doctor & Branch / Chair</th>
                <th className="px-4 py-3">
                  {t('date')} & {t('time')}
                </th>
                <th className="px-4 py-3">{t('purpose')}</th>
                <th className="px-4 py-3">
                  {language === 'bn' ? 'ভিজিট ফি' : 'Visit Fee'}
                </th>
                <th className="px-4 py-3">{t('status')}</th>
                {canManage && <th className="px-4 py-3 text-right">{t('actions')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredAppointments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 font-semibold">
                    {t('noData')}
                  </td>
                </tr>
              ) : (
                filteredAppointments.map((app) => {
                  const docFee =
                    doctors.find((d) => d.id === app.doctorId)?.consultationFee ??
                    clinicSettings?.defaultVisitFee ??
                    500;
                  return (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setSelectedAppointmentForHub(app)}
                          className="font-bold text-slate-900 hover:text-blue-600 transition hover:underline text-left cursor-pointer"
                        >
                          {app.patientName}
                        </button>
                        <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 font-medium tabular-nums">
                          <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{app.patientPhone}</span>
                          {app.isEmergency && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-extrabold text-[9px]">
                              EMERGENCY
                            </span>
                          )}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-800">{app.doctorName || 'Clinic General'}</div>
                        <div className="text-[11px] text-slate-500">
                          {app.branchName || 'Main Branch'}
                          {app.roomName ? ` · ${app.roomName}` : ''}
                          {app.chairName ? ` · ${app.chairName}` : ''}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          <span>{app.date}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-bold text-blue-700">
                            {formatTime12h(app.time)}
                          </span>
                        </div>
                        {app.durationMinutes && (
                          <div className="text-[10px] text-slate-400 font-semibold">
                            {app.durationMinutes} min · {app.bookingSource || 'Reception'}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-800">
                          {app.purpose || (language === 'bn' ? 'চেকআপ' : 'Checkup')}
                        </p>
                        {app.overrideReason && (
                          <p className="text-[10px] text-amber-700 font-bold mt-0.5">
                            Override: {app.overrideReason}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {app.visitFeePaid ? (
                          <span className="text-emerald-700 font-bold text-xs tabular-nums">
                            {language === 'bn'
                              ? `পরিশোধিত ৳${app.visitFeeAmount}`
                              : `Paid ৳${app.visitFeeAmount}`}
                          </span>
                        ) : app.status === 'Cancelled' ? (
                          <span className="text-[11px] text-slate-400 font-medium">—</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setFeeError('');
                              setFeeModalApp(app);
                              setFeeAmount(docFee);
                            }}
                            className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/70 px-2.5 py-1 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <span>{language === 'bn' ? 'ফি সংগ্রহ' : 'Collect'}</span>
                            <span className="tabular-nums">৳{docFee}</span>
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap ${
                            app.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : app.status === 'In Chair'
                              ? 'bg-teal-50 text-teal-800'
                              : app.status === 'Checked-In'
                              ? 'bg-amber-50 text-amber-800'
                              : app.status === 'Waitlist'
                              ? 'bg-purple-50 text-purple-800'
                              : app.status === 'Cancelled'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {app.status}
                        </span>
                      </td>

                      {canManage && (
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex justify-end items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedAppointmentForHub(app)}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5 text-teal-600" />
                              <span>{language === 'bn' ? 'ফাইল' : 'File'}</span>
                            </button>

                            {(app.status === 'Scheduled' ||
                              app.status === 'Checked-In' ||
                              app.status === 'In Chair') && (
                              <>
                                {app.status === 'Scheduled' && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStatus(app, 'Checked-In')}
                                    className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    Check-In
                                  </button>
                                )}
                                {app.status === 'Checked-In' && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateStatus(app, 'In Chair')}
                                    className="px-2 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                  >
                                    In Chair
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(app, 'Completed')}
                                  className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Done
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRescheduleModal(app)}
                                  className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  Reschedule
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReleaseSlot(app)}
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                                >
                                  {language === 'bn' ? 'আসবে না' : "Can't Come"}
                                </button>
                              </>
                            )}

                            {app.status === 'Waitlist' && (
                              <button
                                type="button"
                                onClick={() => openRescheduleModal(app)}
                                className="px-2 py-1 bg-blue-600 text-white rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                Assign Slot
                              </button>
                            )}

                            {app.status === 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => handleRestoreAppointment(app)}
                                className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>{language === 'bn' ? 'পুনরায় নিন' : 'Restore'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDeleteTargetApp(app)}
                              className="p-1.5 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Book / Reschedule Multi-Doctor Appointment Modal */}
      {isModalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto font-sans animate-fade-in"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-slate-100 px-5 sm:px-6 py-4 shrink-0 bg-white">
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {rescheduleTargetApp
                      ? `Reschedule: ${rescheduleTargetApp.patientName}`
                      : t('addAppointment')}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {language === 'bn'
                      ? 'ব্রাঞ্চ, ডক্টর, রুম/চেয়ার এবং কনফ্লিক্ট-ফ্রি সময়সূচি নির্বাচন করুন'
                      : 'Select branch, doctor, room/chair & verified conflict-free slots'}
                  </p>
                </div>
                <button
                  id="btn-close-app-modal"
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-50 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleBookAppointment} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
                  {formError && (
                    <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Patient Selector */}
                  <div className="relative">
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                      {t('selectPatient')} *
                    </label>

                    {patientId ? (
                      (() => {
                        const selectedPatient = patients.find((p) => p.id === patientId);
                        return selectedPatient ? (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex justify-between items-center">
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-emerald-950 truncate">
                                {selectedPatient.name}{' '}
                                {selectedPatient.patientCode && (
                                  <span className="font-mono text-[10px] text-emerald-700">
                                    ({selectedPatient.patientCode})
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-emerald-700 font-semibold mt-0.5 tabular-nums">
                                {selectedPatient.phone}
                              </p>
                            </div>
                            {!rescheduleTargetApp && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPatientId('');
                                  setPatientSearchQuery('');
                                }}
                                className="p-1.5 text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100 rounded-lg transition shrink-0 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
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
                          placeholder={
                            language === 'bn'
                              ? 'রোগীর নাম, কোড বা মোবাইল নম্বর লিখুন...'
                              : 'Search patient name, code, or mobile number...'
                          }
                          className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white transition font-semibold"
                        />

                        {showPatientSuggestions && (
                          <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-44 overflow-y-auto divide-y divide-slate-100">
                            {(() => {
                              const q = patientSearchQuery.toLowerCase().trim();
                              const filtered = patients.filter(
                                (p) =>
                                  p.name.toLowerCase().includes(q) ||
                                  p.phone.includes(q) ||
                                  (p.patientCode && p.patientCode.toLowerCase().includes(q))
                              );

                              if (filtered.length === 0) {
                                return (
                                  <div className="p-3 text-xs text-slate-400 font-semibold text-center">
                                    {language === 'bn' ? 'কোনো রোগী পাওয়া যায়নি!' : 'No patient found!'}
                                  </div>
                                );
                              }

                              return filtered.slice(0, 8).map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setPatientId(p.id);
                                    setPatientSearchQuery(p.name);
                                    setShowPatientSuggestions(false);
                                    setFormError('');
                                  }}
                                  className="w-full text-left p-2.5 hover:bg-slate-50 transition flex justify-between items-center gap-2 cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-extrabold text-slate-800 truncate">{p.name}</p>
                                    <p className="text-[11px] text-slate-500 font-semibold mt-0.5 tabular-nums">
                                      {p.phone} {p.patientCode ? `· ${p.patientCode}` : ''}
                                    </p>
                                  </div>
                                  <span className="text-[11px] bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-bold shrink-0">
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

                  {/* Multi-Doctor, Branch, Room, Chair, Duration & Source Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Branch
                      </label>
                      <select
                        value={bookingBranchId}
                        onChange={(e) => {
                          setBookingBranchId(e.target.value);
                          setBookingRoomId('');
                          setBookingChairId('');
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Attending Doctor
                      </label>
                      <select
                        value={bookingDoctorId}
                        onChange={(e) => handleDoctorSelectionChange(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        <option value="">-- Any / Clinic General --</option>
                        {activeDoctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            Dr. {d.fullName.replace(/^Dr\.\s*/i, '')} · {d.specialization} · ৳{d.consultationFee}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Booking Source
                      </label>
                      <select
                        value={bookingSource}
                        onChange={(e) => setBookingSource(e.target.value as AppointmentBookingSource)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        <option value="Reception">Reception</option>
                        <option value="Walk-in">Walk-in</option>
                        <option value="Emergency">Emergency</option>
                        <option value="Doctor Follow-up">Doctor Follow-up</option>
                        <option value="Patient Portal">Patient Portal</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Dental Room
                      </label>
                      <select
                        value={bookingRoomId}
                        onChange={(e) => {
                          setBookingRoomId(e.target.value);
                          setBookingChairId('');
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        <option value="">-- Auto / None --</option>
                        {branchRooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.availabilityStatus})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Dental Chair
                      </label>
                      <select
                        value={bookingChairId}
                        onChange={(e) => setBookingChairId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        <option value="">-- Auto / None --</option>
                        {branchChairs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.availabilityStatus})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Slot Duration
                      </label>
                      <select
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold"
                      >
                        {[15, 20, 30, 45, 60].map((m) => (
                          <option key={m} value={m}>
                            {m} minutes
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Smart Interactive Time Slot Availability Picker */}
                  <AppointmentSlotPicker
                    appointments={appointments}
                    selectedSlots={slots}
                    selectedDoctorId={bookingDoctorId || undefined}
                    onChangeSlots={(nextSlots) => {
                      setSlots(nextSlots);
                      setFormError('');
                    }}
                    language={language}
                    onReleaseSlot={handleReleaseSlot}
                    initialBrowseDate={slots[0]?.date || boardDate}
                  />

                  {/* Live Conflict & Scheduling Validation Banner */}
                  {(liveConflicts.hasConflict || liveConflicts.warnings.length > 0) && (
                    <div
                      className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                        liveConflicts.hasConflict
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="font-extrabold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>
                          {liveConflicts.hasConflict
                            ? 'Scheduling Conflict / Restriction Detected'
                            : 'Schedule Notice'}
                        </span>
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5 text-[11px] font-semibold">
                        {liveConflicts.blockers.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                        {liveConflicts.warnings.map((w, i) => (
                          <li key={`w-${i}`}>{w}</li>
                        ))}
                      </ul>

                      {liveConflicts.hasConflict && (
                        <div className="pt-2 border-t border-rose-200/80 flex flex-col gap-2">
                          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bookAsWaitlist}
                              onChange={(e) => setBookAsWaitlist(e.target.checked)}
                              className="rounded border-rose-300"
                            />
                            <span>Place on Waiting List instead of booking a conflicted slot</span>
                          </label>

                          {canOverride && !bookAsWaitlist && (
                            <div className="space-y-1.5">
                              <label className="inline-flex items-center gap-2 font-bold cursor-pointer text-rose-950">
                                <input
                                  type="checkbox"
                                  checked={overrideConflict}
                                  onChange={(e) => setOverrideConflict(e.target.checked)}
                                  className="rounded border-rose-400"
                                />
                                <span>Authorized Admin Conflict Override (logged to audit trail)</span>
                              </label>
                              {overrideConflict && (
                                <input
                                  type="text"
                                  value={overrideReason}
                                  onChange={(e) => setOverrideReason(e.target.value)}
                                  placeholder="Mandatory conflict override justification..."
                                  className="w-full bg-white border border-rose-300 rounded-xl px-3 py-1.5 text-xs"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!liveConflicts.hasConflict && (
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookAsWaitlist}
                        onChange={(e) => setBookAsWaitlist(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Save as Waiting List request</span>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="app-purpose" className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('purpose')}
                      </label>
                      <input
                        id="app-purpose"
                        type="text"
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        placeholder={
                          language === 'bn'
                            ? 'যেমন: রুট ক্যানেল / চেকআপ'
                            : 'e.g. RCT 2nd Session, Checkup'
                        }
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition font-semibold"
                      />
                    </div>

                    <div>
                      <label htmlFor="app-notes" className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('notes')}
                      </label>
                      <input
                        id="app-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={
                          language === 'bn'
                            ? 'রোগীর কোনো লক্ষণ বা মন্তব্য'
                            : 'Allergy warnings or clinical prep notes'
                        }
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end space-x-3 px-5 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    id="btn-confirm-app"
                    type="submit"
                    disabled={isSubmittingBooking}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer disabled:opacity-60"
                  >
                    {isSubmittingBooking
                      ? t('loading')
                      : bookAsWaitlist
                      ? 'Add to Waitlist'
                      : rescheduleTargetApp
                      ? 'Save Reschedule'
                      : language === 'bn'
                      ? 'অ্যাপয়েন্টমেন্ট নিশ্চিত করুন'
                      : t('save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Clinical Connection Hub Modal */}
      {selectedAppointmentForHub && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in font-sans"
            onClick={() => setSelectedAppointmentForHub(null)}
          >
            <div
              className="bg-slate-50 max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative overflow-hidden text-left my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-white border-b border-slate-200/60 px-5 sm:px-6 py-4 flex justify-between items-center shrink-0">
                <div className="flex items-center space-x-2 text-teal-800">
                  <HeartPulse className="w-5 h-5 text-teal-600" />
                  <h3 className="text-sm sm:text-base font-black tracking-wide">
                    {language === 'bn'
                      ? 'ক্লিনিক্যাল ফাইল ও কানেকশন হাব'
                      : 'Patient Clinical Hub & History'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppointmentForHub(null)}
                  className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
                {(() => {
                  const p = patients.find((pat) => pat.id === selectedAppointmentForHub.patientId);
                  if (!p) {
                    return (
                      <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 p-4 rounded-2xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Patient details not found!</span>
                      </div>
                    );
                  }
                  return (
                    <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/60 shadow-sm">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-base sm:text-lg font-black text-slate-800">{p.name}</h4>
                            {p.patientCode && (
                              <span className="bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg">
                                {p.patientCode}
                              </span>
                            )}
                            {p.bloodGroup && (
                              <span className="bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-lg">
                                {p.bloodGroup}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-500 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                            <span>Age: {p.age}</span>
                            <span>·</span>
                            <span>Gender: {p.gender}</span>
                            <span>·</span>
                            <span className="flex items-center gap-1 text-slate-600 font-bold tabular-nums">
                              <Phone className="w-3.5 h-3.5 text-slate-400" /> {p.phone}
                            </span>
                          </p>
                          {selectedAppointmentForHub.doctorName && (
                            <p className="text-[11px] text-teal-700 font-bold mt-1">
                              Doctor: {selectedAppointmentForHub.doctorName} · {selectedAppointmentForHub.branchName || 'Main Branch'}
                            </p>
                          )}
                        </div>

                        <div className="w-full md:w-auto md:max-w-md">
                          <p className="text-[10px] font-bold text-slate-400 mb-1.5">
                            Medical History & Warnings
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {p.medicalHistory && p.medicalHistory.length > 0 ? (
                              p.medicalHistory.map((hist, i) => (
                                <span
                                  key={i}
                                  className="bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-extrabold px-2.5 py-1 rounded-lg"
                                >
                                  {hist}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-slate-400 font-semibold">
                                No chronic conditions recorded.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="bg-white rounded-2xl p-4 border border-slate-200/60 shadow-sm flex flex-col h-[280px]">
                    <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-2.5 shrink-0">
                      <h5 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-500" />
                        <span>Dental Treatments</span>
                      </h5>
                    </div>
                    <div className="flex-1 overflow-y-auto pr-1 space-y-2">
                      {treatments
                        .filter((tr) => tr.patientId === selectedAppointmentForHub.patientId)
                        .map((tr) => (
                          <div key={tr.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                            <div className="flex justify-between font-bold text-slate-800">
                              <span>{tr.treatmentName}</span>
                              <span>{tr.status}</span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {tr.date} · Bill ৳{tr.cost} · Paid ৳{tr.paidAmount}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-4 border border-slate-200/60 shadow-sm flex flex-col h-[280px]">
                    <div className="flex justify-between items-center pb-2.5 border-b border-slate-100 mb-2.5 shrink-0">
                      <h5 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-blue-500" />
                        <span>Rx Prescriptions</span>
                      </h5>
                    </div>
                    <div className="flex-1 overflow-y-auto pr-1 space-y-2">
                      {prescriptions
                        .filter((p) => p.patientId === selectedAppointmentForHub.patientId)
                        .map((rx) => (
                          <div key={rx.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                            <div className="flex justify-between text-[10px] font-bold text-blue-700">
                              <span>{rx.date}</span>
                              <span>{rx.doctorName}</span>
                            </div>
                            <div className="text-[11px] font-bold text-slate-800 mt-0.5">
                              {rx.diagnosis || 'Checkup'}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {rx.medicines.map((m) => `${m.name} (${m.dosage})`).join(', ')}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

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
                  <span>Go to Patient File</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (setSelectedPatientId && setActiveTab) {
                        setSelectedPatientId(selectedAppointmentForHub.patientId);
                        setActiveTab('prescriptions');
                        setSelectedAppointmentForHub(null);
                      }
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Write Rx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (setSelectedPatientId && setActiveTab) {
                        setSelectedPatientId(selectedAppointmentForHub.patientId);
                        setActiveTab('treatmentLogs');
                        setSelectedAppointmentForHub(null);
                      }
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Clinical Log</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAppointmentForHub(null)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Visit Fee Collection Quick Modal */}
      {feeModalApp && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans"
            onClick={() => setFeeModalApp(null)}
          >
            <div
              className="bg-white max-w-md w-full max-h-[90vh] flex flex-col p-6 shadow-2xl border border-slate-100 rounded-3xl animate-scale-up relative my-auto overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3 mb-4 shrink-0">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <CircleDollarSign className="w-5 h-5 text-amber-600" />
                  <span>
                    {language === 'bn'
                      ? 'পরামর্শ / ডেইলী ভিজিট ফি সংগ্রহ'
                      : 'Collect Consultation Fee'}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setFeeModalApp(null)}
                  className="text-slate-400 hover:text-slate-600 outline-none p-1.5 hover:bg-slate-50 rounded-lg transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {feeError && (
                <div className="mb-3 bg-rose-50 border border-rose-200 p-2.5 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{feeError}</span>
                </div>
              )}

              <form onSubmit={handleSaveVisitFee} className="space-y-4">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">Patient</p>
                  <p className="text-sm font-black text-slate-800 mt-0.5">{feeModalApp.patientName}</p>
                  {feeModalApp.doctorName && (
                    <p className="text-[11px] font-bold text-blue-700 mt-0.5">{feeModalApp.doctorName}</p>
                  )}

                  <div className="grid grid-cols-2 gap-3 mt-2.5 pt-2.5 border-t border-slate-200/50 tabular-nums">
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500">Date</p>
                      <p className="text-xs font-bold text-slate-700 mt-0.5">{feeModalApp.date}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-500">Time</p>
                      <p className="text-xs font-bold text-slate-700 mt-0.5">
                        {formatTime12h(feeModalApp.time)}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">
                    Collected Fee Amount (৳)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 font-bold text-slate-400 text-sm">৳</span>
                    <input
                      type="number"
                      required
                      min="0"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(Number(e.target.value))}
                      className="w-full border border-slate-205 rounded-xl pl-8 pr-4 py-2.5 text-xs font-bold focus:ring-2 focus:ring-amber-500 outline-none transition bg-white text-slate-800 tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[0, 300, 500, 800, 1000, 1500].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFeeAmount(val)}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer tabular-nums ${
                        feeAmount === val
                          ? 'bg-amber-50 border-amber-400 text-amber-950 font-extrabold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                      }`}
                    >
                      ৳{val} {val === 0 ? '(Free)' : ''}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end space-x-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setFeeModalApp(null)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-650 font-bold text-xs px-4 py-2.5 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition shadow-xs cursor-pointer"
                  >
                    Confirm & Collect
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Delete Appointment Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetApp)}
        title={language === 'bn' ? 'অ্যাপয়েন্টমেন্ট মুছে ফেলুন' : 'Delete Appointment'}
        message={
          deleteTargetApp
            ? language === 'bn'
              ? `আপনি কি নিশ্চিত যে "${deleteTargetApp.patientName}" (${deleteTargetApp.date} · ${formatTime12h(deleteTargetApp.time)}) এর অ্যাপয়েন্টমেন্ট ডিলিট করতে চান?`
              : `Are you sure you want to delete the appointment for "${deleteTargetApp.patientName}" (${deleteTargetApp.date} · ${formatTime12h(deleteTargetApp.time)})?`
            : ''
        }
        confirmLabel={
          isDeletingApp ? t('loading') : language === 'bn' ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete'
        }
        cancelLabel={t('cancel')}
        isProcessing={isDeletingApp}
        onConfirm={handleConfirmDeleteAppointment}
        onCancel={() => setDeleteTargetApp(null)}
      />
    </div>
  );
};
