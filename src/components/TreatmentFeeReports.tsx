import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  exportClearedFeesCSV,
  formatBDT,
  fromPaisa,
  getEffectivePermissions,
  getTodayLocalDate,
  toPaisa,
} from '../utils/clinicalBilling';
import {
  BarChart3,
  Calendar,
  Download,
  FileSpreadsheet,
  Lock,
  Search,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

export const TreatmentFeeReports: React.FC = () => {
  const {
    currentUser,
    language,
    clinicalLogs,
    treatmentFees,
    refunds,
    auditLogs,
  } = useApp();

  const perms = getEffectivePermissions(currentUser);
  const canSeeFinancial = perms.canViewFinancialReports;
  const canSeeAudit = Boolean(
    perms.canViewAuditLogs || perms.canVerifyPayments || currentUser?.role === 'admin'
  );

  const [tab, setTab] = useState<'clinical' | 'financial' | 'audit'>(
    canSeeFinancial ? 'financial' : 'clinical'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');

  const todayStr = getTodayLocalDate();

  // Filtered clinical logs
  const filteredClinical = useMemo(() => {
    return clinicalLogs.filter((l) => {
      if (dateFrom && l.treatmentDate < dateFrom) return false;
      if (dateTo && l.treatmentDate > dateTo) return false;
      return true;
    });
  }, [clinicalLogs, dateFrom, dateTo]);

  // Doctor-wise Clinical Summary
  const clinicalByDoctor = useMemo(() => {
    const map = new Map<
      string,
      {
        dentistName: string;
        total: number;
        completed: number;
        inProgress: number;
        planned: number;
        cancelled: number;
        signed: number;
        followUpsDue: number;
        categories: Map<string, number>;
      }
    >();

    filteredClinical.forEach((l) => {
      const key = l.dentistName || 'Dentist';
      const entry = map.get(key) || {
        dentistName: key,
        total: 0,
        completed: 0,
        inProgress: 0,
        planned: 0,
        cancelled: 0,
        signed: 0,
        followUpsDue: 0,
        categories: new Map<string, number>(),
      };
      entry.total += 1;
      if (l.treatmentStatus === 'Completed') entry.completed += 1;
      if (l.treatmentStatus === 'In Progress' || l.treatmentStatus === 'On Hold') entry.inProgress += 1;
      if (l.treatmentStatus === 'Planned') entry.planned += 1;
      if (l.treatmentStatus === 'Cancelled') entry.cancelled += 1;
      if (l.doctorApproval?.approved) entry.signed += 1;
      if (l.followUpDate && l.followUpDate >= todayStr && l.treatmentStatus !== 'Cancelled') {
        entry.followUpsDue += 1;
      }
      entry.categories.set(l.treatmentCategory, (entry.categories.get(l.treatmentCategory) || 0) + 1);
      map.set(key, entry);
    });

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredClinical, todayStr]);

  // Filtered fees for Financial Reports
  const filteredFees = useMemo(() => {
    return treatmentFees.filter((f) => {
      const dt = f.treatmentDate || f.createdAt.slice(0, 10);
      if (dateFrom && dt < dateFrom) return false;
      if (dateTo && dt > dateTo) return false;
      return true;
    });
  }, [treatmentFees, dateFrom, dateTo]);

  // Doctor-wise Financial Report
  const financialByDoctor = useMemo(() => {
    const map = new Map<
      string,
      {
        dentistName: string;
        totalFeeP: number;
        discountP: number;
        netPayableP: number;
        collectedP: number;
        outstandingP: number;
        refundedP: number;
        clearedCount: number;
        partialCount: number;
      }
    >();

    filteredFees.forEach((f) => {
      const key = f.dentistName || 'Dentist';
      const row = map.get(key) || {
        dentistName: key,
        totalFeeP: 0,
        discountP: 0,
        netPayableP: 0,
        collectedP: 0,
        outstandingP: 0,
        refundedP: 0,
        clearedCount: 0,
        partialCount: 0,
      };
      row.totalFeeP += toPaisa(f.totalFee);
      row.discountP += toPaisa(f.discount);
      row.netPayableP += toPaisa(f.finalPayable);
      row.collectedP += toPaisa(f.verifiedPaidAmount);
      row.outstandingP += toPaisa(f.outstandingBalance);
      row.refundedP += toPaisa(f.refundedAmount || 0);
      if (f.paymentStatus === 'PAID / CLEARED') row.clearedCount += 1;
      if (f.paymentStatus === 'PARTIALLY PAID') row.partialCount += 1;
      map.set(key, row);
    });

    return Array.from(map.values()).sort((a, b) => b.collectedP - a.collectedP);
  }, [filteredFees]);

  const financialTotals = useMemo(() => {
    return financialByDoctor.reduce(
      (acc, r) => ({
        totalFeeP: acc.totalFeeP + r.totalFeeP,
        discountP: acc.discountP + r.discountP,
        netPayableP: acc.netPayableP + r.netPayableP,
        collectedP: acc.collectedP + r.collectedP,
        outstandingP: acc.outstandingP + r.outstandingP,
        refundedP: acc.refundedP + r.refundedP,
      }),
      { totalFeeP: 0, discountP: 0, netPayableP: 0, collectedP: 0, outstandingP: 0, refundedP: 0 }
    );
  }, [financialByDoctor]);

  // Outstanding Balance Report
  const outstandingRows = useMemo(
    () =>
      filteredFees
        .filter((f) => toPaisa(f.outstandingBalance) > 0 && f.paymentStatus !== 'WAIVED')
        .sort((a, b) => toPaisa(b.outstandingBalance) - toPaisa(a.outstandingBalance)),
    [filteredFees]
  );

  // Filtered Audit Logs
  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((a) => {
      if (auditActionFilter && a.actionType !== auditActionFilter) return false;
      if (dateFrom && a.timestamp.slice(0, 10) < dateFrom) return false;
      if (dateTo && a.timestamp.slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = [a.actionType, a.actorName, a.actorRole, a.patientName, a.details, a.entityId]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, auditActionFilter, auditSearch, dateFrom, dateTo]);

  return (
    <div className="space-y-5 font-sans">
      {/* Header */}
      <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600 shrink-0" />
            <span>
              {language === 'bn'
                ? 'ডাক্তার-ভিত্তিক ক্লিনিক্যাল, ফি ও অডিট রিপোর্ট'
                : 'Doctor-Wise Clinical, Fee & Audit Reports'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'bn'
              ? 'ক্লিনিক্যাল চিকিৎসা পারফরম্যান্স ও আর্থিক কালেকশন রিপোর্ট সম্পূর্ণ পৃথক অনুমতির আওতায় সংরক্ষিত'
              : 'Clinical productivity and clinic-wide financial reports with strict role-based confidentiality.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setTab('clinical')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === 'clinical' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {language === 'bn' ? 'ক্লিনিক্যাল রিপোর্ট' : 'Clinical Reports'}
            </button>
            <button
              type="button"
              onClick={() => setTab('financial')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                tab === 'financial' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {!canSeeFinancial && <Lock className="w-3 h-3 text-slate-400" />}
              <span>{language === 'bn' ? 'আর্থিক ও ফি রিপোর্ট' : 'Financial Reports'}</span>
            </button>
            {canSeeAudit && (
              <button
                type="button"
                onClick={() => setTab('audit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  tab === 'audit' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {language === 'bn' ? 'অডিট লগ' : 'Audit Trail'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Date Range Bar */}
      <div className="glass-card p-3.5 rounded-2xl border border-white/60 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span className="font-bold text-slate-600">Report Period:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
          />
          <span>→</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-rose-600 font-bold px-2 py-1 rounded-lg bg-rose-50 cursor-pointer"
            >
              Reset Dates
            </button>
          )}
        </div>

        {tab === 'financial' && canSeeFinancial && (
          <button
            type="button"
            onClick={() => exportClearedFeesCSV(filteredFees, 'financial-fee-report.csv')}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* TAB 1: DOCTOR-WISE CLINICAL REPORTS */}
      {tab === 'clinical' && (
        <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Doctor-Wise Clinical Activity Report
            </h3>
          </div>
          {clinicalByDoctor.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 font-semibold">
              No clinical treatment logs recorded in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Attending Dentist</th>
                    <th className="px-4 py-3 text-right">Total Treatments</th>
                    <th className="px-4 py-3 text-right">Completed</th>
                    <th className="px-4 py-3 text-right">In Progress</th>
                    <th className="px-4 py-3 text-right">Planned</th>
                    <th className="px-4 py-3 text-right">Cancelled</th>
                    <th className="px-4 py-3 text-right">Signed-Off</th>
                    <th className="px-4 py-3 text-right">Follow-Ups Due</th>
                    <th className="px-4 py-3">Top Categories</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/80 tabular-nums">
                  {clinicalByDoctor.map((row) => {
                    const topCats = Array.from(row.categories.entries())
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 3)
                      .map(([cat, count]) => `${cat.split(' (')[0]} (${count})`)
                      .join(', ');
                    return (
                      <tr key={row.dentistName} className="hover:bg-blue-50/20">
                        <td className="px-4 py-3 font-bold text-slate-800">{row.dentistName}</td>
                        <td className="px-4 py-3 text-right font-mono font-extrabold text-slate-900">{row.total}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">{row.completed}</td>
                        <td className="px-4 py-3 text-right font-mono text-amber-700">{row.inProgress}</td>
                        <td className="px-4 py-3 text-right font-mono text-slate-600">{row.planned}</td>
                        <td className="px-4 py-3 text-right font-mono text-rose-600">{row.cancelled}</td>
                        <td className="px-4 py-3 text-right font-mono text-blue-700">{row.signed}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-indigo-700">{row.followUpsDue}</td>
                        <td className="px-4 py-3 text-[11px] text-slate-600 max-w-[260px]">{topCats}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DOCTOR-WISE & CLINIC FINANCIAL REPORTS (RBAC GATED) */}
      {tab === 'financial' && (
        !canSeeFinancial ? (
          <div className="glass-card p-10 rounded-3xl border border-amber-200 bg-amber-50/40 text-center space-y-2.5 max-w-xl mx-auto">
            <Lock className="w-10 h-10 text-amber-600 mx-auto" />
            <h3 className="text-sm font-extrabold text-slate-800">
              {language === 'bn'
                ? 'ক্লিনিক আর্থিক রিপোর্ট সংরক্ষিত (Restricted)'
                : 'Clinic Financial Reports Restricted'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {language === 'bn'
                ? 'গোপনীয়তা নীতির কারণে ডক্টর অ্যাকাউন্ট থেকে ক্লিনিকের সামগ্রিক আর্থিক রিপোর্ট স্বয়ংক্রিয়ভাবে দেখা যায় না। শুধুমাত্র সুপার অ্যাডমিন, ক্লিনিক অ্যাডমিন বা অনুমোদিত অ্যাকাউন্ট্যান্ট এই রিপোর্ট দেখতে পারবেন।'
                : 'By clinic confidentiality policy, clinic-wide financial reports are restricted to Super Admins, Clinic Admins, Accountants, or staff explicitly granted Financial Report permission.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Gross Fees</span>
                <p className="text-lg font-extrabold text-slate-800 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.totalFeeP))}
                </p>
              </div>
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Discounts</span>
                <p className="text-lg font-extrabold text-indigo-700 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.discountP))}
                </p>
              </div>
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Net Payable</span>
                <p className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.netPayableP))}
                </p>
              </div>
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-emerald-700 block">Verified Collected</span>
                <p className="text-lg font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.collectedP))}
                </p>
              </div>
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-rose-700 block">Outstanding Due</span>
                <p className="text-lg font-extrabold text-rose-700 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.outstandingP))}
                </p>
              </div>
              <div className="glass-card p-3.5 rounded-2xl border border-white/60">
                <span className="text-[10px] font-bold uppercase text-cyan-700 block">Refunds Issued</span>
                <p className="text-lg font-extrabold text-cyan-700 mt-1 tabular-nums">
                  {formatBDT(fromPaisa(financialTotals.refundedP))}
                </p>
              </div>
            </div>

            {/* Dentist-Wise Fee Collection Table */}
            <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Dentist-Wise Fee Collection Summary
                </h3>
              </div>
              {financialByDoctor.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">No treatment fees recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Dentist</th>
                        <th className="px-4 py-3 text-right">Total Fees</th>
                        <th className="px-4 py-3 text-right">Discounts</th>
                        <th className="px-4 py-3 text-right">Net Payable</th>
                        <th className="px-4 py-3 text-right">Verified Collected</th>
                        <th className="px-4 py-3 text-right">Outstanding Due</th>
                        <th className="px-4 py-3 text-right">Refunds</th>
                        <th className="px-4 py-3 text-right">Cleared / Partial</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white/80 tabular-nums font-mono">
                      {financialByDoctor.map((r) => (
                        <tr key={r.dentistName} className="hover:bg-emerald-50/20">
                          <td className="px-4 py-3 font-sans font-bold text-slate-800">{r.dentistName}</td>
                          <td className="px-4 py-3 text-right">{formatBDT(fromPaisa(r.totalFeeP))}</td>
                          <td className="px-4 py-3 text-right text-indigo-700">{formatBDT(fromPaisa(r.discountP))}</td>
                          <td className="px-4 py-3 text-right font-bold">{formatBDT(fromPaisa(r.netPayableP))}</td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-700">
                            {formatBDT(fromPaisa(r.collectedP))}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-rose-700">
                            {formatBDT(fromPaisa(r.outstandingP))}
                          </td>
                          <td className="px-4 py-3 text-right text-cyan-700">{formatBDT(fromPaisa(r.refundedP))}</td>
                          <td className="px-4 py-3 text-right font-sans">
                            <span className="text-emerald-700 font-bold">{r.clearedCount} cleared</span> ·{' '}
                            <span className="text-amber-700">{r.partialCount} partial</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Outstanding Balance Report */}
            <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex justify-between items-center">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Outstanding Balance Report ({outstandingRows.length})
                </h3>
                <span className="text-[11px] font-bold text-slate-500">Refunds Logged: {refunds.length}</span>
              </div>
              {outstandingRows.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">No outstanding patient balances.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Fee ID</th>
                        <th className="px-4 py-3">Patient</th>
                        <th className="px-4 py-3">Treatment</th>
                        <th className="px-4 py-3">Dentist</th>
                        <th className="px-4 py-3">Due Date</th>
                        <th className="px-4 py-3 text-right">Net Payable</th>
                        <th className="px-4 py-3 text-right">Paid</th>
                        <th className="px-4 py-3 text-right">Outstanding</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white/80 tabular-nums">
                      {outstandingRows.map((f) => (
                        <tr key={f.id}>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-700">{f.feeNumber}</td>
                          <td className="px-4 py-2.5 font-bold text-slate-800">{f.patientName}</td>
                          <td className="px-4 py-2.5">{f.treatmentName}</td>
                          <td className="px-4 py-2.5">{f.dentistName}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">{f.dueDate || '—'}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatBDT(f.finalPayable)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                            {formatBDT(f.verifiedPaidAmount)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-extrabold text-rose-700">
                            {formatBDT(f.outstandingBalance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* TAB 3: IMMUTABLE PAYMENT & CLINICAL AUDIT TRAIL */}
      {tab === 'audit' && canSeeAudit && (
        <div className="space-y-4">
          <div className="glass-card p-3.5 rounded-2xl border border-white/60 flex flex-wrap gap-2.5 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search actor, patient, action details..."
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 outline-none"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-3 py-2 font-semibold"
            >
              <option value="">All Audit Actions</option>
              {[
                'TREATMENT_LOG_CREATED',
                'TREATMENT_LOG_UPDATED',
                'TREATMENT_LOG_FINALIZED',
                'FEE_CREATED',
                'INVOICE_CREATED',
                'PAYMENT_RECORDED',
                'PAYMENT_VERIFIED',
                'PAYMENT_REJECTED',
                'FEE_CLEARED',
                'DISCOUNT_APPROVED',
                'FEE_WAIVED',
                'REFUND_APPROVED',
                'UNAUTHORIZED_ATTEMPT',
              ].map((ac) => (
                <option key={ac} value={ac}>
                  {ac}
                </option>
              ))}
            </select>
          </div>

          <div className="glass-card rounded-3xl border border-white/60 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Immutable Security & Financial Audit Log ({filteredAudits.length})
              </h3>
            </div>
            {filteredAudits.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No audit entries match filters.</div>
            ) : (
              <div className="divide-y divide-slate-100 bg-white/80 max-h-[540px] overflow-y-auto text-xs">
                {filteredAudits.map((a) => (
                  <div key={a.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                            a.actionType === 'UNAUTHORIZED_ATTEMPT' || a.actionType === 'PAYMENT_REJECTED'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : a.actionType === 'FEE_CLEARED' || a.actionType === 'PAYMENT_VERIFIED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {a.actionType}
                        </span>
                        <span className="font-bold text-slate-800">{a.actorName}</span>
                        <span className="text-[10px] uppercase text-slate-400 font-bold">({a.actorRole})</span>
                        {a.patientName && <span className="text-blue-700 font-semibold">· {a.patientName}</span>}
                      </div>
                      <p className="text-slate-600">{a.details}</p>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 shrink-0">
                      {a.timestamp.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
