import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  Transaction as FirestoreTransaction,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  Appointment,
  AttendanceStatus,
  BackupRecord,
  ClinicBranch,
  ClinicEquipment,
  ClinicHoliday,
  ClinicNotification,
  ClinicRoom,
  CompensationModel,
  DentalChair,
  DoctorAttendanceRecord,
  DoctorCommissionLedger,
  DoctorCommissionRule,
  DoctorDaySchedule,
  DoctorLeaveRequest,
  DoctorProfile,
  DoctorReferral,
  EquipmentCondition,
  MaintenanceExpense,
  MaintenanceTicket,
  MaintenanceTicketStatus,
  NotificationCategory,
  NotificationChannel,
  NotificationSettings,
  Patient,
  PatientDoctorAssignment,
  PharmacyItem,
  SystemAuditLog,
  TechnicianProfile,
  TreatmentCollaborator,
  UserPermissions,
  UserProfile,
  UserRole,
  WeekdayKey,
} from '../types';
import { hashPassword } from './authCrypto';
import {
  fromPaisa,
  generateDocCode,
  getEffectivePermissions,
  getTodayLocalDate,
  toPaisa,
} from './clinicalBilling';
import { handleFirestoreError, OperationType } from './firestoreError';
import { normalizePhoneNumber } from './patientProfile';

// =========================================================================
// 1. CONSTANTS, SCHEDULE & CONFLICT CHECKING ENGINE
// =========================================================================

export const DOCTOR_SPECIALIZATIONS = [
  'General Dentist',
  'Orthodontist',
  'Oral & Maxillofacial Surgeon',
  'Endodontist (RCT Specialist)',
  'Periodontist (Gum Specialist)',
  'Prosthodontist (Crown & Bridge)',
  'Pediatric Dentist',
  'Implant Specialist',
  'Cosmetic Dentist',
];

export const WEEKDAY_ORDER: { key: WeekdayKey; short: string; label: string }[] = [
  { key: 'sun', short: 'Sun', label: 'Sunday' },
  { key: 'mon', short: 'Mon', label: 'Monday' },
  { key: 'tue', short: 'Tue', label: 'Tuesday' },
  { key: 'wed', short: 'Wed', label: 'Wednesday' },
  { key: 'thu', short: 'Thu', label: 'Thursday' },
  { key: 'fri', short: 'Fri', label: 'Friday' },
  { key: 'sat', short: 'Sat', label: 'Saturday' },
];

export function createDefaultWeeklySchedule(branchId = 'branch_main'): Record<WeekdayKey, DoctorDaySchedule> {
  return {
    sun: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
    mon: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
    tue: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
    wed: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
    thu: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
    fri: { enabled: false, startTime: '16:00', endTime: '21:00', breakStart: '', breakEnd: '', branchId },
    sat: { enabled: true, startTime: '09:00', endTime: '20:00', breakStart: '13:30', breakEnd: '14:30', branchId },
  };
}

export function timeToMinutes(hhmm?: string): number {
  if (!hhmm || !hhmm.includes(':')) return -1;
  const trimmed = hhmm.trim().toUpperCase();
  const isPM = trimmed.endsWith('PM');
  const isAM = trimmed.endsWith('AM');
  const clean = trimmed.replace(/\s*(AM|PM)$/, '');
  const [hStr, mStr] = clean.split(':');
  let h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  if (isPM && h < 12) h += 12;
  if (isAM && h === 12) h = 0;
  return h * 60 + m;
}

export function addMinutesToTime(hhmm: string, durationMinutes: number): string {
  const start = timeToMinutes(hhmm);
  if (start < 0) return hhmm;
  const total = Math.min(23 * 60 + 59, start + Math.max(5, durationMinutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timesOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  if (startA < 0 || endA <= startA || startB < 0 || endB <= startB) return false;
  return startA < endB && startB < endA;
}

export function getWeekdayKey(dateStr: string): WeekdayKey {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 'sun';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const keys: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return keys[d.getDay()] || 'sun';
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  blockers: string[];
  warnings: string[];
}

export function checkAppointmentConflicts(params: {
  date: string;
  startTime: string;
  durationMinutes: number;
  doctor?: DoctorProfile;
  branchId?: string;
  roomId?: string;
  chairId?: string;
  excludeAppointmentId?: string;
  appointments: Appointment[];
  leaves: DoctorLeaveRequest[];
  holidays: ClinicHoliday[];
  rooms: ClinicRoom[];
  chairs: DentalChair[];
  equipment: ClinicEquipment[];
}): ConflictCheckResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const reqStart = timeToMinutes(params.startTime);
  const reqEnd = reqStart + Math.max(10, params.durationMinutes || 30);

  // 1. Holiday check
  const holiday = params.holidays.find(
    (h) =>
      h.date === params.date &&
      (!h.branchId || h.branchId === 'all' || !params.branchId || h.branchId === params.branchId)
  );
  if (holiday) {
    blockers.push(`Clinic Holiday on ${params.date}: ${holiday.title}`);
  }

  // 2. Doctor status, leave & schedule check
  if (params.doctor) {
    const doc = params.doctor;
    if (doc.accountStatus !== 'Active' || doc.workingStatus === 'Suspended') {
      blockers.push(`Dr. ${doc.fullName} account/working status is ${doc.workingStatus}.`);
    }

    const approvedLeave = params.leaves.find(
      (l) =>
        l.doctorId === doc.id &&
        l.status === 'Approved' &&
        params.date >= l.startDate &&
        params.date <= l.endDate
    );
    if (approvedLeave) {
      blockers.push(
        `Dr. ${doc.fullName} is on approved ${approvedLeave.leaveType} (${approvedLeave.startDate} to ${approvedLeave.endDate}).`
      );
    }

    const wd = getWeekdayKey(params.date);
    const daySched = doc.weeklySchedule?.[wd];
    if (daySched) {
      if (!daySched.enabled) {
        blockers.push(`Dr. ${doc.fullName} is not scheduled to work on ${wd.toUpperCase()}.`);
      } else {
        if (daySched.branchId && params.branchId && daySched.branchId !== params.branchId) {
          warnings.push(`Note: Dr. ${doc.fullName}'s ${wd.toUpperCase()} shift is normally assigned to another branch.`);
        }
        const schedStart = timeToMinutes(daySched.startTime);
        const schedEnd = timeToMinutes(daySched.endTime);
        if (reqStart < schedStart || reqEnd > schedEnd) {
          blockers.push(
            `Outside Dr. ${doc.fullName}'s working hours (${daySched.startTime}–${daySched.endTime}).`
          );
        }
        if (daySched.breakStart && daySched.breakEnd) {
          const bStart = timeToMinutes(daySched.breakStart);
          const bEnd = timeToMinutes(daySched.breakEnd);
          if (timesOverlap(reqStart, reqEnd, bStart, bEnd)) {
            blockers.push(
              `Overlaps Dr. ${doc.fullName}'s break (${daySched.breakStart}–${daySched.breakEnd}).`
            );
          }
        }
      }
    }

    // Cross-branch doctor overlap check across ALL active appointments
    const docClashes = params.appointments.filter((a) => {
      if (a.id === params.excludeAppointmentId) return false;
      if (a.status === 'Cancelled' || a.status === 'Waitlist') return false;
      if (a.date !== params.date) return false;
      if (a.doctorId !== doc.id) return false;
      const aStart = timeToMinutes(a.time);
      const aEnd = a.endTime ? timeToMinutes(a.endTime) : aStart + (a.durationMinutes || 30);
      return timesOverlap(reqStart, reqEnd, aStart, aEnd);
    });

    for (const c of docClashes) {
      blockers.push(
        `Double-booking conflict: Dr. ${doc.fullName} already has "${c.patientName}" (${c.time}${c.endTime ? `–${c.endTime}` : ''}${c.branchName ? ` at ${c.branchName}` : ''}).`
      );
    }
  } else {
    // Legacy chamber-level clash check if no specific doctor is selected
    const legacyClashes = params.appointments.filter((a) => {
      if (a.id === params.excludeAppointmentId) return false;
      if (a.status === 'Cancelled' || a.status === 'Waitlist') return false;
      if (a.date !== params.date || a.doctorId) return false;
      const aStart = timeToMinutes(a.time);
      const aEnd = a.endTime ? timeToMinutes(a.endTime) : aStart + (a.durationMinutes || 30);
      return timesOverlap(reqStart, reqEnd, aStart, aEnd);
    });
    for (const c of legacyClashes) {
      blockers.push(`Slot ${c.time} on ${c.date} is already booked for "${c.patientName}".`);
    }
  }

  // 3. Room maintenance & overlap check
  if (params.roomId) {
    const room = params.rooms.find((r) => r.id === params.roomId);
    if (room && (room.availabilityStatus === 'Under Maintenance' || room.availabilityStatus === 'Reserved')) {
      blockers.push(`Room "${room.name}" is currently ${room.availabilityStatus}.`);
    }
    const roomClashes = params.appointments.filter((a) => {
      if (a.id === params.excludeAppointmentId) return false;
      if (a.status === 'Cancelled' || a.status === 'Waitlist') return false;
      if (a.date !== params.date || a.roomId !== params.roomId) return false;
      const aStart = timeToMinutes(a.time);
      const aEnd = a.endTime ? timeToMinutes(a.endTime) : aStart + (a.durationMinutes || 30);
      return timesOverlap(reqStart, reqEnd, aStart, aEnd);
    });
    for (const c of roomClashes) {
      blockers.push(
        `Room conflict: ${room?.name || params.roomId} is booked for "${c.patientName}" (${c.time}).`
      );
    }
  }

  // 4. Dental Chair maintenance, linked equipment downtime & overlap check
  if (params.chairId) {
    const chair = params.chairs.find((ch) => ch.id === params.chairId);
    if (
      chair &&
      (chair.availabilityStatus === 'Under Maintenance' ||
        chair.maintenanceStatus === 'Under Maintenance' ||
        chair.maintenanceStatus === 'Out of Service')
    ) {
      blockers.push(`Dental Chair "${chair.name}" is unavailable (${chair.maintenanceStatus}).`);
    }

    const downEquip = params.equipment.find(
      (eq) =>
        eq.chairId === params.chairId &&
        eq.blocksBookingWhenDown &&
        (eq.condition === 'Under Maintenance' || eq.condition === 'Out of Service')
    );
    if (downEquip) {
      blockers.push(
        `Equipment downtime: "${downEquip.name}" (${downEquip.assetId}) linked to this chair is ${downEquip.condition}.`
      );
    }

    const chairClashes = params.appointments.filter((a) => {
      if (a.id === params.excludeAppointmentId) return false;
      if (a.status === 'Cancelled' || a.status === 'Waitlist') return false;
      if (a.date !== params.date || a.chairId !== params.chairId) return false;
      const aStart = timeToMinutes(a.time);
      const aEnd = a.endTime ? timeToMinutes(a.endTime) : aStart + (a.durationMinutes || 30);
      return timesOverlap(reqStart, reqEnd, aStart, aEnd);
    });
    for (const c of chairClashes) {
      blockers.push(
        `Chair conflict: ${chair?.name || params.chairId} is occupied by "${c.patientName}" (${c.time}).`
      );
    }
  }

  return {
    hasConflict: blockers.length > 0,
    blockers,
    warnings,
  };
}

// =========================================================================
// 2. INTEGER-PAISA DOCTOR COMMISSION CALCULATOR
// =========================================================================

export interface CommissionBreakdown {
  grossAmount: number;
  ratePercent: number;
  doctorShare: number;
  clinicShare: number;
  appliedRuleId?: string;
}

export function computeDoctorCommissionBreakdown(params: {
  grossAmount: number;
  treatmentCategory?: string;
  rule?: DoctorCommissionRule | null;
}): CommissionBreakdown {
  const grossPaisa = Math.max(0, toPaisa(params.grossAmount));
  if (grossPaisa === 0 || !params.rule) {
    return {
      grossAmount: fromPaisa(grossPaisa),
      ratePercent: 0,
      doctorShare: 0,
      clinicShare: fromPaisa(grossPaisa),
      appliedRuleId: params.rule?.id,
    };
  }

  const r = params.rule;
  let doctorPaisa = 0;
  let effectiveRate = 0;

  if (r.model === 'Fixed Monthly Salary') {
    doctorPaisa = 0;
    effectiveRate = 0;
  } else if (r.model === 'Fixed Amount Per Procedure') {
    const fixedPaisa = toPaisa(r.fixedAmountPerProcedure || 0);
    doctorPaisa = Math.min(grossPaisa, fixedPaisa);
    effectiveRate = grossPaisa > 0 ? Math.round((doctorPaisa / grossPaisa) * 10000) / 100 : 0;
  } else if (r.model === 'Per Consultation Fee') {
    const rate = Math.min(100, Math.max(0, Number(r.consultationFeeSharePercent ?? 100)));
    effectiveRate = rate;
    doctorPaisa = Math.round((grossPaisa * rate) / 100);
  } else {
    // Percentage-Based Commission, Per Treatment Fee, or Custom Agreement
    const overrideRate =
      params.treatmentCategory && r.categoryOverrides && r.categoryOverrides[params.treatmentCategory] !== undefined
        ? Number(r.categoryOverrides[params.treatmentCategory])
        : undefined;
    const rate = Math.min(100, Math.max(0, overrideRate ?? Number(r.treatmentCommissionPercent || 0)));
    effectiveRate = rate;
    doctorPaisa = Math.round((grossPaisa * rate) / 100);
  }

  const clinicPaisa = Math.max(0, grossPaisa - doctorPaisa);
  return {
    grossAmount: fromPaisa(grossPaisa),
    ratePercent: effectiveRate,
    doctorShare: fromPaisa(doctorPaisa),
    clinicShare: fromPaisa(clinicPaisa),
    appliedRuleId: r.id,
  };
}

// =========================================================================
// 3. AUDIT & NOTIFICATION HELPERS
// =========================================================================

function createOpId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function appendSystemAuditInTx(
  tx: FirestoreTransaction,
  params: Omit<SystemAuditLog, 'id' | 'timestamp'>
): string {
  const id = createOpId('sysaud');
  tx.set(doc(db, 'system_audit_logs', id), {
    ...params,
    details: params.details.slice(0, 1950),
    timestamp: new Date().toISOString(),
  });
  return id;
}

export async function logSystemAudit(params: Omit<SystemAuditLog, 'id' | 'timestamp'>): Promise<void> {
  const id = createOpId('sysaud');
  await setDoc(doc(db, 'system_audit_logs', id), {
    ...params,
    details: params.details.slice(0, 1950),
    timestamp: new Date().toISOString(),
  });
}

export async function dispatchClinicNotificationTx(params: {
  category: NotificationCategory;
  title: string;
  message: string;
  severity?: 'info' | 'warning' | 'critical' | 'success';
  targetUserId?: string;
  targetRoles: UserRole[];
  branchId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  channel?: NotificationChannel;
  notificationSettings?: NotificationSettings | null;
}): Promise<ClinicNotification> {
  const id = createOpId('notif');
  const channel: NotificationChannel = params.channel || 'in_app';
  const nowIso = new Date().toISOString();

  let deliveryStatus: ClinicNotification['deliveryStatus'] = 'Delivered (In-App)';
  let deliveryError = '';

  if (channel !== 'in_app') {
    const s = params.notificationSettings;
    const webhookUrl =
      channel === 'email'
        ? s?.emailWebhookUrl
        : channel === 'sms'
        ? s?.smsWebhookUrl
        : s?.whatsappWebhookUrl;
    const enabled =
      channel === 'email' ? s?.enableEmail : channel === 'sms' ? s?.enableSms : s?.enableWhatsApp;

    if (!enabled || !webhookUrl?.trim()) {
      deliveryStatus = 'Gateway Not Configured';
      deliveryError = `External ${channel.toUpperCase()} gateway webhook is not configured in Notification Settings.`;
    } else {
      try {
        const res = await fetch(webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: params.category,
            title: params.title,
            message: params.message,
            channel,
            timestamp: nowIso,
          }),
        });
        if (res.ok) {
          deliveryStatus = 'Sent';
        } else {
          deliveryStatus = 'Failed';
          deliveryError = `Gateway returned HTTP ${res.status}`;
        }
      } catch (e: any) {
        deliveryStatus = 'Failed';
        deliveryError = e?.message || 'Network error reaching gateway';
      }
    }
  }

  const notif: Omit<ClinicNotification, 'id'> = {
    category: params.category,
    title: params.title,
    message: params.message,
    severity: params.severity || 'info',
    targetUserId: params.targetUserId || '',
    targetRoles: params.targetRoles,
    branchId: params.branchId || '',
    relatedEntityType: params.relatedEntityType || '',
    relatedEntityId: params.relatedEntityId || '',
    channel,
    deliveryStatus,
    deliveryError,
    retryCount: 0,
    isReadBy: [],
    createdAt: nowIso,
  };

  await setDoc(doc(db, 'notifications', id), notif);
  return { id, ...notif };
}

export async function retryNotificationTx(
  actor: UserProfile | null,
  notif: ClinicNotification,
  settings: NotificationSettings | null
): Promise<ClinicNotification> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageSystemAdmin && !perms.canManageSettings && !perms.canManageAppointments)) {
    throw new Error('Permission denied to retry notifications.');
  }

  let deliveryStatus: ClinicNotification['deliveryStatus'] = notif.deliveryStatus;
  let deliveryError = '';

  if (notif.channel === 'in_app') {
    deliveryStatus = 'Delivered (In-App)';
  } else {
    const webhookUrl =
      notif.channel === 'email'
        ? settings?.emailWebhookUrl
        : notif.channel === 'sms'
        ? settings?.smsWebhookUrl
        : settings?.whatsappWebhookUrl;
    if (!webhookUrl?.trim()) {
      deliveryStatus = 'Gateway Not Configured';
      deliveryError = `Configure ${notif.channel.toUpperCase()} gateway webhook URL before retrying.`;
    } else {
      try {
        const res = await fetch(webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: notif.category,
            title: notif.title,
            message: notif.message,
            channel: notif.channel,
            retry: (notif.retryCount || 0) + 1,
          }),
        });
        if (res.ok) {
          deliveryStatus = 'Sent';
        } else {
          deliveryStatus = 'Failed';
          deliveryError = `HTTP ${res.status}`;
        }
      } catch (e: any) {
        deliveryStatus = 'Failed';
        deliveryError = e?.message || 'Network failure';
      }
    }
  }

  const nextRetry = (notif.retryCount || 0) + 1;
  await setDoc(
    doc(db, 'notifications', notif.id),
    {
      deliveryStatus,
      deliveryError,
      retryCount: nextRetry,
    },
    { merge: true }
  );

  return { ...notif, deliveryStatus, deliveryError, retryCount: nextRetry };
}

export async function deleteNotificationTx(
  actor: UserProfile | null,
  notificationId: string
): Promise<void> {
  if (!actor || actor.role !== 'admin') {
    throw new Error('Permission denied: Only Super Admin can delete notifications.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const notifRef = doc(db, 'notifications', notificationId);
      const snap = await tx.get(notifRef);
      if (!snap.exists()) {
        throw new Error('Notification not found.');
      }
      const existing = snap.data() as ClinicNotification;
      tx.delete(notifRef);

      appendSystemAuditInTx(tx, {
        category: 'SYSTEM',
        action: 'NOTIFICATION_DELETED',
        entityType: 'notifications',
        entityId: notificationId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        branchId: existing.branchId,
        details: `Super Admin deleted notification "${existing.title}" (${notificationId})`,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

export async function deleteNotificationsBatchTx(
  actor: UserProfile | null,
  notificationIds: string[]
): Promise<number> {
  if (!actor || actor.role !== 'admin') {
    throw new Error('Permission denied: Only Super Admin can delete notifications.');
  }

  const uniqueIds = Array.from(new Set(notificationIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  try {
    const chunkSize = 400;
    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const chunk = uniqueIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, 'notifications', id));
      });
      await batch.commit();
    }

    const auditId = generateDocCode('AUD');
    await setDoc(doc(db, 'system_audit_logs', auditId), {
      category: 'SYSTEM',
      action: 'NOTIFICATION_BULK_DELETED',
      entityType: 'notifications',
      entityId: uniqueIds[0],
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `Super Admin cleared ${uniqueIds.length} notification(s) from Notifications & Reminder Center`,
      timestamp: new Date().toISOString(),
    });

    return uniqueIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'notifications');
  }
}

// =========================================================================
// 4. BRANCHES & MULTI-DOCTOR REGISTRATION / MANAGEMENT
// =========================================================================

export async function saveBranchTx(
  actor: UserProfile | null,
  input: Omit<ClinicBranch, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageBranches && !perms.canManageSystemAdmin && actor.role !== 'admin')) {
    throw new Error('Permission denied: Only Super Admin or authorized branch admins can manage branches.');
  }
  const nowIso = new Date().toISOString();
  const id = input.id || createOpId('branch');
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'branches', id);
    const snap = await tx.get(ref);
    const existing = snap.exists() ? (snap.data() as ClinicBranch) : null;
    tx.set(ref, {
      branchCode: input.branchCode.trim() || generateDocCode('BR'),
      name: input.name.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || '',
      managerId: input.managerId || '',
      managerName: input.managerName || '',
      isMain: Boolean(input.isMain),
      isActive: input.isActive !== false,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    appendSystemAuditInTx(tx, {
      category: 'SYSTEM',
      action: existing ? 'BRANCH_UPDATED' : 'BRANCH_CREATED',
      entityType: 'branches',
      entityId: id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      branchId: id,
      details: `${existing ? 'Updated' : 'Created'} branch "${input.name}" (${input.branchCode})`,
    });
  });
  return id;
}

export async function registerDoctorAccountTx(
  actor: UserProfile | null,
  input: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    gender: 'Male' | 'Female' | 'Other';
    dateOfBirth?: string;
    photoUrl?: string;
    qualifications: string;
    specialization: string;
    specializations?: string[];
    experienceYears: number;
    registrationNumber: string;
    verificationStatus: 'Pending' | 'Verified' | 'Expired';
    address?: string;
    consultationFee: number;
    joiningDate: string;
    primaryBranchId: string;
    assignedBranchIds: string[];
    assignedRoomIds: string[];
    assignedChairIds: string[];
    workingStatus: DoctorProfile['workingStatus'];
    accountStatus: 'Active' | 'Inactive';
    defaultSlotDurationMinutes?: number;
    weeklySchedule: Record<WeekdayKey, DoctorDaySchedule>;
    treatmentPermissions: string[];
    signatureStamp?: string;
    mustChangePassword?: boolean;
    customPermissions?: Partial<UserPermissions>;
  }
): Promise<{ doctorId: string; userId: string; doctorCode: string }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageDoctors && !perms.canManageStaff && actor.role !== 'admin')) {
    throw new Error('Permission denied: Only Super Admin or Clinic Admin can register doctors.');
  }

  const cleanEmail = input.email.toLowerCase().trim();
  if (!cleanEmail) throw new Error('Doctor email is required for individual login credentials.');
  if (!input.password || input.password.length < 6) {
    throw new Error('Doctor login password must be at least 6 characters.');
  }

  const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
  if (!existingSnap.empty) {
    throw new Error('A user account with this email already exists. Never share one login across accounts.');
  }

  const nowIso = new Date().toISOString();
  const userId = createOpId('docu');
  const doctorId = createOpId('doc');
  const doctorCode = generateDocCode('DOC');
  const passwordHash = await hashPassword(input.password);

  const defaultDocPermissions: UserPermissions = {
    canManagePatients: true,
    canManageAppointments: true,
    canManageTreatments: true,
    canManagePrescriptions: true,
    canManageStaff: false,
    canManageTransactions: false,
    canManageSettings: false,
    canViewClinicalLogs: true,
    canRecordPayments: false,
    canVerifyPayments: false,
    canApproveDiscountsWaivers: false,
    canManageRefunds: false,
    canViewFinancialReports: false,
    canViewAuditLogs: false,
    canManageDoctors: false,
    canManageDoctorSchedules: false,
    canManageCommissions: false,
    canManageRoomsChairs: false,
    canManageEquipmentMaintenance: false,
    canManagePharmacy: false,
    canManageBranches: false,
    canOverrideScheduling: false,
    canManageSystemAdmin: false,
    canViewConfidentialClinicalNotes: true,
    ...(input.customPermissions || {}),
  };

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'users', userId), {
        uid: userId,
        name: input.fullName.trim(),
        email: cleanEmail,
        passwordHash,
        role: 'doctor' as UserRole,
        designation: input.specialization,
        branchId: input.primaryBranchId || 'branch_main',
        allowedBranchIds: input.assignedBranchIds.length > 0 ? input.assignedBranchIds : [input.primaryBranchId || 'branch_main'],
        linkedDoctorId: doctorId,
        isActive: input.accountStatus === 'Active',
        mustChangePassword: input.mustChangePassword !== false,
        createdBy: actor.name,
        permissions: defaultDocPermissions,
        createdAt: nowIso,
      });

      const docProfile: Omit<DoctorProfile, 'id'> = {
        doctorCode,
        userId,
        fullName: input.fullName.trim(),
        photoUrl: input.photoUrl || '',
        gender: input.gender,
        dateOfBirth: input.dateOfBirth || '',
        phone: input.phone.trim(),
        email: cleanEmail,
        qualifications: input.qualifications.trim(),
        specialization: input.specialization.trim(),
        specializations: input.specializations && input.specializations.length > 0 ? input.specializations : [input.specialization],
        experienceYears: Number(input.experienceYears || 0),
        registrationNumber: input.registrationNumber.trim(),
        verificationStatus: input.verificationStatus,
        address: input.address?.trim() || '',
        consultationFee: Math.max(0, Number(input.consultationFee || 0)),
        joiningDate: input.joiningDate || getTodayLocalDate(),
        primaryBranchId: input.primaryBranchId || 'branch_main',
        assignedBranchIds: input.assignedBranchIds.length > 0 ? input.assignedBranchIds : [input.primaryBranchId || 'branch_main'],
        assignedRoomIds: input.assignedRoomIds || [],
        assignedChairIds: input.assignedChairIds || [],
        workingStatus: input.workingStatus,
        accountStatus: input.accountStatus,
        defaultSlotDurationMinutes: input.defaultSlotDurationMinutes || 30,
        weeklySchedule: input.weeklySchedule,
        treatmentPermissions: input.treatmentPermissions,
        signatureStamp: input.signatureStamp?.trim() || input.fullName.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(doc(db, 'doctors', doctorId), docProfile);

      appendSystemAuditInTx(tx, {
        category: 'DOCTOR',
        action: 'DOCTOR_REGISTERED',
        entityType: 'doctors',
        entityId: doctorId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        branchId: input.primaryBranchId,
        details: `Registered Dr. ${input.fullName} (${doctorCode}, ${input.specialization}) with dedicated user ${userId}`,
      });
    });

    await dispatchClinicNotificationTx({
      category: 'NEW_DOCTOR',
      title: `New Doctor Onboarded: Dr. ${input.fullName}`,
      message: `${doctorCode} (${input.specialization}) joined with individual account ${cleanEmail}.`,
      severity: 'info',
      targetRoles: ['admin', 'clinic_admin', 'receptionist', 'doctor'],
      targetUserId: userId,
      branchId: input.primaryBranchId,
      relatedEntityType: 'doctors',
      relatedEntityId: doctorId,
    });

    return { doctorId, userId, doctorCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'doctors');
  }
}

export async function updateDoctorProfileTx(
  actor: UserProfile | null,
  doctorId: string,
  updates: Partial<DoctorProfile>
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  const isClinicMgr = Boolean(
    actor && (perms.canManageDoctors || perms.canManageSettings || actor.role === 'admin' || actor.role === 'clinic_admin')
  );
  if (!actor || (!isClinicMgr && actor.role !== 'doctor' && actor.linkedDoctorId !== doctorId)) {
    throw new Error('Permission denied to update doctor profile.');
  }

  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    const docRef = doc(db, 'doctors', doctorId);
    const snap = await tx.get(docRef);
    if (!snap.exists()) throw new Error('Doctor record not found.');
    const existing = snap.data() as DoctorProfile;

    if (!isClinicMgr && actor.linkedDoctorId !== doctorId && existing.userId !== actor.uid) {
      throw new Error('Permission denied: you can only update your own doctor profile.');
    }

    const cleanUpdates: Record<string, any> = {
      ...updates,
      updatedAt: nowIso,
    };
    delete cleanUpdates.id;

    tx.update(docRef, cleanUpdates);

    if (existing.userId) {
      const userUpdates: Record<string, any> = {};
      if (updates.fullName && updates.fullName !== existing.fullName) userUpdates.name = updates.fullName;
      if (updates.specialization && updates.specialization !== existing.specialization) userUpdates.designation = updates.specialization;
      if (updates.primaryBranchId && updates.primaryBranchId !== existing.primaryBranchId) userUpdates.branchId = updates.primaryBranchId;
      if (updates.assignedBranchIds) userUpdates.allowedBranchIds = updates.assignedBranchIds;
      if (updates.accountStatus) userUpdates.isActive = updates.accountStatus === 'Active';
      if (Object.keys(userUpdates).length > 0) {
        tx.update(doc(db, 'users', existing.userId), userUpdates);
      }
    }

    appendSystemAuditInTx(tx, {
      category: 'DOCTOR',
      action: 'DOCTOR_UPDATED',
      entityType: 'doctors',
      entityId: doctorId,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      branchId: existing.primaryBranchId,
      details: `Updated profile/schedule for Dr. ${updates.fullName || existing.fullName} (${existing.doctorCode})`,
    });
  });

  if (updates.weeklySchedule) {
    await dispatchClinicNotificationTx({
      category: 'DOCTOR_SCHEDULE_CHANGED',
      title: `Schedule Updated: ${updates.fullName || 'Doctor'}`,
      message: 'Weekly working hours or branch shifts have been updated.',
      severity: 'info',
      targetRoles: ['admin', 'clinic_admin', 'receptionist', 'doctor'],
      relatedEntityType: 'doctors',
      relatedEntityId: doctorId,
    });
  }
}

export async function deleteDoctorProfileTx(
  actor: UserProfile | null,
  doctorId: string
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  const canDelete = Boolean(
    actor && (perms.canManageDoctors || actor.role === 'admin' || actor.role === 'clinic_admin')
  );
  if (!canDelete || !actor) {
    throw new Error('Permission denied to delete doctor profile.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const docRef = doc(db, 'doctors', doctorId);
      const snap = await tx.get(docRef);
      if (!snap.exists()) {
        throw new Error('Doctor record not found.');
      }
      const existing = snap.data() as DoctorProfile;

      if (actor.linkedDoctorId === doctorId || (existing.userId && existing.userId === actor.uid)) {
        throw new Error('You cannot delete your own currently signed-in doctor account.');
      }

      if (existing.userId) {
        const userRef = doc(db, 'users', existing.userId);
        const userSnap = await tx.get(userRef);
        if (userSnap.exists()) {
          tx.delete(userRef);
        }
      }

      tx.delete(docRef);

      appendSystemAuditInTx(tx, {
        category: 'DOCTOR',
        action: 'DOCTOR_DELETED',
        entityType: 'doctors',
        entityId: doctorId,
        actorId: actor.uid,
        actorName: actor.name,
        actorRole: actor.role,
        branchId: existing.primaryBranchId,
        details: `Deleted Dr. ${existing.fullName} (${existing.doctorCode}) and associated login account`,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `doctors/${doctorId}`);
  }
}

// =========================================================================
// 5. ATTENDANCE, LEAVE & HOLIDAYS (Preserves Appointments on Leave!)
// =========================================================================

export async function recordDoctorAttendanceTx(
  actor: UserProfile | null,
  params: {
    doctor: DoctorProfile;
    branchId: string;
    mode: 'check_in' | 'check_out' | 'manual_status';
    manualStatus?: AttendanceStatus;
    notes?: string;
  }
): Promise<void> {
  if (!actor) throw new Error('Must be signed in.');
  const todayStr = getTodayLocalDate();
  const docId = `att_${params.doctor.id}_${todayStr}`;
  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const nowIso = now.toISOString();

  const wd = getWeekdayKey(todayStr);
  const schedStart = params.doctor.weeklySchedule?.[wd]?.startTime || '09:00';
  const schedMins = timeToMinutes(schedStart);
  const nowMins = timeToMinutes(nowHHMM);
  const lateMinutes = schedMins >= 0 && nowMins > schedMins + 15 ? nowMins - schedMins : 0;

  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'doctor_attendance', docId);
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      const status: AttendanceStatus =
        params.mode === 'manual_status' && params.manualStatus
          ? params.manualStatus
          : lateMinutes > 0
          ? 'Late'
          : 'Present';
      const rec: Omit<DoctorAttendanceRecord, 'id'> = {
        doctorId: params.doctor.id,
        doctorName: params.doctor.fullName,
        branchId: params.branchId || params.doctor.primaryBranchId || 'branch_main',
        date: todayStr,
        scheduledStart: schedStart,
        checkInTime: params.mode === 'check_in' ? nowHHMM : '',
        checkOutTime: '',
        status,
        lateMinutes,
        notes: params.notes || '',
        recordedById: actor.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(ref, rec);
    } else {
      const existing = snap.data() as DoctorAttendanceRecord;
      const next: Partial<DoctorAttendanceRecord> = {
        updatedAt: nowIso,
        notes: params.notes ?? existing.notes ?? '',
      };
      if (params.mode === 'check_in') {
        next.checkInTime = existing.checkInTime || nowHHMM;
        next.status = lateMinutes > 0 ? 'Late' : 'Present';
        next.lateMinutes = lateMinutes;
      } else if (params.mode === 'check_out') {
        next.checkOutTime = nowHHMM;
      } else if (params.mode === 'manual_status' && params.manualStatus) {
        next.status = params.manualStatus;
      }
      tx.update(ref, next);
    }
  });
}

export async function submitDoctorLeaveTx(
  actor: UserProfile | null,
  input: {
    doctorId: string;
    doctorName: string;
    branchId?: string;
    leaveType: DoctorLeaveRequest['leaveType'];
    startDate: string;
    endDate: string;
    reason: string;
  },
  allAppointments: Appointment[]
): Promise<string> {
  if (!actor) throw new Error('Authentication required.');
  const leaveId = createOpId('leave');
  const nowIso = new Date().toISOString();

  const affected = allAppointments
    .filter(
      (a) =>
        a.doctorId === input.doctorId &&
        a.status !== 'Cancelled' &&
        a.status !== 'Completed' &&
        a.date >= input.startDate &&
        a.date <= input.endDate
    )
    .map((a) => a.id);

  await runTransaction(db, async (tx) => {
    tx.set(doc(db, 'doctor_leave', leaveId), {
      doctorId: input.doctorId,
      doctorName: input.doctorName,
      branchId: input.branchId || '',
      leaveType: input.leaveType,
      startDate: input.startDate,
      endDate: input.endDate,
      reason: input.reason.trim(),
      status: 'Pending',
      affectedAppointmentIds: affected,
      createdAt: nowIso,
    });
    appendSystemAuditInTx(tx, {
      category: 'DOCTOR',
      action: 'LEAVE_SUBMITTED',
      entityType: 'doctor_leave',
      entityId: leaveId,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `${input.doctorName} requested ${input.leaveType} (${input.startDate} to ${input.endDate}); ${affected.length} existing appointment(s) in range.`,
    });
  });

  return leaveId;
}

export async function reviewDoctorLeaveTx(
  actor: UserProfile | null,
  leave: DoctorLeaveRequest,
  decision: 'Approved' | 'Rejected',
  reviewNotes: string,
  allAppointments: Appointment[]
): Promise<{ affectedAppointments: Appointment[] }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageDoctors && !perms.canManageDoctorSchedules && actor.role !== 'admin')) {
    throw new Error('Permission denied: Only Clinic Admin or Super Admin can approve or reject leave.');
  }

  const nowIso = new Date().toISOString();
  // IMPORTANT: Never delete existing appointments; detect & surface them for receptionist rescheduling!
  const affectedAppointments = allAppointments.filter(
    (a) =>
      a.doctorId === leave.doctorId &&
      a.status !== 'Cancelled' &&
      a.status !== 'Completed' &&
      a.date >= leave.startDate &&
      a.date <= leave.endDate
  );

  await runTransaction(db, async (tx) => {
    tx.update(doc(db, 'doctor_leave', leave.id), {
      status: decision,
      affectedAppointmentIds: affectedAppointments.map((a) => a.id),
      reviewedById: actor.uid,
      reviewedByName: actor.name,
      reviewedAt: nowIso,
      reviewNotes: reviewNotes.trim(),
    });

    if (decision === 'Approved') {
      const docRef = doc(db, 'doctors', leave.doctorId);
      const docSnap = await tx.get(docRef);
      const today = getTodayLocalDate();
      if (docSnap.exists() && today >= leave.startDate && today <= leave.endDate) {
        tx.update(docRef, { workingStatus: 'On Leave', updatedAt: nowIso });
      }
    }

    appendSystemAuditInTx(tx, {
      category: 'DOCTOR',
      action: `LEAVE_${decision.toUpperCase()}`,
      entityType: 'doctor_leave',
      entityId: leave.id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `${decision} leave for ${leave.doctorName} (${leave.startDate}–${leave.endDate}). Affected appointments preserved for rescheduling: ${affectedAppointments.length}`,
    });
  });

  if (decision === 'Approved') {
    await dispatchClinicNotificationTx({
      category: 'DOCTOR_LEAVE_APPROVED',
      title: `Leave Approved: ${leave.doctorName} (${affectedAppointments.length} appointment(s) need attention)`,
      message:
        affectedAppointments.length > 0
          ? `${leave.doctorName} is on ${leave.leaveType} (${leave.startDate} to ${leave.endDate}). Please reschedule ${affectedAppointments.length} affected appointment(s).`
          : `${leave.doctorName} is on approved ${leave.leaveType} from ${leave.startDate} to ${leave.endDate}.`,
      severity: affectedAppointments.length > 0 ? 'warning' : 'info',
      targetRoles: ['admin', 'clinic_admin', 'receptionist', 'doctor'],
      branchId: leave.branchId,
      relatedEntityType: 'doctor_leave',
      relatedEntityId: leave.id,
    });
  }

  return { affectedAppointments };
}

export async function addClinicHolidayTx(
  actor: UserProfile | null,
  input: { title: string; date: string; branchId?: string; notes?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageDoctors && !perms.canManageDoctorSchedules && actor.role !== 'admin')) {
    throw new Error('Permission denied to configure clinic holidays.');
  }
  const id = createOpId('hol');
  await setDoc(doc(db, 'clinic_holidays', id), {
    title: input.title.trim(),
    date: input.date,
    branchId: input.branchId || '',
    notes: input.notes?.trim() || '',
    createdBy: actor.uid,
    createdAt: new Date().toISOString(),
  });
  return id;
}

// =========================================================================
// 6. COMPENSATION & COMMISSION MANAGEMENT
// =========================================================================

export async function saveDoctorCommissionRuleTx(
  actor: UserProfile | null,
  input: {
    doctorId: string;
    doctorName: string;
    model: CompensationModel;
    consultationFeeSharePercent: number;
    treatmentCommissionPercent: number;
    fixedMonthlySalary: number;
    fixedAmountPerProcedure: number;
    categoryOverrides?: Record<string, number>;
    eligibleOn: 'verified_collection' | 'invoiced_value';
    effectiveDate: string;
    paymentSchedule: 'Monthly' | 'Bi-Weekly' | 'Weekly';
    notes?: string;
  }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageCommissions && actor.role !== 'admin')) {
    throw new Error('Permission denied: Only Super Admin, Clinic Admin, or authorized Accountant can edit doctor compensation agreements.');
  }

  const ruleId = createOpId('crule');
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    // Keep historical agreements unchanged; deactivate prior rules if new effectiveDate <= today
    tx.set(doc(db, 'doctor_commission_rules', ruleId), {
      doctorId: input.doctorId,
      doctorName: input.doctorName,
      model: input.model,
      consultationFeeSharePercent: Math.min(100, Math.max(0, Number(input.consultationFeeSharePercent || 0))),
      treatmentCommissionPercent: Math.min(100, Math.max(0, Number(input.treatmentCommissionPercent || 0))),
      fixedMonthlySalary: Math.max(0, Number(input.fixedMonthlySalary || 0)),
      fixedAmountPerProcedure: Math.max(0, Number(input.fixedAmountPerProcedure || 0)),
      categoryOverrides: input.categoryOverrides || {},
      eligibleOn: input.eligibleOn,
      effectiveDate: input.effectiveDate || getTodayLocalDate(),
      paymentSchedule: input.paymentSchedule,
      isActive: true,
      notes: input.notes?.trim() || '',
      createdById: actor.uid,
      createdByName: actor.name,
      createdAt: nowIso,
    });

    appendSystemAuditInTx(tx, {
      category: 'COMPENSATION',
      action: 'COMMISSION_RULE_CREATED',
      entityType: 'doctor_commission_rules',
      entityId: ruleId,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `New agreement for ${input.doctorName}: ${input.model}, Commission ${input.treatmentCommissionPercent}%, Consult ${input.consultationFeeSharePercent}%, Salary ৳${input.fixedMonthlySalary}, Effective ${input.effectiveDate}`,
    });
  });

  return ruleId;
}

export async function recordManualCommissionAdjustmentTx(
  actor: UserProfile | null,
  params: {
    doctorId: string;
    doctorName: string;
    amount: number; // positive or negative
    periodMonth: string;
    reason: string;
    branchId?: string;
  }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageCommissions && actor.role !== 'admin')) {
    throw new Error('Permission denied to adjust doctor compensation.');
  }
  if (!params.reason.trim()) throw new Error('Reason is required for manual commission adjustments.');

  const id = createOpId('com');
  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    tx.set(doc(db, 'doctor_commission_ledger', id), {
      ledgerCode: generateDocCode('COM'),
      doctorId: params.doctorId,
      doctorName: params.doctorName,
      entryType: 'manual_adjustment',
      branchId: params.branchId || '',
      grossAmount: Math.abs(params.amount),
      commissionRatePercent: 100,
      doctorShare: params.amount,
      clinicShare: 0,
      status: 'Approved',
      periodMonth: params.periodMonth,
      notes: params.reason.trim(),
      createdById: actor.uid,
      createdByName: actor.name,
      createdAt: nowIso,
    });
    appendSystemAuditInTx(tx, {
      category: 'COMPENSATION',
      action: 'COMMISSION_MANUAL_ADJUSTMENT',
      entityType: 'doctor_commission_ledger',
      entityId: id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `Manual compensation adjustment of ৳${params.amount} for ${params.doctorName} (${params.periodMonth}): ${params.reason}`,
    });
  });
  return id;
}

export async function accrueMonthlySalaryTx(
  actor: UserProfile | null,
  params: { doctor: DoctorProfile; rule: DoctorCommissionRule; periodMonth: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageCommissions && actor.role !== 'admin')) {
    throw new Error('Permission denied to accrue doctor salaries.');
  }
  if ((params.rule.fixedMonthlySalary || 0) <= 0) {
    throw new Error('This doctor agreement has no fixed monthly salary configured.');
  }

  const lockKey = `salary_${params.doctor.id}_${params.periodMonth}`;
  const id = createOpId('com');
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const lockRef = doc(db, 'commission_locks', lockKey);
    const lockSnap = await tx.get(lockRef);
    if (lockSnap.exists()) {
      throw new Error(`Monthly salary for ${params.doctor.fullName} in ${params.periodMonth} has already been accrued.`);
    }
    tx.set(lockRef, { ledgerId: id, createdAt: nowIso });
    tx.set(doc(db, 'doctor_commission_ledger', id), {
      ledgerCode: generateDocCode('SAL'),
      doctorId: params.doctor.id,
      doctorName: params.doctor.fullName,
      ruleId: params.rule.id,
      entryType: 'salary_accrual',
      branchId: params.doctor.primaryBranchId,
      grossAmount: params.rule.fixedMonthlySalary,
      commissionRatePercent: 100,
      doctorShare: params.rule.fixedMonthlySalary,
      clinicShare: 0,
      status: 'Approved',
      periodMonth: params.periodMonth,
      notes: `Fixed monthly salary accrual for ${params.periodMonth}`,
      createdById: actor.uid,
      createdByName: actor.name,
      createdAt: nowIso,
    });
  });
  return id;
}

export async function markCommissionPayoutTx(
  actor: UserProfile | null,
  ledgerIds: string[],
  payoutRef: string
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageCommissions && actor.role !== 'admin')) {
    throw new Error('Permission denied to mark doctor payouts.');
  }
  if (ledgerIds.length === 0) return;
  const today = getTodayLocalDate();
  await runTransaction(db, async (tx) => {
    for (const lid of ledgerIds) {
      tx.update(doc(db, 'doctor_commission_ledger', lid), {
        status: 'Paid',
        payoutDate: today,
        payoutRef: payoutRef.trim() || `PAYOUT-${today}`,
      });
    }
    appendSystemAuditInTx(tx, {
      category: 'COMPENSATION',
      action: 'DOCTOR_PAYOUT_MARKED',
      entityType: 'doctor_commission_ledger',
      entityId: ledgerIds[0],
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      details: `Marked ${ledgerIds.length} doctor earning item(s) as Paid (Ref: ${payoutRef || today})`,
    });
  });
}

// =========================================================================
// 7. SHARED PATIENT CARE TEAM, REFERRALS & COLLABORATORS
// =========================================================================

export async function assignPatientDoctorTx(
  actor: UserProfile | null,
  input: Omit<PatientDoctorAssignment, 'id' | 'assignedById' | 'assignedByName' | 'assignedAt'>
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManagePatients && !perms.canManageDoctors && actor.role !== 'admin')) {
    throw new Error('Permission denied to assign patient care team.');
  }
  const id = createOpId('pda');
  const nowIso = new Date().toISOString();
  await runTransaction(db, async (tx) => {
    tx.set(doc(db, 'patient_doctor_assignments', id), {
      ...input,
      isActive: input.isActive !== false,
      assignedById: actor.uid,
      assignedByName: actor.name,
      assignedAt: nowIso,
    });
    if (input.assignmentRole === 'Primary Doctor') {
      tx.update(doc(db, 'patients', input.patientId), {
        primaryDoctorId: input.doctorId,
        primaryDoctorName: input.doctorName,
      });
    }
  });
  return id;
}

export async function createDoctorReferralTx(
  actor: UserProfile | null,
  input: Omit<DoctorReferral, 'id' | 'referralCode' | 'createdAt'>
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageTreatments && !perms.canManagePatients && actor.role !== 'admin')) {
    throw new Error('Permission denied to create specialist referral.');
  }
  const id = createOpId('refd');
  const referralCode = generateDocCode('REF');
  const nowIso = new Date().toISOString();
  await setDoc(doc(db, 'doctor_referrals', id), {
    ...input,
    referralCode,
    status: input.status || 'Pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await dispatchClinicNotificationTx({
    category: 'TREATMENT_FOLLOWUP',
    title: `Specialist Referral ${referralCode}: ${input.patientName}`,
    message: `Referred by ${input.fromDoctorName} to ${input.toDoctorName} (${input.toSpecialization}): ${input.clinicalReason}`,
    severity: input.priority === 'Emergency' ? 'critical' : 'info',
    targetRoles: ['doctor', 'receptionist', 'clinic_admin'],
    branchId: input.branchId,
    relatedEntityType: 'doctor_referrals',
    relatedEntityId: id,
  });

  return id;
}

export async function updateReferralStatusTx(
  actor: UserProfile | null,
  referralId: string,
  status: DoctorReferral['status'],
  handoverNotes?: string
): Promise<void> {
  if (!actor) throw new Error('Authentication required.');
  await setDoc(
    doc(db, 'doctor_referrals', referralId),
    {
      status,
      ...(handoverNotes !== undefined ? { handoverNotes } : {}),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function addTreatmentCollaboratorTx(
  actor: UserProfile | null,
  input: Omit<TreatmentCollaborator, 'id' | 'createdAt'>
): Promise<string> {
  if (!actor) throw new Error('Authentication required.');
  const id = createOpId('tcol');
  await setDoc(doc(db, 'treatment_collaborators', id), {
    ...input,
    createdAt: new Date().toISOString(),
  });
  return id;
}

// =========================================================================
// 8. ROOMS, DENTAL CHAIRS, EQUIPMENT & MAINTENANCE WORKFLOW
// =========================================================================

export async function saveRoomTx(
  actor: UserProfile | null,
  input: Omit<ClinicRoom, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageRoomsChairs && !perms.canManageEquipmentMaintenance && actor.role !== 'admin')) {
    throw new Error('Permission denied to manage rooms.');
  }
  const id = input.id || createOpId('room');
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'rooms', id),
    {
      assetCode: input.assetCode.trim() || generateDocCode('RM'),
      name: input.name.trim(),
      roomType: input.roomType,
      location: input.location.trim(),
      branchId: input.branchId,
      assignedDoctorIds: input.assignedDoctorIds || [],
      availabilityStatus: input.availabilityStatus,
      maintenanceNotes: input.maintenanceNotes?.trim() || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  return id;
}

export async function saveDentalChairTx(
  actor: UserProfile | null,
  input: Omit<DentalChair, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageRoomsChairs && !perms.canManageEquipmentMaintenance && actor.role !== 'admin')) {
    throw new Error('Permission denied to manage dental chairs.');
  }
  const id = input.id || createOpId('chair');
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'dental_chairs', id),
    {
      assetCode: input.assetCode.trim() || generateDocCode('CHR'),
      name: input.name.trim(),
      roomId: input.roomId,
      roomName: input.roomName,
      branchId: input.branchId,
      assignedDoctorId: input.assignedDoctorId || '',
      assignedDoctorName: input.assignedDoctorName || '',
      availabilityStatus: input.availabilityStatus,
      maintenanceStatus: input.maintenanceStatus,
      equipmentNotes: input.equipmentNotes?.trim() || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  return id;
}

export async function saveEquipmentTx(
  actor: UserProfile | null,
  input: Omit<ClinicEquipment, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageEquipmentMaintenance && actor.role !== 'admin')) {
    throw new Error('Permission denied to manage clinic equipment.');
  }
  const id = input.id || createOpId('eqp');
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'equipment', id),
    {
      assetId: input.assetId.trim() || generateDocCode('EQP'),
      name: input.name.trim(),
      category: input.category,
      brand: input.brand.trim(),
      model: input.model.trim(),
      serialNumber: input.serialNumber.trim(),
      purchaseDate: input.purchaseDate || getTodayLocalDate(),
      purchaseCost: Math.max(0, Number(input.purchaseCost || 0)),
      warrantyExpiryDate: input.warrantyExpiryDate || '',
      supplierName: input.supplierName?.trim() || '',
      supplierPhone: input.supplierPhone?.trim() || '',
      branchId: input.branchId,
      roomId: input.roomId || '',
      roomName: input.roomName || '',
      chairId: input.chairId || '',
      condition: input.condition,
      maintenanceIntervalDays: Math.max(1, Number(input.maintenanceIntervalDays || 90)),
      lastServiceDate: input.lastServiceDate || '',
      nextServiceDate: input.nextServiceDate || '',
      blocksBookingWhenDown: input.blocksBookingWhenDown !== false,
      notes: input.notes?.trim() || '',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  return id;
}

export async function saveTechnicianTx(
  actor: UserProfile | null,
  input: Omit<TechnicianProfile, 'id' | 'createdAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageEquipmentMaintenance && actor.role !== 'admin')) {
    throw new Error('Permission denied to manage technicians.');
  }
  const id = input.id || createOpId('tech');
  await setDoc(
    doc(db, 'technicians', id),
    {
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || '',
      specialty: input.specialty.trim(),
      companyName: input.companyName?.trim() || '',
      userId: input.userId || '',
      isActive: input.isActive !== false,
      createdAt: new Date().toISOString(),
    },
    { merge: true }
  );
  return id;
}

export async function createMaintenanceTicketTx(
  actor: UserProfile | null,
  input: {
    equipment: ClinicEquipment;
    maintenanceType: MaintenanceTicket['maintenanceType'];
    priority: MaintenanceTicket['priority'];
    issueDescription: string;
    assignedTechnicianId?: string;
    assignedTechnicianName?: string;
    scheduledDate?: string;
    takeEquipmentOffline: boolean;
  }
): Promise<string> {
  if (!actor) throw new Error('Authentication required.');
  const id = createOpId('mnt');
  const ticketNumber = generateDocCode('MNT');
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const status: MaintenanceTicketStatus = input.assignedTechnicianId ? 'Assigned' : 'Reported';
    tx.set(doc(db, 'maintenance_tickets', id), {
      ticketNumber,
      equipmentId: input.equipment.id,
      equipmentName: input.equipment.name,
      assetId: input.equipment.assetId,
      branchId: input.equipment.branchId,
      roomId: input.equipment.roomId || '',
      chairId: input.equipment.chairId || '',
      maintenanceType: input.maintenanceType,
      priority: input.priority,
      issueDescription: input.issueDescription.trim(),
      status,
      reportedById: actor.uid,
      reportedByName: actor.name,
      assignedTechnicianId: input.assignedTechnicianId || '',
      assignedTechnicianName: input.assignedTechnicianName || '',
      scheduledDate: input.scheduledDate || getTodayLocalDate(),
      repairCost: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (input.takeEquipmentOffline) {
      tx.update(doc(db, 'equipment', input.equipment.id), {
        condition: 'Under Maintenance' as EquipmentCondition,
        updatedAt: nowIso,
      });
      if (input.equipment.chairId) {
        tx.update(doc(db, 'dental_chairs', input.equipment.chairId), {
          availabilityStatus: 'Under Maintenance',
          maintenanceStatus: 'Under Maintenance',
          updatedAt: nowIso,
        });
      }
    }

    appendSystemAuditInTx(tx, {
      category: 'MAINTENANCE',
      action: 'MAINTENANCE_TICKET_CREATED',
      entityType: 'maintenance_tickets',
      entityId: id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      branchId: input.equipment.branchId,
      details: `Created ticket ${ticketNumber} for ${input.equipment.name} (${input.priority}, Offline=${input.takeEquipmentOffline})`,
    });
  });

  await dispatchClinicNotificationTx({
    category: 'EQUIPMENT_FAILURE',
    title: `Maintenance Ticket ${ticketNumber}: ${input.equipment.name}`,
    message: `${input.issueDescription}${input.takeEquipmentOffline ? ' — Equipment marked Under Maintenance and blocked from booking.' : ''}`,
    severity: input.priority === 'Critical' || input.priority === 'High' ? 'critical' : 'warning',
    targetRoles: ['admin', 'clinic_admin', 'maintenance_manager', 'technician', 'receptionist'],
    branchId: input.equipment.branchId,
    relatedEntityType: 'maintenance_tickets',
    relatedEntityId: id,
  });

  return id;
}

export async function updateMaintenanceTicketTx(
  actor: UserProfile | null,
  ticket: MaintenanceTicket,
  updates: {
    status: MaintenanceTicketStatus;
    assignedTechnicianId?: string;
    assignedTechnicianName?: string;
    workNotes?: string;
    sparePartsUsed?: string;
    repairCost?: number;
    downtimeHours?: number;
    nextServiceDate?: string;
    restoreCondition?: EquipmentCondition;
  }
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageEquipmentMaintenance && actor.role !== 'admin')) {
    throw new Error('Permission denied to update maintenance tickets.');
  }

  const nowIso = new Date().toISOString();
  const todayStr = getTodayLocalDate();
  const cost = Math.max(0, Number(updates.repairCost ?? ticket.repairCost ?? 0));

  await runTransaction(db, async (tx) => {
    const tRef = doc(db, 'maintenance_tickets', ticket.id);
    const nextDoc: Record<string, any> = {
      status: updates.status,
      assignedTechnicianId: updates.assignedTechnicianId ?? ticket.assignedTechnicianId ?? '',
      assignedTechnicianName: updates.assignedTechnicianName ?? ticket.assignedTechnicianName ?? '',
      workNotes: updates.workNotes ?? ticket.workNotes ?? '',
      sparePartsUsed: updates.sparePartsUsed ?? ticket.sparePartsUsed ?? '',
      repairCost: cost,
      downtimeHours: Number(updates.downtimeHours ?? ticket.downtimeHours ?? 0),
      nextServiceDate: updates.nextServiceDate ?? ticket.nextServiceDate ?? '',
      updatedAt: nowIso,
    };

    if (updates.status === 'In Progress' && !ticket.startedAt) {
      nextDoc.startedAt = nowIso;
    }
    if (updates.status === 'Completed') {
      nextDoc.completedAt = nowIso;
      nextDoc.verifiedById = actor.uid;
      nextDoc.verifiedByName = actor.name;

      // Restore equipment & linked chair availability
      tx.update(doc(db, 'equipment', ticket.equipmentId), {
        condition: updates.restoreCondition || 'Good',
        lastServiceDate: todayStr,
        nextServiceDate: updates.nextServiceDate || '',
        updatedAt: nowIso,
      });

      if (ticket.chairId) {
        tx.update(doc(db, 'dental_chairs', ticket.chairId), {
          availabilityStatus: 'Available',
          maintenanceStatus: 'Operational',
          updatedAt: nowIso,
        });
      }

      // Record maintenance expense if cost > 0 and not yet recorded
      if (cost > 0) {
        const expId = createOpId('mexp');
        const expDoc: Omit<MaintenanceExpense, 'id'> = {
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber,
          equipmentId: ticket.equipmentId,
          equipmentName: ticket.equipmentName,
          branchId: ticket.branchId,
          amount: cost,
          description: `${ticket.maintenanceType} repair for ${ticket.equipmentName}`,
          spareParts: updates.sparePartsUsed || ticket.sparePartsUsed || '',
          date: todayStr,
          recordedById: actor.uid,
          recordedByName: actor.name,
          createdAt: nowIso,
        };
        tx.set(doc(db, 'maintenance_expenses', expId), expDoc);

        // Also sync into clinic expenses ledger
        const txId = createOpId('tx');
        tx.set(doc(db, 'transactions', txId), {
          type: 'expense',
          amount: cost,
          category: 'Equipment Maintenance',
          date: todayStr,
          description: `${ticket.ticketNumber}: ${ticket.equipmentName}${updates.sparePartsUsed ? ` (${updates.sparePartsUsed})` : ''}`,
          relatedId: ticket.id,
          branchId: ticket.branchId,
          recordedBy: actor.uid,
          recordedByName: actor.name,
          createdAt: nowIso,
        });
      }
    }

    tx.update(tRef, nextDoc);

    appendSystemAuditInTx(tx, {
      category: 'MAINTENANCE',
      action: `TICKET_${updates.status.toUpperCase().replace(/\s+/g, '_')}`,
      entityType: 'maintenance_tickets',
      entityId: ticket.id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      branchId: ticket.branchId,
      details: `Ticket ${ticket.ticketNumber} moved to ${updates.status}${cost > 0 ? ` (Repair cost ৳${cost})` : ''}`,
    });
  });
}

// =========================================================================
// 9. PHARMACY INVENTORY & DISPENSING
// =========================================================================

export async function savePharmacyItemTx(
  actor: UserProfile | null,
  input: Omit<PharmacyItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManagePharmacy && actor.role !== 'admin')) {
    throw new Error('Permission denied to manage pharmacy inventory.');
  }
  const id = input.id || createOpId('med');
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'pharmacy_inventory', id),
    {
      ...input,
      skuCode: input.skuCode.trim() || generateDocCode('MED'),
      stockQuantity: Math.max(0, Number(input.stockQuantity || 0)),
      reorderLevel: Math.max(0, Number(input.reorderLevel || 5)),
      unitPrice: Math.max(0, Number(input.unitPrice || 0)),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  return id;
}

export async function dispensePharmacyStockTx(
  actor: UserProfile | null,
  item: PharmacyItem,
  quantityDelta: number // negative to dispense, positive to restock
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManagePharmacy && actor.role !== 'admin')) {
    throw new Error('Permission denied to update stock.');
  }
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'pharmacy_inventory', item.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Medicine item not found.');
    const cur = snap.data() as PharmacyItem;
    const nextQty = Number(cur.stockQuantity || 0) + quantityDelta;
    if (nextQty < 0) throw new Error(`Insufficient stock for ${cur.medicineName}.`);
    tx.update(ref, { stockQuantity: nextQty, updatedAt: new Date().toISOString() });
  });
}

// =========================================================================
// 10. NOTIFICATION SETTINGS & CHECKSUMMED BACKUP / RESTORE
// =========================================================================

export async function updateNotificationSettingsTx(
  actor: UserProfile | null,
  updates: Partial<NotificationSettings>
): Promise<void> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageSystemAdmin && !perms.canManageSettings && actor.role !== 'admin')) {
    throw new Error('Permission denied to update notification & backup configuration.');
  }
  await setDoc(
    doc(db, 'notification_settings', 'global'),
    { ...updates, updatedAt: new Date().toISOString() },
    { merge: true }
  );
}

const BACKUP_COLLECTIONS = [
  'users',
  'branches',
  'doctors',
  'doctor_leave',
  'clinic_holidays',
  'doctor_attendance',
  'doctor_commission_rules',
  'doctor_commission_ledger',
  'patients',
  'patient_doctor_assignments',
  'doctor_referrals',
  'appointments',
  'treatments',
  'prescriptions',
  'clinical_treatment_logs',
  'treatment_fees',
  'invoices',
  'invoice_items',
  'payments',
  'payment_verifications',
  'refunds',
  'fee_waivers',
  'fee_adjustments',
  'rooms',
  'dental_chairs',
  'equipment',
  'technicians',
  'maintenance_tickets',
  'maintenance_expenses',
  'pharmacy_inventory',
  'transactions',
  'settings',
  'notification_settings',
];

async function sha256Hex(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function generateClinicBackupSnapshot(
  actor: UserProfile | null,
  backupType: BackupRecord['backupType'] = 'Manual JSON Export'
): Promise<{ record: BackupRecord; jsonString: string }> {
  const perms = getEffectivePermissions(actor);
  if (!actor || (!perms.canManageSystemAdmin && actor.role !== 'admin')) {
    throw new Error('Permission denied: Only Super Admin can export database backups.');
  }

  const collectionsData: Record<string, Record<string, any>[]> = {};
  let totalDocuments = 0;

  for (const colName of BACKUP_COLLECTIONS) {
    const snap = await getDocs(collection(db, colName));
    const docs = snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
    collectionsData[colName] = docs;
    totalDocuments += docs.length;
  }

  const payload = {
    app: 'Modern Dental Pro',
    exportedAt: new Date().toISOString(),
    exportedBy: actor.name,
    collections: collectionsData,
  };
  const bodyStr = JSON.stringify(payload);
  const checksumSha256 = await sha256Hex(bodyStr);
  const fullBundle = JSON.stringify({ checksumSha256, ...payload }, null, 2);
  const sizeBytes = new Blob([fullBundle]).size;

  const backupId = createOpId('bkp');
  const backupCode = generateDocCode('BKP');
  const nowIso = new Date().toISOString();

  const recordData: Omit<BackupRecord, 'id'> = {
    backupCode,
    backupType,
    totalDocuments,
    collectionsIncluded: BACKUP_COLLECTIONS,
    checksumSha256,
    sizeBytes,
    status: 'Verified',
    createdById: actor.uid,
    createdByName: actor.name,
    createdAt: nowIso,
  };

  await setDoc(doc(db, 'backup_records', backupId), recordData);
  await logSystemAudit({
    category: 'BACKUP_RESTORE',
    action: 'BACKUP_CREATED',
    entityType: 'backup_records',
    entityId: backupId,
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    details: `Exported verified backup ${backupCode} (${totalDocuments} docs, SHA-256: ${checksumSha256.slice(0, 12)}...)`,
  });

  return { record: { id: backupId, ...recordData }, jsonString: fullBundle };
}

export async function verifyAndRestoreClinicBackup(
  actor: UserProfile | null,
  rawJson: string,
  dryRunOnly: boolean
): Promise<{ valid: boolean; totalDocs: number; collectionCounts: Record<string, number> }> {
  if (!actor || actor.role !== 'admin') {
    throw new Error('Strict Super Admin restriction: Only the master Super Admin can restore database backups.');
  }

  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || !parsed.collections || !parsed.checksumSha256) {
    throw new Error('Invalid backup file format.');
  }

  const { checksumSha256, ...payloadWithoutSum } = parsed;
  const computedSum = await sha256Hex(JSON.stringify(payloadWithoutSum));
  if (computedSum !== checksumSha256) {
    throw new Error('Backup integrity check failed: SHA-256 checksum mismatch. File may be corrupted or modified.');
  }

  const counts: Record<string, number> = {};
  let totalDocs = 0;
  for (const [col, list] of Object.entries(parsed.collections as Record<string, any[]>)) {
    if (BACKUP_COLLECTIONS.includes(col) && Array.isArray(list)) {
      counts[col] = list.length;
      totalDocs += list.length;
    }
  }

  if (dryRunOnly) {
    return { valid: true, totalDocs, collectionCounts: counts };
  }

  for (const [col, list] of Object.entries(parsed.collections as Record<string, any[]>)) {
    if (!BACKUP_COLLECTIONS.includes(col) || !Array.isArray(list)) continue;
    // Write in chunks of 400 per Firestore batch limit
    for (let i = 0; i < list.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = list.slice(i, i + 400);
      for (const item of chunk) {
        const { _id, ...data } = item;
        if (_id && typeof _id === 'string') {
          batch.set(doc(db, col, _id), data, { merge: true });
        }
      }
      await batch.commit();
    }
  }

  await logSystemAudit({
    category: 'BACKUP_RESTORE',
    action: 'BACKUP_RESTORED',
    entityType: 'backup_records',
    entityId: 'restore',
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    details: `Super Admin restored ${totalDocs} document(s) from verified backup (SHA-256: ${String(checksumSha256).slice(0, 12)}...)`,
  });

  return { valid: true, totalDocs, collectionCounts: counts };
}

const PATIENT_LINKED_COLLECTIONS: {
  name: string;
  updateNameField?: boolean;
  updatePhoneField?: boolean;
}[] = [
  { name: 'appointments', updateNameField: true, updatePhoneField: true },
  { name: 'treatments', updateNameField: true },
  { name: 'prescriptions', updateNameField: true, updatePhoneField: true },
  { name: 'transactions', updateNameField: true },
  { name: 'clinical_treatment_logs', updateNameField: true, updatePhoneField: true },
  { name: 'treatment_log_attachments' },
  { name: 'treatment_fees', updateNameField: true },
  { name: 'invoices', updateNameField: true },
  { name: 'payments', updateNameField: true },
  { name: 'patient_doctor_assignments', updateNameField: true },
  { name: 'doctor_referrals', updateNameField: true },
];

export async function mergeDuplicatePatientsTx(params: {
  actor: UserProfile | null;
  primaryPatient: Patient;
  duplicatePatients: Patient[];
}): Promise<{ mergedCount: number; relinkedDocs: number }> {
  const { actor, primaryPatient, duplicatePatients } = params;
  if (!actor || actor.role !== 'admin') {
    throw new Error('Permission denied: Only Super Admin can merge duplicate patient profiles.');
  }

  const dups = duplicatePatients.filter((p) => p.id && p.id !== primaryPatient.id);
  if (dups.length === 0) {
    return { mergedCount: 0, relinkedDocs: 0 };
  }

  try {
    type PendingOp =
      | { kind: 'update'; col: string; id: string; data: Record<string, any> }
      | { kind: 'delete'; col: string; id: string };
    const ops: PendingOp[] = [];
    let relinkedDocs = 0;

    for (const dup of dups) {
      for (const colCfg of PATIENT_LINKED_COLLECTIONS) {
        const snap = await getDocs(
          query(collection(db, colCfg.name), where('patientId', '==', dup.id))
        );
        snap.docs.forEach((docSnap) => {
          const patch: Record<string, any> = { patientId: primaryPatient.id };
          if (colCfg.updateNameField) patch.patientName = primaryPatient.name;
          if (colCfg.updatePhoneField) patch.patientPhone = primaryPatient.phone;
          ops.push({ kind: 'update', col: colCfg.name, id: docSnap.id, data: patch });
          relinkedDocs += 1;
        });
      }
      ops.push({ kind: 'delete', col: 'patients', id: dup.id });
    }

    // Merge clinical/demographic fields safely onto primary patient
    const mergedHistorySet = new Set<string>(primaryPatient.medicalHistory || []);
    let mergedAddress = primaryPatient.address || '';
    let mergedAllergies = primaryPatient.allergies || '';
    let mergedDentalHistory = primaryPatient.dentalHistory || '';
    let mergedBloodGroup = primaryPatient.bloodGroup || '';

    dups.forEach((d) => {
      (d.medicalHistory || []).forEach((h) => {
        if (h) mergedHistorySet.add(h);
      });
      if (!mergedAddress && d.address) mergedAddress = d.address;
      if (!mergedAllergies && d.allergies) mergedAllergies = d.allergies;
      if (!mergedDentalHistory && d.dentalHistory) mergedDentalHistory = d.dentalHistory;
      if (!mergedBloodGroup && d.bloodGroup) mergedBloodGroup = d.bloodGroup;
    });

    ops.push({
      kind: 'update',
      col: 'patients',
      id: primaryPatient.id,
      data: {
        normalizedPhone: normalizePhoneNumber(primaryPatient.phone),
        medicalHistory: Array.from(mergedHistorySet),
        address: mergedAddress,
        allergies: mergedAllergies,
        dentalHistory: mergedDentalHistory,
        bloodGroup: mergedBloodGroup,
      },
    });

    const chunkSize = 400;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const chunk = ops.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((op) => {
        const ref = doc(db, op.col, op.id);
        if (op.kind === 'update') batch.update(ref, op.data);
        else batch.delete(ref);
      });
      await batch.commit();
    }

    await logSystemAudit({
      category: 'SYSTEM',
      action: 'PATIENTS_MERGED',
      entityType: 'patients',
      entityId: primaryPatient.id,
      actorId: actor.uid,
      actorName: actor.name,
      actorRole: actor.role,
      branchId: primaryPatient.branchId,
      details: `Super Admin merged ${dups.length} duplicate profile(s) [${dups.map((d) => d.id).join(', ')}] into primary "${primaryPatient.name}" (${primaryPatient.id}, phone: ${primaryPatient.phone}) and relinked ${relinkedDocs} record(s).`,
    });

    return { mergedCount: dups.length, relinkedDocs };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `patients/${primaryPatient.id}`);
    throw err;
  }
}
