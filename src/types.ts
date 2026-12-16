export type Language = 'bn' | 'en';

export type UserRole = 'admin' | 'doctor' | 'assistant';

export interface UserPermissions {
  canManagePatients: boolean;
  canManageAppointments: boolean;
  canManageTreatments: boolean;
  canManagePrescriptions: boolean;
  canManageStaff: boolean;
  canManageTransactions?: boolean;
  canManageSettings?: boolean;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  designation?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
  createdBy?: string;
  lastLoginAt?: string;
  permissions: UserPermissions;
  createdAt: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  address?: string;
  medicalHistory: string[];
  bloodGroup?: string;
  registeredAt: string;
  createdBy: string;
  createdByName?: string;
}

export interface Treatment {
  id: string;
  patientId: string;
  patientName: string;
  treatmentName: string;
  toothNumber?: string; // e.g., "18", "Upper Left", etc.
  notes?: string;
  cost: number;
  paidAmount: number;
  status: 'Planned' | 'In Progress' | 'Completed';
  date: string;
  performedBy: string;
  performedByName?: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  purpose: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  notes?: string;
  visitFeePaid?: boolean;
  visitFeeAmount?: number;
}

export interface Medicine {
  name: string;
  dosage: string; // e.g., "১+০+১" / "1-0-1"
  duration: string; // e.g., "৫ দিন" / "5 days"
  instructions: string; // e.g., "খাওয়ার পর" / "After meal"
}

export interface Prescription {
  id: string;
  patientId: string;
  patientName: string;
  patientAge: number;
  patientGender: string;
  date: string;
  symptoms?: string;
  diagnosis?: string;
  medicines: Medicine[];
  advices?: string;
  notes?: string;
  doctorName?: string;
  currentTreatment?: string;
  futurePlan?: string;
}

export interface PresetMedicine {
  name: string;
  dosage: string;
  duration: string;
  instructions: string;
  category: string;
}

export interface ClinicSettings {
  id?: string;
  doctorName: string;
  doctorDegree: string;
  doctorSpeciality: string;
  doctorReg: string;
  clinicName: string;
  clinicAddress: string;
  clinicPhone: string;
  doctorSignature: string;
  drugCategories: string[];
  presetSymptoms: string[];
  presetDiagnosis: string[];
  presetMedicines: PresetMedicine[];
  presetAdvices: string[];
  expenseCategories?: string[];
  defaultVisitFee?: number;
  softwareName?: string;
  softwareSubtitle?: string;
  softwareLogoType?: string;
  softwareLogoImage?: string;
  logoColor?: string;
  loginTitleBn?: string;
  loginTitleEn?: string;
  loginSubtitleBn?: string;
  loginSubtitleEn?: string;
  prescriptionThemeColor?: string;
  prescriptionFooterBn?: string;
  prescriptionFooterEn?: string;
  showPoweredBy?: boolean;
  poweredByName?: string;
  poweredByLogo?: string;
  poweredByUrl?: string;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  description: string;
  relatedId?: string; // treatmentId or patientId
  patientName?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt: string;
}

export interface Dictionary {
  [key: string]: {
    bn: string;
    en: string;
  };
}
