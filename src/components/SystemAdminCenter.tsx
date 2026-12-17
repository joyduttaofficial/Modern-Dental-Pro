import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import {
  ShieldCheck,
  Database,
  History,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Activity
} from 'lucide-react';

type AdminTab = 'roles' | 'logins' | 'audits' | 'health' | 'backup';

export const SystemAdminCenter: React.FC<{ setActiveTab?: (t: string) => void }> = ({ setActiveTab }) => {
  const {
    currentUser,
    staffUsers,
    doctors,
    patients,
    appointments,
    clinicalLogs,
    treatmentFees,
    maintenanceTickets,
    pharmacyItems,
    loginActivity,
    systemAuditLogs,
    backupRecords,
    createBackupSnapshot,
    restoreFromBackupJson
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const isSuperAdmin = currentUser?.role === 'admin';

  const [subTab, setSubTab] = useState<AdminTab>('roles');
  const [auditCat, setAuditCat] = useState('ALL');
  const [auditQuery, setAuditQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [restoreJson, setRestoreJson] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{ valid: boolean; totalDocs: number; collectionCounts: Record<string, number> } | null>(null);

  const roleSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    staffUsers.forEach((u) => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [staffUsers]);

  const filteredAudits = useMemo(() => {
    const q = auditQuery.toLowerCase().trim();
    return systemAuditLogs.filter((l) => {
      if (auditCat !== 'ALL' && l.category !== auditCat) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [systemAuditLogs, auditCat, auditQuery]);

  if (!effPerms.canManageSystemAdmin && !effPerms.canViewAuditLogs) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-3xl p-8 text-center text-xs font-bold text-rose-800">
        Access Restricted: Super Admin or Audit permission required.
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" />
              <span>System Maintenance, Audit & Backup Center</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Security roles, login telemetry, immutable system audit logs, database health, and SHA-256 backups
            </p>
          </div>
          {notice && (
            <div className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
              notice.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{notice.msg}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
          {(
            [
              { id: 'roles', label: 'Roles & Permissions', icon: KeyRound },
              { id: 'logins', label: `Login Activity (${loginActivity.length})`, icon: History },
              { id: 'audits', label: `System Audit Logs (${systemAuditLogs.length})`, icon: ShieldCheck },
              { id: 'health', label: 'Database Health', icon: Activity },
              { id: 'backup', label: `Backup & Restore (${backupRecords.length})`, icon: Database }
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  subTab === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ROLES & ACCESS */}
      {subTab === 'roles' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-800">Active Role Distribution ({staffUsers.length} Accounts)</h3>
            {setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('staff')}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
              >
                Open Staff & Permissions Manager →
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Object.entries(roleSummary).map(([role, count]) => (
              <div key={role} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-500">{role.replace('_', ' ')}</div>
                <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">{count}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: LOGIN ACTIVITY */}
      {subTab === 'logins' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs min-w-[700px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">User / Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Portal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loginActivity.map((la) => (
                  <tr key={la.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{la.timestamp.slice(0, 19).replace('T', ' ')}</td>
                    <td className="px-4 py-2.5 font-bold text-slate-800">{la.userName} ({la.userEmail})</td>
                    <td className="px-4 py-2.5 uppercase font-bold text-[10px]">{la.role}</td>
                    <td className="px-4 py-2.5">{la.portal}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        la.status === 'Success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}>{la.status}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{la.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT LOGS */}
      {subTab === 'audits' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <select value={auditCat} onChange={(e) => setAuditCat(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-2 font-bold">
              <option value="ALL">All Categories</option>
              {['USER_ROLE', 'DOCTOR', 'SCHEDULING_OVERRIDE', 'COMPENSATION', 'MAINTENANCE', 'BACKUP_RESTORE', 'SYSTEM', 'SECURITY'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Search actor, action, details..."
              className="flex-1 min-w-[200px] border border-slate-200 rounded-xl px-3 py-2"
            />
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 max-h-[480px]">
            <table className="w-full text-left border-collapse text-xs min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudits.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{a.timestamp.slice(0, 19).replace('T', ' ')}</td>
                    <td className="px-4 py-2.5 font-bold text-blue-700">{a.category}</td>
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-800">{a.action}</td>
                    <td className="px-4 py-2.5">{a.actorName} ({a.actorRole})</td>
                    <td className="px-4 py-2.5 text-slate-600">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DATABASE HEALTH */}
      {subTab === 'health' && (
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-800">Live Firestore Collection Counts</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'Doctors', count: doctors.length },
              { label: 'Staff Users', count: staffUsers.length },
              { label: 'Patients', count: patients.length },
              { label: 'Appointments', count: appointments.length },
              { label: 'Clinical Logs', count: clinicalLogs.length },
              { label: 'Fee Records', count: treatmentFees.length },
              { label: 'Maint. Tickets', count: maintenanceTickets.length },
              { label: 'Pharmacy SKUs', count: pharmacyItems.length }
            ].map((item) => (
              <div key={item.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">{item.label}</div>
                <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">{item.count}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: BACKUP & RESTORE */}
      {subTab === 'backup' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800">Create Checksummed Database Backup</h3>
                <p className="text-slate-500">Exports all clinic collections into a SHA-256 verified JSON archive.</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const { record, jsonString } = await createBackupSnapshot('Manual JSON Export');
                    const blob = new Blob([jsonString], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `modern-dental-pro-${record.backupCode}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    setNotice({ type: 'success', msg: `Backup ${record.backupCode} downloaded (${record.totalDocuments} docs).` });
                  } catch (err: any) {
                    setNotice({ type: 'error', msg: err?.message || 'Backup export failed.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{busy ? 'Exporting...' : 'Generate & Download SHA-256 Backup'}</span>
              </button>
            </div>

            {isSuperAdmin && (
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h4 className="font-extrabold text-slate-800">Super Admin Verified Restore (Dry-Run + Checksum Guard)</h4>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Load Backup JSON File</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        setRestoreJson(text);
                        setDryRunResult(null);
                        try {
                          const res = await restoreFromBackupJson(text, true);
                          setDryRunResult(res);
                          setNotice({ type: 'success', msg: `SHA-256 verified! ${res.totalDocs} documents ready for restore.` });
                        } catch (err: any) {
                          setNotice({ type: 'error', msg: err?.message || 'Checksum verification failed.' });
                        }
                      }}
                    />
                  </label>

                  {dryRunResult?.valid && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await restoreFromBackupJson(restoreJson, false);
                          setNotice({ type: 'success', msg: `Restored ${res.totalDocs} documents successfully.` });
                          setDryRunResult(null);
                          setRestoreJson('');
                        } catch (err: any) {
                          setNotice({ type: 'error', msg: err?.message || 'Restore failed.' });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                    >
                      Confirm & Restore {dryRunResult.totalDocs} Docs
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-3">Backup History</h4>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="px-4 py-3">Backup Code</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Documents</th>
                    <th className="px-4 py-3">SHA-256 Fingerprint</th>
                    <th className="px-4 py-3">Created By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backupRecords.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-blue-700">{b.backupCode}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{b.createdAt.slice(0, 19).replace('T', ' ')}</td>
                      <td className="px-4 py-2.5 font-bold tabular-nums">{b.totalDocuments}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{b.checksumSha256.slice(0, 20)}...</td>
                      <td className="px-4 py-2.5">{b.createdByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
