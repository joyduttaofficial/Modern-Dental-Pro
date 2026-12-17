import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ModalPortal } from './ModalPortal';
import { formatBDT, getEffectivePermissions, getTodayLocalDate, printHtmlViaIframe, toPaisa, fromPaisa, TREATMENT_CATEGORIES } from '../utils/clinicalBilling';
import { computeDoctorCommissionBreakdown } from '../utils/operationsService';
import { CompensationModel, DoctorProfile } from '../types';
import {
  BadgeDollarSign,
  Plus,
  CheckCircle2,
  Printer,
  Download,
  Sliders,
  Wallet,
  X,
  FileSpreadsheet,
} from 'lucide-react';

const COMPENSATION_MODELS: CompensationModel[] = [
  'Fixed Monthly Salary',
  'Per Consultation Fee',
  'Per Treatment Fee',
  'Percentage-Based Commission',
  'Fixed Amount Per Procedure',
  'Custom Agreement',
];

export const DoctorCompensation: React.FC = () => {
  const {
    currentUser,
    clinicSettings,
    doctors,
    commissionRules,
    commissionLedger,
    saveDoctorCommissionRule,
    recordManualCommissionAdjustment,
    accrueMonthlySalary,
    markCommissionPayout,
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const isDoctorOnly = currentUser?.role === 'doctor' && !effPerms.canManageCommissions;
  const canManage = Boolean(effPerms.canManageCommissions || currentUser?.role === 'admin');

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(() =>
    isDoctorOnly && currentUser?.linkedDoctorId ? currentUser.linkedDoctorId : ''
  );
  const [periodMonth, setPeriodMonth] = useState<string>(getTodayLocalDate().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedLedgerIds, setSelectedLedgerIds] = useState<string[]>([]);
  const [payoutRef, setPayoutRef] = useState('');

  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [isAdjModalOpen, setIsAdjModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Rule form state
  const [ruleDoctorId, setRuleDoctorId] = useState('');
  const [model, setModel] = useState<CompensationModel>('Percentage-Based Commission');
  const [consultPercent, setConsultPercent] = useState(50);
  const [treatPercent, setTreatPercent] = useState(40);
  const [fixedSalary, setFixedSalary] = useState(0);
  const [fixedProcedureFee, setFixedProcedureFee] = useState(0);
  const [eligibleOn, setEligibleOn] = useState<'verified_collection' | 'invoiced_value'>('verified_collection');
  const [effectiveDate, setEffectiveDate] = useState(getTodayLocalDate());
  const [paymentSchedule, setPaymentSchedule] = useState<'Monthly' | 'Bi-Weekly' | 'Weekly'>('Monthly');
  const [ruleNotes, setRuleNotes] = useState('');
  const [previewGross, setPreviewGross] = useState(5000);

  // Adjustment form state
  const [adjDoctorId, setAdjDoctorId] = useState('');
  const [adjAmount, setAdjAmount] = useState(500);
  const [adjReason, setAdjReason] = useState('');

  const visibleDoctors = useMemo(() => {
    if (isDoctorOnly && currentUser?.linkedDoctorId) {
      return doctors.filter((d) => d.id === currentUser.linkedDoctorId);
    }
    return doctors;
  }, [doctors, isDoctorOnly, currentUser]);

  const activeRuleByDoctor = useMemo(() => {
    const map = new Map<string, (typeof commissionRules)[0]>();
    for (const r of commissionRules) {
      if (!r.isActive) continue;
      if (!map.has(r.doctorId)) {
        map.set(r.doctorId, r);
      }
    }
    return map;
  }, [commissionRules]);

  const filteredLedger = useMemo(() => {
    return commissionLedger.filter((e) => {
      if (isDoctorOnly && currentUser?.linkedDoctorId && e.doctorId !== currentUser.linkedDoctorId) return false;
      if (selectedDoctorId && e.doctorId !== selectedDoctorId) return false;
      if (periodMonth && e.periodMonth !== periodMonth) return false;
      if (statusFilter && e.status !== statusFilter) return false;
      return true;
    });
  }, [commissionLedger, isDoctorOnly, currentUser, selectedDoctorId, periodMonth, statusFilter]);

  const totals = useMemo(() => {
    const grossPaisa = filteredLedger.reduce((s, e) => s + (e.entryType === 'refund_reversal' ? -toPaisa(e.grossAmount) : toPaisa(e.grossAmount)), 0);
    const doctorPaisa = filteredLedger.reduce((s, e) => s + toPaisa(e.doctorShare), 0);
    const clinicPaisa = filteredLedger.reduce((s, e) => s + toPaisa(e.clinicShare), 0);
    const paidPaisa = filteredLedger.filter((e) => e.status === 'Paid').reduce((s, e) => s + toPaisa(e.doctorShare), 0);
    return {
      gross: fromPaisa(grossPaisa),
      doctorShare: fromPaisa(doctorPaisa),
      clinicShare: fromPaisa(clinicPaisa),
      paidOut: fromPaisa(paidPaisa),
      unpaidPayable: fromPaisa(Math.max(0, doctorPaisa - paidPaisa)),
    };
  }, [filteredLedger]);

  const livePreview = useMemo(() => {
    return computeDoctorCommissionBreakdown({
      grossAmount: previewGross,
      rule: {
        id: 'preview',
        doctorId: ruleDoctorId,
        doctorName: '',
        model,
        consultationFeeSharePercent: consultPercent,
        treatmentCommissionPercent: treatPercent,
        fixedMonthlySalary: fixedSalary,
        fixedAmountPerProcedure: fixedProcedureFee,
        eligibleOn,
        effectiveDate,
        paymentSchedule,
        isActive: true,
        createdById: '',
        createdByName: '',
        createdAt: '',
      },
    });
  }, [previewGross, ruleDoctorId, model, consultPercent, treatPercent, fixedSalary, fixedProcedureFee, eligibleOn, effectiveDate, paymentSchedule]);

  const openRuleModal = (doc?: DoctorProfile) => {
    const targetDoc = doc || visibleDoctors[0];
    if (!targetDoc) return;
    const existing = activeRuleByDoctor.get(targetDoc.id);
    setRuleDoctorId(targetDoc.id);
    setModel(existing?.model || 'Percentage-Based Commission');
    setConsultPercent(existing?.consultationFeeSharePercent ?? 50);
    setTreatPercent(existing?.treatmentCommissionPercent ?? 40);
    setFixedSalary(existing?.fixedMonthlySalary ?? 0);
    setFixedProcedureFee(existing?.fixedAmountPerProcedure ?? 0);
    setEligibleOn(existing?.eligibleOn || 'verified_collection');
    setEffectiveDate(getTodayLocalDate());
    setPaymentSchedule(existing?.paymentSchedule || 'Monthly');
    setRuleNotes(existing?.notes || '');
    setIsRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const docObj = doctors.find((d) => d.id === ruleDoctorId);
    if (!docObj) return;
    setSaving(true);
    setFeedback(null);
    try {
      await saveDoctorCommissionRule({
        doctorId: docObj.id,
        doctorName: docObj.fullName,
        model,
        consultationFeeSharePercent: consultPercent,
        treatmentCommissionPercent: treatPercent,
        fixedMonthlySalary: fixedSalary,
        fixedAmountPerProcedure: fixedProcedureFee,
        eligibleOn,
        effectiveDate,
        paymentSchedule,
        notes: ruleNotes,
      });
      setIsRuleModalOpen(false);
      setFeedback({ type: 'success', msg: `Saved compensation agreement for ${docObj.fullName}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to save agreement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAccrueSalary = async (docObj: DoctorProfile) => {
    const rule = activeRuleByDoctor.get(docObj.id);
    if (!rule) return;
    setFeedback(null);
    try {
      await accrueMonthlySalary({ doctor: docObj, rule, periodMonth });
      setFeedback({ type: 'success', msg: `Accrued monthly salary for ${docObj.fullName} (${periodMonth}).` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Could not accrue salary.' });
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const docObj = doctors.find((d) => d.id === adjDoctorId);
    if (!docObj) return;
    setSaving(true);
    try {
      await recordManualCommissionAdjustment({
        doctorId: docObj.id,
        doctorName: docObj.fullName,
        amount: Number(adjAmount),
        periodMonth,
        reason: adjReason,
        branchId: docObj.primaryBranchId,
      });
      setIsAdjModalOpen(false);
      setAdjReason('');
      setFeedback({ type: 'success', msg: `Recorded adjustment for ${docObj.fullName}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Adjustment failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async () => {
    if (selectedLedgerIds.length === 0) return;
    try {
      await markCommissionPayout(selectedLedgerIds, payoutRef || `PAY-${getTodayLocalDate()}`);
      setSelectedLedgerIds([]);
      setPayoutRef('');
      setFeedback({ type: 'success', msg: 'Selected commission entries marked as Paid.' });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Could not mark payout.' });
    }
  };

  const handleExportCSV = () => {
    const headers = ['Ledger Code', 'Doctor', 'Type', 'Patient', 'Month', 'Gross (BDT)', 'Rate %', 'Doctor Share', 'Clinic Share', 'Status', 'Notes'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredLedger.map((e) => [
      e.ledgerCode,
      e.doctorName,
      e.entryType,
      e.patientName || '',
      e.periodMonth,
      e.grossAmount,
      e.commissionRatePercent,
      e.doctorShare,
      e.clinicShare,
      e.status,
      e.notes || '',
    ]);
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `doctor-commission-statement-${periodMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintStatement = () => {
    const docName = selectedDoctorId ? doctors.find((d) => d.id === selectedDoctorId)?.fullName || 'Selected Doctor' : 'All Doctors';
    const rowsHtml = filteredLedger
      .map(
        (e) => `
      <tr>
        <td>${e.ledgerCode}</td>
        <td>${e.doctorName}</td>
        <td>${e.entryType}</td>
        <td>${e.patientName || '-'}</td>
        <td style="text-align:right">${formatBDT(e.grossAmount)}</td>
        <td style="text-align:right">${e.commissionRatePercent}%</td>
        <td style="text-align:right;font-weight:700">${formatBDT(e.doctorShare)}</td>
        <td style="text-align:right">${formatBDT(e.clinicShare)}</td>
        <td>${e.status}</td>
      </tr>`
      )
      .join('');
    printHtmlViaIframe(`<!DOCTYPE html><html><head><title>Doctor Commission Statement</title><style>
      body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-top:14px}
      th,td{border:1px solid #cbd5e1;padding:7px 9px}
      th{background:#f1f5f9;text-align:left}
    </style></head><body>
      <h2>${clinicSettings?.clinicName || 'Modern Dental Pro'} — Doctor Compensation Statement</h2>
      <p><strong>Doctor:</strong> ${docName} · <strong>Period:</strong> ${periodMonth}</p>
      <p><strong>Total Doctor Earnings:</strong> ${formatBDT(totals.doctorShare)} · <strong>Clinic Share:</strong> ${formatBDT(totals.clinicShare)} · <strong>Paid:</strong> ${formatBDT(totals.paidOut)} · <strong>Payable:</strong> ${formatBDT(totals.unpaidPayable)}</p>
      <table><thead><tr><th>Code</th><th>Doctor</th><th>Type</th><th>Patient</th><th>Gross</th><th>Rate</th><th>Doctor Share</th><th>Clinic Share</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table>
    </body></html>`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <BadgeDollarSign className="w-6 h-6 text-emerald-600" />
            <span>Doctor Compensation & Commission Ledger</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Transparent fee-split calculation triggered on verified payments with automatic refund reversals & printable statements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && visibleDoctors.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => openRuleModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Configure Agreement</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdjDoctorId(visibleDoctors[0].id);
                  setIsAdjModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Manual Adjustment</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintStatement}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${
            feedback.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Verified Gross</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">{formatBDT(totals.gross)}</p>
        </div>
        <div className="bg-white/90 border border-blue-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-blue-700 uppercase">Doctor Earnings</p>
          <p className="text-xl font-extrabold text-blue-700 mt-1 tabular-nums">{formatBDT(totals.doctorShare)}</p>
        </div>
        <div className="bg-white/90 border border-teal-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-teal-700 uppercase">Clinic Share</p>
          <p className="text-xl font-extrabold text-teal-700 mt-1 tabular-nums">{formatBDT(totals.clinicShare)}</p>
        </div>
        <div className="bg-white/90 border border-emerald-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-emerald-700 uppercase">Paid Out</p>
          <p className="text-xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatBDT(totals.paidOut)}</p>
        </div>
        <div className="bg-white/90 border border-amber-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-amber-700 uppercase">Net Payable</p>
          <p className="text-xl font-extrabold text-amber-700 mt-1 tabular-nums">{formatBDT(totals.unpaidPayable)}</p>
        </div>
      </div>

      {/* Active Doctor Agreements Table */}
      <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-blue-600" />
          <span>Active Doctor Compensation Agreements</span>
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="py-2 pr-3">Doctor</th>
                <th className="py-2 px-3">Model</th>
                <th className="py-2 px-3">Treatment % / Fixed</th>
                <th className="py-2 px-3">Consult %</th>
                <th className="py-2 px-3">Monthly Salary</th>
                <th className="py-2 px-3">Eligible On</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleDoctors.map((docObj) => {
                const rule = activeRuleByDoctor.get(docObj.id);
                return (
                  <tr key={docObj.id}>
                    <td className="py-2.5 pr-3 font-bold text-slate-800">{docObj.fullName}</td>
                    <td className="py-2.5 px-3">{rule?.model || 'Not Configured'}</td>
                    <td className="py-2.5 px-3 tabular-nums">
                      {rule
                        ? rule.model === 'Fixed Amount Per Procedure'
                          ? formatBDT(rule.fixedAmountPerProcedure)
                          : `${rule.treatmentCommissionPercent}%`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{rule ? `${rule.consultationFeeSharePercent}%` : '-'}</td>
                    <td className="py-2.5 px-3 tabular-nums">{rule ? formatBDT(rule.fixedMonthlySalary) : '-'}</td>
                    <td className="py-2.5 px-3">{rule ? (rule.eligibleOn === 'verified_collection' ? 'Verified Payments' : 'Invoiced Value') : '-'}</td>
                    <td className="py-2.5 pl-3 text-right space-x-2">
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openRuleModal(docObj)}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold cursor-pointer"
                          >
                            {rule ? 'Edit Rule' : 'Set Rule'}
                          </button>
                          {rule && (rule.fixedMonthlySalary || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => handleAccrueSalary(docObj)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold cursor-pointer"
                            >
                              Accrue {periodMonth} Salary
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filters & Payout Bar */}
      <div className="bg-white/90 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!isDoctorOnly && (
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold"
            >
              <option value="">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.fullName}</option>
              ))}
            </select>
          )}
          <input
            type="month"
            value={periodMonth}
            onChange={(e) => setPeriodMonth(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            <option value="Earned">Earned</option>
            <option value="Approved">Approved</option>
            <option value="Paid">Paid</option>
            <option value="Reversed">Reversed</option>
          </select>
        </div>

        {canManage && selectedLedgerIds.length > 0 && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={payoutRef}
              onChange={(e) => setPayoutRef(e.target.value)}
              placeholder="Payout Ref (e.g. BANK-102)"
              className="px-3 py-1.5 border border-slate-200 rounded-xl text-xs"
            />
            <button
              type="button"
              onClick={handleMarkPaid}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Mark {selectedLedgerIds.length} Paid</span>
            </button>
          </div>
        )}
      </div>

      {/* Commission Ledger Table */}
      <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              {canManage && <th className="py-2 pr-2">Sel</th>}
              <th className="py-2 pr-3">Code</th>
              <th className="py-2 px-3">Doctor</th>
              <th className="py-2 px-3">Type</th>
              <th className="py-2 px-3">Patient / Notes</th>
              <th className="py-2 px-3 text-right">Gross</th>
              <th className="py-2 px-3 text-right">Rate</th>
              <th className="py-2 px-3 text-right">Doctor Share</th>
              <th className="py-2 px-3 text-right">Clinic Share</th>
              <th className="py-2 pl-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLedger.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-400">
                  No commission ledger entries for this filter. Commissions auto-accrue when patient payments are verified.
                </td>
              </tr>
            ) : (
              filteredLedger.map((entry) => (
                <tr key={entry.id}>
                  {canManage && (
                    <td className="py-2.5 pr-2">
                      {entry.status !== 'Paid' && entry.status !== 'Reversed' && (
                        <input
                          type="checkbox"
                          checked={selectedLedgerIds.includes(entry.id)}
                          onChange={() =>
                            setSelectedLedgerIds((prev) =>
                              prev.includes(entry.id) ? prev.filter((x) => x !== entry.id) : [...prev, entry.id]
                            )
                          }
                        />
                      )}
                    </td>
                  )}
                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-700">{entry.ledgerCode}</td>
                  <td className="py-2.5 px-3 font-bold text-slate-800">{entry.doctorName}</td>
                  <td className="py-2.5 px-3">{entry.entryType}</td>
                  <td className="py-2.5 px-3 text-slate-600">
                    {entry.patientName ? <strong>{entry.patientName} · </strong> : null}
                    {entry.notes}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatBDT(entry.grossAmount)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{entry.commissionRatePercent}%</td>
                  <td className={`py-2.5 px-3 text-right font-extrabold tabular-nums ${entry.doctorShare < 0 ? 'text-rose-700' : 'text-blue-700'}`}>
                    {formatBDT(entry.doctorShare)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatBDT(entry.clinicShare)}</td>
                  <td className="py-2.5 pl-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        entry.status === 'Paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : entry.status === 'Reversed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Compensation Agreement Modal */}
      {isRuleModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white max-w-xl w-full rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4 my-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">Configure Doctor Compensation Agreement</h3>
                <button type="button" onClick={() => setIsRuleModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleSaveRule} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Doctor *</label>
                    <select value={ruleDoctorId} onChange={(e) => setRuleDoctorId(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                      {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Compensation Model *</label>
                    <select value={model} onChange={(e) => setModel(e.target.value as CompensationModel)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                      {COMPENSATION_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Treatment Commission %</label>
                    <input type="number" min={0} max={100} value={treatPercent} onChange={(e) => setTreatPercent(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Consultation Fee Share %</label>
                    <input type="number" min={0} max={100} value={consultPercent} onChange={(e) => setConsultPercent(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Fixed Monthly Salary (BDT)</label>
                    <input type="number" min={0} value={fixedSalary} onChange={(e) => setFixedSalary(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Fixed Per Procedure (BDT)</label>
                    <input type="number" min={0} value={fixedProcedureFee} onChange={(e) => setFixedProcedureFee(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Eligible Trigger</label>
                    <select value={eligibleOn} onChange={(e) => setEligibleOn(e.target.value as any)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                      <option value="verified_collection">Verified Payment Collection</option>
                      <option value="invoiced_value">Invoiced Treatment Value</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Effective Date</label>
                    <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                  </div>
                </div>

                {/* Live Calculation Preview */}
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-900">Live Fee Split Preview</span>
                    <input type="number" value={previewGross} onChange={(e) => setPreviewGross(Number(e.target.value))} className="w-24 border border-emerald-300 bg-white rounded-lg px-2 py-1 text-right font-bold" />
                  </div>
                  <p className="text-emerald-800">
                    Treatment Fee: <strong>{formatBDT(livePreview.grossAmount)}</strong> · Rate: <strong>{livePreview.ratePercent}%</strong> → Doctor Share: <strong>{formatBDT(livePreview.doctorShare)}</strong> · Clinic Share: <strong>{formatBDT(livePreview.clinicShare)}</strong>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Agreement Notes</label>
                  <input type="text" value={ruleNotes} onChange={(e) => setRuleNotes(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsRuleModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Agreement'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Manual Adjustment Modal */}
      {isAdjModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">Manual Compensation Adjustment</h3>
                <button type="button" onClick={() => setIsAdjModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleSaveAdjustment} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Doctor *</label>
                  <select value={adjDoctorId} onChange={(e) => setAdjDoctorId(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Amount (+Bonus / -Deduction BDT) *</label>
                  <input type="number" required value={adjAmount} onChange={(e) => setAdjAmount(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Audit Reason *</label>
                  <input type="text" required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="e.g. Monthly Case Bonus / Deduction" className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs" />
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsAdjModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">Cancel</button>
                  <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">Record Adjustment</button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
