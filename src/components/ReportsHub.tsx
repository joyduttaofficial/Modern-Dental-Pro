import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import { MultiDoctorReports } from './MultiDoctorReports';
import { Transactions } from './Transactions';
import { DoctorAttendanceLeave } from './DoctorAttendanceLeave';
import { DoctorCompensation } from './DoctorCompensation';
import { DoctorWorkspace } from './DoctorWorkspace';
import {
  BarChart3,
  Receipt,
  CalendarClock,
  CalendarOff,
  BadgeDollarSign,
  TrendingUp,
} from 'lucide-react';

export type ReportsHubSection = 'analysis' | 'income' | 'schedule' | 'leaves' | 'commissions';

interface ReportsHubProps {
  initialSection?: ReportsHubSection;
  setActiveTab: (tab: string) => void;
  setSelectedPatientId?: (id: string) => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  initialSection,
  setActiveTab,
  setSelectedPatientId,
}) => {
  const { currentUser, language } = useApp();
  const effPerms = getEffectivePermissions(currentUser);
  const isDoctorRole = currentUser?.role === 'doctor';
  const isAdminOrClinicAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'clinic_admin';
  const canViewFin = effPerms.canViewFinancialReports;
  const canManageDocs = effPerms.canManageDoctors;
  const canManageTx = effPerms.canManageTransactions;
  const canRecordPay = effPerms.canRecordPayments;
  const canManageSchedules = effPerms.canManageDoctorSchedules;
  const canManageComms = effPerms.canManageCommissions;

  const sections = useMemo(() => {
    const canSeeClinicAnalysis = Boolean(
      isAdminOrClinicAdmin || canViewFin || canManageDocs
    );
    const canSeeAnalysis = canSeeClinicAnalysis || isDoctorRole;
    const canSeeIncome = Boolean(
      isAdminOrClinicAdmin ||
        canManageTx ||
        canRecordPay ||
        canViewFin ||
        currentUser?.role === 'receptionist' ||
        currentUser?.role === 'accountant'
    );
    const canSeeScheduleLeaves = Boolean(
      isAdminOrClinicAdmin ||
        isDoctorRole ||
        canManageSchedules ||
        canManageDocs
    );
    const canSeeCommissions = Boolean(
      isAdminOrClinicAdmin || canManageComms || isDoctorRole
    );

    const list: {
      id: ReportsHubSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      allowed: boolean;
    }[] = [
      {
        id: 'analysis',
        label: language === 'bn' ? 'এনালাইসিস ও পারফরম্যান্স' : 'Analysis & Performance',
        icon: BarChart3,
        allowed: canSeeAnalysis,
      },
      {
        id: 'income',
        label: language === 'bn' ? 'আয়-ব্যয় ও ইনকাম রিপোর্ট' : 'Income & Expense Report',
        icon: Receipt,
        allowed: canSeeIncome,
      },
      {
        id: 'schedule',
        label: language === 'bn' ? 'শিডিউল ও হাজিরা' : 'Schedule & Attendance',
        icon: CalendarClock,
        allowed: canSeeScheduleLeaves,
      },
      {
        id: 'leaves',
        label: language === 'bn' ? 'ছুটি ও হলিডে' : 'Leaves & Holidays',
        icon: CalendarOff,
        allowed: canSeeScheduleLeaves,
      },
      {
        id: 'commissions',
        label: language === 'bn' ? 'কমিশন ও পে-আউট' : 'Commission Report',
        icon: BadgeDollarSign,
        allowed: canSeeCommissions,
      },
    ];

    return list.filter((s) => s.allowed);
  }, [
    currentUser?.role,
    canViewFin,
    canManageDocs,
    canManageTx,
    canRecordPay,
    canManageSchedules,
    canManageComms,
    isDoctorRole,
    isAdminOrClinicAdmin,
    language,
  ]);

  const [activeSection, setActiveSection] = useState<ReportsHubSection>(() => {
    if (initialSection && sections.some((s) => s.id === initialSection)) {
      return initialSection;
    }
    return sections[0]?.id || 'analysis';
  });
  const lastInitialSectionRef = useRef<ReportsHubSection | undefined>(initialSection);

  useEffect(() => {
    if (
      initialSection &&
      initialSection !== lastInitialSectionRef.current &&
      sections.some((s) => s.id === initialSection)
    ) {
      lastInitialSectionRef.current = initialSection;
      setActiveSection(initialSection);
    }
  }, [initialSection, sections]);

  useEffect(() => {
    if (!sections.some((s) => s.id === activeSection) && sections[0]) {
      setActiveSection(sections[0].id);
    }
  }, [sections, activeSection]);

  const canSeeClinicWideReports = Boolean(
    isAdminOrClinicAdmin ||
      effPerms.canViewFinancialReports ||
      effPerms.canManageDoctors
  );

  return (
    <div className="space-y-5 font-sans">
      {/* Unified Reports Header & Sub-Navigation */}
      <div className="glass-card rounded-3xl border border-white/60 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-600 shrink-0" />
              <span>
                {language === 'bn'
                  ? 'রিপোর্টস, এনালাইসিস, শিডিউল ও ছুটি'
                  : 'Reports, Analysis, Schedule & Leaves'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {language === 'bn'
                ? 'সকল ক্লিনিক্যাল এনালাইসিস, আয়-ব্যয়, ডক্টর শিডিউল, হাজিরা, ছুটি ও কমিশন রিপোর্ট এক জায়গায়'
                : 'All analytics, financial reports, doctor schedules, attendance, leaves, and commissions in one unified section'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-200/70 pt-3">
          {sections.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                id={`reports-tab-${sec.id}`}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white/75 hover:bg-white text-slate-700 border border-slate-200/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Content */}
      {activeSection === 'analysis' && (
        isDoctorRole && !canSeeClinicWideReports ? (
          <DoctorWorkspace
            section="reports"
            setActiveTab={setActiveTab}
            setSelectedPatientId={setSelectedPatientId}
          />
        ) : (
          <MultiDoctorReports />
        )
      )}

      {activeSection === 'income' && <Transactions />}

      {activeSection === 'schedule' && (
        <DoctorAttendanceLeave
          initialTab="attendance"
          onOpenAppointments={() => setActiveTab('appointments')}
        />
      )}

      {activeSection === 'leaves' && (
        <DoctorAttendanceLeave
          initialTab="leave"
          onOpenAppointments={() => setActiveTab('appointments')}
        />
      )}

      {activeSection === 'commissions' && <DoctorCompensation />}
    </div>
  );
};
