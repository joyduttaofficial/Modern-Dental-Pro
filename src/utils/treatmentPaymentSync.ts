import {
  ClinicSettings,
  Patient,
  PaymentMethod,
  Transaction,
  Treatment,
  TreatmentPaymentEntry,
  TreatmentPresetItem,
  UserProfile,
} from '../types';
import { formatBDT, fromPaisa, generateDocCode, getTodayLocalDate, toPaisa } from './clinicalBilling';

export type { TreatmentPresetItem };

export const DENTAL_TREATMENT_PRESETS: TreatmentPresetItem[] = [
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
  { id: 'consult', en: 'Consultation & Checkup', bn: 'পরামর্শ ও চেকআপ', defaultCost: 500 },
];

export const DEFAULT_TREATMENT_STATUSES: string[] = [
  'Completed',
  'In Progress',
  'Planned',
];

export const SIMPLE_PAYMENT_METHODS: string[] = [
  'Cash',
  'bKash',
  'Nagad',
  'Card',
  'Bank Transfer',
];

export const DEFAULT_PAYMENT_METHODS: string[] = SIMPLE_PAYMENT_METHODS;

export function getConfiguredTreatmentStatuses(clinicSettings?: ClinicSettings | null): string[] {
  const configured = clinicSettings?.treatmentStatuses;
  if (Array.isArray(configured) && configured.length > 0) {
    const cleaned = configured.map((item) => String(item).trim()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return DEFAULT_TREATMENT_STATUSES;
}

export function getConfiguredPaymentMethods(clinicSettings?: ClinicSettings | null): string[] {
  const configured = clinicSettings?.paymentMethods;
  if (Array.isArray(configured) && configured.length > 0) {
    const cleaned = configured.map((item) => String(item).trim()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return DEFAULT_PAYMENT_METHODS;
}

export function getConfiguredQuickTreatmentPresets(clinicSettings?: ClinicSettings | null): TreatmentPresetItem[] {
  const configured = clinicSettings?.quickTreatmentPresets;
  if (Array.isArray(configured)) {
    return configured
      .map((item, idx) => {
        const en = String(item?.en || item?.bn || '').trim();
        const bn = String(item?.bn || item?.en || '').trim();
        if (!en && !bn) return null;
        return {
          id: String(item?.id || `preset_${idx}`),
          en: en || bn,
          bn: bn || en,
          defaultCost: Math.max(0, Number(item?.defaultCost) || 0),
        };
      })
      .filter((item): item is TreatmentPresetItem => item !== null);
  }
  return DENTAL_TREATMENT_PRESETS;
}

export function isTreatmentStatusCompleted(status?: string): boolean {
  return (status || '').trim().toLowerCase() === 'completed';
}

/**
 * Returns the portion of a treatment's paidAmount that has NOT yet been logged as
 * an explicit dated `transactions` document, preventing double-counting while keeping
 * historical treatment collections intact in Income Reports and Dashboard charts.
 */
export function getUnsyncedLegacyTreatmentPaid(treatment: Treatment): number {
  const paidPaisa = Math.max(0, toPaisa(treatment.paidAmount));
  const syncedPaisa = Math.max(0, toPaisa(treatment.ledgerSyncedAmount ?? 0));
  return Math.max(0, fromPaisa(paidPaisa - syncedPaisa));
}

export function getTreatmentDue(treatment: Treatment): number {
  return Math.max(0, fromPaisa(toPaisa(treatment.cost) - toPaisa(treatment.paidAmount)));
}

export async function recordTreatmentWithPayment(params: {
  addTreatment: (treatment: Omit<Treatment, 'id' | 'date'>) => Promise<string>;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Promise<string>;
  patient: Pick<Patient, 'id' | 'name' | 'branchId'>;
  treatmentName: string;
  toothNumber?: string;
  notes?: string;
  cost: number;
  paidNow: number;
  paymentMethod: PaymentMethod | string;
  status: string;
  doctorId?: string;
  doctorName?: string;
  branchId?: string;
  currentUser: UserProfile | null;
  language: 'bn' | 'en';
}): Promise<string> {
  const today = getTodayLocalDate();
  const safeCost = Math.max(0, fromPaisa(toPaisa(params.cost)));
  const safePaid = Math.min(safeCost > 0 ? safeCost : Math.max(0, fromPaisa(toPaisa(params.paidNow))), Math.max(0, fromPaisa(toPaisa(params.paidNow))));

  const paymentHistory: TreatmentPaymentEntry[] =
    safePaid > 0
      ? [
          {
            id: generateDocCode('PAY'),
            date: today,
            amount: safePaid,
            method: params.paymentMethod,
            note: params.language === 'bn' ? 'ট্রিটমেন্ট শুরুতে পরিশোধ' : 'Initial payment with treatment',
            receivedById: params.currentUser?.uid || 'staff',
            receivedByName: params.currentUser?.name || 'Staff',
            recordedAt: new Date().toISOString(),
          },
        ]
      : [];

  const treatmentId = await params.addTreatment({
    patientId: params.patient.id,
    patientName: params.patient.name,
    treatmentName: params.treatmentName.trim(),
    toothNumber: params.toothNumber?.trim() || '',
    notes: params.notes?.trim() || '',
    cost: safeCost,
    paidAmount: safePaid,
    ledgerSyncedAmount: safePaid,
    paymentMethod: params.paymentMethod,
    paymentHistory,
    status: params.status,
    performedBy: params.currentUser?.uid || 'staff',
    performedByName: params.doctorName || params.currentUser?.name || 'Doctor',
    doctorId: params.doctorId || params.currentUser?.linkedDoctorId || '',
    doctorName: params.doctorName || params.currentUser?.name || '',
    branchId: params.branchId || params.patient.branchId || 'branch_main',
  });

  if (safePaid > 0) {
    await params.addTransaction({
      type: 'income',
      amount: safePaid,
      category: 'Treatment Fee',
      date: today,
      description: `${params.treatmentName.trim()} — ${params.patient.name}${params.toothNumber ? ` (Tooth ${params.toothNumber})` : ''}`,
      paymentMethod: params.paymentMethod,
      relatedId: treatmentId,
      treatmentId,
      patientId: params.patient.id,
      patientName: params.patient.name,
      branchId: params.branchId || params.patient.branchId || 'branch_main',
      doctorId: params.doctorId || params.currentUser?.linkedDoctorId || '',
      recordedBy: params.currentUser?.uid || 'staff',
      recordedByName: params.currentUser?.name || 'Staff',
    });
  }

  return treatmentId;
}

export async function collectTreatmentDuePayment(params: {
  treatments: Treatment[];
  updateTreatment: (id: string, data: Partial<Treatment>) => Promise<void>;
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => Promise<string>;
  patientId: string;
  patientName: string;
  amount: number;
  paymentMethod: PaymentMethod | string;
  note?: string;
  targetTreatmentId?: string;
  customAllocations?: { treatmentId: string; amount: number }[];
  branchId?: string;
  currentUser: UserProfile | null;
  language: 'bn' | 'en';
}): Promise<{ appliedAmount: number; settledTitles: string[]; receiptCode: string }> {
  const today = getTodayLocalDate();
  const hasCustomAllocations = Array.isArray(params.customAllocations) && params.customAllocations.length > 0;

  const candidateTreatments = params.treatments
    .filter((t) => t.patientId === params.patientId)
    .filter((t) => !params.targetTreatmentId || t.id === params.targetTreatmentId)
    .map((t) => ({
      treatment: t,
      duePaisa: Math.max(0, toPaisa(t.cost) - toPaisa(t.paidAmount)),
    }))
    .filter((item) => item.duePaisa > 0)
    .sort((a, b) => a.treatment.date.localeCompare(b.treatment.date));

  const totalDuePaisa = candidateTreatments.reduce((sum, item) => sum + item.duePaisa, 0);
  if (totalDuePaisa <= 0) {
    throw new Error(params.language === 'bn' ? 'এই রোগীর কোনো বকেয়া নেই।' : 'No outstanding due found for this patient.');
  }

  let plan: { treatment: Treatment; payPaisa: number }[] = [];

  if (hasCustomAllocations) {
    const allocMap = new Map<string, number>();
    params.customAllocations!.forEach((a) => {
      const paisa = Math.max(0, toPaisa(a.amount));
      if (paisa > 0) allocMap.set(a.treatmentId, paisa);
    });

    for (const item of candidateTreatments) {
      const reqPaisa = allocMap.get(item.treatment.id) || 0;
      if (reqPaisa <= 0) continue;
      if (reqPaisa > item.duePaisa) {
        throw new Error(
          params.language === 'bn'
            ? `"${item.treatment.treatmentName}"-এ সর্বোচ্চ ${formatBDT(fromPaisa(item.duePaisa))} দেওয়া যাবে।`
            : `Allocation for "${item.treatment.treatmentName}" cannot exceed ${formatBDT(fromPaisa(item.duePaisa))}.`
        );
      }
      plan.push({ treatment: item.treatment, payPaisa: reqPaisa });
    }

    if (plan.length === 0) {
      throw new Error(params.language === 'bn' ? 'অন্তত একটি ট্রিটমেন্টে টাকার পরিমাণ দিন।' : 'Enter a payment amount for at least one treatment.');
    }
  } else {
    const requestedPaisa = toPaisa(params.amount);
    if (requestedPaisa <= 0) {
      throw new Error(params.language === 'bn' ? 'সঠিক টাকার পরিমাণ লিখুন।' : 'Please enter a valid payment amount.');
    }
    if (requestedPaisa > totalDuePaisa) {
      throw new Error(
        params.language === 'bn'
          ? `সর্বোচ্চ ${formatBDT(fromPaisa(totalDuePaisa))} পর্যন্ত বকেয়া নেওয়া যাবে।`
          : `Maximum collectable due is ${formatBDT(fromPaisa(totalDuePaisa))}.`
      );
    }

    let remainingPaisa = requestedPaisa;
    for (const item of candidateTreatments) {
      if (remainingPaisa <= 0) break;
      const payPaisa = Math.min(remainingPaisa, item.duePaisa);
      plan.push({ treatment: item.treatment, payPaisa });
      remainingPaisa -= payPaisa;
    }
  }

  const settledTitles: string[] = [];
  const receiptCode = generateDocCode('RCP');
  let primaryTreatmentId = params.targetTreatmentId || '';
  let primaryDoctorId = '';
  let primaryBranchId = params.branchId || 'branch_main';
  let appliedPaisa = 0;

  for (const step of plan) {
    const t = step.treatment;
    const payPaisa = step.payPaisa;
    const payAmt = fromPaisa(payPaisa);

    const prevPaidPaisa = Math.max(0, toPaisa(t.paidAmount));
    const prevSyncedPaisa = Math.max(0, toPaisa(t.ledgerSyncedAmount ?? 0));
    const nextPaid = fromPaisa(prevPaidPaisa + payPaisa);
    const nextSynced = fromPaisa(prevSyncedPaisa + payPaisa);

    const newEntry: TreatmentPaymentEntry = {
      id: receiptCode,
      date: today,
      amount: payAmt,
      method: params.paymentMethod,
      note: params.note?.trim() || (params.language === 'bn' ? 'বকেয়া পেমেন্ট গ্রহণ' : 'Due payment collected'),
      receivedById: params.currentUser?.uid || 'staff',
      receivedByName: params.currentUser?.name || 'Reception',
      recordedAt: new Date().toISOString(),
    };

    const nextHistory = [...(t.paymentHistory || []), newEntry];

    await params.updateTreatment(t.id, {
      paidAmount: nextPaid,
      ledgerSyncedAmount: nextSynced,
      paymentMethod: params.paymentMethod,
      paymentHistory: nextHistory,
    });

    if (!primaryTreatmentId) primaryTreatmentId = t.id;
    if (!primaryDoctorId && t.doctorId) primaryDoctorId = t.doctorId;
    if (t.branchId) primaryBranchId = t.branchId;

    settledTitles.push(`${t.treatmentName} (${formatBDT(payAmt)})`);
    appliedPaisa += payPaisa;
  }

  const appliedAmount = fromPaisa(appliedPaisa);
  const descNote = params.note?.trim() ? ` · ${params.note.trim()}` : '';

  await params.addTransaction({
    type: 'income',
    amount: appliedAmount,
    category: 'Due Payment Received',
    date: today,
    description: `${params.patientName} — ${settledTitles.join(', ')}${descNote}`,
    paymentMethod: params.paymentMethod,
    relatedId: primaryTreatmentId || params.patientId,
    treatmentId: primaryTreatmentId || undefined,
    patientId: params.patientId,
    patientName: params.patientName,
    branchId: primaryBranchId,
    doctorId: primaryDoctorId,
    recordedBy: params.currentUser?.uid || 'staff',
    recordedByName: params.currentUser?.name || 'Reception',
  });

  return { appliedAmount, settledTitles, receiptCode };
}

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPatientPaymentReceiptHtml(params: {
  clinicSettings: ClinicSettings | null;
  patient: Patient;
  treatments: Treatment[];
  paymentAmount: number;
  paymentMethod: string;
  paymentDate: string;
  receiptNo: string;
  receivedBy: string;
  note?: string;
  language: 'bn' | 'en';
}): string {
  const { clinicSettings, patient, treatments, paymentAmount, paymentMethod, paymentDate, receiptNo, receivedBy, note, language } = params;
  const clinicName = clinicSettings?.clinicName || 'Modern Dental Pro';
  const totalBill = fromPaisa(treatments.reduce((s, t) => s + toPaisa(t.cost), 0));
  const totalPaid = fromPaisa(treatments.reduce((s, t) => s + toPaisa(t.paidAmount), 0));
  const totalDue = Math.max(0, fromPaisa(toPaisa(totalBill) - toPaisa(totalPaid)));

  const rowsHtml = treatments
    .slice(0, 12)
    .map((t) => {
      const due = getTreatmentDue(t);
      return `<tr>
        <td>${esc(t.date)}</td>
        <td><strong>${esc(t.treatmentName)}</strong>${t.toothNumber ? ` <span style="color:#475569;font-size:11px;">(Tooth ${esc(t.toothNumber)})</span>` : ''}</td>
        <td class="num">${esc(formatBDT(t.cost))}</td>
        <td class="num">${esc(formatBDT(t.paidAmount))}</td>
        <td class="num">${esc(formatBDT(due))}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${language === 'bn' ? 'পেমেন্ট রসিদ' : 'Payment Receipt'} - ${esc(receiptNo)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .card { border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 24px; max-width: 720px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
    .title { font-size: 20px; font-weight: 800; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin-top: 3px; }
    .badge { font-size: 12px; font-weight: 800; color: #047857; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 5px 10px; border-radius: 8px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; font-size: 12.5px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 16px; }
    th { background: #f1f5f9; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; color: #475569; border-bottom: 1px solid #cbd5e1; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-variant-numeric: tabular-nums; }
    .num { text-align: right; font-weight: 700; }
    .summary { width: 300px; margin-left: auto; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 13px; }
    .row { display: flex; justify-content: space-between; padding: 3px 0; font-variant-numeric: tabular-nums; }
    .total { border-top: 1.5px solid #cbd5e1; margin-top: 6px; padding-top: 6px; font-weight: 800; font-size: 14px; }
    .footer { margin-top: 26px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11.5px; color: #475569; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <h1 class="title">${esc(clinicName)}</h1>
        <div class="sub">${esc(clinicSettings?.clinicAddress || '')} ${clinicSettings?.clinicPhone ? `· ${esc(clinicSettings.clinicPhone)}` : ''}</div>
      </div>
      <div style="text-align:right;">
        <div class="badge">${language === 'bn' ? 'পেমেন্ট রসিদ' : 'PAYMENT RECEIPT'}</div>
        <div class="sub" style="margin-top:6px;">No: <strong>${esc(receiptNo)}</strong></div>
      </div>
    </div>

    <div class="meta">
      <div>
        <div><strong>${language === 'bn' ? 'রোগীর নাম' : 'Patient'}:</strong> ${esc(patient.name)}</div>
        <div><strong>${language === 'bn' ? 'মোবাইল' : 'Phone'}:</strong> ${esc(patient.phone)}</div>
        <div><strong>${language === 'bn' ? 'রোগীর আইডি' : 'Patient ID'}:</strong> ${esc(patient.patientCode || patient.id.slice(0, 6).toUpperCase())}</div>
      </div>
      <div style="text-align:right;">
        <div><strong>${language === 'bn' ? 'পেমেন্ট তারিখ' : 'Payment Date'}:</strong> ${esc(paymentDate)}</div>
        <div><strong>${language === 'bn' ? 'মাধ্যম' : 'Method'}:</strong> ${esc(paymentMethod)}</div>
        <div><strong>${language === 'bn' ? 'গ্রহণকারী' : 'Received By'}:</strong> ${esc(receivedBy)}</div>
      </div>
    </div>

    ${note ? `<p style="font-size:12px;color:#334155;margin:0 0 12px;"><strong>${language === 'bn' ? 'নোট' : 'Note'}:</strong> ${esc(note)}</p>` : ''}

    <table>
      <thead>
        <tr>
          <th>${language === 'bn' ? 'তারিখ' : 'Date'}</th>
          <th>${language === 'bn' ? 'ট্রিটমেন্ট' : 'Treatment'}</th>
          <th class="num">${language === 'bn' ? 'মোট বিল' : 'Cost'}</th>
          <th class="num">${language === 'bn' ? 'পরিশোধ' : 'Paid'}</th>
          <th class="num">${language === 'bn' ? 'বকেয়া' : 'Due'}</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="summary">
      <div class="row"><span>${language === 'bn' ? 'মোট ট্রিটমেন্ট বিল:' : 'Total Billed:'}</span><strong>${esc(formatBDT(totalBill))}</strong></div>
      <div class="row"><span>${language === 'bn' ? 'এই রসিদে জমা:' : 'Paid This Receipt:'}</span><strong style="color:#047857;">${esc(formatBDT(paymentAmount))}</strong></div>
      <div class="row"><span>${language === 'bn' ? 'সর্বমোট পরিশোধ:' : 'Total Paid:'}</span><strong>${esc(formatBDT(totalPaid))}</strong></div>
      <div class="row total"><span>${language === 'bn' ? 'বর্তমান বকেয়া:' : 'Remaining Due:'}</span><strong style="color:${totalDue > 0 ? '#dc2626' : '#047857'};">${esc(formatBDT(totalDue))}</strong></div>
    </div>

    <div class="footer">
      <div>${esc(clinicSettings?.softwareName || 'Modern Dental Pro')}</div>
      <div>${language === 'bn' ? 'স্বাক্ষর ও সিল' : 'Authorized Signature'}</div>
    </div>
  </div>
</body>
</html>`;
}
