import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { formatBDT, getTodayLocalDate, printHtmlViaIframe, toPaisa, fromPaisa } from '../utils/clinicalBilling';
import { BarChart3, Download, Printer, Filter } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

export const MultiDoctorReports: React.FC = () => {
  const {
    doctors,
    branches,
    appointments,
    clinicalLogs,
    treatmentFees,
    commissionLedger,
    clinicSettings
  } = useApp();

  const today = getTodayLocalDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(today);
  const [branchFilter, setBranchFilter] = useState('all');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [specFilter, setSpecFilter] = useState('all');

  const specializations = useMemo(
    () => Array.from(new Set(doctors.map((d) => d.specialization).filter(Boolean))),
    [doctors]
  );

  const doctorRows = useMemo(() => {
    const filteredDocs = doctors.filter((d) => {
      if (doctorFilter !== 'all' && d.id !== doctorFilter) return false;
      if (specFilter !== 'all' && d.specialization !== specFilter) return false;
      if (branchFilter !== 'all' && d.primaryBranchId !== branchFilter && !d.assignedBranchIds.includes(branchFilter)) return false;
      return true;
    });

    return filteredDocs.map((doc) => {
      const docApps = appointments.filter(
        (a) =>
          a.doctorId === doc.id &&
          a.date >= dateFrom &&
          a.date <= dateTo &&
          (branchFilter === 'all' || a.branchId === branchFilter)
      );
      const completedApps = docApps.filter((a) => a.status === 'Completed').length;

      const docLogs = clinicalLogs.filter(
        (l) =>
          (l.dentistId === doc.userId || l.dentistId === doc.id) &&
          l.treatmentDate >= dateFrom &&
          l.treatmentDate <= dateTo &&
          (branchFilter === 'all' || l.branchId === branchFilter)
      );

      const logIds = new Set(docLogs.map((l) => l.id));
      const docFees = treatmentFees.filter((f) => logIds.has(f.treatmentLogId));

      const invoiced = fromPaisa(docFees.reduce((s, f) => s + toPaisa(f.finalPayable), 0));
      const verifiedCollected = fromPaisa(docFees.reduce((s, f) => s + toPaisa(f.verifiedPaidAmount), 0));
      const outstanding = fromPaisa(docFees.reduce((s, f) => s + toPaisa(f.outstandingBalance), 0));

      const docCommEntries = commissionLedger.filter(
        (c) =>
          c.doctorId === doc.id &&
          c.createdAt.slice(0, 10) >= dateFrom &&
          c.createdAt.slice(0, 10) <= dateTo
      );
      const doctorCommission = fromPaisa(docCommEntries.reduce((s, c) => s + toPaisa(c.doctorShare), 0));

      return {
        id: doc.id,
        code: doc.doctorCode,
        name: `Dr. ${doc.fullName.replace(/^Dr\.\s*/i, '')}`,
        specialization: doc.specialization,
        appointmentsTotal: docApps.length,
        completedApps,
        proceduresCount: docLogs.length,
        invoiced,
        verifiedCollected,
        outstanding,
        doctorCommission,
        clinicNet: Math.max(0, verifiedCollected - doctorCommission)
      };
    });
  }, [doctors, appointments, clinicalLogs, treatmentFees, commissionLedger, dateFrom, dateTo, branchFilter, doctorFilter, specFilter]);

  const totals = useMemo(() => {
    return doctorRows.reduce(
      (acc, r) => ({
        invoiced: acc.invoiced + r.invoiced,
        collected: acc.collected + r.verifiedCollected,
        outstanding: acc.outstanding + r.outstanding,
        commission: acc.commission + r.doctorCommission,
        procedures: acc.procedures + r.proceduresCount
      }),
      { invoiced: 0, collected: 0, outstanding: 0, commission: 0, procedures: 0 }
    );
  }, [doctorRows]);

  const exportCsv = () => {
    const headers = ['Doctor Code', 'Doctor Name', 'Specialization', 'Appointments', 'Completed', 'Procedures', 'Invoiced', 'Verified Collected', 'Outstanding', 'Doctor Share', 'Clinic Net'];
    const lines = [
      headers.join(','),
      ...doctorRows.map((r) =>
        [r.code, `"${r.name}"`, `"${r.specialization}"`, r.appointmentsTotal, r.completedApps, r.proceduresCount, r.invoiced, r.verifiedCollected, r.outstanding, r.doctorCommission, r.clinicNet].join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `doctor-performance-${dateFrom}-to-${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    const rowsHtml = doctorRows
      .map(
        (r) => `<tr>
          <td>${r.code}</td>
          <td>${r.name}</td>
          <td>${r.specialization}</td>
          <td>${r.completedApps}/${r.appointmentsTotal}</td>
          <td>${r.proceduresCount}</td>
          <td>${formatBDT(r.invoiced)}</td>
          <td>${formatBDT(r.verifiedCollected)}</td>
          <td>${formatBDT(r.outstanding)}</td>
          <td>${formatBDT(r.doctorCommission)}</td>
        </tr>`
      )
      .join('');
    printHtmlViaIframe(`
      <html><head><title>Doctor Performance Report</title>
      <style>body{font-family:sans-serif;padding:28px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px;text-align:left}th{background:#f8fafc}</style></head>
      <body>
        <h2>${clinicSettings?.clinicName || 'Modern Dental Pro'} — Multi-Doctor Performance & Revenue Report</h2>
        <p>Period: ${dateFrom} to ${dateTo}</p>
        <table><thead><tr><th>Code</th><th>Doctor</th><th>Specialization</th><th>Appts</th><th>Treatments</th><th>Invoiced</th><th>Collected</th><th>Outstanding</th><th>Doctor Share</th></tr></thead>
        <tbody>${rowsHtml}</tbody></table>
      </body></html>
    `);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-600" />
              <span>Multi-Doctor Analytics & Financial Performance</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare invoiced billing, verified collections, outstanding balances, and accrued doctor commissions
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCsv} className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button type="button" onClick={printReport} className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs">
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">From Date</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold" />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">To Date</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold" />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Branch</label>
            <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold">
              <option value="all">All Branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Doctor</label>
            <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold">
              <option value="all">All Doctors</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.fullName}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Specialization</label>
            <select value={specFilter} onChange={(e) => setSpecFilter(e.target.value)} className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-semibold">
              <option value="all">All Specializations</option>
              {specializations.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-slate-500">Clinical Procedures</span>
            <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">{totals.procedures}</p>
          </div>
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-blue-700">Total Invoiced</span>
            <p className="text-xl font-black text-blue-900 mt-1 tabular-nums">{formatBDT(totals.invoiced)}</p>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-emerald-700">Verified Collected</span>
            <p className="text-xl font-black text-emerald-900 mt-1 tabular-nums">{formatBDT(totals.collected)}</p>
          </div>
          <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-rose-700">Outstanding Balance</span>
            <p className="text-xl font-black text-rose-900 mt-1 tabular-nums">{formatBDT(totals.outstanding)}</p>
          </div>
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5">
            <span className="text-[10px] font-bold uppercase text-indigo-700">Doctor Commission</span>
            <p className="text-xl font-black text-indigo-900 mt-1 tabular-nums">{formatBDT(totals.commission)}</p>
          </div>
        </div>
      </div>

      {/* Chart */}
      {doctorRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-4">
            Doctor Revenue vs Verified Collection vs Commission Share
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={doctorRows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="invoiced" name="Invoiced (৳)" fill="#2563eb" radius={[6, 6, 0, 0]} />
                <Bar dataKey="verifiedCollected" name="Verified Collected (৳)" fill="#059669" radius={[6, 6, 0, 0]} />
                <Bar dataKey="doctorCommission" name="Doctor Share (৳)" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="px-4 py-3">Doctor</th>
                <th className="px-4 py-3">Specialization</th>
                <th className="px-4 py-3">Appts (Done/Total)</th>
                <th className="px-4 py-3">Treatments</th>
                <th className="px-4 py-3 text-right">Invoiced</th>
                <th className="px-4 py-3 text-right">Verified Collected</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3 text-right">Doctor Share</th>
                <th className="px-4 py-3 text-right">Clinic Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doctorRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400">
                    <Filter className="w-6 h-6 mx-auto mb-2 opacity-40" />
                    No doctor performance records match these filters.
                  </td>
                </tr>
              ) : (
                doctorRows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{r.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{r.code}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.specialization}</td>
                    <td className="px-4 py-3 font-mono font-bold">{r.completedApps} / {r.appointmentsTotal}</td>
                    <td className="px-4 py-3 font-mono font-bold">{r.proceduresCount}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatBDT(r.invoiced)}</td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">{formatBDT(r.verifiedCollected)}</td>
                    <td className="px-4 py-3 text-right font-bold text-rose-600 tabular-nums">{formatBDT(r.outstanding)}</td>
                    <td className="px-4 py-3 text-right font-bold text-indigo-700 tabular-nums">{formatBDT(r.doctorCommission)}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800 tabular-nums">{formatBDT(r.clinicNet)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
