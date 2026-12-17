import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Invoice,
  Payment,
  PaymentMethod,
  PaymentStatus,
  TreatmentFee,
} from '../types';
import {
  PAYMENT_METHODS,
  TREATMENT_CATEGORIES,
  buildPaymentReceiptHtml,
  exportClearedFeesCSV,
  formatBDT,
  fromPaisa,
  getEffectivePermissions,
  getTodayLocalDate,
  printHtmlViaIframe,
  toPaisa,
} from '../utils/clinicalBilling';
import { PAYMENT_STATUS_META } from './ClinicalTreatmentLogs';
import { ModalPortal } from './ModalPortal';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownUp,
  BadgeCheck,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  Percent,
  Printer,
  RefreshCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';

interface ClearedFeesModuleProps {
  mode: 'cleared' | 'outstanding' | 'verification';
  scopedPatientId?: string;
}

const CHART_COLORS = ['#059669', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#e11d48'];

function shiftDateDays(baseDate: string, deltaDays: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export const ClearedFeesModule: React.FC<ClearedFeesModuleProps> = ({
  mode,
  scopedPatientId,
}) => {
  const {
    currentUser,
    language,
    clinicSettings,
    staffUsers,
    treatmentFees,
    invoices,
    payments,
    paymentVerifications,
    recordTreatmentPayment,
    verifyOrRejectPayment,
    generateInvoiceForFees,
    applyFeeDiscountOrAdjustment,
    approveFeeWaiver,
    approvePaymentRefund,
  } = useApp();

  const perms = getEffectivePermissions(currentUser);
  const todayStr = getTodayLocalDate();
  const yesterdayStr = shiftDateDays(todayStr, -1);
  const last7Str = shiftDateDays(todayStr, -6);
  const monthPrefix = todayStr.slice(0, 7);

  // Banner Feedback
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const notify = (type: 'success' | 'error', msg: string) => {
    setBanner({ type, msg });
    setTimeout(() => setBanner(null), 4500);
  };

  // Filters for Cleared Fees Register & Outstanding
  const [search, setSearch] = useState('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'yesterday' | '7d' | 'month' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [filterDentist, setFilterDentist] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>(
    mode === 'cleared' ? 'PAID / CLEARED' : 'ALL'
  );
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'due'>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  React.useEffect(() => {
    setFilterStatus(mode === 'cleared' ? 'PAID / CLEARED' : 'ALL');
    setPage(1);
  }, [mode]);

  // Multi-fee Invoice Selection (on Outstanding tab)
  const [selectedFeeIdsForInvoice, setSelectedFeeIdsForInvoice] = useState<string[]>([]);
  const [isCreatingInvoice, setIsCreatingInvoice] = useState(false);

  // Record Payment Modal
  const [payModalFee, setPayModalFee] = useState<TreatmentFee | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payTxRef, setPayTxRef] = useState('');
  const [payDate, setPayDate] = useState(todayStr);
  const [payNotes, setPayNotes] = useState('');
  const [payIsAdvance, setPayIsAdvance] = useState(false);
  const [payErr, setPayErr] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Verification / Rejection Modal
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: Payment;
    decision: 'Verified' | 'Rejected';
  } | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyErr, setVerifyErr] = useState('');
  const [verifySubmitting, setVerifySubmitting] = useState(false);

  // Adjustment / Discount Modal
  const [adjFee, setAdjFee] = useState<TreatmentFee | null>(null);
  const [adjTotal, setAdjTotal] = useState('');
  const [adjDiscount, setAdjDiscount] = useState('');
  const [adjDueDate, setAdjDueDate] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjErr, setAdjErr] = useState('');
  const [adjSaving, setAdjSaving] = useState(false);

  // Waiver Modal
  const [waiveFee, setWaiveFee] = useState<TreatmentFee | null>(null);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveErr, setWaiveErr] = useState('');
  const [waiveSaving, setWaiveSaving] = useState(false);

  // Refund Modal
  const [refundFee, setRefundFee] = useState<TreatmentFee | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('Cash');
  const [refundReason, setRefundReason] = useState('');
  const [refundRestoreBal, setRefundRestoreBal] = useState(true);
  const [refundErr, setRefundErr] = useState('');
  const [refundSaving, setRefundSaving] = useState(false);

  // Receipt Preview Modal
  const [receiptPreview, setReceiptPreview] = useState<{
    fee: TreatmentFee;
    payment?: Payment;
    html: string;
  } | null>(null);

  const scopedFees = useMemo(
    () => (scopedPatientId ? treatmentFees.filter((f) => f.patientId === scopedPatientId) : treatmentFees),
    [treatmentFees, scopedPatientId]
  );

  const scopedPayments = useMemo(
    () => (scopedPatientId ? payments.filter((p) => p.patientId === scopedPatientId) : payments),
    [payments, scopedPatientId]
  );

  const scopedInvoices = useMemo(
    () => (scopedPatientId ? invoices.filter((i) => i.patientId === scopedPatientId) : invoices),
    [invoices, scopedPatientId]
  );

  const dentistsList = useMemo(() => {
    const map = new Map<string, string>();
    staffUsers
      .filter((u) => u.role === 'doctor' || u.role === 'admin' || u.role === 'clinic_admin')
      .forEach((u) => map.set(u.uid, u.name));
    scopedFees.forEach((f) => {
      if (f.dentistId && f.dentistName) map.set(f.dentistId, f.dentistName);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [staffUsers, scopedFees]);

  // Dashboard Metrics (Section 7 — all computed in integer paisa)
  const kpis = useMemo(() => {
    let totalFeesP = 0;
    let clearedFeesP = 0;
    let partialPaidP = 0;
    let outstandingP = 0;
    let pendingVerifyP = 0;
    let waivedP = 0;
    let refundedP = 0;

    scopedFees.forEach((f) => {
      totalFeesP += toPaisa(f.finalPayable);
      if (f.paymentStatus === 'PAID / CLEARED') {
        clearedFeesP += toPaisa(f.verifiedPaidAmount);
      }
      if (f.paymentStatus === 'PARTIALLY PAID') {
        partialPaidP += toPaisa(f.verifiedPaidAmount);
      }
      outstandingP += toPaisa(f.outstandingBalance);
      pendingVerifyP += toPaisa(f.pendingVerificationAmount || 0);
      waivedP += toPaisa(f.waivedAmount || 0);
      refundedP += toPaisa(f.refundedAmount || 0);
    });

    let todayClearedPayP = 0;
    let monthClearedPayP = 0;
    scopedPayments.forEach((p) => {
      if (p.verificationStatus !== 'Verified') return;
      const pDate = p.paymentDate || (p.verifiedAt || '').slice(0, 10);
      const amtP = toPaisa(p.amount);
      if (pDate === todayStr) todayClearedPayP += amtP;
      if (pDate.startsWith(monthPrefix)) monthClearedPayP += amtP;
    });

    return {
      totalFees: fromPaisa(totalFeesP),
      clearedFees: fromPaisa(clearedFeesP),
      partialPaid: fromPaisa(partialPaidP),
      outstanding: fromPaisa(outstandingP),
      pendingVerify: fromPaisa(pendingVerifyP),
      waived: fromPaisa(waivedP),
      refunded: fromPaisa(refundedP),
      todayCleared: fromPaisa(todayClearedPayP),
      monthCleared: fromPaisa(monthClearedPayP),
    };
  }, [scopedFees, scopedPayments, todayStr, monthPrefix]);

  // Charts Data (Section 7)
  const chartsData = useMemo(() => {
    const dailyMap = new Map<string, number>();
    for (let i = 9; i >= 0; i--) {
      dailyMap.set(shiftDateDays(todayStr, -i), 0);
    }

    const monthlyMap = new Map<string, number>();
    const methodMap = new Map<string, number>();

    scopedPayments.forEach((p) => {
      if (p.verificationStatus !== 'Verified') return;
      const dt = p.paymentDate || (p.verifiedAt || '').slice(0, 10);
      const amtP = toPaisa(p.amount);
      if (dailyMap.has(dt)) {
        dailyMap.set(dt, (dailyMap.get(dt) || 0) + amtP);
      }
      const mk = dt.slice(0, 7);
      if (mk) monthlyMap.set(mk, (monthlyMap.get(mk) || 0) + amtP);
      methodMap.set(p.paymentMethod, (methodMap.get(p.paymentMethod) || 0) + amtP);
    });

    const treatmentRevMap = new Map<string, number>();
    const dentistRevMap = new Map<string, { collectedP: number; dueP: number }>();
    scopedFees.forEach((f) => {
      const cat = f.treatmentCategory || f.treatmentName || 'General';
      treatmentRevMap.set(cat, (treatmentRevMap.get(cat) || 0) + toPaisa(f.verifiedPaidAmount));
      const dName = f.dentistName || 'Doctor';
      const cur = dentistRevMap.get(dName) || { collectedP: 0, dueP: 0 };
      cur.collectedP += toPaisa(f.verifiedPaidAmount);
      cur.dueP += toPaisa(f.outstandingBalance);
      dentistRevMap.set(dName, cur);
    });

    return {
      daily: Array.from(dailyMap.entries()).map(([date, p]) => ({
        date: date.slice(5),
        collected: fromPaisa(p),
      })),
      monthly: Array.from(monthlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-6)
        .map(([month, p]) => ({ month, collected: fromPaisa(p) })),
      byTreatment: Array.from(treatmentRevMap.entries())
        .map(([name, p]) => ({ name: name.split(' (')[0], amount: fromPaisa(p) }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 6),
      byDentist: Array.from(dentistRevMap.entries()).map(([name, v]) => ({
        name,
        collected: fromPaisa(v.collectedP),
        due: fromPaisa(v.dueP),
      })),
      byMethod: Array.from(methodMap.entries()).map(([name, p]) => ({
        name,
        value: fromPaisa(p),
      })),
    };
  }, [scopedPayments, scopedFees, todayStr]);

  // Filtered & Sorted Register Rows
  const filteredFees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedFees.filter((f) => {
      if (mode === 'outstanding') {
        if (
          filterStatus === 'ALL' &&
          f.paymentStatus === 'PAID / CLEARED' &&
          toPaisa(f.outstandingBalance) === 0
        ) {
          return false;
        }
      }

      if (filterStatus && filterStatus !== 'ALL' && f.paymentStatus !== filterStatus) return false;
      if (filterDentist && f.dentistId !== filterDentist) return false;
      if (filterCategory && f.treatmentCategory !== filterCategory) return false;
      if (filterMethod && f.lastPaymentMethod !== filterMethod) return false;

      const refDate =
        mode === 'cleared' && f.clearanceDate ? f.clearanceDate : f.treatmentDate || f.createdAt.slice(0, 10);

      if (datePreset === 'today' && refDate !== todayStr) return false;
      if (datePreset === 'yesterday' && refDate !== yesterdayStr) return false;
      if (datePreset === '7d' && refDate < last7Str) return false;
      if (datePreset === 'month' && !refDate.startsWith(monthPrefix)) return false;
      if (datePreset === 'custom') {
        if (customFrom && refDate < customFrom) return false;
        if (customTo && refDate > customTo) return false;
      }

      if (q) {
        const hay = [
          f.feeNumber,
          f.patientId,
          f.patientName,
          f.patientPhone,
          f.treatmentName,
          f.dentistName,
          f.invoiceNumber,
          f.lastTransactionRef,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'amount') {
        cmp = toPaisa(a.verifiedPaidAmount) - toPaisa(b.verifiedPaidAmount);
      } else if (sortBy === 'due') {
        cmp = toPaisa(a.outstandingBalance) - toPaisa(b.outstandingBalance);
      } else {
        const da = a.clearanceDate || a.treatmentDate || '';
        const db = b.clearanceDate || b.treatmentDate || '';
        cmp = da.localeCompare(db);
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [
    scopedFees,
    mode,
    filterStatus,
    filterDentist,
    filterCategory,
    filterMethod,
    datePreset,
    todayStr,
    yesterdayStr,
    last7Str,
    monthPrefix,
    customFrom,
    customTo,
    search,
    sortBy,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFees.length / pageSize));
  const pagedFees = filteredFees.slice((page - 1) * pageSize, page * pageSize);

  const pendingPaymentsList = useMemo(
    () => scopedPayments.filter((p) => p.verificationStatus === 'Pending Verification'),
    [scopedPayments]
  );

  // Handlers
  const openReceiptViewer = (fee: TreatmentFee, specificPayment?: Payment) => {
    const matchedPayment =
      specificPayment ||
      payments.find((p) => p.treatmentFeeId === fee.id && p.verificationStatus === 'Verified') ||
      payments.find((p) => p.treatmentFeeId === fee.id);
    const matchedInv = invoices.find((i) => i.id === fee.invoiceId);
    const html = buildPaymentReceiptHtml({
      fee,
      payment: matchedPayment,
      invoice: matchedInv,
      clinicSettings,
      language,
    });
    setReceiptPreview({ fee, payment: matchedPayment, html });
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalFee) return;
    setPayErr('');
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayErr(language === 'bn' ? 'সঠিক টাকার পরিমাণ লিখুন।' : 'Enter a valid payment amount.');
      return;
    }
    if (!payTxRef.trim()) {
      setPayErr(
        language === 'bn'
          ? 'ডুপ্লিকেট এন্ট্রি এড়াতে ট্রানজ্যাকশন রেফারেন্স / ভাউচার নম্বর দিন।'
          : 'Transaction reference or voucher number is required to prevent duplicates.'
      );
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await recordTreatmentPayment({
        treatmentFeeId: payModalFee.id,
        amount: amt,
        paymentMethod: payMethod,
        transactionReference: payTxRef.trim(),
        paymentDate: payDate || todayStr,
        paymentNotes: payNotes.trim(),
        isAdvance: payIsAdvance,
      });
      setPayModalFee(null);
      setPayAmount('');
      setPayTxRef('');
      setPayNotes('');
      notify(
        'success',
        language === 'bn'
          ? `পেমেন্ট ${res.receiptNumber} সংরক্ষিত হয়েছে ("Pending Verification" হিসেবে)। ভেরিফাই হওয়ার পর ফি ক্লিয়ার হবে।`
          : `Payment ${res.receiptNumber} logged as PENDING VERIFICATION. Fee clears once verified.`
      );
    } catch (err: any) {
      setPayErr(err?.message || 'Failed to record payment.');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifyErr('');
    setVerifySubmitting(true);
    try {
      const res = await verifyOrRejectPayment({
        paymentId: verifyTarget.payment.id,
        decision: verifyTarget.decision,
        verificationNotes: verifyNotes.trim(),
      });
      setVerifyTarget(null);
      setVerifyNotes('');
      notify(
        'success',
        verifyTarget.decision === 'Verified'
          ? res.cleared
            ? language === 'bn'
              ? 'পেমেন্ট ভেরিফাইড এবং ট্রিটমেন্ট ফি PAID / CLEARED হয়েছে!'
              : 'Payment verified and fee is now PAID / CLEARED!'
            : language === 'bn'
            ? 'আংশিক পেমেন্ট ভেরিফাইড হয়েছে।'
            : 'Partial payment verified and balance updated.'
          : language === 'bn'
          ? 'পেমেন্ট রিজেক্ট করা হয়েছে।'
          : 'Payment rejected.'
      );
    } catch (err: any) {
      setVerifyErr(err?.message || 'Verification failed.');
    } finally {
      setVerifySubmitting(false);
    }
  };

  const handleCreateMultiInvoice = async () => {
    if (selectedFeeIdsForInvoice.length === 0) return;
    const selectedFees = treatmentFees.filter((f) => selectedFeeIdsForInvoice.includes(f.id));
    const patientIds = new Set(selectedFees.map((f) => f.patientId));
    if (patientIds.size > 1) {
      notify(
        'error',
        language === 'bn'
          ? 'একটি ইনভয়েসে শুধুমাত্র একই রোগীর একাধিক ফি নির্বাচন করুন।'
          : 'Please select uninvoiced fees belonging to a single patient.'
      );
      return;
    }
    setIsCreatingInvoice(true);
    try {
      await generateInvoiceForFees({
        patientId: selectedFees[0].patientId,
        feeIds: selectedFeeIdsForInvoice,
      });
      setSelectedFeeIdsForInvoice([]);
      notify('success', language === 'bn' ? 'সমন্বিত ইনভয়েস সফলভাবে তৈরি হয়েছে।' : 'Consolidated invoice created.');
    } catch (err: any) {
      notify('error', err?.message || 'Could not generate invoice.');
    } finally {
      setIsCreatingInvoice(false);
    }
  };

  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjFee) return;
    setAdjErr('');
    if (!adjReason.trim()) {
      setAdjErr('Authorization reason is required.');
      return;
    }
    setAdjSaving(true);
    try {
      await applyFeeDiscountOrAdjustment({
        treatmentFeeId: adjFee.id,
        newTotalFee: adjTotal !== '' ? Number(adjTotal) : undefined,
        newDiscount: adjDiscount !== '' ? Number(adjDiscount) : undefined,
        newDueDate: adjDueDate,
        reason: adjReason.trim(),
      });
      setAdjFee(null);
      notify('success', language === 'bn' ? 'ফি / ডিসকাউন্ট আপডেট অনুমোদিত হয়েছে।' : 'Fee adjustment / discount approved.');
    } catch (err: any) {
      setAdjErr(err?.message || 'Could not update fee.');
    } finally {
      setAdjSaving(false);
    }
  };

  const handleWaiverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiveFee) return;
    setWaiveErr('');
    const amt = Number(waiveAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setWaiveErr('Enter a valid waiver amount.');
      return;
    }
    setWaiveSaving(true);
    try {
      await approveFeeWaiver({
        treatmentFeeId: waiveFee.id,
        waivedAmount: amt,
        reason: waiveReason.trim(),
      });
      setWaiveFee(null);
      notify('success', language === 'bn' ? 'ফি মওকুফ অনুমোদিত হয়েছে।' : 'Fee waiver approved.');
    } catch (err: any) {
      setWaiveErr(err?.message || 'Could not approve waiver.');
    } finally {
      setWaiveSaving(false);
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundFee) return;
    setRefundErr('');
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRefundErr('Enter a valid refund amount.');
      return;
    }
    setRefundSaving(true);
    try {
      const refCode = await approvePaymentRefund({
        treatmentFeeId: refundFee.id,
        refundAmount: amt,
        refundMethod,
        reason: refundReason.trim(),
        restoreBalance: refundRestoreBal,
      });
      setRefundFee(null);
      notify('success', `Refund ${refCode} processed and audited.`);
    } catch (err: any) {
      setRefundErr(err?.message || 'Could not process refund.');
    } finally {
      setRefundSaving(false);
    }
  };

  return (
    <div className="space-y-5 font-sans">
      {/* Header */}
      <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
            {mode === 'cleared' ? (
              <BadgeCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : mode === 'verification' ? (
              <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
            ) : (
              <Banknote className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <span>
              {mode === 'cleared'
                ? language === 'bn'
                  ? 'ক্লিয়ারড ফি ড্যাশবোর্ড ও রেজিস্টার'
                  : 'Cleared Fees Dashboard & Register'
                : mode === 'verification'
                ? language === 'bn'
                  ? 'পেমেন্ট ভেরিফিকেশন কিউ'
                  : 'Payment Verification Queue'
                : language === 'bn'
                ? 'বকেয়া ফি, ইনভয়েস ও পেমেন্ট ডেস্ক'
                : 'Outstanding Fees, Billing & Invoices'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'cleared'
              ? language === 'bn'
                ? 'ভেরিফাইড ও সম্পূর্ণ পরিশোধিত ট্রিটমেন্ট ফি, সংগ্রহ বিশ্লেষণ এবং ক্লিয়ারেন্স রসিদ'
                : 'Verified paid treatment fees, real-time collection analytics, and printable Fee Clearance Receipts.'
              : mode === 'verification'
              ? language === 'bn'
                ? 'অ্যাকাউন্ট্যান্ট / অ্যাডমিন কর্তৃক পেমেন্ট যাচাই ও অনুমোদন'
                : 'Payments must be verified before updating fee clearance status.'
              : language === 'bn'
              ? 'আংশিক/বকেয়া বিল সংগ্রহ, ইনভয়েস জেনারেশন, ডিসকাউন্ট, মওকুফ এবং রিফান্ড ব্যবস্থাপনা'
              : 'Collect partial or full payments, build patient invoices, and manage authorized discounts, waivers & refunds.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode === 'outstanding' && selectedFeeIdsForInvoice.length > 0 && (
            <button
              type="button"
              disabled={isCreatingInvoice}
              onClick={handleCreateMultiInvoice}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                Generate Invoice ({selectedFeeIdsForInvoice.length})
              </span>
            </button>
          )}
          {mode !== 'verification' && (
            <button
              type="button"
              onClick={() => exportClearedFeesCSV(filteredFees)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'bn' ? 'CSV এক্সপোর্ট' : 'Export CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {banner.msg}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* CLEARED FEES DASHBOARD KPIs & CHARTS (Section 7) */}
      {mode === 'cleared' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: 'Total Treatment Fees', val: formatBDT(kpis.totalFees), cls: 'text-slate-800' },
              { label: 'Total Cleared Fees', val: formatBDT(kpis.clearedFees), cls: 'text-emerald-700' },
              { label: 'Partially Paid', val: formatBDT(kpis.partialPaid), cls: 'text-amber-700' },
              { label: 'Total Outstanding', val: formatBDT(kpis.outstanding), cls: 'text-rose-700' },
              { label: 'Pending Verification', val: formatBDT(kpis.pendingVerify), cls: 'text-blue-700' },
              { label: 'Total Waived', val: formatBDT(kpis.waived), cls: 'text-violet-700' },
              { label: 'Total Refunded', val: formatBDT(kpis.refunded), cls: 'text-cyan-700' },
              { label: "Today's Cleared", val: formatBDT(kpis.todayCleared), cls: 'text-emerald-700' },
              { label: "This Month's Cleared", val: formatBDT(kpis.monthCleared), cls: 'text-indigo-700' },
            ].map((item) => (
              <div key={item.label} className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  {item.label}
                </span>
                <p className={`text-lg font-extrabold mt-1 tabular-nums ${item.cls}`}>{item.val}</p>
              </div>
            ))}
          </div>

          {!scopedPatientId && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Daily Collection Chart */}
              <div className="glass-card p-4 rounded-2xl border border-white/60">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">
                  {language === 'bn' ? 'দৈনিক ভেরিফাইড সংগ্রহ (১০ দিন)' : 'Daily Verified Collection (Last 10 Days)'}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartsData.daily}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: any) => formatBDT(Number(v))} />
                      <Bar dataKey="collected" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Monthly Collection Chart */}
              <div className="glass-card p-4 rounded-2xl border border-white/60">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">
                  {language === 'bn' ? 'মাসিক সংগ্রহ বিবরণী' : 'Monthly Verified Collection'}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartsData.monthly}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: any) => formatBDT(Number(v))} />
                      <Bar dataKey="collected" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Treatment-wise & Dentist-wise Revenue */}
              <div className="glass-card p-4 rounded-2xl border border-white/60">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">
                  {language === 'bn' ? 'চিকিৎসা-ভিত্তিক ও ডেন্টিস্ট সংগ্রহ' : 'Treatment-Wise Revenue'}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartsData.byTreatment} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 10 }} />
                      <YAxis dataKey="name" type="category" width={115} tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v: any) => formatBDT(Number(v))} />
                      <Bar dataKey="amount" fill="#0d9488" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Payment Method Breakdown + Dentist Collection */}
              <div className="glass-card p-4 rounded-2xl border border-white/60 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-2">
                    Payment Methods
                  </h3>
                  <div className="h-44 w-full">
                    {chartsData.byMethod.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400">
                        No verified payments yet
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={chartsData.byMethod}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={32}
                            outerRadius={58}
                            paddingAngle={3}
                          >
                            {chartsData.byMethod.map((_, idx) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v: any) => formatBDT(Number(v))} />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Dentist Collection vs Due
                  </h3>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs">
                    {chartsData.byDentist.length === 0 ? (
                      <p className="text-slate-400">No fee records yet</p>
                    ) : (
                      chartsData.byDentist.map((d) => (
                        <div
                          key={d.name}
                          className="bg-white/80 border border-slate-200/70 rounded-xl p-2 flex justify-between items-center gap-2 tabular-nums"
                        >
                          <span className="font-bold text-slate-700 truncate">{d.name}</span>
                          <div className="text-right shrink-0">
                            <div className="font-bold text-emerald-700">{formatBDT(d.collected)}</div>
                            {d.due > 0 && (
                              <div className="text-[10px] text-rose-600 font-semibold">
                                Due {formatBDT(d.due)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAYMENT VERIFICATION QUEUE MODE */}
      {mode === 'verification' ? (
        <div className="space-y-5">
          {!perms.canVerifyPayments && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-2.5 text-xs font-bold text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'আপনার শুধুমাত্র দেখার অনুমতি রয়েছে। পেমেন্ট ভেরিফাই করতে অ্যাকাউন্ট্যান্ট, ক্লিনিক অ্যাডমিন বা সুপার অ্যাডমিন অনুমোদন প্রয়োজন।'
                  : 'View-only mode: Only authorized Accountants, Clinic Admins, or Super Admins can verify or reject payments.'}
              </span>
            </div>
          )}

          <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Pending Verification ({pendingPaymentsList.length})
              </h3>
            </div>
            {pendingPaymentsList.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400 font-semibold">
                {language === 'bn'
                  ? 'কোনো পেন্ডিং পেমেন্ট ভেরিফিকেশনের জন্য অপেক্ষমাণ নেই।'
                  : 'No payments currently awaiting verification.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Receipt & Date</th>
                      <th className="px-4 py-3">Patient & Fee</th>
                      <th className="px-4 py-3">Method & Tx Ref</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Submitted By</th>
                      <th className="px-4 py-3 text-right">Verification Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white/80">
                    {pendingPaymentsList.map((p) => {
                      const fee = treatmentFees.find((f) => f.id === p.treatmentFeeId);
                      return (
                        <tr key={p.id} className="hover:bg-blue-50/30">
                          <td className="px-4 py-3 font-mono">
                            <div className="font-bold text-slate-800">{p.receiptNumber}</div>
                            <div className="text-[11px] text-slate-500">{p.paymentDate}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-800">{p.patientName}</div>
                            <div className="text-[11px] text-slate-500">
                              {fee?.treatmentName || 'Treatment'} · {fee?.feeNumber}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-slate-700">{p.paymentMethod}</span>
                            <div className="font-mono text-[11px] text-blue-700">{p.transactionReference}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-extrabold text-slate-900 tabular-nums">
                            {formatBDT(p.amount)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{p.recordedByName || p.recordedById}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {perms.canVerifyPayments ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVerifyTarget({ payment: p, decision: 'Verified' });
                                    setVerifyNotes('');
                                    setVerifyErr('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Verify</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVerifyTarget({ payment: p, decision: 'Rejected' });
                                    setVerifyNotes('');
                                    setVerifyErr('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Authorized Staff Only</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Verification Logs */}
          <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/80">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Recent Verification Decisions ({paymentVerifications.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 bg-white/75 max-h-80 overflow-y-auto text-xs">
              {paymentVerifications.length === 0 ? (
                <div className="p-6 text-center text-slate-400">No verification records yet.</div>
              ) : (
                paymentVerifications.slice(0, 25).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <span
                        className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded mr-2 ${
                          v.status === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {v.status}
                      </span>
                      <strong className="text-slate-800">{v.patientName}</strong> ·{' '}
                      <span className="font-mono font-bold tabular-nums">{formatBDT(v.amount)}</span>{' '}
                      <span className="text-slate-500">({v.transactionReference})</span>
                      {v.verificationNotes && (
                        <div className="text-[11px] text-slate-500 mt-0.5">{v.verificationNotes}</div>
                      )}
                    </div>
                    <div className="text-right text-[11px] text-slate-500">
                      <div>By {v.verifiedByName}</div>
                      <div className="font-mono">{v.verifiedAt.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        /* CLEARED FEES REGISTER OR OUTSTANDING FEES TABLE (Section 8) */
        <>
          {/* Filter Bar */}
          <div className="glass-card p-4 rounded-2xl border border-white/60 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    language === 'bn'
                      ? 'রোগীর আইডি, নাম, ট্রিটমেন্ট, ইনভয়েস বা ট্রানজ্যাকশন রেফ দিয়ে খুঁজুন...'
                      : 'Search Patient ID, Name, Treatment, Invoice, Tx Ref...'
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={datePreset}
                onChange={(e) => {
                  setDatePreset(e.target.value as any);
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 Days</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>

              <select
                value={filterDentist}
                onChange={(e) => {
                  setFilterDentist(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">All Dentists</option>
                {dentistsList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">All Categories</option>
                {TREATMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={filterMethod}
                onChange={(e) => {
                  setFilterMethod(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value="">All Payment Methods</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                {(
                  [
                    'PAID / CLEARED',
                    'PARTIALLY PAID',
                    'UNPAID',
                    'PENDING VERIFICATION',
                    'OVERDUE',
                    'WAIVED',
                    'REFUNDED',
                  ] as PaymentStatus[]
                ).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Custom Dates:</span>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
                />
                <span>to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
              <span>
                Showing <strong className="text-slate-800">{filteredFees.length}</strong> record(s)
              </span>
              <div className="flex items-center gap-2">
                <span className="font-bold">Sort:</span>
                {(['date', 'amount', 'due'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (sortBy === key) setSortAsc(!sortAsc);
                      else {
                        setSortBy(key);
                        setSortAsc(false);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 cursor-pointer ${
                      sortBy === key
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <ArrowDownUp className="w-3 h-3" />
                    <span className="capitalize">{key}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Searchable Register Table (Section 8) */}
          <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
            {pagedFees.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-600">
                  {mode === 'cleared'
                    ? language === 'bn'
                      ? 'কোনো ক্লিয়ারড ফি রেকর্ড পাওয়া যায়নি'
                      : 'No cleared fee records match your filters'
                    : language === 'bn'
                    ? 'কোনো বকেয়া বা বিলিং রেকর্ড পাওয়া যায়নি'
                    : 'No fee records match your filters'}
                </p>
                {mode === 'cleared' && filterStatus === 'PAID / CLEARED' && scopedFees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterStatus('ALL')}
                    className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Show all payment statuses ({scopedFees.length} total)
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/95 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      {mode === 'outstanding' && <th className="px-3 py-3">Inv</th>}
                      <th className="px-3 py-3 whitespace-nowrap">Patient ID</th>
                      <th className="px-3 py-3 whitespace-nowrap">Patient Name</th>
                      <th className="px-3 py-3 whitespace-nowrap">Treatment</th>
                      <th className="px-3 py-3 whitespace-nowrap">Dentist</th>
                      <th className="px-3 py-3 whitespace-nowrap">Treatment Date</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Total Fee</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Discount</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Paid Amount</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Due Amount</th>
                      <th className="px-3 py-3 whitespace-nowrap">Payment Status</th>
                      <th className="px-3 py-3 whitespace-nowrap">Clearance Date</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white/80">
                    {pagedFees.map((f) => {
                      const sm = PAYMENT_STATUS_META[f.paymentStatus] || PAYMENT_STATUS_META.UNPAID;
                      const isOverdue =
                        f.dueDate &&
                        todayStr > f.dueDate &&
                        toPaisa(f.outstandingBalance) > 0 &&
                        f.paymentStatus !== 'WAIVED';
                      const canSelectForInv = !f.invoiceId;

                      return (
                        <tr key={f.id} className="hover:bg-blue-50/25 transition">
                          {mode === 'outstanding' && (
                            <td className="px-3 py-3">
                              {canSelectForInv ? (
                                <input
                                  type="checkbox"
                                  checked={selectedFeeIdsForInvoice.includes(f.id)}
                                  onChange={() =>
                                    setSelectedFeeIdsForInvoice((prev) =>
                                      prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                                    )
                                  }
                                  className="rounded border-slate-300 text-indigo-600 cursor-pointer"
                                />
                              ) : (
                                <span className="font-mono text-[10px] text-slate-400" title={f.invoiceNumber}>
                                  INV
                                </span>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-3 font-mono font-bold text-slate-600 whitespace-nowrap">
                            {f.patientId.slice(0, 6).toUpperCase()}
                            <div className="text-[10px] text-slate-400">{f.feeNumber}</div>
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-800 whitespace-nowrap">
                            {f.patientName}
                            {f.invoiceNumber && (
                              <div className="font-mono text-[10px] text-blue-600">{f.invoiceNumber}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 max-w-[200px]">
                            <div className="font-semibold text-slate-800 truncate">{f.treatmentName}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {f.lastPaymentMethod ? `${f.lastPaymentMethod} · ${f.lastTransactionRef}` : f.treatmentCategory}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-slate-700 whitespace-nowrap">{f.dentistName}</td>
                          <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">{f.treatmentDate}</td>
                          <td className="px-3 py-3 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                            {formatBDT(f.totalFee)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatBDT(f.discount)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                            {formatBDT(f.verifiedPaidAmount)}
                            {(f.pendingVerificationAmount || 0) > 0 && (
                              <div className="text-[10px] text-blue-600 font-semibold">
                                +{formatBDT(f.pendingVerificationAmount)} pend.
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono font-bold text-rose-700 tabular-nums whitespace-nowrap">
                            {formatBDT(f.outstandingBalance)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border ${sm.cls}`}>
                              {isOverdue && f.paymentStatus !== 'OVERDUE' ? 'OVERDUE' : f.paymentStatus}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-mono text-slate-600 whitespace-nowrap">
                            {f.clearanceDate || '—'}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {perms.canRecordPayments &&
                                toPaisa(f.outstandingBalance) > toPaisa(f.pendingVerificationAmount || 0) &&
                                f.paymentStatus !== 'WAIVED' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayModalFee(f);
                                      setPayAmount(
                                        String(
                                          fromPaisa(
                                            Math.max(
                                              0,
                                              toPaisa(f.outstandingBalance) -
                                                toPaisa(f.pendingVerificationAmount || 0)
                                            )
                                          )
                                        )
                                      );
                                      setPayMethod('Cash');
                                      setPayTxRef('');
                                      setPayDate(todayStr);
                                      setPayNotes('');
                                      setPayIsAdvance(false);
                                      setPayErr('');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    Pay
                                  </button>
                                )}

                              <button
                                type="button"
                                onClick={() => openReceiptViewer(f)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 cursor-pointer"
                                title="View / Print Receipt"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>

                              {perms.canApproveDiscountsWaivers && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAdjFee(f);
                                      setAdjTotal(String(f.totalFee));
                                      setAdjDiscount(String(f.discount));
                                      setAdjDueDate(f.dueDate || '');
                                      setAdjReason('');
                                      setAdjErr('');
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-600 hover:text-indigo-700 cursor-pointer"
                                    title="Approve Discount / Adjust Fee"
                                  >
                                    <Percent className="w-3.5 h-3.5" />
                                  </button>

                                  {toPaisa(f.outstandingBalance) > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setWaiveFee(f);
                                        setWaiveAmount(String(f.outstandingBalance));
                                        setWaiveReason('');
                                        setWaiveErr('');
                                      }}
                                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-violet-100 text-slate-600 hover:text-violet-700 cursor-pointer"
                                      title="Approve Fee Waiver"
                                    >
                                      <SlidersHorizontal className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}

                              {perms.canManageRefunds &&
                                toPaisa(f.verifiedPaidAmount) - toPaisa(f.refundedAmount || 0) > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRefundFee(f);
                                      setRefundAmount(
                                        String(
                                          fromPaisa(
                                            toPaisa(f.verifiedPaidAmount) - toPaisa(f.refundedAmount || 0)
                                          )
                                        )
                                      );
                                      setRefundMethod('Cash');
                                      setRefundReason('');
                                      setRefundRestoreBal(true);
                                      setRefundErr('');
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 cursor-pointer"
                                    title="Approve Refund"
                                  >
                                    <RefreshCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-semibold">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Patient / Clinic Invoices Snapshot (in Outstanding / Billing Mode) */}
          {mode === 'outstanding' && scopedInvoices.length > 0 && (
            <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/80">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Generated Invoices ({scopedInvoices.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 bg-white/80 max-h-64 overflow-y-auto text-xs">
                {scopedInvoices.map((inv) => {
                  const sm = PAYMENT_STATUS_META[inv.paymentStatus] || PAYMENT_STATUS_META.UNPAID;
                  return (
                    <div key={inv.id} className="px-5 py-3 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <span className="font-mono font-bold text-blue-700 mr-2">{inv.invoiceNumber}</span>
                        <strong className="text-slate-800">{inv.patientName}</strong>
                        <span className="text-slate-400 ml-2 font-mono">{inv.issueDate}</span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span>Payable: <strong>{formatBDT(inv.finalPayable)}</strong></span>
                        <span className="text-emerald-700">Verified: <strong>{formatBDT(inv.verifiedPaid)}</strong></span>
                        <span className="text-rose-700">Due: <strong>{formatBDT(inv.outstandingBalance)}</strong></span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${sm.cls}`}>
                          {inv.paymentStatus}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL: RECORD PAYMENT */}
      {payModalFee && (
        <ModalPortal>
          <div
            onClick={() => !paySubmitting && setPayModalFee(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4 my-auto"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>{language === 'bn' ? 'পেমেন্ট গ্রহণ করুন' : 'Record Treatment Payment'}</span>
                </h3>
                <button type="button" onClick={() => setPayModalFee(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-[11px] text-blue-900 font-semibold">
                Payments enter <strong>PENDING VERIFICATION</strong> when recorded. The fee status becomes{' '}
                <strong>PAID / CLEARED</strong> only after authorized verification covers the full payable balance.
              </div>

              {payErr && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">
                  {payErr}
                </div>
              )}

              <form onSubmit={handleRecordPaymentSubmit} className="space-y-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1 tabular-nums">
                  <div className="font-bold text-slate-800">
                    {payModalFee.patientName} — {payModalFee.treatmentName}
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Final Payable: {formatBDT(payModalFee.finalPayable)}</span>
                    <span className="font-bold text-rose-700">
                      Remaining Due: {formatBDT(payModalFee.outstandingBalance)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Amount Received (৳) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      step="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Payment Method *</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Transaction / Voucher Ref *</label>
                    <input
                      type="text"
                      required
                      value={payTxRef}
                      onChange={(e) => setPayTxRef(e.target.value)}
                      placeholder="e.g. BKS-90812 / VCH-102"
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Payment Date *</label>
                    <input
                      type="date"
                      required
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono outline-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payIsAdvance}
                    onChange={(e) => setPayIsAdvance(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span>Mark as advance payment (treatment ongoing)</span>
                </label>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Payment Notes</label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setPayModalFee(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={paySubmitting}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                  >
                    {paySubmitting ? 'Submitting...' : 'Submit Payment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: VERIFY / REJECT PAYMENT */}
      {verifyTarget && (
        <ModalPortal>
          <div
            onClick={() => !verifySubmitting && setVerifyTarget(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4"
            >
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800">
                  {verifyTarget.decision === 'Verified'
                    ? 'Confirm Payment Verification'
                    : 'Reject Payment Entry'}
                </h3>
                <button type="button" onClick={() => setVerifyTarget(null)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {verifyErr && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">
                  {verifyErr}
                </div>
              )}
              <form onSubmit={handleVerifySubmit} className="space-y-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                  <div>
                    Receipt: <strong className="font-mono">{verifyTarget.payment.receiptNumber}</strong> ·{' '}
                    <strong>{verifyTarget.payment.patientName}</strong>
                  </div>
                  <div>
                    Amount: <strong className="font-mono">{formatBDT(verifyTarget.payment.amount)}</strong> via{' '}
                    <strong>{verifyTarget.payment.paymentMethod}</strong> (Ref: {verifyTarget.payment.transactionReference})
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    {verifyTarget.decision === 'Rejected' ? 'Rejection Reason *' : 'Verification Notes (Optional)'}
                  </label>
                  <input
                    type="text"
                    required={verifyTarget.decision === 'Rejected'}
                    value={verifyNotes}
                    onChange={(e) => setVerifyNotes(e.target.value)}
                    placeholder={
                      verifyTarget.decision === 'Rejected'
                        ? 'e.g. Transaction reference mismatch'
                        : 'Confirmed against bank/cash register'
                    }
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setVerifyTarget(null)}
                    className="px-4 py-2 rounded-xl font-bold bg-slate-100 text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={verifySubmitting}
                    className={`px-5 py-2 rounded-xl font-bold text-white cursor-pointer disabled:opacity-60 ${
                      verifyTarget.decision === 'Verified'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-rose-600 hover:bg-rose-700'
                    }`}
                  >
                    {verifySubmitting
                      ? 'Processing...'
                      : verifyTarget.decision === 'Verified'
                      ? 'Verify & Update Ledger'
                      : 'Confirm Rejection'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: APPROVE DISCOUNT / FEE ADJUSTMENT */}
      {adjFee && (
        <ModalPortal>
          <div
            onClick={() => !adjSaving && setAdjFee(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800">Approve Discount / Fee Adjustment</h3>
                <button type="button" onClick={() => setAdjFee(null)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {adjErr && <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">{adjErr}</div>}
              <form onSubmit={handleAdjustmentSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Total Fee (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={adjTotal}
                      onChange={(e) => setAdjTotal(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Approved Discount (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={adjDiscount}
                      onChange={(e) => setAdjDiscount(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={adjDueDate}
                    onChange={(e) => setAdjDueDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Authorization Reason *</label>
                  <input
                    type="text"
                    required
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder="Reason for discount or adjustment"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setAdjFee(null)} className="px-4 py-2 rounded-xl font-bold bg-slate-100 text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={adjSaving} className="px-5 py-2 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer">
                    {adjSaving ? 'Saving...' : 'Save Adjustment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: FEE WAIVER */}
      {waiveFee && (
        <ModalPortal>
          <div
            onClick={() => !waiveSaving && setWaiveFee(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-800">Approve Fee Waiver</h3>
                <button type="button" onClick={() => setWaiveFee(null)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {waiveErr && <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">{waiveErr}</div>}
              <form onSubmit={handleWaiverSubmit} className="space-y-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  Outstanding Balance: <strong className="font-mono">{formatBDT(waiveFee.outstandingBalance)}</strong>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Waiver Amount (৳) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={waiveFee.outstandingBalance}
                    value={waiveAmount}
                    onChange={(e) => setWaiveAmount(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Authorization Reason *</label>
                  <input
                    type="text"
                    required
                    value={waiveReason}
                    onChange={(e) => setWaiveReason(e.target.value)}
                    placeholder="Charity / Hardship / Doctor approval"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setWaiveFee(null)} className="px-4 py-2 rounded-xl font-bold bg-slate-100 text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={waiveSaving} className="px-5 py-2 rounded-xl font-bold bg-violet-600 hover:bg-violet-700 text-white cursor-pointer">
                    {waiveSaving ? 'Approving...' : 'Approve Waiver'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: APPROVE REFUND */}
      {refundFee && (
        <ModalPortal>
          <div
            onClick={() => !refundSaving && setRefundFee(null)}
            className="fixed inset-0 z-[105] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
          >
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-rose-700">Process Patient Refund</h3>
                <button type="button" onClick={() => setRefundFee(null)} className="p-1 text-slate-400 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {refundErr && <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs font-bold">{refundErr}</div>}
              <form onSubmit={handleRefundSubmit} className="space-y-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  Refundable Verified Balance:{' '}
                  <strong className="font-mono">
                    {formatBDT(fromPaisa(toPaisa(refundFee.verifiedPaidAmount) - toPaisa(refundFee.refundedAmount || 0)))}
                  </strong>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Refund Amount (৳) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Refund Method</label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={refundRestoreBal}
                    onChange={(e) => setRefundRestoreBal(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600"
                  />
                  <span>Restore refunded amount back to outstanding due (uncheck for cancelled treatment)</span>
                </label>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Refund Reason *</label>
                  <input
                    type="text"
                    required
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Treatment cancelled / Overpayment refund"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setRefundFee(null)} className="px-4 py-2 rounded-xl font-bold bg-slate-100 text-slate-600 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={refundSaving} className="px-5 py-2 rounded-xl font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer">
                    {refundSaving ? 'Refunding...' : 'Confirm Refund'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL: RECEIPT & CLEARANCE CERTIFICATE PREVIEW + PRINT */}
      {receiptPreview && (
        <ModalPortal>
          <div
            onClick={() => setReceiptPreview(null)}
            className="fixed inset-0 z-[110] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 font-sans"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                  <FileCheck2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {receiptPreview.fee.paymentStatus === 'PAID / CLEARED'
                      ? 'Treatment Fee Clearance Receipt'
                      : 'Payment Receipt Preview'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => printHtmlViaIframe(receiptPreview.html)}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptPreview(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto bg-slate-100 p-4">
                <iframe
                  title="Receipt Preview"
                  srcDoc={receiptPreview.html}
                  className="w-full h-[640px] bg-white rounded-xl border border-slate-200"
                />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
