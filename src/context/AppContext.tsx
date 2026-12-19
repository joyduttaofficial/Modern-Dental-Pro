import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  getDoc,
  getDocs,
  where,
  deleteField,
  query,
  orderBy,
  limit
} from 'firebase/firestore';
import { db } from '../firebase';
import { hashPassword, verifyPassword } from '../utils/authCrypto';
import { findPatientByPhone, normalizePhoneNumber } from '../utils/patientProfile';
import { 
  Language, 
  UserProfile, 
  Patient, 
  Treatment, 
  Appointment, 
  Prescription,
  ClinicSettings,
  Transaction,
  ClinicalTreatmentLog,
  TreatmentLogAttachment,
  TreatmentFee,
  Invoice,
  InvoiceItem,
  Payment,
  PaymentVerification,
  Refund,
  FeeWaiver,
  FeeAdjustment,
  PaymentAuditLog,
  PaymentMethod,
  ClinicBranch,
  DoctorProfile,
  DoctorLeaveRequest,
  ClinicHoliday,
  DoctorAttendanceRecord,
  DoctorCommissionRule,
  DoctorCommissionLedger,
  PatientDoctorAssignment,
  DoctorReferral,
  TreatmentCollaborator,
  ClinicRoom,
  DentalChair,
  ClinicEquipment,
  TechnicianProfile,
  MaintenanceTicket,
  MaintenanceExpense,
  PharmacyItem,
  ClinicNotification,
  NotificationSettings,
  LoginActivityRecord,
  SystemAuditLog,
  BackupRecord,
  AttendanceStatus,
  MaintenanceTicketStatus,
  EquipmentCondition,
  CompensationModel,
  NotificationCategory,
  NotificationChannel,
  UserRole,
} from '../types';
import { translations } from '../dictionary';
import { generateDocCode, getTodayLocalDate } from '../utils/clinicalBilling';
import {
  addTreatmentAttachmentTx,
  applyFeeDiscountOrAdjustmentTx,
  approveFeeWaiverTx,
  approvePaymentRefundTx,
  createClinicalTreatmentLogTx,
  createFeeForTreatmentLogTx,
  CreateClinicalLogInput,
  generateInvoiceForFeesTx,
  recordTreatmentPaymentTx,
  updateClinicalTreatmentLogTx,
  verifyOrRejectPaymentTx
} from '../utils/clinicalService';
import * as ops from '../utils/operationsService';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  currentUser: UserProfile | null;
  setCurrentUser: (user: UserProfile | null) => void;
  activeBranchId: string;
  setActiveBranchId: (branchId: string) => void;
  patients: Patient[];
  appointments: Appointment[];
  treatments: Treatment[];
  prescriptions: Prescription[];
  staffUsers: UserProfile[];
  transactions: Transaction[];
  clinicSettings: ClinicSettings | null;
  loading: boolean;
  hasSuperAdmin: boolean;

  // Clinical Treatment Logs & Cleared Fees Module State
  clinicalLogs: ClinicalTreatmentLog[];
  treatmentAttachments: TreatmentLogAttachment[];
  treatmentFees: TreatmentFee[];
  invoices: Invoice[];
  invoiceItems: InvoiceItem[];
  payments: Payment[];
  paymentVerifications: PaymentVerification[];
  refunds: Refund[];
  feeWaivers: FeeWaiver[];
  feeAdjustments: FeeAdjustment[];
  auditLogs: PaymentAuditLog[];

  // Multi-Doctor & Clinic Operations State
  branches: ClinicBranch[];
  doctors: DoctorProfile[];
  doctorLeaves: DoctorLeaveRequest[];
  clinicHolidays: ClinicHoliday[];
  doctorAttendance: DoctorAttendanceRecord[];
  commissionRules: DoctorCommissionRule[];
  commissionLedger: DoctorCommissionLedger[];
  patientAssignments: PatientDoctorAssignment[];
  doctorReferrals: DoctorReferral[];
  treatmentCollaborators: TreatmentCollaborator[];
  rooms: ClinicRoom[];
  dentalChairs: DentalChair[];
  equipment: ClinicEquipment[];
  technicians: TechnicianProfile[];
  maintenanceTickets: MaintenanceTicket[];
  maintenanceExpenses: MaintenanceExpense[];
  pharmacyItems: PharmacyItem[];
  notifications: ClinicNotification[];
  notificationSettings: NotificationSettings | null;
  loginActivity: LoginActivityRecord[];
  systemAuditLogs: SystemAuditLog[];
  backupRecords: BackupRecord[];
  
  // Translation Helper
  t: (key: string) => string;
  
  // Actions
  addPatient: (patient: Omit<Patient, 'id' | 'registeredAt'>) => Promise<string>;
  updatePatient: (id: string, patient: Partial<Patient>) => Promise<void>;
  deletePatient: (id: string) => Promise<void>;
  
  addAppointment: (appointment: Omit<Appointment, 'id'>) => Promise<string>;
  updateAppointment: (id: string, appointment: Partial<Appointment>) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  
  addTreatment: (treatment: Omit<Treatment, 'id' | 'date'>) => Promise<string>;
  updateTreatment: (id: string, treatment: Partial<Treatment>) => Promise<void>;
  deleteTreatment: (id: string) => Promise<void>;
  
  addPrescription: (prescription: Omit<Prescription, 'id' | 'date'>) => Promise<string>;
  updatePrescription: (id: string, prescription: Partial<Prescription>) => Promise<void>;
  deletePrescription: (id: string) => Promise<void>;
  
  addStaffUser: (user: Omit<UserProfile, 'createdAt'> & { password?: string }) => Promise<void>;
  updateStaffUser: (id: string, user: Partial<UserProfile & { password?: string }>) => Promise<void>;
  deleteStaffUser: (id: string) => Promise<void>;
  
  addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>) => Promise<string>;
  deleteTransaction: (id: string) => Promise<void>;
  
  updateClinicSettings: (updates: Partial<ClinicSettings>) => Promise<void>;

  // Clinical Logs & Cleared Fees Transactional Actions
  createClinicalLog: (input: CreateClinicalLogInput) => Promise<{ logId: string; feeId?: string; invoiceId?: string }>;
  updateClinicalLog: (logId: string, updates: Partial<ClinicalTreatmentLog>, amendmentReason?: string) => Promise<void>;
  addTreatmentAttachment: (input: Omit<TreatmentLogAttachment, 'id' | 'uploadedBy' | 'uploadedByName' | 'createdAt'>) => Promise<string>;
  createFeeForTreatmentLog: (input: {
    treatmentLogId: string;
    totalFee: number;
    discount?: number;
    discountReason?: string;
    dueDate?: string;
    createInvoice?: boolean;
    paymentNotes?: string;
  }) => Promise<{ feeId: string; invoiceId?: string }>;
  generateInvoiceForFees: (params: { patientId: string; feeIds: string[]; dueDate?: string; notes?: string }) => Promise<string>;
  recordTreatmentPayment: (input: {
    treatmentFeeId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    paymentDate?: string;
    paymentNotes?: string;
    isAdvance?: boolean;
  }) => Promise<{ paymentId: string; receiptNumber: string }>;
  verifyOrRejectPayment: (params: { paymentId: string; decision: 'Verified' | 'Rejected'; verificationNotes?: string }) => Promise<{ cleared: boolean }>;
  applyFeeDiscountOrAdjustment: (params: {
    treatmentFeeId: string;
    newDiscount?: number;
    newTotalFee?: number;
    newDueDate?: string;
    reason: string;
  }) => Promise<void>;
  approveFeeWaiver: (params: { treatmentFeeId: string; waivedAmount: number; reason: string }) => Promise<void>;
  approvePaymentRefund: (params: {
    treatmentFeeId: string;
    paymentId?: string;
    refundAmount: number;
    refundMethod: PaymentMethod;
    reason: string;
    restoreBalance: boolean;
  }) => Promise<string>;

  // Multi-Doctor & Clinic Operations Actions
  saveBranch: (input: Omit<ClinicBranch, 'id' | 'createdAt'> & { id?: string }) => Promise<string>;
  registerDoctorAccount: (input: Parameters<typeof ops.registerDoctorAccountTx>[1]) => Promise<{ doctorId: string; userId: string; doctorCode: string }>;
  updateDoctorProfile: (doctorId: string, updates: Partial<DoctorProfile>) => Promise<void>;
  deleteDoctorProfile: (doctorId: string) => Promise<void>;
  recordDoctorAttendance: (params: { doctor: DoctorProfile; branchId: string; mode: 'check_in' | 'check_out' | 'manual_status'; manualStatus?: AttendanceStatus; notes?: string }) => Promise<void>;
  submitDoctorLeave: (input: Omit<DoctorLeaveRequest, 'id' | 'status' | 'createdAt'>) => Promise<string>;
  reviewDoctorLeave: (leave: DoctorLeaveRequest, decision: 'Approved' | 'Rejected', reviewNotes: string) => Promise<{ affectedAppointments: Appointment[] }>;
  addClinicHoliday: (input: { title: string; date: string; branchId?: string; notes?: string }) => Promise<string>;
  deleteClinicHoliday: (id: string) => Promise<void>;
  saveDoctorCommissionRule: (input: Parameters<typeof ops.saveDoctorCommissionRuleTx>[1]) => Promise<string>;
  recordManualCommissionAdjustment: (params: Parameters<typeof ops.recordManualCommissionAdjustmentTx>[1]) => Promise<string>;
  accrueMonthlySalary: (params: { doctor: DoctorProfile; rule: DoctorCommissionRule; periodMonth: string }) => Promise<string>;
  markCommissionPayout: (ledgerIds: string[], payoutRef: string) => Promise<void>;
  assignPatientDoctor: (input: Omit<PatientDoctorAssignment, 'id' | 'assignedById' | 'assignedByName' | 'assignedAt'>) => Promise<string>;
  createDoctorReferral: (input: Omit<DoctorReferral, 'id' | 'referralCode' | 'createdAt'>) => Promise<string>;
  updateReferralStatus: (referralId: string, status: DoctorReferral['status'], handoverNotes?: string) => Promise<void>;
  addTreatmentCollaborator: (input: Omit<TreatmentCollaborator, 'id' | 'createdAt'>) => Promise<string>;
  saveRoom: (input: Omit<ClinicRoom, 'id' | 'createdAt'> & { id?: string }) => Promise<string>;
  saveDentalChair: (input: Omit<DentalChair, 'id' | 'createdAt'> & { id?: string }) => Promise<string>;
  saveEquipment: (input: Omit<ClinicEquipment, 'id' | 'createdAt'> & { id?: string }) => Promise<string>;
  saveTechnician: (input: Omit<TechnicianProfile, 'id' | 'createdAt'> & { id?: string }) => Promise<string>;
  createMaintenanceTicket: (input: Parameters<typeof ops.createMaintenanceTicketTx>[1]) => Promise<string>;
  updateMaintenanceTicket: (ticket: MaintenanceTicket, updates: Parameters<typeof ops.updateMaintenanceTicketTx>[2]) => Promise<void>;
  savePharmacyItem: (input: Omit<PharmacyItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<string>;
  dispensePharmacyStock: (item: PharmacyItem, quantityDelta: number) => Promise<void>;
  dispatchClinicNotification: (params: Omit<Parameters<typeof ops.dispatchClinicNotificationTx>[0], 'notificationSettings'>) => Promise<ClinicNotification>;
  retryNotification: (notif: ClinicNotification) => Promise<ClinicNotification>;
  markNotificationRead: (notifId: string) => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  deleteNotificationsBatch: (notificationIds: string[]) => Promise<number>;
  updateNotificationSettings: (updates: Partial<NotificationSettings>) => Promise<void>;
  createBackupSnapshot: (backupType?: BackupRecord['backupType']) => Promise<{ record: BackupRecord; jsonString: string }>;
  restoreFromBackupJson: (rawJson: string, dryRunOnly: boolean) => Promise<{ valid: boolean; totalDocs: number; collectionCounts: Record<string, number> }>;
  
  loginUser: (email: string, password: string, portal?: 'admin' | 'staff') => Promise<UserProfile>;
  registerDoctor: (name: string, email: string, password: string, clinicName?: string) => Promise<UserProfile>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logoutUser: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('dental_lang') as Language) || 'bn';
  });
  
  const [currentUser, setCurrentUserState] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('dental_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [clinicSettings, setClinicSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [staffLoaded, setStaffLoaded] = useState<boolean>(false);

  const [activeBranchId, setActiveBranchId] = useState<string>(() => {
    return localStorage.getItem('dental_branch') || '';
  });

  const [clinicalLogs, setClinicalLogs] = useState<ClinicalTreatmentLog[]>([]);
  const [treatmentAttachments, setTreatmentAttachments] = useState<TreatmentLogAttachment[]>([]);
  const [treatmentFees, setTreatmentFees] = useState<TreatmentFee[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentVerifications, setPaymentVerifications] = useState<PaymentVerification[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [feeWaivers, setFeeWaivers] = useState<FeeWaiver[]>([]);
  const [feeAdjustments, setFeeAdjustments] = useState<FeeAdjustment[]>([]);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([]);

  // Multi-Doctor & Clinic Operations State
  const [branches, setBranches] = useState<ClinicBranch[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [doctorLeaves, setDoctorLeaves] = useState<DoctorLeaveRequest[]>([]);
  const [clinicHolidays, setClinicHolidays] = useState<ClinicHoliday[]>([]);
  const [doctorAttendance, setDoctorAttendance] = useState<DoctorAttendanceRecord[]>([]);
  const [commissionRules, setCommissionRules] = useState<DoctorCommissionRule[]>([]);
  const [commissionLedger, setCommissionLedger] = useState<DoctorCommissionLedger[]>([]);
  const [patientAssignments, setPatientAssignments] = useState<PatientDoctorAssignment[]>([]);
  const [doctorReferrals, setDoctorReferrals] = useState<DoctorReferral[]>([]);
  const [treatmentCollaborators, setTreatmentCollaborators] = useState<TreatmentCollaborator[]>([]);
  const [rooms, setRooms] = useState<ClinicRoom[]>([]);
  const [dentalChairs, setDentalChairs] = useState<DentalChair[]>([]);
  const [equipment, setEquipment] = useState<ClinicEquipment[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianProfile[]>([]);
  const [maintenanceTickets, setMaintenanceTickets] = useState<MaintenanceTicket[]>([]);
  const [maintenanceExpenses, setMaintenanceExpenses] = useState<MaintenanceExpense[]>([]);
  const [pharmacyItems, setPharmacyItems] = useState<PharmacyItem[]>([]);
  const [notifications, setNotifications] = useState<ClinicNotification[]>([]);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings | null>(null);
  const [loginActivity, setLoginActivity] = useState<LoginActivityRecord[]>([]);
  const [systemAuditLogs, setSystemAuditLogs] = useState<SystemAuditLog[]>([]);
  const [backupRecords, setBackupRecords] = useState<BackupRecord[]>([]);

  const handleSetActiveBranchId = (branchId: string) => {
    setActiveBranchId(branchId);
    localStorage.setItem('dental_branch', branchId);
  };

  const hasSuperAdmin = staffUsers.some(u => u.role === 'admin');

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('dental_lang', lang);
  };

  const setCurrentUser = (user: UserProfile | null) => {
    setCurrentUserState(user);
    if (user) {
      localStorage.setItem('dental_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('dental_user');
    }
  };

  const t = (key: string): string => {
    if (translations[key]) {
      return translations[key][language];
    }
    return key;
  };

  // Set up real-time firebase synchronizations
  useEffect(() => {
    setLoading(true);

    // Queries
    const patientsQuery = query(collection(db, 'patients'));
    const appointmentsQuery = query(collection(db, 'appointments'), orderBy('date', 'asc'));
    const treatmentsQuery = query(collection(db, 'treatments'), orderBy('date', 'desc'));
    const prescriptionsQuery = query(collection(db, 'prescriptions'), orderBy('date', 'desc'));
    const staffQuery = query(collection(db, 'users'));
    const transactionsQuery = query(collection(db, 'transactions'), orderBy('createdAt', 'desc'));

    // Listeners
    const unsubPatients = onSnapshot(patientsQuery, (snapshot) => {
      const items: Patient[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Patient);
      });
      setPatients(items);
    }, (err) => console.error("Patients snapshot error", err));

    const unsubAppointments = onSnapshot(appointmentsQuery, (snapshot) => {
      const items: Appointment[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Appointment);
      });
      setAppointments(items);
    }, (err) => console.error("Appointments snapshot error", err));

    const unsubTreatments = onSnapshot(treatmentsQuery, (snapshot) => {
      const items: Treatment[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Treatment);
      });
      setTreatments(items);
    }, (err) => console.error("Treatments snapshot error", err));

    const unsubPrescriptions = onSnapshot(prescriptionsQuery, (snapshot) => {
      const items: Prescription[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Prescription);
      });
      setPrescriptions(items);
    }, (err) => console.error("Prescriptions snapshot error", err));

    const unsubStaff = onSnapshot(staffQuery, (snapshot) => {
      const items: UserProfile[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        items.push({
          uid: docSnap.id,
          name: data.name,
          email: data.email,
          role: data.role,
          designation: data.designation || '',
          branchId: data.branchId || '',
          allowedBranchIds: Array.isArray(data.allowedBranchIds) ? data.allowedBranchIds : [],
          linkedDoctorId: data.linkedDoctorId || '',
          linkedPatientId: data.linkedPatientId || '',
          isActive: data.isActive !== false,
          mustChangePassword: Boolean(data.mustChangePassword),
          createdBy: data.createdBy || '',
          lastLoginAt: data.lastLoginAt || '',
          permissions: data.permissions,
          createdAt: data.createdAt
        } as UserProfile);
      });
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setStaffUsers(items);
      setStaffLoaded(true);
      setLoading(false);
    }, (err) => {
      console.error("Staff snapshot error", err);
      setStaffLoaded(true);
      setLoading(false);
    });

    const unsubTransactions = onSnapshot(transactionsQuery, (snapshot) => {
      const items: Transaction[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      setTransactions(items);
    }, (err) => {
      console.error("Transactions snapshot error", err);
    });

    const settingsDocRef = doc(db, 'settings', 'global');
    const unsubSettings = onSnapshot(settingsDocRef, async (docSnap) => {
      if (docSnap.exists()) {
        setClinicSettings({ id: docSnap.id, ...docSnap.data() } as ClinicSettings);
      } else {
        const defaultSettings: ClinicSettings = {
          doctorName: "Dr. Ashraful Islam",
          doctorDegree: "BDS (Dhaka University)",
          doctorSpeciality: "Oral & Dental Surgeon • Dental Specialist",
          doctorReg: "12589",
          clinicName: "Hasimukh Dental Clinic",
          clinicAddress: "Dhanmondi-32, Dhaka, Bangladesh",
          clinicPhone: "+8801700000000",
          doctorSignature: "Dr. Ashraful Islam",
          drugCategories: [
            "অ্যান্টিবায়োটিক (Antibiotic)",
            "ব্যথানাশক (Pain Killer)",
            "মাউথওয়াশ (Mouthwash)",
            "ক্যালসিয়াম (Calcium)",
            "পেস্টিসাইড / অন্যান্য (Others)"
          ],
          presetSymptoms: [
            "প্রবল দাঁত ব্যথা (Severe Tooth Pain)",
            "মাড়ি থেকে রক্ত পড়া (Bleeding Gums)",
            "দাঁত শিরশির করা (Teeth Sensitivity)",
            "মাড়ি ফোলা (Gum Swelling)"
          ],
          presetDiagnosis: [
            "ইররিভার্সিবল পালপাইটিস (Irreversible Pulpitis)",
            "ডেন্টাল ক্যারিস (Dental Caries)",
            "জিনজিভাইটিস (Gingivitis)",
            "পেরিওডন্টাইটিস (Periodontitis)"
          ],
          presetMedicines: [
            { name: "Tab. Ace 500mg", dosage: "1+0+1", duration: "5 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক (Pain Killer)" },
            { name: "Tab. Napa Extend 665mg", dosage: "1+1+1", duration: "3 days", instructions: "খাওয়ার পর", category: "ব্যথানাশক (Pain Killer)" },
            { name: "Capsule Moxacil 500mg", dosage: "1+1+1", duration: "7 days", instructions: "খাওয়ার পর", category: "অ্যান্টিবায়োটিক (Antibiotic)" }
          ],
          presetAdvices: [
            "কুসুম গরম পানিতে লবণ দিয়ে গড়গড়া করবেন",
            "শক্ত ও আঁশযুক্ত খাবার চিবিয়ে খাবেন না",
            "প্রতিদিন দুইবার খাওয়ার পর দাঁত ব্রাশ করবেন"
          ],
          expenseCategories: [
            "Dental Materials / ডেন্টাল সামগ্রী",
            "Rent / চেম্বার ভাড়া",
            "Staff Salary / স্টাফ বেতন",
            "Utilities / ইউটিলিটি বিল",
            "Marketing / প্রচার ও বিজ্ঞাপন",
            "Office Expense / অফিস খরচ",
            "Others / অন্যান্য"
          ],
          treatmentStatuses: [
            "Completed",
            "In Progress",
            "Planned"
          ],
          paymentMethods: [
            "Cash",
            "bKash",
            "Nagad",
            "Card",
            "Bank Transfer"
          ],
          quickTreatmentPresets: [
            { id: 'scaling', en: 'Scaling & Polishing', bn: 'স্কেলিং ও পলিশিং', defaultCost: 1500 },
            { id: 'filling', en: 'Composite Filling', bn: 'কম্পোজিট ফিলিং', defaultCost: 2000 },
            { id: 'rct', en: 'Root Canal Treatment (RCT)', bn: 'রুট ক্যানেল (RCT)', defaultCost: 6500 },
            { id: 'extraction', en: 'Tooth Extraction', bn: 'দাঁত তোলা (Extraction)', defaultCost: 1500 },
            { id: 'surgical_ext', en: 'Surgical Extraction', bn: 'সার্জিক্যাল দাঁত তোলা', defaultCost: 4500 },
            { id: 'crown', en: 'Crown / Cap', bn: 'ক্রাউন / ক্যাপ', defaultCost: 6000 },
            { id: 'bridge', en: 'Dental Bridge', bn: 'ডেন্টাল ব্রিজ', defaultCost: 12000 },
            { id: 'denture', en: 'Complete / Partial Denture', bn: 'বাঁধানো দাঁত (Denture)', defaultCost: 10000 },
            { id: 'ortho', en: 'Orthodontic Adjustment', bn: 'ব্রেস / অর্থোডন্টিক ফলো-আপ', defaultCost: 3000 },
            { id: 'xray', en: 'Dental X-Ray', bn: 'ডেন্টাল এক্স-রে', defaultCost: 500 },
            { id: 'consult', en: 'Consultation & Checkup', bn: 'পরামর্শ ও চেকআপ', defaultCost: 500 }
          ],
          defaultVisitFee: 500,
          softwareName: "ডেন্টাল ম্যানেজার PRO",
          softwareSubtitle: "Dental Care Hub",
          softwareLogoType: "Stethoscope",
          softwareLogoImage: "",
          logoColor: "blue",
          loginTitleBn: "ডেন্টাল ক্লিনিক লগইন পোর্টাল",
          loginTitleEn: "Dental Practice Login Portal",
          loginSubtitleBn: "ডিজিটাল পেশেন্ট ও প্রেসক্রিপশন ম্যানেজমেন্ট সিস্টেম",
          loginSubtitleEn: "Digital Patient, Prescription & Staff Assistant Hub",
          prescriptionThemeColor: "emerald",
          prescriptionFooterBn: "পুনরায় আসার সময় এই প্রেসক্রিপশনটি সাথে নিয়ে আসবেন। যেকোনো সমস্যায় যোগাযোগ করুন।",
          prescriptionFooterEn: "Please bring this prescription on your next visit. In case of emergency, contact doctor.",
          showPoweredBy: true,
          poweredByName: "",
          poweredByLogo: "",
          poweredByUrl: ""
        };
        try {
          await setDoc(settingsDocRef, defaultSettings);
          setClinicSettings(defaultSettings);
        } catch (e) {
          console.error("Error setting default settings doc: ", e);
        }
      }
    }, (err) => console.error("Settings snapshot error", err));

    const clinicalLogsQuery = query(collection(db, 'clinical_treatment_logs'), orderBy('createdAt', 'desc'), limit(250));
    const attachmentsQuery = query(collection(db, 'treatment_log_attachments'), orderBy('createdAt', 'desc'), limit(250));
    const treatmentFeesQuery = query(collection(db, 'treatment_fees'), orderBy('createdAt', 'desc'), limit(250));
    const invoicesQuery = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(250));
    const invoiceItemsQuery = query(collection(db, 'invoice_items'), orderBy('createdAt', 'desc'), limit(350));
    const paymentsQuery = query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(300));
    const verificationsQuery = query(collection(db, 'payment_verifications'), orderBy('verifiedAt', 'desc'), limit(250));
    const refundsQuery = query(collection(db, 'refunds'), orderBy('createdAt', 'desc'), limit(200));
    const waiversQuery = query(collection(db, 'fee_waivers'), orderBy('approvedAt', 'desc'), limit(200));
    const adjustmentsQuery = query(collection(db, 'fee_adjustments'), orderBy('createdAt', 'desc'), limit(200));
    const auditLogsQuery = query(collection(db, 'payment_audit_logs'), orderBy('timestamp', 'desc'), limit(300));

    const unsubClinicalLogs = onSnapshot(clinicalLogsQuery, (snap) => {
      setClinicalLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicalTreatmentLog)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'clinical_treatment_logs'));

    const unsubAttachments = onSnapshot(attachmentsQuery, (snap) => {
      setTreatmentAttachments(snap.docs.map(d => ({ id: d.id, ...d.data() } as TreatmentLogAttachment)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'treatment_log_attachments'));

    const unsubTreatmentFees = onSnapshot(treatmentFeesQuery, (snap) => {
      setTreatmentFees(snap.docs.map(d => ({ id: d.id, ...d.data() } as TreatmentFee)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'treatment_fees'));

    const unsubInvoices = onSnapshot(invoicesQuery, (snap) => {
      setInvoices(snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'invoices'));

    const unsubInvoiceItems = onSnapshot(invoiceItemsQuery, (snap) => {
      setInvoiceItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as InvoiceItem)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'invoice_items'));

    const unsubPayments = onSnapshot(paymentsQuery, (snap) => {
      setPayments(snap.docs.map(d => ({ id: d.id, ...d.data() } as Payment)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'payments'));

    const unsubVerifications = onSnapshot(verificationsQuery, (snap) => {
      setPaymentVerifications(snap.docs.map(d => ({ id: d.id, ...d.data() } as PaymentVerification)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'payment_verifications'));

    const unsubRefunds = onSnapshot(refundsQuery, (snap) => {
      setRefunds(snap.docs.map(d => ({ id: d.id, ...d.data() } as Refund)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'refunds'));

    const unsubWaivers = onSnapshot(waiversQuery, (snap) => {
      setFeeWaivers(snap.docs.map(d => ({ id: d.id, ...d.data() } as FeeWaiver)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'fee_waivers'));

    const unsubAdjustments = onSnapshot(adjustmentsQuery, (snap) => {
      setFeeAdjustments(snap.docs.map(d => ({ id: d.id, ...d.data() } as FeeAdjustment)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'fee_adjustments'));

    const unsubAuditLogs = onSnapshot(auditLogsQuery, (snap) => {
      setAuditLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as PaymentAuditLog)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'payment_audit_logs'));

    // Multi-Doctor & Clinic Operations Listeners
    const unsubBranches = onSnapshot(query(collection(db, 'branches')), async (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicBranch));
      if (list.length === 0) {
        const defaultBranch: Omit<ClinicBranch, 'id'> = {
          branchCode: 'BR-MAIN',
          name: 'Main Dental Branch',
          address: 'Main Chamber Address',
          phone: '+8801700000000',
          isMain: true,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        try {
          await setDoc(doc(db, 'branches', 'branch_main'), defaultBranch);
        } catch (e) {
          console.warn('Could not auto-seed main branch:', e);
        }
      }
      setBranches(list);
    }, (err) => console.error('Branches snapshot error', err));

    const unsubDoctors = onSnapshot(query(collection(db, 'doctors'), orderBy('createdAt', 'desc')), (snap) => {
      setDoctors(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorProfile)));
    }, (err) => console.error('Doctors snapshot error', err));

    const unsubDoctorLeaves = onSnapshot(query(collection(db, 'doctor_leave'), orderBy('createdAt', 'desc'), limit(200)), (snap) => {
      setDoctorLeaves(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorLeaveRequest)));
    }, (err) => console.error('Doctor leave snapshot error', err));

    const unsubHolidays = onSnapshot(query(collection(db, 'clinic_holidays'), orderBy('date', 'asc')), (snap) => {
      setClinicHolidays(snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicHoliday)));
    }, (err) => console.error('Holidays snapshot error', err));

    const unsubAttendance = onSnapshot(query(collection(db, 'doctor_attendance'), orderBy('date', 'desc'), limit(300)), (snap) => {
      setDoctorAttendance(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorAttendanceRecord)));
    }, (err) => console.error('Attendance snapshot error', err));

    const unsubCommRules = onSnapshot(query(collection(db, 'doctor_commission_rules'), orderBy('createdAt', 'desc')), (snap) => {
      setCommissionRules(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorCommissionRule)));
    }, (err) => console.error('Commission rules snapshot error', err));

    const unsubCommLedger = onSnapshot(query(collection(db, 'doctor_commission_ledger'), orderBy('createdAt', 'desc'), limit(400)), (snap) => {
      setCommissionLedger(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorCommissionLedger)));
    }, (err) => console.error('Commission ledger snapshot error', err));

    const unsubAssignments = onSnapshot(query(collection(db, 'patient_doctor_assignments'), orderBy('assignedAt', 'desc'), limit(300)), (snap) => {
      setPatientAssignments(snap.docs.map(d => ({ id: d.id, ...d.data() } as PatientDoctorAssignment)));
    }, (err) => console.error('Assignments snapshot error', err));

    const unsubReferrals = onSnapshot(query(collection(db, 'doctor_referrals'), orderBy('createdAt', 'desc'), limit(250)), (snap) => {
      setDoctorReferrals(snap.docs.map(d => ({ id: d.id, ...d.data() } as DoctorReferral)));
    }, (err) => console.error('Referrals snapshot error', err));

    const unsubCollaborators = onSnapshot(query(collection(db, 'treatment_collaborators'), orderBy('createdAt', 'desc'), limit(250)), (snap) => {
      setTreatmentCollaborators(snap.docs.map(d => ({ id: d.id, ...d.data() } as TreatmentCollaborator)));
    }, (err) => console.error('Collaborators snapshot error', err));

    const unsubRooms = onSnapshot(query(collection(db, 'rooms')), (snap) => {
      setRooms(snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicRoom)));
    }, (err) => console.error('Rooms snapshot error', err));

    const unsubChairs = onSnapshot(query(collection(db, 'dental_chairs')), (snap) => {
      setDentalChairs(snap.docs.map(d => ({ id: d.id, ...d.data() } as DentalChair)));
    }, (err) => console.error('Chairs snapshot error', err));

    const unsubEquipment = onSnapshot(query(collection(db, 'equipment'), orderBy('createdAt', 'desc')), (snap) => {
      setEquipment(snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicEquipment)));
    }, (err) => console.error('Equipment snapshot error', err));

    const unsubTechnicians = onSnapshot(query(collection(db, 'technicians')), (snap) => {
      setTechnicians(snap.docs.map(d => ({ id: d.id, ...d.data() } as TechnicianProfile)));
    }, (err) => console.error('Technicians snapshot error', err));

    const unsubMaintTickets = onSnapshot(query(collection(db, 'maintenance_tickets'), orderBy('createdAt', 'desc'), limit(250)), (snap) => {
      setMaintenanceTickets(snap.docs.map(d => ({ id: d.id, ...d.data() } as MaintenanceTicket)));
    }, (err) => console.error('Maintenance tickets snapshot error', err));

    const unsubMaintExp = onSnapshot(query(collection(db, 'maintenance_expenses'), orderBy('createdAt', 'desc'), limit(200)), (snap) => {
      setMaintenanceExpenses(snap.docs.map(d => ({ id: d.id, ...d.data() } as MaintenanceExpense)));
    }, (err) => console.error('Maintenance expenses snapshot error', err));

    const unsubPharmacy = onSnapshot(query(collection(db, 'pharmacy_inventory'), orderBy('medicineName', 'asc')), (snap) => {
      setPharmacyItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as PharmacyItem)));
    }, (err) => console.error('Pharmacy snapshot error', err));

    const unsubNotifications = onSnapshot(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(200)), (snap) => {
      setNotifications(snap.docs.map(d => ({ id: d.id, ...d.data() } as ClinicNotification)));
    }, (err) => console.error('Notifications snapshot error', err));

    const unsubNotifSettings = onSnapshot(doc(db, 'notification_settings', 'global'), async (docSnap) => {
      if (docSnap.exists()) {
        setNotificationSettings({ id: docSnap.id, ...docSnap.data() } as NotificationSettings);
      } else {
        const def: NotificationSettings = {
          enableInApp: true,
          enableEmail: false,
          enableSms: false,
          enableWhatsApp: false,
          emailWebhookUrl: '',
          smsWebhookUrl: '',
          whatsappWebhookUrl: '',
          backupSchedule: 'Manual',
          backupRetentionCount: 10,
          updatedAt: new Date().toISOString(),
        };
        try {
          await setDoc(doc(db, 'notification_settings', 'global'), def);
          setNotificationSettings(def);
        } catch (e) {
          console.warn('Could not seed notification_settings:', e);
        }
      }
    }, (err) => console.error('Notification settings snapshot error', err));

    const unsubLoginActivity = onSnapshot(query(collection(db, 'login_activity'), orderBy('timestamp', 'desc'), limit(200)), (snap) => {
      setLoginActivity(snap.docs.map(d => ({ id: d.id, ...d.data() } as LoginActivityRecord)));
    }, (err) => console.error('Login activity snapshot error', err));

    const unsubSysAudit = onSnapshot(query(collection(db, 'system_audit_logs'), orderBy('timestamp', 'desc'), limit(300)), (snap) => {
      setSystemAuditLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as SystemAuditLog)));
    }, (err) => console.error('System audit snapshot error', err));

    const unsubBackups = onSnapshot(query(collection(db, 'backup_records'), orderBy('createdAt', 'desc'), limit(100)), (snap) => {
      setBackupRecords(snap.docs.map(d => ({ id: d.id, ...d.data() } as BackupRecord)));
    }, (err) => console.error('Backup records snapshot error', err));

    return () => {
      unsubPatients();
      unsubAppointments();
      unsubTreatments();
      unsubPrescriptions();
      unsubStaff();
      unsubTransactions();
      unsubSettings();
      unsubClinicalLogs();
      unsubAttachments();
      unsubTreatmentFees();
      unsubInvoices();
      unsubInvoiceItems();
      unsubPayments();
      unsubVerifications();
      unsubRefunds();
      unsubWaivers();
      unsubAdjustments();
      unsubAuditLogs();
      unsubBranches();
      unsubDoctors();
      unsubDoctorLeaves();
      unsubHolidays();
      unsubAttendance();
      unsubCommRules();
      unsubCommLedger();
      unsubAssignments();
      unsubReferrals();
      unsubCollaborators();
      unsubRooms();
      unsubChairs();
      unsubEquipment();
      unsubTechnicians();
      unsubMaintTickets();
      unsubMaintExp();
      unsubPharmacy();
      unsubNotifications();
      unsubNotifSettings();
      unsubLoginActivity();
      unsubSysAudit();
      unsubBackups();
    };
  }, []);

  // Keep currently logged-in user synchronized with Firestore role, permissions, and active status
  useEffect(() => {
    if (!staffLoaded || !currentUser) return;

    const matched = staffUsers.find((u) => u.uid === currentUser.uid);
    if (!matched || matched.isActive === false) {
      setCurrentUser(null);
      return;
    }

    const permsChanged = JSON.stringify(matched.permissions) !== JSON.stringify(currentUser.permissions);
    if (
      matched.name !== currentUser.name ||
      matched.email !== currentUser.email ||
      matched.role !== currentUser.role ||
      (matched.designation || '') !== (currentUser.designation || '') ||
      (matched.branchId || '') !== (currentUser.branchId || '') ||
      (matched.linkedDoctorId || '') !== (currentUser.linkedDoctorId || '') ||
      (matched.linkedPatientId || '') !== (currentUser.linkedPatientId || '') ||
      Boolean(matched.mustChangePassword) !== Boolean(currentUser.mustChangePassword) ||
      permsChanged
    ) {
      setCurrentUser(matched);
    }
  }, [staffUsers, staffLoaded, currentUser]);
  // Patients Actions
  const addPatient = async (patient: Omit<Patient, 'id' | 'registeredAt'>) => {
    const normalizedPhone = normalizePhoneNumber(patient.phone);
    if (normalizedPhone) {
      const existing = findPatientByPhone(patients, patient.phone);
      if (existing) {
        const err = new Error(
          language === 'bn'
            ? `এই মোবাইল নম্বর (${existing.phone}) দিয়ে ইতিমধ্যেই "${existing.name}"-এর প্রোফাইল তৈরি আছে। নতুন প্রোফাইল তৈরি না করে বিদ্যমান প্রোফাইলটি ব্যবহার করুন।`
            : `A unified profile for "${existing.name}" already exists with phone ${existing.phone}. Open the existing profile instead of creating a duplicate.`
        ) as Error & { code?: string; existingPatientId?: string };
        err.code = 'EXISTING_PATIENT_PHONE';
        err.existingPatientId = existing.id;
        throw err;
      }
    }

    const docRef = await addDoc(collection(db, 'patients'), {
      ...patient,
      phone: patient.phone.trim(),
      normalizedPhone,
      patientCode: patient.patientCode || generateDocCode('PAT'),
      branchId: patient.branchId || activeBranchId || currentUser?.branchId || 'branch_main',
      registeredAt: getTodayLocalDate(),
      createdBy: currentUser?.uid || 'anonymous',
      createdByName: currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updatePatient = async (id: string, patient: Partial<Patient>) => {
    const docRef = doc(db, 'patients', id);
    const payload: Partial<Patient> = { ...patient };
    if (typeof patient.phone === 'string') {
      const trimmed = patient.phone.trim();
      const duplicate = findPatientByPhone(patients, trimmed, id);
      if (duplicate) {
        const err = new Error(
          language === 'bn'
            ? `এই মোবাইল নম্বর (${duplicate.phone}) ইতিমধ্যেই "${duplicate.name}"-এর প্রোফাইলে ব্যবহৃত হয়েছে।`
            : `Phone ${duplicate.phone} is already linked to "${duplicate.name}".`
        ) as Error & { code?: string; existingPatientId?: string };
        err.code = 'EXISTING_PATIENT_PHONE';
        err.existingPatientId = duplicate.id;
        throw err;
      }
      payload.phone = trimmed;
      payload.normalizedPhone = normalizePhoneNumber(trimmed);
    }
    await updateDoc(docRef, payload);
  };

  const deletePatient = async (id: string) => {
    await deleteDoc(doc(db, 'patients', id));
  };

  // Appointments Actions
  const addAppointment = async (appointment: Omit<Appointment, 'id'>) => {
    const docRef = await addDoc(collection(db, 'appointments'), appointment);
    return docRef.id;
  };

  const updateAppointment = async (id: string, appointment: Partial<Appointment>) => {
    const docRef = doc(db, 'appointments', id);
    await updateDoc(docRef, appointment);
  };

  const deleteAppointment = async (id: string) => {
    await deleteDoc(doc(db, 'appointments', id));
  };

  // Treatments Actions
  const addTreatment = async (treatment: Omit<Treatment, 'id' | 'date'>) => {
    const docRef = await addDoc(collection(db, 'treatments'), {
      ...treatment,
      branchId: treatment.branchId || (activeBranchId !== 'all' ? activeBranchId : currentUser?.branchId) || 'branch_main',
      doctorId: treatment.doctorId || currentUser?.linkedDoctorId || '',
      date: getTodayLocalDate(),
      performedBy: treatment.performedBy || currentUser?.uid || 'anonymous',
      performedByName: treatment.performedByName || currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updateTreatment = async (id: string, treatment: Partial<Treatment>) => {
    const docRef = doc(db, 'treatments', id);
    await updateDoc(docRef, treatment);
  };

  const deleteTreatment = async (id: string) => {
    await deleteDoc(doc(db, 'treatments', id));
  };

  // Prescriptions Actions
  const addPrescription = async (prescription: Omit<Prescription, 'id' | 'date'>) => {
    const docRef = await addDoc(collection(db, 'prescriptions'), {
      ...prescription,
      branchId: prescription.branchId || (activeBranchId !== 'all' ? activeBranchId : currentUser?.branchId) || 'branch_main',
      doctorId: prescription.doctorId || currentUser?.linkedDoctorId || currentUser?.uid || '',
      date: getTodayLocalDate(),
      doctorName: prescription.doctorName || currentUser?.name || 'Doctor'
    });
    return docRef.id;
  };

  const updatePrescription = async (id: string, prescription: Partial<Prescription>) => {
    const docRef = doc(db, 'prescriptions', id);
    await updateDoc(docRef, prescription);
  };

  const deletePrescription = async (id: string) => {
    await deleteDoc(doc(db, 'prescriptions', id));
  };

  // Staff / Assistants / Other Users Management (Created by Super Admin)
  const addStaffUser = async (user: Omit<UserProfile, 'createdAt'> & { password?: string }) => {
    const cleanEmail = user.email.toLowerCase().trim();
    const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
    if (!existingSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট তৈরি করা হয়েছে!'
          : 'An account with this email address already exists!'
      );
    }

    const cleanUid = user.uid || `staff_${Date.now()}`;
    const passwordHash = await hashPassword(user.password || '123456');

    await setDoc(doc(db, 'users', cleanUid), {
      uid: cleanUid,
      name: user.name.trim(),
      email: cleanEmail,
      passwordHash,
      role: user.role,
      designation: user.designation?.trim() || '',
      branchId: user.branchId || 'branch_main',
      allowedBranchIds: user.allowedBranchIds || [],
      linkedDoctorId: user.linkedDoctorId || '',
      linkedPatientId: user.linkedPatientId || '',
      isActive: user.isActive !== false,
      mustChangePassword: Boolean(user.mustChangePassword),
      createdBy: currentUser?.name || currentUser?.uid || 'Super Admin',
      permissions: user.permissions,
      createdAt: new Date().toISOString()
    });
  };

  const updateStaffUser = async (id: string, user: Partial<UserProfile & { password?: string }>) => {
    const docRef = doc(db, 'users', id);
    const updates: any = { ...user };
    if (user.email) {
      const cleanEmail = user.email.toLowerCase().trim();
      const existingSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
      const conflict = existingSnap.docs.find((d) => d.id !== id);
      if (conflict) {
        throw new Error(
          language === 'bn'
            ? 'এই ইমেইলটি অন্য একজন ইউজার ব্যবহার করছেন!'
            : 'This email is already assigned to another user!'
        );
      }
      updates.email = cleanEmail;
    }
    if (user.password && user.password.trim() !== '') {
      updates.passwordHash = await hashPassword(user.password);
      updates.password = deleteField();
    } else {
      delete updates.password;
    }
    await updateDoc(docRef, updates);
  };

  const deleteStaffUser = async (id: string) => {
    await deleteDoc(doc(db, 'users', id));
  };

  const recordLoginActivity = async (entry: Omit<LoginActivityRecord, 'id' | 'timestamp'>) => {
    try {
      const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'login_activity', id), {
        ...entry,
        timestamp: new Date().toISOString(),
      });
    } catch (e) {
      console.warn('Could not log login activity:', e);
    }
  };

  // Authenticate Super Admin or Super Admin-created Users against Firestore users collection
  const loginUser = async (email: string, password: string, portal: 'admin' | 'staff' = 'staff'): Promise<UserProfile> => {
    const lowerEmail = email.toLowerCase().trim();
    const userQuery = query(collection(db, 'users'), where('email', '==', lowerEmail));
    const snapshot = await getDocs(userQuery);

    if (snapshot.empty) {
      await recordLoginActivity({
        userId: 'unknown',
        userName: lowerEmail,
        userEmail: lowerEmail,
        role: 'unknown',
        portal,
        status: 'Failed',
        reason: 'Email not found',
      });
      throw new Error(
        language === 'bn'
          ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়!'
          : 'Incorrect email or password!'
      );
    }

    let matchedDoc: { id: string; data: any } | null = null;
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      const verification = await verifyPassword(password, data.passwordHash, data.password);
      if (verification.valid) {
        matchedDoc = { id: docSnap.id, data: { ...data, _needsMigration: verification.needsMigration } };
        break;
      }
    }

    if (!matchedDoc) {
      await recordLoginActivity({
        userId: snapshot.docs[0].id,
        userName: snapshot.docs[0].data()?.name || lowerEmail,
        userEmail: lowerEmail,
        role: snapshot.docs[0].data()?.role || 'unknown',
        portal,
        status: 'Failed',
        reason: 'Invalid password',
      });
      throw new Error(
        language === 'bn'
          ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়!'
          : 'Incorrect email or password!'
      );
    }

    const foundUser = matchedDoc.data;

    if (foundUser.isActive === false) {
      await recordLoginActivity({
        userId: matchedDoc.id,
        userName: foundUser.name || lowerEmail,
        userEmail: lowerEmail,
        role: foundUser.role || 'unknown',
        portal,
        status: 'Blocked',
        reason: 'Account suspended',
      });
      throw new Error(
        language === 'bn'
          ? 'আপনার অ্যাকাউন্টটি সুপার অ্যাডমিন দ্বারা স্থগিত (Suspended) করা হয়েছে। অনুগ্রহ করে সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।'
          : 'Your account has been suspended by the Super Admin. Please contact your administrator.'
      );
    }

    if (portal === 'admin' && foundUser.role !== 'admin') {
      await recordLoginActivity({
        userId: matchedDoc.id,
        userName: foundUser.name || lowerEmail,
        userEmail: lowerEmail,
        role: foundUser.role || 'unknown',
        portal,
        status: 'Blocked',
        reason: 'Staff account attempted Admin portal',
      });
      const err: any = new Error(
        language === 'bn'
          ? 'এই অ্যাকাউন্টটি সুপার অ্যাডমিন কর্তৃক তৈরি স্টাফ/ডক্টর অ্যাকাউন্ট। অনুগ্রহ করে "ইউজার / স্টাফ লগইন" পোর্টাল থেকে লগইন করুন।'
          : 'This account was created by the Super Admin. Please sign in through the "Staff / User Login" portal.'
      );
      err.code = 'USE_STAFF_PORTAL';
      throw err;
    }

    const loginTimestamp = new Date().toISOString();
    try {
      const updatePayload: any = { lastLoginAt: loginTimestamp };
      if (foundUser._needsMigration) {
        updatePayload.passwordHash = await hashPassword(password);
        updatePayload.password = deleteField();
      }
      await updateDoc(doc(db, 'users', matchedDoc.id), updatePayload);
    } catch (e) {
      console.warn('Could not update login metadata:', e);
    }

    await recordLoginActivity({
      userId: matchedDoc.id,
      userName: foundUser.name,
      userEmail: foundUser.email,
      role: foundUser.role,
      portal,
      status: 'Success',
    });

    const profile: UserProfile = {
      uid: matchedDoc.id,
      name: foundUser.name,
      email: foundUser.email,
      role: foundUser.role,
      designation: foundUser.designation || '',
      branchId: foundUser.branchId || '',
      allowedBranchIds: Array.isArray(foundUser.allowedBranchIds) ? foundUser.allowedBranchIds : [],
      linkedDoctorId: foundUser.linkedDoctorId || '',
      linkedPatientId: foundUser.linkedPatientId || '',
      isActive: foundUser.isActive !== false,
      mustChangePassword: Boolean(foundUser.mustChangePassword),
      createdBy: foundUser.createdBy || '',
      lastLoginAt: loginTimestamp,
      permissions: foundUser.permissions,
      createdAt: foundUser.createdAt
    };

    setCurrentUser(profile);
    return profile;
  };

  // First-time Super Admin registration (locked once a Super Admin exists)
  const registerDoctor = async (name: string, email: string, password: string, clinicName?: string): Promise<UserProfile> => {
    const existingAdminSnap = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
    if (!existingAdminSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'সুপার অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যেই তৈরি করা আছে! নতুন স্টাফ বা ডক্টর অ্যাকাউন্ট শুধুমাত্র সুপার অ্যাডমিন ভেতর থেকে তৈরি করতে পারবেন।'
          : 'A Super Admin account is already configured. New staff/user accounts must be created by the Super Admin inside Staff Management.'
      );
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingEmailSnap = await getDocs(query(collection(db, 'users'), where('email', '==', cleanEmail)));
    if (!existingEmailSnap.empty) {
      throw new Error(
        language === 'bn'
          ? 'এই ইমেইল দিয়ে ইতিমধ্যেই একটি অ্যাকাউন্ট রয়েছে!'
          : 'An account with this email already exists!'
      );
    }

    const cleanUid = `admin_${Date.now()}`;
    const passwordHash = await hashPassword(password);
    const createdAt = new Date().toISOString();

    const profile: UserProfile = {
      uid: cleanUid,
      name: name.trim(),
      email: cleanEmail,
      role: 'admin',
      designation: 'Super Admin',
      isActive: true,
      mustChangePassword: false,
      createdBy: 'Self Setup',
      lastLoginAt: createdAt,
      permissions: {
        canManagePatients: true,
        canManageAppointments: true,
        canManageTreatments: true,
        canManagePrescriptions: true,
        canManageStaff: true,
        canManageTransactions: true,
        canManageSettings: true
      },
      createdAt
    };

    await setDoc(doc(db, 'users', cleanUid), {
      ...profile,
      passwordHash
    });

    if (clinicName && clinicName.trim()) {
      try {
        await setDoc(doc(db, 'settings', 'global'), {
          clinicName: clinicName.trim(),
          doctorName: name.trim()
        }, { merge: true });
      } catch (e) {
        console.warn('Could not sync clinicName on setup:', e);
      }
    }

    setCurrentUser(profile);
    return profile;
  };

  const changeOwnPassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    if (!currentUser) {
      throw new Error(language === 'bn' ? 'আপনি লগইন অবস্থায় নেই!' : 'You are not signed in.');
    }
    const userDocRef = doc(db, 'users', currentUser.uid);
    const userSnap = await getDoc(userDocRef);
    if (!userSnap.exists()) {
      throw new Error(language === 'bn' ? 'ইউজার প্রোফাইল পাওয়া যায়নি!' : 'User profile not found.');
    }

    const data = userSnap.data();
    const verification = await verifyPassword(currentPassword, data.passwordHash, data.password);
    if (!verification.valid) {
      throw new Error(
        language === 'bn' ? 'বর্তমান পাসওয়ার্ড সঠিক নয়!' : 'Current password is incorrect!'
      );
    }

    const newHash = await hashPassword(newPassword);
    await updateDoc(userDocRef, {
      passwordHash: newHash,
      password: deleteField(),
      mustChangePassword: false
    });

    setCurrentUser({
      ...currentUser,
      mustChangePassword: false
    });
  };

  const updateClinicSettings = async (updates: Partial<ClinicSettings>) => {
    const docRef = doc(db, 'settings', 'global');
    await setDoc(docRef, updates, { merge: true });
  };

  const addTransaction = async (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
    const cleanId = `tx_${Date.now()}`;
    await setDoc(doc(db, 'transactions', cleanId), {
      ...tx,
      createdAt: new Date().toISOString()
    });
    return cleanId;
  };

  const deleteTransaction = async (id: string) => {
    await deleteDoc(doc(db, 'transactions', id));
  };

  const logoutUser = () => {
    setCurrentUser(null);
  };

  // Clinical Logs & Cleared Fees Transactional Wrappers
  const createClinicalLog = (input: CreateClinicalLogInput) =>
    createClinicalTreatmentLogTx(currentUser, input);

  const updateClinicalLog = (logId: string, updates: Partial<ClinicalTreatmentLog>, amendmentReason?: string) =>
    updateClinicalTreatmentLogTx(currentUser, logId, updates, amendmentReason);

  const addTreatmentAttachment = (input: Omit<TreatmentLogAttachment, 'id' | 'uploadedBy' | 'uploadedByName' | 'createdAt'>) =>
    addTreatmentAttachmentTx(currentUser, input);

  const createFeeForTreatmentLog = (input: {
    treatmentLogId: string;
    totalFee: number;
    discount?: number;
    discountReason?: string;
    dueDate?: string;
    createInvoice?: boolean;
    paymentNotes?: string;
  }) => createFeeForTreatmentLogTx(currentUser, input);

  const generateInvoiceForFees = (params: { patientId: string; feeIds: string[]; dueDate?: string; notes?: string }) =>
    generateInvoiceForFeesTx(currentUser, params);

  const recordTreatmentPayment = (input: {
    treatmentFeeId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    transactionReference: string;
    paymentDate?: string;
    paymentNotes?: string;
    isAdvance?: boolean;
  }) => recordTreatmentPaymentTx(currentUser, input);

  const verifyOrRejectPayment = (params: { paymentId: string; decision: 'Verified' | 'Rejected'; verificationNotes?: string }) =>
    verifyOrRejectPaymentTx(currentUser, params);

  const applyFeeDiscountOrAdjustment = (params: {
    treatmentFeeId: string;
    newDiscount?: number;
    newTotalFee?: number;
    newDueDate?: string;
    reason: string;
  }) => applyFeeDiscountOrAdjustmentTx(currentUser, params);

  const approveFeeWaiver = (params: { treatmentFeeId: string; waivedAmount: number; reason: string }) =>
    approveFeeWaiverTx(currentUser, params);

  const approvePaymentRefund = (params: {
    treatmentFeeId: string;
    paymentId?: string;
    refundAmount: number;
    refundMethod: PaymentMethod;
    reason: string;
    restoreBalance: boolean;
  }) => approvePaymentRefundTx(currentUser, params);

  // Multi-Doctor & Clinic Operations Action Wrappers
  const saveBranch = (input: Omit<ClinicBranch, 'id' | 'createdAt'> & { id?: string }) =>
    ops.saveBranchTx(currentUser, input);
  const registerDoctorAccount = (input: Parameters<typeof ops.registerDoctorAccountTx>[1]) =>
    ops.registerDoctorAccountTx(currentUser, input);
  const updateDoctorProfile = (doctorId: string, updates: Partial<DoctorProfile>) =>
    ops.updateDoctorProfileTx(currentUser, doctorId, updates);
  const deleteDoctorProfile = (doctorId: string) =>
    ops.deleteDoctorProfileTx(currentUser, doctorId);
  const recordDoctorAttendance = (params: { doctor: DoctorProfile; branchId: string; mode: 'check_in' | 'check_out' | 'manual_status'; manualStatus?: AttendanceStatus; notes?: string }) =>
    ops.recordDoctorAttendanceTx(currentUser, params);
  const submitDoctorLeave = (input: Omit<DoctorLeaveRequest, 'id' | 'status' | 'createdAt'>) =>
    ops.submitDoctorLeaveTx(currentUser, input, appointments);
  const reviewDoctorLeave = (leave: DoctorLeaveRequest, decision: 'Approved' | 'Rejected', reviewNotes: string) =>
    ops.reviewDoctorLeaveTx(currentUser, leave, decision, reviewNotes, appointments);
  const addClinicHoliday = (input: { title: string; date: string; branchId?: string; notes?: string }) =>
    ops.addClinicHolidayTx(currentUser, input);
  const deleteClinicHoliday = async (id: string) => {
    await deleteDoc(doc(db, 'clinic_holidays', id));
  };
  const saveDoctorCommissionRule = (input: Parameters<typeof ops.saveDoctorCommissionRuleTx>[1]) =>
    ops.saveDoctorCommissionRuleTx(currentUser, input);
  const recordManualCommissionAdjustment = (params: Parameters<typeof ops.recordManualCommissionAdjustmentTx>[1]) =>
    ops.recordManualCommissionAdjustmentTx(currentUser, params);
  const accrueMonthlySalary = (params: { doctor: DoctorProfile; rule: DoctorCommissionRule; periodMonth: string }) =>
    ops.accrueMonthlySalaryTx(currentUser, params);
  const markCommissionPayout = (ledgerIds: string[], payoutRef: string) =>
    ops.markCommissionPayoutTx(currentUser, ledgerIds, payoutRef);
  const assignPatientDoctor = (input: Omit<PatientDoctorAssignment, 'id' | 'assignedById' | 'assignedByName' | 'assignedAt'>) =>
    ops.assignPatientDoctorTx(currentUser, input);
  const createDoctorReferral = (input: Omit<DoctorReferral, 'id' | 'referralCode' | 'createdAt'>) =>
    ops.createDoctorReferralTx(currentUser, input);
  const updateReferralStatus = (referralId: string, status: DoctorReferral['status'], handoverNotes?: string) =>
    ops.updateReferralStatusTx(currentUser, referralId, status, handoverNotes);
  const addTreatmentCollaborator = (input: Omit<TreatmentCollaborator, 'id' | 'createdAt'>) =>
    ops.addTreatmentCollaboratorTx(currentUser, input);
  const saveRoom = (input: Omit<ClinicRoom, 'id' | 'createdAt'> & { id?: string }) =>
    ops.saveRoomTx(currentUser, input);
  const saveDentalChair = (input: Omit<DentalChair, 'id' | 'createdAt'> & { id?: string }) =>
    ops.saveDentalChairTx(currentUser, input);
  const saveEquipment = (input: Omit<ClinicEquipment, 'id' | 'createdAt'> & { id?: string }) =>
    ops.saveEquipmentTx(currentUser, input);
  const saveTechnician = (input: Omit<TechnicianProfile, 'id' | 'createdAt'> & { id?: string }) =>
    ops.saveTechnicianTx(currentUser, input);
  const createMaintenanceTicket = (input: Parameters<typeof ops.createMaintenanceTicketTx>[1]) =>
    ops.createMaintenanceTicketTx(currentUser, input);
  const updateMaintenanceTicket = (ticket: MaintenanceTicket, updates: Parameters<typeof ops.updateMaintenanceTicketTx>[2]) =>
    ops.updateMaintenanceTicketTx(currentUser, ticket, updates);
  const savePharmacyItem = (input: Omit<PharmacyItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) =>
    ops.savePharmacyItemTx(currentUser, input);
  const dispensePharmacyStock = (item: PharmacyItem, quantityDelta: number) =>
    ops.dispensePharmacyStockTx(currentUser, item, quantityDelta);
  const dispatchClinicNotification = (params: Omit<Parameters<typeof ops.dispatchClinicNotificationTx>[0], 'notificationSettings'>) =>
    ops.dispatchClinicNotificationTx({ ...params, notificationSettings });
  const retryNotification = (notif: ClinicNotification) =>
    ops.retryNotificationTx(currentUser, notif, notificationSettings);
  const markNotificationRead = async (notifId: string) => {
    if (!currentUser) return;
    const target = notifications.find((n) => n.id === notifId);
    const prev = Array.isArray(target?.isReadBy) ? target.isReadBy : [];
    if (prev.includes(currentUser.uid)) return;
    await updateDoc(doc(db, 'notifications', notifId), {
      isReadBy: [...prev, currentUser.uid],
    });
  };
  const deleteNotification = (notificationId: string) =>
    ops.deleteNotificationTx(currentUser, notificationId);
  const deleteNotificationsBatch = (notificationIds: string[]) =>
    ops.deleteNotificationsBatchTx(currentUser, notificationIds);
  const updateNotificationSettings = (updates: Partial<NotificationSettings>) =>
    ops.updateNotificationSettingsTx(currentUser, updates);
  const createBackupSnapshot = (backupType?: BackupRecord['backupType']) =>
    ops.generateClinicBackupSnapshot(currentUser, backupType);
  const restoreFromBackupJson = (rawJson: string, dryRunOnly: boolean) =>
    ops.verifyAndRestoreClinicBackup(currentUser, rawJson, dryRunOnly);

  return (
    <AppContext.Provider value={{
      language,
      setLanguage,
      currentUser,
      setCurrentUser,
      activeBranchId,
      setActiveBranchId: handleSetActiveBranchId,
      patients,
      appointments,
      treatments,
      prescriptions,
      staffUsers,
      transactions,
      clinicSettings,
      loading,
      hasSuperAdmin,
      clinicalLogs,
      treatmentAttachments,
      treatmentFees,
      invoices,
      invoiceItems,
      payments,
      paymentVerifications,
      refunds,
      feeWaivers,
      feeAdjustments,
      auditLogs,
      branches,
      doctors,
      doctorLeaves,
      clinicHolidays,
      doctorAttendance,
      commissionRules,
      commissionLedger,
      patientAssignments,
      doctorReferrals,
      treatmentCollaborators,
      rooms,
      dentalChairs,
      equipment,
      technicians,
      maintenanceTickets,
      maintenanceExpenses,
      pharmacyItems,
      notifications,
      notificationSettings,
      loginActivity,
      systemAuditLogs,
      backupRecords,
      t,
      addPatient,
      updatePatient,
      deletePatient,
      addAppointment,
      updateAppointment,
      deleteAppointment,
      addTreatment,
      updateTreatment,
      deleteTreatment,
      addPrescription,
      updatePrescription,
      deletePrescription,
      addStaffUser,
      updateStaffUser,
      deleteStaffUser,
      addTransaction,
      deleteTransaction,
      updateClinicSettings,
      createClinicalLog,
      updateClinicalLog,
      addTreatmentAttachment,
      createFeeForTreatmentLog,
      generateInvoiceForFees,
      recordTreatmentPayment,
      verifyOrRejectPayment,
      applyFeeDiscountOrAdjustment,
      approveFeeWaiver,
      approvePaymentRefund,
      saveBranch,
      registerDoctorAccount,
      updateDoctorProfile,
      deleteDoctorProfile,
      recordDoctorAttendance,
      submitDoctorLeave,
      reviewDoctorLeave,
      addClinicHoliday,
      deleteClinicHoliday,
      saveDoctorCommissionRule,
      recordManualCommissionAdjustment,
      accrueMonthlySalary,
      markCommissionPayout,
      assignPatientDoctor,
      createDoctorReferral,
      updateReferralStatus,
      addTreatmentCollaborator,
      saveRoom,
      saveDentalChair,
      saveEquipment,
      saveTechnician,
      createMaintenanceTicket,
      updateMaintenanceTicket,
      savePharmacyItem,
      dispensePharmacyStock,
      dispatchClinicNotification,
      retryNotification,
      markNotificationRead,
      deleteNotification,
      deleteNotificationsBatch,
      updateNotificationSettings,
      createBackupSnapshot,
      restoreFromBackupJson,
      loginUser,
      registerDoctor,
      changeOwnPassword,
      logoutUser
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
