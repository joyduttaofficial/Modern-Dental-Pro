import { ClinicSettings, DoctorProfile, Prescription, UserProfile } from '../types';

export type PrescriptionHeaderStyle = 'classic' | 'modern' | 'centered';

export interface PrescriptionThemePalette {
  id: string;
  label: string;
  labelBn: string;
  border: string;
  text: string;
  lightBg: string;
  bullet: string;
  bulletText: string;
  heading: string;
  borderLight: string;
  bannerBg: string;
  swatchBg: string;
}

export const PRESCRIPTION_THEMES: Record<string, PrescriptionThemePalette> = {
  emerald: {
    id: 'emerald',
    label: 'Emerald Green',
    labelBn: 'সবুজ (Emerald)',
    border: 'border-emerald-600',
    text: 'text-emerald-800',
    lightBg: 'bg-emerald-50',
    bullet: 'bg-emerald-600',
    bulletText: 'text-emerald-600',
    heading: 'text-emerald-800',
    borderLight: 'border-emerald-600/15',
    bannerBg: 'bg-emerald-700',
    swatchBg: 'bg-emerald-600',
  },
  blue: {
    id: 'blue',
    label: 'Classic Blue',
    labelBn: 'নীল (Blue)',
    border: 'border-blue-600',
    text: 'text-blue-800',
    lightBg: 'bg-blue-50',
    bullet: 'bg-blue-600',
    bulletText: 'text-blue-600',
    heading: 'text-blue-800',
    borderLight: 'border-blue-600/15',
    bannerBg: 'bg-blue-700',
    swatchBg: 'bg-blue-600',
  },
  indigo: {
    id: 'indigo',
    label: 'Indigo Royal',
    labelBn: 'গাঢ় নীল (Indigo)',
    border: 'border-indigo-600',
    text: 'text-indigo-800',
    lightBg: 'bg-indigo-50',
    bullet: 'bg-indigo-600',
    bulletText: 'text-indigo-600',
    heading: 'text-indigo-800',
    borderLight: 'border-indigo-600/15',
    bannerBg: 'bg-indigo-700',
    swatchBg: 'bg-indigo-600',
  },
  violet: {
    id: 'violet',
    label: 'Bright Violet',
    labelBn: 'বেগুনি (Violet)',
    border: 'border-violet-600',
    text: 'text-violet-800',
    lightBg: 'bg-violet-50',
    bullet: 'bg-violet-600',
    bulletText: 'text-violet-600',
    heading: 'text-violet-800',
    borderLight: 'border-violet-600/15',
    bannerBg: 'bg-violet-700',
    swatchBg: 'bg-violet-600',
  },
  slate: {
    id: 'slate',
    label: 'Corporate Slate',
    labelBn: 'স্ল্যাট গ্রে (Slate)',
    border: 'border-slate-700',
    text: 'text-slate-800',
    lightBg: 'bg-slate-100',
    bullet: 'bg-slate-700',
    bulletText: 'text-slate-700',
    heading: 'text-slate-800',
    borderLight: 'border-slate-600/15',
    bannerBg: 'bg-slate-800',
    swatchBg: 'bg-slate-700',
  },
  rose: {
    id: 'rose',
    label: 'Crimson Rose',
    labelBn: 'গোলাপী/লাল (Rose)',
    border: 'border-rose-600',
    text: 'text-rose-800',
    lightBg: 'bg-rose-50',
    bullet: 'bg-rose-600',
    bulletText: 'text-rose-600',
    heading: 'text-rose-800',
    borderLight: 'border-rose-600/15',
    bannerBg: 'bg-rose-700',
    swatchBg: 'bg-rose-600',
  },
  teal: {
    id: 'teal',
    label: 'Ocean Teal',
    labelBn: 'টিয়া (Teal)',
    border: 'border-teal-600',
    text: 'text-teal-800',
    lightBg: 'bg-teal-50',
    bullet: 'bg-teal-600',
    bulletText: 'text-teal-600',
    heading: 'text-teal-800',
    borderLight: 'border-teal-600/15',
    bannerBg: 'bg-teal-700',
    swatchBg: 'bg-teal-600',
  },
  purple: {
    id: 'purple',
    label: 'Orchid Purple',
    labelBn: 'অর্কিড (Purple)',
    border: 'border-purple-600',
    text: 'text-purple-800',
    lightBg: 'bg-purple-50',
    bullet: 'bg-purple-600',
    bulletText: 'text-purple-600',
    heading: 'text-purple-800',
    borderLight: 'border-purple-600/15',
    bannerBg: 'bg-purple-700',
    swatchBg: 'bg-purple-600',
  },
};

export function getPrescriptionThemePalette(color?: string): PrescriptionThemePalette {
  return PRESCRIPTION_THEMES[color || 'emerald'] || PRESCRIPTION_THEMES.emerald;
}

export interface ResolvedPrescriptionConfig {
  doctorId?: string;
  displayName: string;
  degree: string;
  speciality: string;
  reg: string;
  signature: string;
  consultationFee: number;
  chamberName: string;
  chamberAddress: string;
  chamberPhone: string;
  themeColor: string;
  headerStyle: PrescriptionHeaderStyle;
  footerBn: string;
  footerEn: string;
  hasCustomConfig: boolean;
}

export function formatDoctorDisplayName(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'Dr. Dental Surgeon';
  return /^dr\.?\s/i.test(clean) ? clean : `Dr. ${clean}`;
}

export function findDoctorForUser(
  user: UserProfile | null | undefined,
  doctors: DoctorProfile[]
): DoctorProfile | undefined {
  if (!user) return undefined;
  return doctors.find(
    (d) =>
      (user.linkedDoctorId && d.id === user.linkedDoctorId) ||
      d.userId === user.uid ||
      (user.email && d.email.toLowerCase() === user.email.toLowerCase())
  );
}

export function findDoctorForPrescription(
  rx: Pick<Prescription, 'doctorId' | 'doctorName'> | null | undefined,
  doctors: DoctorProfile[]
): DoctorProfile | undefined {
  if (!rx) return undefined;
  if (rx.doctorId) {
    const byId = doctors.find((d) => d.id === rx.doctorId || d.userId === rx.doctorId);
    if (byId) return byId;
  }
  if (rx.doctorName) {
    const target = rx.doctorName.replace(/^Dr\.?\s*/i, '').trim().toLowerCase();
    if (target) {
      const byName = doctors.find(
        (d) =>
          d.fullName.replace(/^Dr\.?\s*/i, '').trim().toLowerCase() === target ||
          (d.prescriptionDisplayName || '').replace(/^Dr\.?\s*/i, '').trim().toLowerCase() === target
      );
      if (byName) return byName;
    }
  }
  return undefined;
}

export function resolveDoctorPrescriptionConfig(
  doctor?: DoctorProfile | null,
  clinicSettings?: ClinicSettings | null,
  fallbackDoctorName?: string
): ResolvedPrescriptionConfig {
  const defaultFooterBn = 'পুনরায় আসার সময় এই প্রেসক্রিপশনটি সাথে নিয়ে আসবেন। যেকোনো সমস্যায় যোগাযোগ করুন।';
  const defaultFooterEn = 'Please bring this prescription on your next visit. In case of emergency, contact doctor.';

  if (!doctor) {
    return {
      displayName: fallbackDoctorName || clinicSettings?.doctorName || 'Dr. Ashraful Islam',
      degree: clinicSettings?.doctorDegree || '',
      speciality: clinicSettings?.doctorSpeciality || '',
      reg: clinicSettings?.doctorReg || '',
      signature: clinicSettings?.doctorSignature || fallbackDoctorName || clinicSettings?.doctorName || '',
      consultationFee: clinicSettings?.defaultVisitFee ?? 500,
      chamberName: clinicSettings?.clinicName || 'Modern Dental Clinic',
      chamberAddress: clinicSettings?.clinicAddress || '',
      chamberPhone: clinicSettings?.clinicPhone || '',
      themeColor: clinicSettings?.prescriptionThemeColor || 'emerald',
      headerStyle: 'classic',
      footerBn: clinicSettings?.prescriptionFooterBn || defaultFooterBn,
      footerEn: clinicSettings?.prescriptionFooterEn || defaultFooterEn,
      hasCustomConfig: false,
    };
  }

  const rawName = (doctor.prescriptionDisplayName || '').trim() || doctor.fullName;
  const displayName = formatDoctorDisplayName(rawName);

  const hasCustomConfig = Boolean(
    doctor.prescriptionDisplayName ||
      doctor.prescriptionDegree ||
      doctor.prescriptionSpeciality ||
      doctor.prescriptionReg ||
      doctor.prescriptionChamberName ||
      doctor.prescriptionChamberAddress ||
      doctor.prescriptionChamberPhone ||
      doctor.prescriptionThemeColor ||
      doctor.prescriptionHeaderStyle ||
      doctor.prescriptionFooterBn ||
      doctor.prescriptionFooterEn
  );

  return {
    doctorId: doctor.id,
    displayName,
    degree: (doctor.prescriptionDegree ?? doctor.qualifications) || clinicSettings?.doctorDegree || '',
    speciality: (doctor.prescriptionSpeciality ?? doctor.specialization) || clinicSettings?.doctorSpeciality || '',
    reg: (doctor.prescriptionReg ?? doctor.registrationNumber) || clinicSettings?.doctorReg || '',
    signature: doctor.signatureStamp || displayName || clinicSettings?.doctorSignature || '',
    consultationFee: doctor.consultationFee ?? clinicSettings?.defaultVisitFee ?? 500,
    chamberName: (doctor.prescriptionChamberName || '').trim() || clinicSettings?.clinicName || 'Modern Dental Clinic',
    chamberAddress: (doctor.prescriptionChamberAddress ?? clinicSettings?.clinicAddress) || '',
    chamberPhone: (doctor.prescriptionChamberPhone ?? clinicSettings?.clinicPhone) || '',
    themeColor: doctor.prescriptionThemeColor || clinicSettings?.prescriptionThemeColor || 'emerald',
    headerStyle: doctor.prescriptionHeaderStyle || 'classic',
    footerBn: (doctor.prescriptionFooterBn ?? clinicSettings?.prescriptionFooterBn) || defaultFooterBn,
    footerEn: (doctor.prescriptionFooterEn ?? clinicSettings?.prescriptionFooterEn) || defaultFooterEn,
    hasCustomConfig,
  };
}
