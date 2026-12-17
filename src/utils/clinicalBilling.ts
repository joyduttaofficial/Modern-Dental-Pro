import {
  ClinicSettings,
  Payment,
  PaymentMethod,
  PaymentStatus,
  TreatmentFee,
  Invoice,
  UserPermissions,
  UserProfile,
} from '../types';

// =========================================================================
// 1. INTEGER PAISA CURRENCY ENGINE (Zero floating-point drift)
// =========================================================================

export function toPaisa(value: number | string | undefined | null): number {
  const num = typeof value === 'string' ? Number(value.replace(/,/g, '').trim()) : Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaisa(paisa: number): number {
  if (!Number.isFinite(paisa)) return 0;
  return Math.round(paisa) / 100;
}

export function formatBDT(amount: number | undefined | null): string {
  const safe = fromPaisa(toPaisa(amount));
  const hasDecimals = Math.round(safe * 100) % 100 !== 0;
  return `৳${safe.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function getTodayLocalDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateDocCode(prefix: string): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${y}${m}${day}-${rand}`;
}

export function normalizeTxRefKey(txRef: string): string {
  const cleaned = txRef.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  return cleaned.slice(0, 110);
}

export interface ComputedFeeFinancials {
  totalFee: number;
  discount: number;
  finalPayable: number;
  verifiedPaidAmount: number;
  pendingVerificationAmount: number;
  refundedAmount: number;
  applicableRefundAdjustment: number;
  waivedAmount: number;
  outstandingBalance: number;
  paymentStatus: PaymentStatus;
  verificationStatus: 'Unverified' | 'Pending Verification' | 'Verified' | 'Rejected';
}

export function computeFeeFinancials(params: {
  totalFee: number;
  discount: number;
  verifiedPaidAmount: number;
  pendingVerificationAmount?: number;
  refundedAmount?: number;
  applicableRefundAdjustment?: number;
  waivedAmount?: number;
  dueDate?: string;
  todayStr?: string;
  allPaymentsRejected?: boolean;
}): ComputedFeeFinancials {
  const today = params.todayStr || getTodayLocalDate();
  const totalFeePaisa = Math.max(0, toPaisa(params.totalFee));
  const discountPaisa = Math.min(totalFeePaisa, Math.max(0, toPaisa(params.discount)));
  const finalPayablePaisa = Math.max(0, totalFeePaisa - discountPaisa);
  const verifiedPaisa = Math.max(0, toPaisa(params.verifiedPaidAmount));
  const pendingPaisa = Math.max(0, toPaisa(params.pendingVerificationAmount ?? 0));
  const refundedPaisa = Math.max(0, toPaisa(params.refundedAmount ?? 0));
  const refundAdjPaisa = Math.max(0, toPaisa(params.applicableRefundAdjustment ?? 0));
  const waivedPaisa = Math.min(finalPayablePaisa, Math.max(0, toPaisa(params.waivedAmount ?? 0)));

  // Formula: Outstanding Balance = Final Payable - Waived - Verified Payments + Applicable Refund Adjustments
  const rawOutstandingPaisa = Math.max(
    0,
    finalPayablePaisa - waivedPaisa - verifiedPaisa + refundAdjPaisa
  );

  let paymentStatus: PaymentStatus = 'UNPAID';
  let outstandingPaisa = rawOutstandingPaisa;
  let verificationStatus: 'Unverified' | 'Pending Verification' | 'Verified' | 'Rejected' = 'Unverified';

  const netCollectedPaisa = Math.max(0, verifiedPaisa - refundedPaisa);

  if (waivedPaisa > 0 && finalPayablePaisa - waivedPaisa - netCollectedPaisa <= 0) {
    paymentStatus = 'WAIVED';
    outstandingPaisa = 0;
    verificationStatus = verifiedPaisa > 0 ? 'Verified' : 'Unverified';
  } else if (refundedPaisa > 0 && refundAdjPaisa === 0 && netCollectedPaisa === 0) {
    paymentStatus = 'REFUNDED';
    outstandingPaisa = 0;
    verificationStatus = 'Verified';
  } else if (finalPayablePaisa > 0 && rawOutstandingPaisa === 0 && verifiedPaisa > 0) {
    paymentStatus = 'PAID / CLEARED';
    outstandingPaisa = 0;
    verificationStatus = 'Verified';
  } else if (finalPayablePaisa === 0 && totalFeePaisa > 0 && discountPaisa >= totalFeePaisa) {
    paymentStatus = 'WAIVED';
    outstandingPaisa = 0;
    verificationStatus = 'Verified';
  } else if (pendingPaisa > 0 && verifiedPaisa === 0) {
    paymentStatus = 'PENDING VERIFICATION';
    verificationStatus = 'Pending Verification';
  } else if (
    rawOutstandingPaisa > 0 &&
    params.dueDate &&
    today > params.dueDate &&
    finalPayablePaisa > 0
  ) {
    paymentStatus = 'OVERDUE';
    verificationStatus = pendingPaisa > 0 ? 'Pending Verification' : verifiedPaisa > 0 ? 'Verified' : 'Unverified';
  } else if (verifiedPaisa > 0 && rawOutstandingPaisa > 0) {
    paymentStatus = 'PARTIALLY PAID';
    verificationStatus = pendingPaisa > 0 ? 'Pending Verification' : 'Verified';
  } else if (params.allPaymentsRejected) {
    paymentStatus = 'UNPAID';
    verificationStatus = 'Rejected';
  } else {
    paymentStatus = 'UNPAID';
    verificationStatus = pendingPaisa > 0 ? 'Pending Verification' : 'Unverified';
  }

  return {
    totalFee: fromPaisa(totalFeePaisa),
    discount: fromPaisa(discountPaisa),
    finalPayable: fromPaisa(finalPayablePaisa),
    verifiedPaidAmount: fromPaisa(verifiedPaisa),
    pendingVerificationAmount: fromPaisa(pendingPaisa),
    refundedAmount: fromPaisa(refundedPaisa),
    applicableRefundAdjustment: fromPaisa(refundAdjPaisa),
    waivedAmount: fromPaisa(waivedPaisa),
    outstandingBalance: fromPaisa(outstandingPaisa),
    paymentStatus,
    verificationStatus,
  };
}

// =========================================================================
// 2. FDI TOOTH NUMBERING & CLINICAL PRESETS
// =========================================================================

export const FDI_UPPER_RIGHT = ['18', '17', '16', '15', '14', '13', '12', '11'];
export const FDI_UPPER_LEFT = ['21', '22', '23', '24', '25', '26', '27', '28'];
export const FDI_LOWER_LEFT = ['31', '32', '33', '34', '35', '36', '37', '38'];
export const FDI_LOWER_RIGHT = ['48', '47', '46', '45', '44', '43', '42', '41'];
export const ALL_FDI_TEETH = [
  ...FDI_UPPER_RIGHT,
  ...FDI_UPPER_LEFT,
  ...FDI_LOWER_RIGHT,
  ...FDI_LOWER_LEFT,
];

export const TREATMENT_CATEGORIES = [
  'Endodontics (RCT / Pulp)',
  'Restorative (Filling / Crown)',
  'Periodontics (Scaling / Gum)',
  'Oral Surgery (Extraction)',
  'Prosthodontics (Bridge / Denture)',
  'Orthodontics (Braces / Aligner)',
  'Implantology',
  'Preventive & Diagnostic',
  'Pediatric Dentistry',
  'General Consultation',
];

export const TOOTH_CONDITIONS = [
  'Dental Caries (Shallow)',
  'Deep Caries (Near Pulp)',
  'Irreversible Pulpitis',
  'Apical Periodontitis / Abscess',
  'Crown Fracture / Chipping',
  'Calculus & Gingivitis',
  'Mobility (Grade I–III)',
  'Impacted / Malposed',
  'Missing / Edentulous Space',
  'Root Stump / Retained Root',
  'Healthy / Preventive Care',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Cash',
  'bKash',
  'Nagad',
  'Card',
  'Bank Transfer',
  'Other',
];

// =========================================================================
// 3. ROLE-BASED ACCESS CONTROL (RBAC) HELPERS
// =========================================================================

export function getEffectivePermissions(user: UserProfile | null): UserPermissions {
  if (!user) {
    return {
      canManagePatients: false,
      canManageAppointments: false,
      canManageTreatments: false,
      canManagePrescriptions: false,
      canManageStaff: false,
      canManageTransactions: false,
      canManageSettings: false,
      canViewClinicalLogs: false,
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
      canViewConfidentialClinicalNotes: false,
    };
  }

  const p = user.permissions || ({} as Partial<UserPermissions>);
  const isSuper = user.role === 'admin';
  const isClinicAdmin = user.role === 'clinic_admin';
  const isDoctor = user.role === 'doctor';
  const isAccountant = user.role === 'accountant';
  const isReceptionist = user.role === 'receptionist';
  const isAssistant = user.role === 'assistant';
  const isPharmacist = user.role === 'pharmacist';
  const isMaintManager = user.role === 'maintenance_manager';
  const isTechnician = user.role === 'technician';

  if (isSuper) {
    return {
      canManagePatients: true,
      canManageAppointments: true,
      canManageTreatments: true,
      canManagePrescriptions: true,
      canManageStaff: true,
      canManageTransactions: true,
      canManageSettings: true,
      canViewClinicalLogs: true,
      canRecordPayments: true,
      canVerifyPayments: true,
      canApproveDiscountsWaivers: true,
      canManageRefunds: true,
      canViewFinancialReports: true,
      canViewAuditLogs: true,
      canManageDoctors: true,
      canManageDoctorSchedules: true,
      canManageCommissions: true,
      canManageRoomsChairs: true,
      canManageEquipmentMaintenance: true,
      canManagePharmacy: true,
      canManageBranches: true,
      canOverrideScheduling: true,
      canManageSystemAdmin: true,
      canViewConfidentialClinicalNotes: true,
    };
  }

  return {
    canManagePatients: p.canManagePatients ?? (isClinicAdmin || isDoctor || isReceptionist || isAssistant),
    canManageAppointments: p.canManageAppointments ?? (isClinicAdmin || isDoctor || isReceptionist || isAssistant),
    canManageTreatments: p.canManageTreatments ?? (isDoctor || isAssistant),
    canManagePrescriptions: p.canManagePrescriptions ?? isDoctor,
    canManageStaff: Boolean(p.canManageStaff),
    canManageTransactions: p.canManageTransactions ?? (isClinicAdmin || isAccountant || isReceptionist),
    canManageSettings: Boolean(p.canManageSettings),
    canViewClinicalLogs:
      p.canViewClinicalLogs ?? (isDoctor || isClinicAdmin || isAssistant || Boolean(p.canManageTreatments)),
    canRecordPayments:
      p.canRecordPayments ?? (isClinicAdmin || isAccountant || isReceptionist || isAssistant || Boolean(p.canManageTransactions)),
    canVerifyPayments: p.canVerifyPayments ?? (isClinicAdmin || isAccountant),
    canApproveDiscountsWaivers: p.canApproveDiscountsWaivers ?? isClinicAdmin,
    canManageRefunds: p.canManageRefunds ?? (isClinicAdmin || isAccountant),
    // Confidentiality boundary: Doctors do NOT automatically receive clinic-wide financial reports
    canViewFinancialReports: p.canViewFinancialReports ?? (isClinicAdmin || isAccountant),
    canViewAuditLogs: p.canViewAuditLogs ?? isClinicAdmin,
    canManageDoctors: p.canManageDoctors ?? isClinicAdmin,
    canManageDoctorSchedules: p.canManageDoctorSchedules ?? (isClinicAdmin || isReceptionist),
    canManageCommissions: p.canManageCommissions ?? (isClinicAdmin || isAccountant),
    canManageRoomsChairs: p.canManageRoomsChairs ?? (isClinicAdmin || isMaintManager || isReceptionist),
    canManageEquipmentMaintenance: p.canManageEquipmentMaintenance ?? (isClinicAdmin || isMaintManager || isTechnician),
    canManagePharmacy: false,
    canManageBranches: Boolean(p.canManageBranches),
    canOverrideScheduling: p.canOverrideScheduling ?? isClinicAdmin,
    canManageSystemAdmin: Boolean(p.canManageSystemAdmin),
    canViewConfidentialClinicalNotes: p.canViewConfidentialClinicalNotes ?? (isDoctor || isClinicAdmin),
  };
}

// =========================================================================
// 4. IMAGE COMPRESSION HELPER (Firestore 1MB Safe Storage)
// =========================================================================

export async function compressClinicalFile(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
  fileName: string;
}> {
  const isImage = file.type.startsWith('image/');
  if (!isImage) {
    if (file.size > 400 * 1024) {
      throw new Error('Document file exceeds 400 KB limit for direct database storage.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
    return { dataUrl, mimeType: file.type || 'application/octet-stream', fileName: file.name };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.readAsDataURL(file);
  });

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl, mimeType: file.type, fileName: file.name });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.78);
      resolve({ dataUrl: compressed, mimeType: 'image/jpeg', fileName: file.name });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: file.type, fileName: file.name });
    img.src = rawDataUrl;
  });
}

// =========================================================================
// 5. CSV EXPORT HELPER
// =========================================================================

export function exportClearedFeesCSV(fees: TreatmentFee[], filename = 'cleared-fees-register.csv'): void {
  const headers = [
    'Fee ID',
    'Patient ID',
    'Patient Name',
    'Treatment Log ID',
    'Treatment',
    'Category',
    'Dentist',
    'Treatment Date',
    'Total Fee (BDT)',
    'Discount (BDT)',
    'Final Payable (BDT)',
    'Verified Paid (BDT)',
    'Outstanding Due (BDT)',
    'Payment Status',
    'Payment Method',
    'Transaction Ref',
    'Invoice Number',
    'Clearance Date',
    'Authorized Staff',
  ];

  const esc = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = fees.map((f) => [
    f.feeNumber,
    f.patientId,
    f.patientName,
    f.treatmentLogId,
    f.treatmentName,
    f.treatmentCategory || '',
    f.dentistName,
    f.treatmentDate,
    f.totalFee,
    f.discount,
    f.finalPayable,
    f.verifiedPaidAmount,
    f.outstandingBalance,
    f.paymentStatus,
    f.lastPaymentMethod || '',
    f.lastTransactionRef || '',
    f.invoiceNumber || '',
    f.clearanceDate || '',
    f.clearedByName || f.authorizedStaffName || '',
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =========================================================================
// 6. PRINTABLE RECEIPT & TREATMENT FEE CLEARANCE CERTIFICATE GENERATOR
// =========================================================================

function escHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeLogoSrc(src?: string): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return '';
}

export function printHtmlViaIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (frameDoc) {
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        iframe.remove();
      }, 1200);
    }, 180);
  } else {
    iframe.remove();
  }
}

export function buildPaymentReceiptHtml(params: {
  fee: TreatmentFee;
  payment?: Payment;
  invoice?: Invoice;
  clinicSettings: ClinicSettings | null;
  language: 'bn' | 'en';
}): string {
  const { fee, payment, invoice, clinicSettings, language } = params;
  const isCleared = fee.paymentStatus === 'PAID / CLEARED';
  const clinicName = clinicSettings?.clinicName || 'Modern Dental Pro Clinic';
  const clinicAddress = clinicSettings?.clinicAddress || '';
  const clinicPhone = clinicSettings?.clinicPhone || '';
  const logoUrl = safeLogoSrc(clinicSettings?.softwareLogoImage);
  const receiptNumber = payment?.receiptNumber || fee.feeNumber;
  const invoiceNumber = fee.invoiceNumber || invoice?.invoiceNumber || 'N/A';
  const paymentMethod = payment?.paymentMethod || fee.lastPaymentMethod || 'Verified Ledger';
  const txRef = payment?.transactionReference || fee.lastTransactionRef || 'N/A';
  const paymentDate = payment?.paymentDate || fee.lastPaymentDate || fee.clearanceDate || fee.treatmentDate;
  const amountReceived = payment ? payment.amount : fee.verifiedPaidAmount;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${isCleared ? 'Treatment Fee Clearance Receipt' : 'Payment Receipt'} - ${escHtml(receiptNumber)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .card { border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 26px; max-width: 740px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 48px; height: 48px; object-fit: contain; border-radius: 10px; border: 1px solid #e2e8f0; }
    .clinic-name { font-size: 20px; font-weight: 800; margin: 0; color: #0f172a; }
    .clinic-meta { font-size: 12px; color: #475569; margin-top: 3px; }
    .doc-badge { text-align: right; }
    .doc-title { font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: ${isCleared ? '#047857' : '#1d4ed8'}; }
    .status-pill { display: inline-block; margin-top: 6px; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 800; background: ${isCleared ? '#ecfdf5' : '#eff6ff'}; color: ${isCleared ? '#065f46' : '#1e40af'}; border: 1px solid ${isCleared ? '#a7f3d0' : '#bfdbfe'}; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin-bottom: 18px; font-size: 12.5px; }
    .meta-row { margin-bottom: 5px; }
    .meta-label { color: #64748b; font-weight: 600; display: inline-block; min-width: 130px; }
    .meta-val { font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0 18px; font-size: 13px; }
    th { background: #f1f5f9; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-variant-numeric: tabular-nums; }
    .num { text-align: right; font-weight: 700; }
    .summary { width: 320px; margin-left: auto; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #f8fafc; font-size: 13px; }
    .summary-row { display: flex; justify-content: space-between; padding: 4px 0; font-variant-numeric: tabular-nums; }
    .summary-total { border-top: 1.5px solid #cbd5e1; margin-top: 6px; padding-top: 8px; font-weight: 800; font-size: 14px; }
    .clearance-box { margin-top: 18px; padding: 14px 16px; border-radius: 10px; background: #ecfdf5; border: 1.5px solid #6ee7b7; color: #065f46; font-size: 12.5px; line-height: 1.55; }
    .disclaimer { font-size: 11px; color: #475569; margin-top: 6px; font-style: italic; }
    .footer { margin-top: 28px; padding-top: 14px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11.5px; color: #475569; }
    .sig-line { width: 190px; text-align: center; }
    .sig-bar { border-top: 1px solid #94a3b8; margin-top: 32px; padding-top: 5px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="brand">
        ${logoUrl ? `<img src="${escHtml(logoUrl)}" class="logo" alt="Clinic Logo" />` : ''}
        <div>
          <h1 class="clinic-name">${escHtml(clinicName)}</h1>
          <div class="clinic-meta">${escHtml(clinicAddress)}${clinicAddress && clinicPhone ? ' · ' : ''}${escHtml(clinicPhone)}</div>
        </div>
      </div>
      <div class="doc-badge">
        <div class="doc-title">${
          isCleared
            ? language === 'bn'
              ? 'ট্রিটমেন্ট ফি ক্লিয়ারেন্স রসিদ'
              : 'Treatment Fee Clearance Receipt'
            : language === 'bn'
            ? 'পেমেন্ট রসিদ'
            : 'Payment Receipt'
        }</div>
        <div class="status-pill">${escHtml(fee.paymentStatus)}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-row"><span class="meta-label">Receipt No:</span> <span class="meta-val">${escHtml(receiptNumber)}</span></div>
        <div class="meta-row"><span class="meta-label">Invoice No:</span> <span class="meta-val">${escHtml(invoiceNumber)}</span></div>
        <div class="meta-row"><span class="meta-label">Fee Record ID:</span> <span class="meta-val">${escHtml(fee.feeNumber)}</span></div>
        <div class="meta-row"><span class="meta-label">Payment Date:</span> <span class="meta-val">${escHtml(paymentDate)}</span></div>
      </div>
      <div>
        <div class="meta-row"><span class="meta-label">Patient Name:</span> <span class="meta-val">${escHtml(fee.patientName)}</span></div>
        <div class="meta-row"><span class="meta-label">Patient ID:</span> <span class="meta-val">${escHtml(fee.patientId)}</span></div>
        <div class="meta-row"><span class="meta-label">Attending Dentist:</span> <span class="meta-val">${escHtml(fee.dentistName)}</span></div>
        <div class="meta-row"><span class="meta-label">Method / Ref:</span> <span class="meta-val">${escHtml(paymentMethod)} · ${escHtml(txRef)}</span></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Treatment Description</th>
          <th>Treatment Date</th>
          <th class="num">Total Fee</th>
          <th class="num">Discount</th>
          <th class="num">Final Payable</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${escHtml(fee.treatmentName)}</strong>
            ${fee.treatmentCategory ? `<div style="font-size:11px;color:#64748b;">${escHtml(fee.treatmentCategory)} · Log ${escHtml(fee.treatmentLogId)}</div>` : ''}
          </td>
          <td>${escHtml(fee.treatmentDate)}</td>
          <td class="num">${escHtml(formatBDT(fee.totalFee))}</td>
          <td class="num">${escHtml(formatBDT(fee.discount))}</td>
          <td class="num">${escHtml(formatBDT(fee.finalPayable))}</td>
        </tr>
      </tbody>
    </table>

    <div class="summary">
      <div class="summary-row"><span>Total Fee:</span> <span>${escHtml(formatBDT(fee.totalFee))}</span></div>
      <div class="summary-row"><span>Approved Discount:</span> <span>-${escHtml(formatBDT(fee.discount))}</span></div>
      <div class="summary-row"><span>Final Payable:</span> <span>${escHtml(formatBDT(fee.finalPayable))}</span></div>
      <div class="summary-row"><span>Amount Received (This Receipt):</span> <span>${escHtml(formatBDT(amountReceived))}</span></div>
      <div class="summary-row"><span>Total Verified Paid:</span> <span>${escHtml(formatBDT(fee.verifiedPaidAmount))}</span></div>
      <div class="summary-row summary-total"><span>Remaining Balance:</span> <span>${escHtml(formatBDT(fee.outstandingBalance))}</span></div>
    </div>

    ${
      isCleared
        ? `<div class="clearance-box">
            <strong>FINANCIAL CLEARANCE CERTIFICATION:</strong> This certifies that the full payable financial balance (${escHtml(formatBDT(fee.finalPayable))}) for the specified dental treatment (Log: ${escHtml(fee.treatmentLogId)} / Invoice: ${escHtml(invoiceNumber)}) has been received, verified, and fully settled on ${escHtml(fee.clearanceDate || paymentDate)}.
            <div class="disclaimer">Notice: This receipt confirms financial balance settlement only and does not represent or certify clinical treatment completion or medical outcome.</div>
          </div>`
        : ''
    }

    <div class="footer">
      <div>
        <div>Authorized By: <strong>${escHtml(fee.clearedByName || payment?.verifiedByName || fee.authorizedStaffName || 'Accounts Desk')}</strong></div>
        <div style="margin-top:4px;">Generated by ${escHtml(clinicSettings?.softwareName || 'Modern Dental Pro')}</div>
      </div>
      <div class="sig-line">
        <div class="sig-bar">Authorized Signature & Seal</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
