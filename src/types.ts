export type Language = 'bn' | 'en';

export type UserRole =
  | 'admin'
  | 'clinic_admin'
  | 'doctor'
  | 'receptionist'
  | 'accountant'
  | 'assistant'
  | 'pharmacist'
  | 'maintenance_manager'
  | 'technician'
  | 'patient';

export interface UserPermissions {
  canManagePatients: boolean;
  canManageAppointments: boolean;
  canManageTreatments: boolean;
  canManagePrescriptions: boolean;
  canManageStaff: boolean;
  canManageTransactions?: boolean;
  canManageSettings?: boolean;
  // Clinical Treatment Logs & Cleared Fees Module Permissions
  canViewClinicalLogs?: boolean;
  canRecordPayments?: boolean;
  canVerifyPayments?: boolean;
  canApproveDiscountsWaivers?: boolean;
  canManageRefunds?: boolean;
  canViewFinancialReports?: boolean;
  canViewAuditLogs?: boolean;
  // Multi-Doctor & Clinic Operations Permissions
  canManageDoctors?: boolean;
  canManageDoctorSchedules?: boolean;
  canManageCommissions?: boolean;
  canManageRoomsChairs?: boolean;
  canManageEquipmentMaintenance?: boolean;
  canManagePharmacy?: boolean;
  canManageBranches?: boolean;
  canOverrideScheduling?: boolean;
  canManageSystemAdmin?: boolean;
  canViewConfidentialClinicalNotes?: boolean;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  designation?: string;
  branchId?: string;
  allowedBranchIds?: string[];
  linkedDoctorId?: string;
  linkedPatientId?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
  createdBy?: string;
  lastLoginAt?: string;
  permissions: UserPermissions;
  createdAt: string;
}

export interface Patient {
  id: string;
  patientCode?: string; // e.g., PAT-00125
  name: string;
  age: number;
  gender: string;
  phone: string;
  normalizedPhone?: string;
  address?: string;
  medicalHistory: string[];
  allergies?: string;
  dentalHistory?: string;
  bloodGroup?: string;
  primaryDoctorId?: string;
  primaryDoctorName?: string;
  branchId?: string;
  registeredAt: string;
  createdBy: string;
  createdByName?: string;
}

export interface TreatmentPaymentEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod | string;
  note?: string;
  receivedById?: string;
  receivedByName?: string;
  recordedAt: string;
}

export interface Treatment {
  id: string;
  patientId: string;
  patientName: string;
  treatmentName: string;
  category?: string;
  toothNumber?: string; // e.g., "18", "Upper Left", etc.
  notes?: string;
  cost: number;
  paidAmount: number;
  ledgerSyncedAmount?: number; // Portion of paidAmount already recorded as dated income transaction(s)
  paymentMethod?: PaymentMethod | string;
  paymentHistory?: TreatmentPaymentEntry[];
  status: 'Planned' | 'In Progress' | 'Completed' | (string & {});
  date: string;
  performedBy: string;
  performedByName?: string;
  branchId?: string;
  doctorId?: string;
  doctorName?: string;
}

export type AppointmentBookingSource =
  | 'Reception'
  | 'Walk-in'
  | 'Emergency'
  | 'Doctor Follow-up'
  | 'Patient Portal';

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  doctorId?: string;
  doctorName?: string;
  specialization?: string;
  branchId?: string;
  branchName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (start time)
  endTime?: string; // HH:MM
  durationMinutes?: number;
  roomId?: string;
  roomName?: string;
  chairId?: string;
  chairName?: string;
  purpose: string;
  status: 'Scheduled' | 'Checked-In' | 'In Chair' | 'Completed' | 'Cancelled' | 'Waitlist';
  bookingSource?: AppointmentBookingSource;
  bookedById?: string;
  bookedByName?: string;
  checkedInAt?: string;
  isEmergency?: boolean;
  isWalkIn?: boolean;
  overrideReason?: string;
  overriddenBy?: string;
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
  patientPhone?: string;
  patientAge: number;
  patientGender: string;
  date: string;
  symptoms?: string;
  diagnosis?: string;
  medicines: Medicine[];
  advices?: string;
  notes?: string;
  doctorId?: string;
  doctorName?: string;
  branchId?: string;
  currentTreatment?: string;
  futurePlan?: string;
  nextAppointmentDate?: string;
  nextAppointmentTime?: string;
  nextAppointmentId?: string;
}

export interface PresetMedicine {
  name: string;
  dosage: string;
  duration: string;
  instructions: string;
  category: string;
}

export interface TreatmentPresetItem {
  id: string;
  en: string;
  bn: string;
  defaultCost: number;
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
  treatmentStatuses?: string[];
  paymentMethods?: string[];
  quickTreatmentPresets?: TreatmentPresetItem[];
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
  paymentMethod?: PaymentMethod | string;
  relatedId?: string; // treatmentId or patientId or treatmentFeeId
  treatmentId?: string;
  patientId?: string;
  patientName?: string;
  branchId?: string;
  doctorId?: string;
  recordedBy: string;
  recordedByName?: string;
  createdAt: string;
}

// =========================================================================
// CLINICAL TREATMENT LOGS & CLEARED FEES MANAGEMENT MODULE TYPES
// =========================================================================

export type ClinicalTreatmentStatus =
  | 'Planned'
  | 'Pending'
  | 'In Progress'
  | 'Completed'
  | 'On Hold'
  | 'Cancelled';

export type PaymentStatus =
  | 'UNPAID'
  | 'PARTIALLY PAID'
  | 'PAID / CLEARED'
  | 'OVERDUE'
  | 'WAIVED'
  | 'REFUNDED'
  | 'PENDING VERIFICATION';

export type PaymentMethod =
  | 'Cash'
  | 'bKash'
  | 'Nagad'
  | 'Card'
  | 'Bank Transfer'
  | 'Other';

export type AttachmentType =
  | 'before_image'
  | 'after_image'
  | 'xray'
  | 'lab_report'
  | 'consent_form'
  | 'other';

export interface DoctorApprovalStamp {
  approved: boolean;
  approvedById?: string;
  approvedByName?: string;
  signatureText?: string;
  approvedAt?: string;
}

export interface TreatmentAmendmentEntry {
  amendedAt: string;
  amendedById: string;
  amendedByName: string;
  reason: string;
  changesSummary: string;
}

export interface ClinicalTreatmentLog {
  id: string;
  logNumber: string; // e.g., TL-20261216-1234
  patientId: string;
  patientName: string;
  patientPhone?: string;
  treatmentDate: string; // YYYY-MM-DD
  appointmentId?: string;
  appointmentRef?: string;
  dentistId: string;
  dentistName: string;
  assistantId?: string;
  assistantName?: string;
  toothNumbers: string[]; // FDI e.g. ["16", "17"]
  toothNumberDisplay?: string;
  treatmentCategory: string;
  treatmentName: string;
  clinicalDiagnosis?: string;
  toothCondition?: string;
  treatmentProcedure?: string;
  materialsUsed?: string;
  anesthesiaDetails?: string;
  clinicalObservations?: string;
  treatmentNotes?: string;
  postTreatmentInstructions?: string;
  followUpDate?: string;
  treatmentStatus: ClinicalTreatmentStatus;
  doctorApproval?: DoctorApprovalStamp;
  isFinalized?: boolean;
  amendmentHistory?: TreatmentAmendmentEntry[];
  attachmentCount?: number;
  branchId?: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TreatmentLogAttachment {
  id: string;
  treatmentLogId: string;
  patientId: string;
  title: string;
  attachmentType: AttachmentType;
  fileName?: string;
  mimeType?: string;
  url: string;
  notes?: string;
  uploadedBy: string;
  uploadedByName?: string;
  createdAt: string;
}

export interface TreatmentFee {
  id: string;
  feeNumber: string; // e.g., FEE-20261216-1234
  patientId: string;
  patientName: string;
  patientPhone?: string;
  treatmentLogId: string;
  treatmentName: string;
  treatmentCategory?: string;
  treatmentDate: string;
  dentistId: string;
  dentistName: string;
  invoiceId?: string;
  invoiceNumber?: string;
  totalFee: number;
  discount: number;
  discountReason?: string;
  discountApprovedBy?: string;
  finalPayable: number; // totalFee - discount
  verifiedPaidAmount: number;
  pendingVerificationAmount?: number;
  refundedAmount?: number;
  applicableRefundAdjustment?: number;
  waivedAmount?: number;
  outstandingBalance: number;
  paymentStatus: PaymentStatus;
  dueDate?: string;
  lastPaymentMethod?: PaymentMethod | string;
  lastTransactionRef?: string;
  lastPaymentDate?: string;
  verificationStatus?: 'Unverified' | 'Pending Verification' | 'Verified' | 'Rejected';
  clearanceDate?: string;
  clearedById?: string;
  clearedByName?: string;
  authorizedStaffName?: string;
  paymentNotes?: string;
  branchId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  dentistId?: string;
  dentistName?: string;
  issueDate: string;
  dueDate?: string;
  subtotal: number;
  discountTotal: number;
  finalPayable: number;
  verifiedPaid: number;
  pendingAmount?: number;
  refundedAmount?: number;
  waivedAmount?: number;
  outstandingBalance: number;
  paymentStatus: PaymentStatus;
  clearanceDate?: string;
  notes?: string;
  isFinalized?: boolean;
  branchId?: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  invoiceNumber?: string;
  patientId: string;
  treatmentLogId: string;
  treatmentFeeId: string;
  description: string;
  toothNumbers?: string;
  unitFee: number;
  discount: number;
  netAmount: number;
  createdAt: string;
}

export interface Payment {
  id: string;
  receiptNumber: string;
  patientId: string;
  patientName: string;
  treatmentLogId?: string;
  treatmentFeeId: string;
  invoiceId?: string;
  invoiceNumber?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  paymentDate: string;
  paymentNotes?: string;
  verificationStatus: 'Pending Verification' | 'Verified' | 'Rejected';
  isAdvance?: boolean;
  recordedById: string;
  recordedByName?: string;
  verifiedById?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  rejectedReason?: string;
  branchId?: string;
  createdAt: string;
}

export interface PaymentVerification {
  id: string;
  paymentId: string;
  treatmentFeeId: string;
  invoiceId?: string;
  patientId: string;
  patientName?: string;
  amount: number;
  paymentMethod?: string;
  transactionReference?: string;
  status: 'Verified' | 'Rejected';
  verifiedById: string;
  verifiedByName: string;
  verificationNotes?: string;
  verifiedAt: string;
}

export interface Refund {
  id: string;
  refundReference: string;
  patientId: string;
  patientName?: string;
  treatmentFeeId: string;
  treatmentLogId?: string;
  invoiceId?: string;
  paymentId?: string;
  refundAmount: number;
  refundMethod?: PaymentMethod | string;
  reason: string;
  restoreBalance?: boolean;
  approvedById: string;
  approvedByName: string;
  refundDate: string;
  createdAt: string;
}

export interface FeeWaiver {
  id: string;
  waiverCode: string;
  patientId: string;
  patientName?: string;
  treatmentFeeId: string;
  treatmentLogId?: string;
  invoiceId?: string;
  waivedAmount: number;
  reason: string;
  approvedById: string;
  approvedByName: string;
  approvedAt: string;
}

export interface FeeAdjustment {
  id: string;
  treatmentFeeId: string;
  invoiceId?: string;
  patientId: string;
  adjustmentType: 'discount' | 'fee_correction' | 'due_date_extension' | 'reversal';
  previousValue?: string;
  newValue?: string;
  amountDelta?: number;
  reason: string;
  approvedById: string;
  approvedByName: string;
  createdAt: string;
}

export type AuditActionType =
  | 'TREATMENT_LOG_CREATED'
  | 'TREATMENT_LOG_UPDATED'
  | 'TREATMENT_LOG_FINALIZED'
  | 'ATTACHMENT_ADDED'
  | 'FEE_CREATED'
  | 'INVOICE_CREATED'
  | 'INVOICE_MODIFIED'
  | 'PAYMENT_RECORDED'
  | 'PAYMENT_VERIFIED'
  | 'PAYMENT_REJECTED'
  | 'FEE_CLEARED'
  | 'DISCOUNT_APPROVED'
  | 'REFUND_APPROVED'
  | 'FEE_WAIVED'
  | 'ADJUSTMENT_LOGGED'
  | 'UNAUTHORIZED_ATTEMPT';

export interface PaymentAuditLog {
  id: string;
  actionType: AuditActionType;
  entityType: string;
  entityId: string;
  patientId?: string;
  patientName?: string;
  treatmentLogId?: string;
  treatmentFeeId?: string;
  invoiceId?: string;
  paymentId?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  details: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
  timestamp: string;
}

export interface Dictionary {
  [key: string]: {
    bn: string;
    en: string;
  };
}

// =========================================================================
// MULTI-DOCTOR MANAGEMENT, BRANCHES, COMPENSATION, OPERATIONS & MAINTENANCE
// =========================================================================

export interface ClinicBranch {
  id: string;
  branchCode: string; // e.g. BR-MAIN
  name: string;
  address: string;
  phone: string;
  email?: string;
  managerId?: string;
  managerName?: string;
  isMain?: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type WeekdayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

export interface DoctorDaySchedule {
  enabled: boolean;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  breakStart?: string; // HH:MM
  breakEnd?: string; // HH:MM
  branchId?: string;
  roomId?: string;
  chairId?: string;
}

export type DoctorWorkingStatus = 'Active' | 'On Leave' | 'Visiting' | 'Suspended';
export type DoctorVerificationStatus = 'Pending' | 'Verified' | 'Expired';

export interface DoctorProfile {
  id: string;
  doctorCode: string; // e.g. DOC-001
  userId: string; // linked users/{uid}
  fullName: string;
  photoUrl?: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;
  phone: string;
  email: string;
  qualifications: string; // e.g. BDS, FCPS
  specialization: string; // primary specialization
  specializations?: string[]; // multiple specializations
  experienceYears: number;
  registrationNumber: string; // BMDC etc.
  verificationStatus: DoctorVerificationStatus;
  address?: string;
  consultationFee: number;
  treatmentFeeConfig?: Record<string, number>;
  joiningDate: string;
  primaryBranchId: string;
  assignedBranchIds: string[];
  assignedRoomIds: string[];
  assignedChairIds: string[];
  workingStatus: DoctorWorkingStatus;
  accountStatus: 'Active' | 'Inactive';
  defaultSlotDurationMinutes?: number;
  weeklySchedule: Record<WeekdayKey, DoctorDaySchedule>;
  treatmentPermissions: string[]; // allowed treatment categories
  signatureStamp?: string;
  prescriptionDisplayName?: string;
  prescriptionDegree?: string;
  prescriptionSpeciality?: string;
  prescriptionReg?: string;
  prescriptionChamberName?: string;
  prescriptionChamberAddress?: string;
  prescriptionChamberPhone?: string;
  prescriptionThemeColor?: string;
  prescriptionHeaderStyle?: 'classic' | 'modern' | 'centered';
  prescriptionFooterBn?: string;
  prescriptionFooterEn?: string;
  createdAt: string;
  updatedAt?: string;
}

export type LeaveType = 'Sick Leave' | 'Personal Leave' | 'Emergency Leave' | 'Vacation';
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';

export interface DoctorLeaveRequest {
  id: string;
  doctorId: string;
  doctorName: string;
  branchId?: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
  status: LeaveStatus;
  affectedAppointmentIds?: string[];
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
}

export interface ClinicHoliday {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  branchId?: string; // empty = all branches
  notes?: string;
  createdBy: string;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Late' | 'Half Day' | 'Absent' | 'On Leave';

export interface DoctorAttendanceRecord {
  id: string;
  doctorId: string;
  doctorName: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  scheduledStart?: string;
  checkInTime?: string; // ISO or HH:MM
  checkOutTime?: string;
  status: AttendanceStatus;
  lateMinutes?: number;
  notes?: string;
  recordedById: string;
  createdAt: string;
  updatedAt?: string;
}

export type CompensationModel =
  | 'Fixed Monthly Salary'
  | 'Per Consultation Fee'
  | 'Per Treatment Fee'
  | 'Percentage-Based Commission'
  | 'Fixed Amount Per Procedure'
  | 'Custom Agreement';

export interface DoctorCommissionRule {
  id: string;
  doctorId: string;
  doctorName: string;
  model: CompensationModel;
  consultationFeeSharePercent: number; // 0..100
  treatmentCommissionPercent: number; // 0..100
  fixedMonthlySalary: number;
  fixedAmountPerProcedure: number;
  categoryOverrides?: Record<string, number>; // category -> percentage
  eligibleOn: 'verified_collection' | 'invoiced_value';
  effectiveDate: string; // YYYY-MM-DD
  paymentSchedule: 'Monthly' | 'Bi-Weekly' | 'Weekly';
  isActive: boolean;
  notes?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export type CommissionEntryType =
  | 'treatment_commission'
  | 'consultation_fee'
  | 'salary_accrual'
  | 'refund_reversal'
  | 'manual_adjustment';

export interface DoctorCommissionLedger {
  id: string;
  ledgerCode: string; // COM-...
  doctorId: string;
  doctorName: string;
  ruleId?: string;
  entryType: CommissionEntryType;
  patientId?: string;
  patientName?: string;
  treatmentLogId?: string;
  treatmentFeeId?: string;
  paymentId?: string;
  appointmentId?: string;
  branchId?: string;
  grossAmount: number;
  commissionRatePercent: number;
  doctorShare: number; // negative for reversals
  clinicShare: number;
  status: 'Earned' | 'Approved' | 'Paid' | 'Reversed';
  periodMonth: string; // YYYY-MM
  payoutDate?: string;
  payoutRef?: string;
  notes?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface PatientDoctorAssignment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialization?: string;
  assignmentRole: 'Primary Doctor' | 'Secondary Doctor' | 'Consulting Specialist';
  branchId?: string;
  notes?: string;
  isActive: boolean;
  assignedById: string;
  assignedByName: string;
  assignedAt: string;
}

export interface DoctorReferral {
  id: string;
  referralCode: string;
  patientId: string;
  patientName: string;
  fromDoctorId: string;
  fromDoctorName: string;
  toDoctorId: string;
  toDoctorName: string;
  toSpecialization: string;
  clinicalReason: string;
  handoverNotes?: string;
  priority: 'Routine' | 'Urgent' | 'Emergency';
  status: 'Pending' | 'Accepted' | 'Completed' | 'Declined';
  branchId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TreatmentCollaborator {
  id: string;
  treatmentLogId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  role: 'Primary Performer' | 'Assisting Specialist' | 'Consultant';
  responsibilityNotes: string;
  createdAt: string;
}

export type RoomType =
  | 'Consultation Room'
  | 'Dental Treatment Room'
  | 'X-ray Room'
  | 'Sterilization Area'
  | 'Laboratory Area';

export type ResourceAvailabilityStatus = 'Available' | 'Occupied' | 'Reserved' | 'Under Maintenance';

export interface ClinicRoom {
  id: string;
  assetCode: string; // e.g. RM-01
  name: string;
  roomType: RoomType;
  location: string;
  branchId: string;
  assignedDoctorIds?: string[];
  availabilityStatus: ResourceAvailabilityStatus;
  maintenanceNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DentalChair {
  id: string;
  assetCode: string; // e.g. CHR-01
  name: string;
  roomId: string;
  roomName: string;
  branchId: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  availabilityStatus: ResourceAvailabilityStatus;
  maintenanceStatus: 'Operational' | 'Needs Inspection' | 'Under Maintenance' | 'Out of Service';
  equipmentNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type EquipmentCategory =
  | 'Dental Chair'
  | 'X-ray Machine'
  | 'Autoclave'
  | 'Air Compressor'
  | 'Suction System'
  | 'Ultrasonic Scaler'
  | 'Dental Handpiece'
  | 'Sterilization Equipment'
  | 'Computer & Printer'
  | 'Networking'
  | 'Air Conditioning'
  | 'Generator'
  | 'Other';

export type EquipmentCondition = 'Excellent' | 'Good' | 'Fair' | 'Under Maintenance' | 'Out of Service';

export interface ClinicEquipment {
  id: string;
  assetId: string; // e.g. EQP-001
  name: string;
  category: EquipmentCategory;
  brand: string;
  model: string;
  serialNumber: string;
  purchaseDate: string;
  purchaseCost: number;
  warrantyExpiryDate?: string;
  supplierName?: string;
  supplierPhone?: string;
  branchId: string;
  roomId?: string;
  roomName?: string;
  chairId?: string;
  condition: EquipmentCondition;
  maintenanceIntervalDays: number;
  lastServiceDate?: string;
  nextServiceDate?: string;
  blocksBookingWhenDown: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface TechnicianProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  specialty: string;
  companyName?: string;
  userId?: string;
  isActive: boolean;
  createdAt: string;
}

export type MaintenanceTicketStatus =
  | 'Reported'
  | 'Assigned'
  | 'In Progress'
  | 'Awaiting Verification'
  | 'Completed'
  | 'Cancelled';

export interface MaintenanceTicket {
  id: string;
  ticketNumber: string; // MNT-...
  equipmentId: string;
  equipmentName: string;
  assetId: string;
  branchId: string;
  roomId?: string;
  chairId?: string;
  maintenanceType: 'Preventive' | 'Routine Inspection' | 'Repair' | 'Emergency Repair';
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  issueDescription: string;
  status: MaintenanceTicketStatus;
  reportedById: string;
  reportedByName: string;
  assignedTechnicianId?: string;
  assignedTechnicianName?: string;
  scheduledDate?: string;
  startedAt?: string;
  completedAt?: string;
  verifiedById?: string;
  verifiedByName?: string;
  workNotes?: string;
  sparePartsUsed?: string;
  repairCost: number;
  downtimeHours?: number;
  nextServiceDate?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MaintenanceExpense {
  id: string;
  ticketId: string;
  ticketNumber: string;
  equipmentId: string;
  equipmentName: string;
  branchId: string;
  amount: number;
  description: string;
  spareParts?: string;
  date: string;
  recordedById: string;
  recordedByName: string;
  createdAt: string;
}

export interface PharmacyItem {
  id: string;
  skuCode: string;
  medicineName: string;
  genericName?: string;
  category: string;
  unit: string; // Tab, Cap, Syrup, Vial
  stockQuantity: number;
  reorderLevel: number;
  unitPrice: number;
  batchNumber?: string;
  expiryDate?: string;
  supplierName?: string;
  branchId: string;
  updatedAt: string;
  createdAt: string;
}

export type NotificationCategory =
  | 'NEW_DOCTOR'
  | 'NEW_APPOINTMENT'
  | 'APPOINTMENT_REMINDER'
  | 'APPOINTMENT_CANCELLED'
  | 'APPOINTMENT_RESCHEDULED'
  | 'DOCTOR_LEAVE_APPROVED'
  | 'DOCTOR_SCHEDULE_CHANGED'
  | 'TREATMENT_FOLLOWUP'
  | 'PAYMENT_VERIFICATION'
  | 'FEE_CLEARED'
  | 'OUTSTANDING_PAYMENT'
  | 'EQUIPMENT_MAINTENANCE_DUE'
  | 'EQUIPMENT_FAILURE'
  | 'WARRANTY_EXPIRY'
  | 'BACKUP_ALERT';

export type NotificationChannel = 'in_app' | 'email' | 'sms' | 'whatsapp';

export interface ClinicNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  targetUserId?: string; // empty = role broadcast
  targetRoles: UserRole[];
  branchId?: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
  channel: NotificationChannel;
  deliveryStatus: 'Delivered (In-App)' | 'Queued' | 'Sent' | 'Failed' | 'Gateway Not Configured';
  deliveryError?: string;
  retryCount?: number;
  isReadBy?: string[];
  createdAt: string;
}

export interface NotificationSettings {
  id?: string;
  enableInApp: boolean;
  enableEmail: boolean;
  enableSms: boolean;
  enableWhatsApp: boolean;
  emailWebhookUrl?: string;
  smsWebhookUrl?: string;
  whatsappWebhookUrl?: string;
  backupSchedule: 'Manual' | 'Daily' | 'Weekly';
  backupRetentionCount: number;
  updatedAt?: string;
}

export interface LoginActivityRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: string;
  portal: 'admin' | 'staff';
  status: 'Success' | 'Failed' | 'Blocked';
  reason?: string;
  timestamp: string;
}

export interface SystemAuditLog {
  id: string;
  category: 'USER_ROLE' | 'DOCTOR' | 'SCHEDULING_OVERRIDE' | 'COMPENSATION' | 'MAINTENANCE' | 'BACKUP_RESTORE' | 'SYSTEM' | 'SECURITY';
  action: string;
  entityType: string;
  entityId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  branchId?: string;
  details: string;
  timestamp: string;
}

export interface BackupRecord {
  id: string;
  backupCode: string;
  backupType: 'Manual JSON Export' | 'Scheduled Snapshot';
  totalDocuments: number;
  collectionsIncluded: string[];
  checksumSha256: string;
  sizeBytes: number;
  status: 'Verified' | 'Failed';
  errorMessage?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

