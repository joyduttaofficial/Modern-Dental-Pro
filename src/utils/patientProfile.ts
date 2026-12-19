import type {
  Appointment,
  ClinicalTreatmentLog,
  DoctorProfile,
  Patient,
  Prescription,
  Treatment,
} from '../types';

const BENGALI_DIGIT_MAP: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

/**
 * Normalizes a phone number so different formatting styles
 * (e.g., "+880 1712-345678", "8801712345678", "01712345678", "০১৭১২৩৪৫৬৭৮")
 * map to the same canonical identifier.
 */
export function normalizePhoneNumber(raw?: string): string {
  if (!raw) return '';
  const ascii = String(raw).replace(/[০-৯]/g, (ch) => BENGALI_DIGIT_MAP[ch] ?? ch);
  let digits = ascii.replace(/\D/g, '');
  if (!digits) return '';

  // Handle Bangladesh country code variations (+880 / 880 / 00880)
  if (digits.startsWith('00880') && digits.length >= 14) {
    digits = '0' + digits.slice(5);
  } else if (digits.startsWith('880') && digits.length >= 13) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('88') && digits.length === 13 && digits[2] === '0') {
    digits = digits.slice(2);
  }

  return digits;
}

export function findPatientByPhone(
  patients: Patient[],
  rawPhone?: string,
  excludePatientId?: string
): Patient | undefined {
  const target = normalizePhoneNumber(rawPhone);
  if (!target) return undefined;

  return patients.find((p) => {
    if (excludePatientId && p.id === excludePatientId) return false;
    const candidate = p.normalizedPhone || normalizePhoneNumber(p.phone);
    return candidate === target;
  });
}

export function doesRecordMatchPatient(
  patient: Patient,
  record: { patientId?: string; patientPhone?: string }
): boolean {
  if (record.patientId && record.patientId === patient.id) return true;
  const pNorm = patient.normalizedPhone || normalizePhoneNumber(patient.phone);
  const rNorm = normalizePhoneNumber(record.patientPhone);
  return Boolean(pNorm && rNorm && pNorm === rNorm);
}

export interface DoctorVisitStat {
  doctorKey: string;
  doctorId?: string;
  doctorName: string;
  visits: number; // Unique dates seen by this doctor
  appointmentsCount: number;
  treatmentsCount: number;
  prescriptionsCount: number;
  lastVisitDate: string;
}

export interface PatientVisitSummary {
  totalUniqueVisits: number;
  totalRecordsCount: number;
  doctors: DoctorVisitStat[];
}

function normalizeDoctorLabel(name?: string): string {
  return (name || '').trim().replace(/^Dr\.\s*/i, '').toLowerCase();
}

export function computeDoctorVisitSummary(
  patient: Patient,
  appointments: Appointment[],
  treatments: Treatment[],
  clinicalLogs: ClinicalTreatmentLog[],
  prescriptions: Prescription[],
  doctors: DoctorProfile[]
): PatientVisitSummary {
  interface Bucket {
    doctorKey: string;
    doctorId?: string;
    doctorName: string;
    dates: Set<string>;
    appointmentsCount: number;
    treatmentsCount: number;
    prescriptionsCount: number;
    lastVisitDate: string;
  }

  const buckets = new Map<string, Bucket>();
  const allDates = new Set<string>();

  const resolveDoctor = (docId?: string, docName?: string) => {
    if (docId) {
      const matched = doctors.find((d) => d.id === docId || d.userId === docId);
      if (matched) {
        return {
          key: `id:${matched.id}`,
          doctorId: matched.id,
          doctorName: matched.fullName,
        };
      }
    }
    const cleanName = (docName || '').trim();
    if (cleanName) {
      const norm = normalizeDoctorLabel(cleanName);
      const matchedByName = doctors.find(
        (d) => normalizeDoctorLabel(d.fullName) === norm
      );
      if (matchedByName) {
        return {
          key: `id:${matchedByName.id}`,
          doctorId: matchedByName.id,
          doctorName: matchedByName.fullName,
        };
      }
      return {
        key: `name:${norm}`,
        doctorId: docId || undefined,
        doctorName: cleanName,
      };
    }
    if (patient.primaryDoctorId || patient.primaryDoctorName) {
      const fallbackDoc = doctors.find((d) => d.id === patient.primaryDoctorId);
      if (fallbackDoc) {
        return {
          key: `id:${fallbackDoc.id}`,
          doctorId: fallbackDoc.id,
          doctorName: fallbackDoc.fullName,
        };
      }
      if (patient.primaryDoctorName) {
        return {
          key: `name:${normalizeDoctorLabel(patient.primaryDoctorName)}`,
          doctorId: patient.primaryDoctorId || undefined,
          doctorName: patient.primaryDoctorName,
        };
      }
    }
    return {
      key: 'name:clinic-doctor',
      doctorId: undefined,
      doctorName: 'Clinic Doctor',
    };
  };

  const recordTouch = (
    docId: string | undefined,
    docName: string | undefined,
    date: string | undefined,
    kind: 'appointment' | 'treatment' | 'prescription' | 'log'
  ) => {
    const resolved = resolveDoctor(docId, docName);
    let bucket = buckets.get(resolved.key);
    if (!bucket) {
      bucket = {
        doctorKey: resolved.key,
        doctorId: resolved.doctorId,
        doctorName: resolved.doctorName,
        dates: new Set<string>(),
        appointmentsCount: 0,
        treatmentsCount: 0,
        prescriptionsCount: 0,
        lastVisitDate: '',
      };
      buckets.set(resolved.key, bucket);
    }
    const cleanDate = (date || '').trim();
    if (cleanDate) {
      bucket.dates.add(cleanDate);
      allDates.add(cleanDate);
      if (!bucket.lastVisitDate || cleanDate > bucket.lastVisitDate) {
        bucket.lastVisitDate = cleanDate;
      }
    }
    if (kind === 'appointment') bucket.appointmentsCount += 1;
    if (kind === 'treatment') bucket.treatmentsCount += 1;
    if (kind === 'prescription') bucket.prescriptionsCount += 1;
  };

  const activeAppointments = appointments.filter((a) => a.status !== 'Cancelled');
  activeAppointments.forEach((a) =>
    recordTouch(a.doctorId, a.doctorName, a.date, 'appointment')
  );
  treatments.forEach((tr) =>
    recordTouch(tr.doctorId, tr.doctorName || tr.performedByName, tr.date, 'treatment')
  );
  clinicalLogs.forEach((log) =>
    recordTouch(log.dentistId, log.dentistName, log.treatmentDate, 'log')
  );
  prescriptions.forEach((rx) =>
    recordTouch(rx.doctorId, rx.doctorName, rx.date, 'prescription')
  );

  const doctorStats: DoctorVisitStat[] = Array.from(buckets.values())
    .map((b) => ({
      doctorKey: b.doctorKey,
      doctorId: b.doctorId,
      doctorName: b.doctorName,
      visits: Math.max(
        b.dates.size,
        b.appointmentsCount,
        b.treatmentsCount > 0 || b.prescriptionsCount > 0 ? 1 : 0
      ),
      appointmentsCount: b.appointmentsCount,
      treatmentsCount: b.treatmentsCount,
      prescriptionsCount: b.prescriptionsCount,
      lastVisitDate: b.lastVisitDate,
    }))
    .sort((a, b) => b.visits - a.visits || b.lastVisitDate.localeCompare(a.lastVisitDate));

  return {
    totalUniqueVisits: allDates.size,
    totalRecordsCount:
      activeAppointments.length +
      treatments.length +
      clinicalLogs.length +
      prescriptions.length,
    doctors: doctorStats,
  };
}

export function getNextFollowUpForPatient(
  appointments: Appointment[],
  prescriptions: Prescription[],
  todayStr: string
): { date: string; time?: string; source: 'appointment' | 'prescription'; doctorName?: string } | null {
  const upcomingApps = appointments
    .filter((a) => a.status !== 'Cancelled' && a.status !== 'Completed' && a.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));

  const upcomingRxs = prescriptions
    .filter((rx) => rx.nextAppointmentDate && rx.nextAppointmentDate >= todayStr)
    .sort((a, b) => (a.nextAppointmentDate || '').localeCompare(b.nextAppointmentDate || ''));

  const firstApp = upcomingApps[0];
  const firstRx = upcomingRxs[0];

  if (firstApp && firstRx) {
    if (firstApp.date <= (firstRx.nextAppointmentDate || '')) {
      return {
        date: firstApp.date,
        time: firstApp.time,
        source: 'appointment',
        doctorName: firstApp.doctorName,
      };
    }
    return {
      date: firstRx.nextAppointmentDate!,
      time: firstRx.nextAppointmentTime,
      source: 'prescription',
      doctorName: firstRx.doctorName,
    };
  }
  if (firstApp) {
    return {
      date: firstApp.date,
      time: firstApp.time,
      source: 'appointment',
      doctorName: firstApp.doctorName,
    };
  }
  if (firstRx) {
    return {
      date: firstRx.nextAppointmentDate!,
      time: firstRx.nextAppointmentTime,
      source: 'prescription',
      doctorName: firstRx.doctorName,
    };
  }
  return null;
}

export interface DuplicatePatientGroup {
  normalizedPhone: string;
  patients: Patient[];
}

export function findDuplicatePatientGroups(patients: Patient[]): DuplicatePatientGroup[] {
  const map = new Map<string, Patient[]>();
  patients.forEach((p) => {
    const norm = p.normalizedPhone || normalizePhoneNumber(p.phone);
    if (!norm) return;
    const list = map.get(norm) || [];
    list.push(p);
    map.set(norm, list);
  });

  const groups: DuplicatePatientGroup[] = [];
  map.forEach((list, normalizedPhone) => {
    if (list.length >= 2) {
      const sorted = [...list].sort((a, b) => (a.registeredAt || '').localeCompare(b.registeredAt || ''));
      groups.push({ normalizedPhone, patients: sorted });
    }
  });

  return groups.sort((a, b) => b.patients.length - a.patients.length);
}

/**
 * Formats a phone number for wa.me links (digits only with country code).
 * Bangladesh local numbers starting with 01... become 8801...
 */
export function toWhatsAppPhone(raw?: string): string {
  const norm = normalizePhoneNumber(raw);
  if (!norm) return '';
  if (norm.startsWith('01') && norm.length === 11) {
    return `88${norm}`;
  }
  if (norm.startsWith('1') && norm.length === 10) {
    return `880${norm}`;
  }
  return norm;
}

export function buildFollowUpReminderMessage(params: {
  patientName: string;
  date: string;
  time?: string;
  doctorName?: string;
  clinicName?: string;
  reason?: string;
  language: 'bn' | 'en';
}): string {
  const clinic = params.clinicName?.trim() || 'Modern Dental Pro';
  const docPart = params.doctorName?.trim() ? ` (${params.doctorName.trim()})` : '';
  const timePart = params.time?.trim() ? ` · ${params.time.trim()}` : '';
  const reasonPart = params.reason?.trim() ? ` - ${params.reason.trim()}` : '';

  if (params.language === 'bn') {
    return `আসসালামু আলাইকুম ${params.patientName}, ${clinic} থেকে ফলো-আপ রিমাইন্ডার। আপনার পরবর্তী অ্যাপয়েন্টমেন্টের তারিখ: ${params.date}${timePart}${docPart}${reasonPart}। সময় পরিবর্তন বা নিশ্চিত করতে অনুগ্রহ করে আমাদের সাথে যোগাযোগ করুন। ধন্যবাদ!`;
  }
  return `Hello ${params.patientName}, this is a follow-up reminder from ${clinic}. Your next appointment is scheduled for ${params.date}${timePart}${docPart}${reasonPart}. Please reply to confirm or reschedule. Thank you!`;
}

export type FollowUpBucket = 'overdue' | 'today' | 'upcoming';

export interface FollowUpQueueItem {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  date: string;
  time?: string;
  doctorName?: string;
  reason?: string;
  source: 'prescription' | 'appointment';
  bucket: FollowUpBucket;
}

function addDaysToLocalDate(dateStr: string, days: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildFollowUpQueue(params: {
  appointments: Appointment[];
  prescriptions: Prescription[];
  patients: Patient[];
  todayStr: string;
  windowDays?: number;
}): FollowUpQueueItem[] {
  const { appointments, prescriptions, patients, todayStr, windowDays = 14 } = params;
  const maxDate = addDaysToLocalDate(todayStr, windowDays);
  const patientById = new Map<string, Patient>();
  patients.forEach((p) => patientById.set(p.id, p));

  const seenKeys = new Set<string>();
  const items: FollowUpQueueItem[] = [];

  const classify = (date: string): FollowUpBucket | null => {
    if (!date) return null;
    if (date < todayStr) return 'overdue';
    if (date === todayStr) return 'today';
    if (date <= maxDate) return 'upcoming';
    return null;
  };

  // 1. Scheduled appointments (upcoming/today/overdue)
  appointments.forEach((app) => {
    if (app.status === 'Cancelled' || app.status === 'Completed') return;
    const bucket = classify(app.date);
    if (!bucket) return;

    const p = patientById.get(app.patientId);
    const phone = app.patientPhone || p?.phone || '';
    const dedupeKey = `${normalizePhoneNumber(phone) || app.patientId}__${app.date}`;
    seenKeys.add(dedupeKey);

    items.push({
      id: `app-${app.id}`,
      patientId: app.patientId,
      patientName: app.patientName,
      patientPhone: phone,
      date: app.date,
      time: app.time,
      doctorName: app.doctorName,
      reason: app.purpose || (app.bookingSource === 'Doctor Follow-up' ? 'Follow-up' : 'Appointment'),
      source: 'appointment',
      bucket,
    });
  });

  // 2. Prescription follow-up dates (even if not auto-booked as appointment)
  prescriptions.forEach((rx) => {
    if (!rx.nextAppointmentDate) return;
    const bucket = classify(rx.nextAppointmentDate);
    if (!bucket) return;

    const p = patientById.get(rx.patientId);
    const phone = rx.patientPhone || p?.phone || '';
    const dedupeKey = `${normalizePhoneNumber(phone) || rx.patientId}__${rx.nextAppointmentDate}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    items.push({
      id: `rx-${rx.id}`,
      patientId: rx.patientId,
      patientName: rx.patientName,
      patientPhone: phone,
      date: rx.nextAppointmentDate,
      time: rx.nextAppointmentTime,
      doctorName: rx.doctorName,
      reason: rx.diagnosis || rx.futurePlan || 'Prescription Follow-up',
      source: 'prescription',
      bucket,
    });
  });

  const bucketRank: Record<FollowUpBucket, number> = {
    today: 0,
    overdue: 1,
    upcoming: 2,
  };

  return items.sort((a, b) => {
    if (bucketRank[a.bucket] !== bucketRank[b.bucket]) {
      return bucketRank[a.bucket] - bucketRank[b.bucket];
    }
    return a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
  });
}
