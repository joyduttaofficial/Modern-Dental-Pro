import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Login } from './components/Login';
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { Appointments } from './components/Appointments';
import { Treatments } from './components/Treatments';
import { Prescriptions } from './components/Prescriptions';
import { StaffManager } from './components/StaffManager';
import { Settings } from './components/Settings';
import { DoctorManagement } from './components/DoctorManagement';
import { DoctorWorkspace } from './components/DoctorWorkspace';
import { OperationsAndMaintenance } from './components/OperationsAndMaintenance';
import { ReportsHub, ReportsHubSection } from './components/ReportsHub';
import { NotificationsCenter } from './components/NotificationsCenter';
import { SystemAdminCenter } from './components/SystemAdminCenter';
import { AppLogo, BrandTitle, PoweredByBadge } from './components/BrandLogo';
import { GlobalPatientSearch } from './components/GlobalPatientSearch';
import { ModalPortal } from './components/ModalPortal';
import { sanitizeImageSrc } from './utils/imageHelper';
import { getEffectivePermissions } from './utils/clinicalBilling';

import { 
  Stethoscope, 
  LayoutDashboard, 
  Users, 
  CalendarClock, 
  Activity, 
  FileText, 
  ShieldCheck, 
  LogOut, 
  Languages,
  Menu,
  X,
  ArrowLeft,
  Settings as SettingsIcon,
  Heart,
  Pill,
  Smile,
  Hospital,
  BriefcaseMedical,
  Key,
  CheckCircle2,
  UserCog,
  Bell,
  Building2,
  TrendingUp
} from 'lucide-react';
import { UserPermissions, UserRole } from './types';

const formatRoleLabel = (role: UserRole, designation: string | undefined, language: 'bn' | 'en') => {
  if (role === 'admin') return language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin';
  if (designation) return designation;
  switch (role) {
    case 'clinic_admin':
      return language === 'bn' ? 'ক্লিনিক অ্যাডমিন' : 'Clinic Admin';
    case 'doctor':
      return language === 'bn' ? 'ডক্টর' : 'Doctor';
    case 'accountant':
      return language === 'bn' ? 'অ্যাকাউন্ট্যান্ট' : 'Accountant';
    case 'receptionist':
      return language === 'bn' ? 'রিসেপশনিস্ট' : 'Receptionist';
    case 'pharmacist':
      return language === 'bn' ? 'ফার্মাসিস্ট' : 'Pharmacist';
    case 'maintenance_manager':
      return language === 'bn' ? 'মেইনটেন্যান্স ম্যানেজার' : 'Maintenance Manager';
    case 'technician':
      return language === 'bn' ? 'টেকনিশিয়ান' : 'Technician';
    case 'patient':
      return language === 'bn' ? 'পেশেন্ট পোর্টাল' : 'Patient Portal';
    default:
      return language === 'bn' ? 'সহকারী স্টাফ' : 'Staff / Assistant';
  }
};

const getLogoIcon = (iconName?: string) => {
  switch (iconName) {
    case 'Heart': return Heart;
    case 'Activity': return Activity;
    case 'Pill': return Pill;
    case 'Shield': return ShieldCheck;
    case 'Smile': return Smile;
    case 'Hospital': return Hospital;
    case 'BriefcaseMedical': return BriefcaseMedical;
    case 'Stethoscope':
    default:
      return Stethoscope;
  }
};

const getLogoColorClasses = (colorName?: string) => {
  const c = colorName || 'blue';
  switch (c) {
    case 'indigo':
      return {
        bg: 'bg-indigo-600',
        text: 'text-indigo-600',
        gradient: 'from-indigo-700 to-violet-700',
        shadow: 'shadow-indigo-200/50'
      };
    case 'emerald':
      return {
        bg: 'bg-emerald-600',
        text: 'text-emerald-600',
        gradient: 'from-emerald-700 to-teal-700',
        shadow: 'shadow-emerald-200/50'
      };
    case 'rose':
      return {
        bg: 'bg-rose-600',
        text: 'text-rose-600',
        gradient: 'from-rose-700 to-pink-700',
        shadow: 'shadow-rose-200/50'
      };
    case 'purple':
      return {
        bg: 'bg-purple-600',
        text: 'text-purple-600',
        gradient: 'from-purple-700 to-fuchsia-700',
        shadow: 'shadow-purple-200/50'
      };
    case 'amber':
      return {
        bg: 'bg-amber-600',
        text: 'text-amber-600',
        gradient: 'from-amber-700 to-orange-700',
        shadow: 'shadow-amber-200/50'
      };
    case 'violet':
      return {
        bg: 'bg-violet-600',
        text: 'text-violet-600',
        gradient: 'from-violet-700 to-purple-700',
        shadow: 'shadow-violet-200/50'
      };
    case 'teal':
      return {
        bg: 'bg-teal-600',
        text: 'text-teal-600',
        gradient: 'from-teal-700 to-emerald-700',
        shadow: 'shadow-teal-200/50'
      };
    case 'blue':
    default:
      return {
        bg: 'bg-blue-600',
        text: 'text-blue-600',
        gradient: 'from-blue-700 to-indigo-700',
        shadow: 'shadow-blue-200/50'
      };
  }
};

const MainAppContent: React.FC = () => {
  const {
    currentUser,
    language,
    setLanguage,
    logoutUser,
    changeOwnPassword,
    t,
    loading,
    clinicSettings,
    branches,
    activeBranchId,
    setActiveBranchId,
    notifications,
  } = useApp();
  const [activeTab, setActiveTabState] = useState<string>('dashboard');
  const [tabHistory, setTabHistory] = useState<string[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(undefined);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);

  const setActiveTab = (tabId: string) => {
    const normalized = tabId === 'staff' ? 'staffManager' : tabId;
    setIsMobileMenuOpen(false);
    setActiveTabState((prev) => {
      if (prev === normalized) return prev;
      setTabHistory((hist) => {
        const next = hist[hist.length - 1] === prev ? hist : [...hist, prev];
        return next.slice(-30);
      });
      return normalized;
    });
  };

  const handleGoBack = () => {
    setIsMobileMenuOpen(false);
    setTabHistory((hist) => {
      if (hist.length > 0) {
        const previousTab = hist[hist.length - 1];
        setActiveTabState(previousTab);
        return hist.slice(0, -1);
      }
      setActiveTabState('dashboard');
      return hist;
    });
  };

  const canGoBack = tabHistory.length > 0 || activeTab !== 'dashboard';

  // Change Password Modal State
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Sync browser tab title & favicon with custom software branding
  useEffect(() => {
    const brandTitle = clinicSettings?.softwareName?.trim() || 'Modern Dental Pro';
    document.title = brandTitle;

    const customIcon = sanitizeImageSrc(clinicSettings?.softwareLogoImage);
    const defaultIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 500 500'%3E%3Cpath d='M240 110C170 90 160 180 170 230C175 260 185 290 188 320C193 370 178 410 215 440C230 452 245 435 242 400C238 350 205 320 200 260C195 200 205 150 240 130V110Z' fill='%230d9488' /%3E%3Cpath d='M260 110C330 90 340 180 330 230C325 260 315 290 312 320C307 370 322 410 285 440C270 452 255 435 258 400C262 350 295 320 300 260C305 200 295 150 260 130V110Z' fill='%231e3a8a' /%3E%3Cpath d='M150 280C140 310 180 345 230 345C310 345 375 270 395 180C397 170 390 172 385 178C355 240 295 315 230 315C185 315 160 295 150 280Z' fill='%230f172a' /%3E%3Cpath d='M230 285L330 185' stroke='%230d9488' stroke-width='18' stroke-linecap='round' /%3E%3Cpath d='M335 180L335 225M335 180L290 180' stroke='%230d9488' stroke-width='18' stroke-linecap='round' stroke-linejoin='round' /%3E%3Cpath d='M150 280L165 260M150 280L135 260' stroke='%230f172a' stroke-width='12' stroke-linecap='round' stroke-linejoin='round' /%3E%3C/svg%3E";
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = customIcon || defaultIcon;
  }, [clinicSettings?.softwareName, clinicSettings?.softwareLogoImage]);

  // Automatically close mobile menu bar when the active tab/page changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [activeTab]);

  // Ensure activeTab remains permitted if user logs in or permissions change
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'admin') return;

    const perms = getEffectivePermissions(currentUser);
    const isDoctor = currentUser.role === 'doctor';
    const isPatient = currentUser.role === 'patient';

    if (isPatient) {
      const patientAllowed: Record<string, boolean> = {
        dashboard: true,
        notifications: true,
      };
      if (!patientAllowed[activeTab]) {
        setActiveTabState('dashboard');
      }
      return;
    }

    const canAccessReports = Boolean(
      isDoctor ||
        currentUser.role === 'clinic_admin' ||
        currentUser.role === 'receptionist' ||
        currentUser.role === 'accountant' ||
        perms.canViewFinancialReports ||
        perms.canManageTransactions ||
        perms.canRecordPayments ||
        perms.canManageDoctorSchedules ||
        perms.canManageDoctors ||
        perms.canManageCommissions
    );

    const tabAllowed: Record<string, boolean> = {
      dashboard: true,
      patients: perms.canManagePatients,
      docDentalCharts: isDoctor || perms.canManagePatients,
      appointments: perms.canManageAppointments,
      treatments: perms.canManageTreatments,
      prescriptions: perms.canManagePrescriptions,
      reports: canAccessReports,
      transactions: Boolean(
        perms.canManageTransactions ||
          perms.canRecordPayments ||
          perms.canViewFinancialReports ||
          currentUser.role === 'receptionist'
      ),
      doctors: Boolean(
        perms.canManageDoctors ||
          perms.canManageDoctorSchedules ||
          perms.canManageCommissions ||
          perms.canViewFinancialReports
      ),
      attendanceLeave: Boolean(perms.canManageDoctorSchedules || perms.canManageDoctors || isDoctor),
      doctorComp: Boolean(perms.canManageCommissions || isDoctor),
      multiReports: Boolean(perms.canViewFinancialReports || isDoctor),
      operations: Boolean(perms.canManageRoomsChairs || perms.canManageEquipmentMaintenance || perms.canManageBranches),
      notifications: true,
      systemAdmin: Boolean(perms.canManageSystemAdmin),
      staffManager: Boolean(perms.canManageStaff && (currentUser.role === 'doctor' || currentUser.role === 'clinic_admin')),
      settings: Boolean(
        isDoctor ||
          perms.canManageSettings ||
          perms.canManageBranches ||
          perms.canManageRoomsChairs ||
          perms.canManageEquipmentMaintenance ||
          perms.canManageSystemAdmin
      ),
      // Doctor Workspace sections
      docProfile: isDoctor,
      docAttendanceLeave: isDoctor || Boolean(perms.canManageDoctorSchedules),
      docPlanning: isDoctor,
      docImaging: isDoctor,
      docFollowups: isDoctor,
      docReports: isDoctor,
      docSettings: isDoctor,
      // Explicitly disabled / removed menus
      pharmacy: false,
      treatmentLogs: false,
      treatmentHistory: false,
      clearedFees: false,
      outstandingFees: false,
      paymentVerification: false,
      feeReports: false,
    };

    if (tabAllowed[activeTab] === false) {
      setActiveTabState('dashboard');
    }
  }, [currentUser, activeTab]);

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword.length < 6) {
      setPasswordError(language === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(language === 'bn' ? 'নতুন পাসওয়ার্ড দুটি মিলছে না।' : 'New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      await changeOwnPassword(currentPassword, newPassword);
      setPasswordSuccess(language === 'bn' ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!' : 'Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordSuccess('');
      }, 1200);
    } catch (err: any) {
      setPasswordError(err?.message || (language === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি।' : 'Could not update password.'));
    } finally {
      setPasswordSaving(false);
    }
  };

  // If loading, show elegant clinical spinner
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-teal-50 to-indigo-100 flex flex-col justify-center items-center font-sans">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600 mb-3" />
        <p className="text-slate-650 text-xs font-semibold uppercase tracking-widest">{t('loading')}</p>
      </div>
    );
  }

  // Auth Guard
  if (!currentUser) {
    return <Login />;
  }

  // Unread notifications count scoped to active user
  const unreadNotificationsCount = notifications.filter((n) => {
    if (n.isRead) return false;
    if (currentUser.role === 'admin' || currentUser.role === 'clinic_admin') return true;
    return (
      n.recipientUserId === currentUser.uid ||
      n.recipientUserId === currentUser.linkedDoctorId ||
      n.recipientRole === currentUser.role
    );
  }).length;

  // Side bar Navigation items with custom authorization guard
  const effPerms = getEffectivePermissions(currentUser);
  const isDoctorRole = currentUser.role === 'doctor';
  const isPatientRole = currentUser.role === 'patient';

  const navigationItems = isPatientRole
    ? [
        { id: 'dashboard', label: language === 'bn' ? 'আমার পোর্টাল' : 'My Patient Portal', icon: LayoutDashboard, allowed: true },
        {
          id: 'notifications',
          label: language === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
          icon: Bell,
          allowed: true,
          badge: unreadNotificationsCount,
        },
      ]
    : isDoctorRole
    ? [
        { id: 'dashboard', label: language === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard', icon: LayoutDashboard, allowed: true },
        { id: 'appointments', label: language === 'bn' ? 'অ্যাপয়েন্টমেন্ট' : 'Appointments', icon: CalendarClock, allowed: effPerms.canManageAppointments },
        { id: 'patients', label: language === 'bn' ? 'রোগী তালিকা' : 'Patients', icon: Users, allowed: effPerms.canManagePatients },
        { id: 'treatments', label: language === 'bn' ? 'ট্রিটমেন্ট' : 'Treatments', icon: Activity, allowed: effPerms.canManageTreatments },
        { id: 'prescriptions', label: language === 'bn' ? 'প্রেসক্রিপশন' : 'Prescriptions', icon: FileText, allowed: effPerms.canManagePrescriptions },
        { id: 'reports', label: language === 'bn' ? 'রিপোর্টস ও শিডিউল' : 'Reports', icon: TrendingUp, allowed: true },
        {
          id: 'notifications',
          label: language === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
          icon: Bell,
          allowed: true,
          badge: unreadNotificationsCount,
        },
        {
          id: 'staffManager',
          label: t('staffManager'),
          icon: ShieldCheck,
          allowed: Boolean(effPerms.canManageStaff),
        },
        {
          id: 'settings',
          label: language === 'bn' ? 'প্রেসক্রিপশন ও সেটিংস' : 'Rx & Settings',
          icon: SettingsIcon,
          allowed: true,
        },
      ]
    : [
        { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, allowed: true },
        { id: 'patients', label: language === 'bn' ? 'রোগী ও বকেয়া' : 'Patients & Dues', icon: Users, allowed: effPerms.canManagePatients },
        { id: 'appointments', label: t('appointments'), icon: CalendarClock, allowed: effPerms.canManageAppointments },
        { id: 'treatments', label: t('treatments'), icon: Activity, allowed: effPerms.canManageTreatments },
        { id: 'prescriptions', label: t('prescriptions'), icon: FileText, allowed: effPerms.canManagePrescriptions },
        {
          id: 'doctors',
          label: language === 'bn' ? 'ডক্টর তালিকা' : 'Doctors',
          icon: Stethoscope,
          allowed: Boolean(effPerms.canManageDoctors || currentUser.role === 'admin' || currentUser.role === 'clinic_admin'),
        },
        {
          id: 'reports',
          label: language === 'bn' ? 'রিপোর্টস ও শিডিউল' : 'Reports',
          icon: TrendingUp,
          allowed: Boolean(
            currentUser.role === 'admin' ||
              currentUser.role === 'clinic_admin' ||
              effPerms.canViewFinancialReports ||
              effPerms.canManageTransactions ||
              effPerms.canRecordPayments ||
              effPerms.canManageDoctorSchedules ||
              effPerms.canManageDoctors ||
              effPerms.canManageCommissions ||
              currentUser.role === 'receptionist' ||
              currentUser.role === 'accountant'
          ),
        },
        {
          id: 'notifications',
          label: language === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
          icon: Bell,
          allowed: true,
          badge: unreadNotificationsCount,
        },
        {
          id: 'staffManager',
          label: t('staffManager'),
          icon: UserCog,
          allowed: currentUser.role === 'admin' || Boolean(effPerms.canManageStaff && (currentUser.role === 'doctor' || currentUser.role === 'clinic_admin')),
        },
        {
          id: 'settings',
          label: language === 'bn' ? 'সেটিংস ও শাখা' : 'Settings',
          icon: SettingsIcon,
          allowed: Boolean(
            effPerms.canManageSettings ||
              effPerms.canManageBranches ||
              effPerms.canManageRoomsChairs ||
              effPerms.canManageEquipmentMaintenance ||
              effPerms.canManageSystemAdmin
          ),
        },
      ];

  const isReportsRouteActive = [
    'reports',
    'transactions',
    'multiReports',
    'attendanceLeave',
    'docAttendanceLeave',
    'doctorComp',
    'docReports',
  ].includes(activeTab);

  const resolveReportsInitialSection = (): ReportsHubSection => {
    if (activeTab === 'transactions') return 'income';
    if (activeTab === 'attendanceLeave' || activeTab === 'docAttendanceLeave') return 'schedule';
    if (activeTab === 'doctorComp') return 'commissions';
    return 'analysis';
  };

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-teal-50 to-indigo-100 flex flex-col lg:flex-row font-sans text-slate-800">
      
      {/* 1. Sidebar Panel (Hidden when printing!) */}
      <aside
        id="app-sidebar"
        className={`no-print glass-sidebar text-slate-700 flex-col shrink-0 transition-all ${
          isMobileMenuOpen
            ? 'fixed inset-y-0 left-0 z-40 flex w-64 bg-white/95 text-slate-800 shadow-2xl'
            : isDesktopSidebarOpen
            ? 'hidden lg:flex lg:w-64'
            : 'hidden'
        }`}
      >
        
        {/* Brand logo line + Menu Close Button */}
        <div className="px-4 py-5 border-b border-white/40 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <AppLogo 
              softwareLogoType={clinicSettings?.softwareLogoType} 
              softwareLogoImage={clinicSettings?.softwareLogoImage}
              logoColor={clinicSettings?.logoColor} 
              alt={clinicSettings?.softwareName || 'System Logo'}
              className="w-10 h-10 shrink-0" 
            />
            <BrandTitle 
              size="md" 
              showSubtitle={true} 
              softwareName={clinicSettings?.softwareName}
              softwareSubtitle={clinicSettings?.softwareSubtitle}
              logoColor={clinicSettings?.logoColor}
              language={language}
            />
          </div>

          {/* Menu Section Close Button (Desktop & Mobile) */}
          <button
            id="btn-close-sidebar"
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsDesktopSidebarOpen(false);
            }}
            className="p-1.5 bg-white/60 hover:bg-rose-50 border border-slate-200/70 rounded-xl text-slate-500 hover:text-rose-600 transition shrink-0 cursor-pointer"
            aria-label={language === 'bn' ? 'মেনু বন্ধ করুন' : 'Close Menu'}
            title={language === 'bn' ? 'মেনু বন্ধ করুন' : 'Close Menu'}
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Navigation list items */}
        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          {navigationItems.map(item => {
            if (!item.allowed) return null;

            const IconComp = item.icon;
            const isActive = item.id === 'reports' ? isReportsRouteActive : activeTab === item.id;

            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                onClick={() => handleTabChange(item.id)}
                className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl transition text-xs font-bold whitespace-nowrap cursor-pointer ${
                  isActive 
                    ? 'bg-blue-600/15 text-blue-700 shadow-sm border border-blue-600/10' 
                    : 'text-slate-600 hover:bg-white/50 hover:text-slate-900'
                }`}
              >
                <IconComp className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate flex-1 text-left">{item.label}</span>
                {typeof (item as any).badge === 'number' && (item as any).badge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white tabular-nums shrink-0">
                    {(item as any).badge > 99 ? '99+' : (item as any).badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User context footer block inside sidebar */}
        <div className="p-4 border-t border-white/40 bg-white/25 backdrop-blur flex items-center justify-between gap-2 rounded-b-2xl">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-slate-800 text-xs truncate">{currentUser.name}</p>
            <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200 uppercase mt-0.5 truncate max-w-full">
              {formatRoleLabel(currentUser.role, currentUser.designation, language)}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              id="btn-change-password"
              type="button"
              onClick={() => {
                setPasswordError('');
                setPasswordSuccess('');
                setIsPasswordModalOpen(true);
              }}
              className="p-2 text-slate-500 hover:text-blue-600 hover:bg-white/60 rounded-xl transition cursor-pointer"
              title={language === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}
            >
              <Key className="w-4 h-4" />
            </button>

            <button
              id="btn-logout"
              type="button"
              onClick={logoutUser}
              className="p-2 text-slate-500 hover:text-rose-600 hover:bg-white/60 rounded-xl transition cursor-pointer"
              title={t('logout')}
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* 2. Top Navigation header (Hidden when printing!) */}
      <div className="lg:hidden no-print bg-white/60 backdrop-blur-md p-4 text-slate-850 flex justify-between items-center sticky top-0 z-30 border-b border-white/60">
        <div className="flex items-center space-x-2">
          <AppLogo 
            softwareLogoType={clinicSettings?.softwareLogoType} 
            softwareLogoImage={clinicSettings?.softwareLogoImage}
            logoColor={clinicSettings?.logoColor} 
            alt={clinicSettings?.softwareName || 'System Logo'}
            className="w-8 h-8 shrink-0" 
          />
          <BrandTitle 
            size="sm" 
            showSubtitle={false} 
            softwareName={clinicSettings?.softwareName}
            softwareSubtitle={clinicSettings?.softwareSubtitle}
            logoColor={clinicSettings?.logoColor}
            language={language}
          />
        </div>

        <div className="flex items-center space-x-3">
          {/* Mobile Language Switcher button */}
          <button 
            onClick={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
            className="text-xs bg-white/65 border border-slate-200/50 text-slate-705 px-2.5 py-1.5 rounded-lg font-bold flex items-center space-x-1 hover:bg-white"
          >
            <Languages className="w-3.5 h-3.5 text-blue-600" />
            <span>{language === 'bn' ? 'EN' : 'বাংলা'}</span>
          </button>

          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-1.5 bg-white/65 border border-slate-200/50 text-slate-705 hover:text-blue-600 rounded-lg transition"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Background shadow overlay for mobile sidebar */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/20 backdrop-blur-xs z-30 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* 3. Main core screen view layout container */}
      <main className="flex-1 flex flex-col min-w-0">
        
        {/* Mobile Back Page + Search Bar Container (Hidden on large screens and when printing) */}
        <div className="lg:hidden no-print px-4 pt-3 pb-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              id="btn-page-back-mobile"
              type="button"
              onClick={handleGoBack}
              disabled={!canGoBack}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 ${
                canGoBack
                  ? 'bg-white/80 hover:bg-white border-slate-200 text-slate-700 hover:text-blue-700 cursor-pointer shadow-xs'
                  : 'bg-white/40 border-white/60 text-slate-400 cursor-not-allowed'
              }`}
              title={language === 'bn' ? 'আগের পেজে ফিরে যান' : 'Back Page'}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'পেছনে' : 'Back'}</span>
            </button>
            <GlobalPatientSearch 
              setSelectedPatientId={setSelectedPatientId} 
              setActiveTab={setActiveTab} 
            />
          </div>
        </div>
        
        {/* Workspace Top Bar (Hidden when printing!) */}
        <header className="no-print glass-header px-6 xl:px-8 py-4 hidden lg:flex justify-between items-center sticky top-0 z-10 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {!isDesktopSidebarOpen && (
              <button
                id="btn-open-sidebar-desktop"
                type="button"
                onClick={() => setIsDesktopSidebarOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-slate-700 hover:text-blue-700 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                title={language === 'bn' ? 'মেনু খুলুন' : 'Open Menu'}
              >
                <Menu className="w-4 h-4 shrink-0" />
                <span>{language === 'bn' ? 'মেনু' : 'Menu'}</span>
              </button>
            )}

            <button
              id="btn-page-back-desktop"
              type="button"
              onClick={handleGoBack}
              disabled={!canGoBack}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition whitespace-nowrap shrink-0 ${
                canGoBack
                  ? 'bg-white/80 hover:bg-white border-slate-200 text-slate-700 hover:text-blue-700 cursor-pointer shadow-xs'
                  : 'bg-white/35 border-white/50 text-slate-400 cursor-not-allowed'
              }`}
              title={language === 'bn' ? 'আগের পেজে ফিরে যান' : 'Back Page'}
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'পেছনে' : 'Back'}</span>
            </button>

            <h2 className="text-sm font-extrabold text-slate-800 tracking-tight truncate">
              {activeTab === 'dashboard' && (isDoctorRole ? (language === 'bn' ? 'ডক্টর ড্যাশবোর্ড' : 'Doctor Dashboard') : (language === 'bn' ? 'ক্লিনিক ম্যানেজমেন্ট ড্যাশবোর্ড' : 'Clinic Dashboard'))}
              {activeTab === 'patients' && (language === 'bn' ? 'রোগী তালিকা ও বকেয়া পেমেন্ট' : 'Patient Profiles & Due Collection')}
              {activeTab === 'docDentalCharts' && (language === 'bn' ? 'ইন্টারঅ্যাক্টিভ FDI ডেন্টাল চার্ট' : 'Interactive FDI Dental Charts')}
              {activeTab === 'appointments' && (language === 'bn' ? 'অ্যাপয়েন্টমেন্ট শিডিউল' : 'Appointment Booking & Schedule')}
              {activeTab === 'doctors' && (language === 'bn' ? 'ডক্টর তালিকা ও ব্যবস্থাপনা' : 'Doctors Registry')}
              {isReportsRouteActive && (language === 'bn' ? 'রিপোর্টস, এনালাইসিস, শিডিউল ও ছুটি' : 'Reports, Analysis, Schedule & Leaves')}
              {activeTab === 'operations' && (language === 'bn' ? 'শাখা, রুম ও সরঞ্জাম' : 'Branches, Rooms & Equipment')}
              {activeTab === 'notifications' && (language === 'bn' ? 'নোটিফিকেশন' : 'Notifications')}
              {activeTab === 'systemAdmin' && (language === 'bn' ? 'সিস্টেম অ্যাডমিন ও ব্যাকআপ' : 'System Admin & Backup')}
              {activeTab === 'docProfile' && (language === 'bn' ? 'ডক্টর প্রোফাইল' : 'Doctor Profile')}
              {activeTab === 'docPlanning' && (language === 'bn' ? 'ট্রিটমেন্ট প্ল্যানিং' : 'Treatment Planning')}
              {activeTab === 'docImaging' && (language === 'bn' ? 'ডেন্টাল এক্স-রে ও ছবি' : 'X-ray & Imaging')}
              {activeTab === 'docFollowups' && (language === 'bn' ? 'ফলো-আপ তালিকা' : 'Patient Follow-Ups')}
              {activeTab === 'docSettings' && (language === 'bn' ? 'অ্যাকাউন্ট সেটিংস' : 'Account Settings')}
              {activeTab === 'treatments' && (language === 'bn' ? 'রোগী-ভিত্তিক ট্রিটমেন্ট ও পেমেন্ট' : 'Patient Treatments & Payments')}
              {activeTab === 'prescriptions' && (language === 'bn' ? 'ডিজিটাল প্রেসক্রিপশন' : 'Digital Rx Pad')}
              {activeTab === 'staffManager' && (language === 'bn' ? 'স্টাফ ও অ্যাক্সেস পারমিশন' : 'Staff & Access Permissions')}
              {activeTab === 'settings' && (language === 'bn' ? 'প্রেসক্রিপশন ও চেম্বার সেটিংস' : 'Prescription & Chamber Settings')}
            </h2>
          </div>

          {/* Global Patient Search Bar (Desktop) */}
          {!isPatientRole && (
            <div className="flex-1 max-w-xs xl:max-w-sm mx-4">
              <GlobalPatientSearch 
                setSelectedPatientId={setSelectedPatientId} 
                setActiveTab={setActiveTab} 
              />
            </div>
          )}

          <div className="flex items-center space-x-3 shrink-0">
            {/* Active Branch Switcher */}
            {branches.length > 0 && !isPatientRole && (
              <div className="flex items-center gap-1.5 bg-white/55 border border-white/70 rounded-xl px-2.5 py-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <select
                  aria-label="Active Clinic Branch"
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="bg-transparent text-[11px] font-bold text-slate-700 outline-none cursor-pointer max-w-[140px]"
                >
                  <option value="all">{language === 'bn' ? 'সকল শাখা (All)' : 'All Branches'}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Notification Bell Icon Button */}
            <button
              id="btn-header-notifications"
              type="button"
              onClick={() => setActiveTab('notifications')}
              className="relative p-2 bg-white/50 hover:bg-white border border-white/60 rounded-xl text-slate-600 hover:text-blue-700 transition cursor-pointer"
              title={language === 'bn' ? 'নোটিফিকেশন' : 'Notifications'}
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Inline Language Selector toggle */}
            <div className="flex items-center space-x-1.5 bg-white/40 border border-white/60 rounded-xl px-2.5 py-1.5">
              <Languages className="w-4 h-4 text-blue-600 mr-0.5" />
              <button
                id="header-lang-bn"
                onClick={() => setLanguage('bn')}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition ${language === 'bn' ? 'bg-blue-600/15 text-blue-700 font-extrabold' : 'text-slate-400 hover:text-slate-650'}`}
              >
                বাংলা
              </button>
              <button
                id="header-lang-en"
                onClick={() => setLanguage('en')}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition ${language === 'en' ? 'bg-blue-600/15 text-blue-700 font-extrabold' : 'text-slate-400 hover:text-slate-650'}`}
              >
                EN
              </button>
            </div>

            {/* Profile designation pill */}
            <div className="flex items-center space-x-2.5 bg-white/30 px-3 py-1.5 rounded-xl border border-white/50">
              <div className="w-8 h-8 bg-blue-100 text-blue-700 border border-blue-200/50 rounded-xl flex items-center justify-center font-bold text-xs">
                {currentUser.name.charAt(0)}
              </div>
              <div className="text-left leading-none">
                <span className="font-extrabold text-slate-800 text-xs block">{currentUser.name.split(' (')[0]}</span>
                <span className="text-[9px] text-slate-500 block mt-0.5 font-bold uppercase tracking-wider">
                  {formatRoleLabel(currentUser.role, currentUser.designation, language)}
                </span>
              </div>
            </div>

          </div>
        </header>

        {/* Temporary Password Reminder Banner */}
        {currentUser.mustChangePassword && (
          <div className="no-print mx-5 md:mx-8 mt-4 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-xs text-amber-900">
            <span className="font-semibold">
              {language === 'bn'
                ? 'নিরাপত্তার স্বার্থে অনুগ্রহ করে আপনার অস্থায়ী পাসওয়ার্ডটি পরিবর্তন করে নতুন পাসওয়ার্ড সেট করুন।'
                : 'For security, please update your temporary password assigned by the Super Admin.'}
            </span>
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] transition shrink-0 cursor-pointer"
            >
              {language === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Update Password'}
            </button>
          </div>
        )}

        {/* Dynamic Inner views switch block */}
        <div className="flex-1 p-5 md:p-8 overflow-y-auto">
          {activeTab === 'dashboard' && (
            <Dashboard 
              setActiveTab={setActiveTab} 
              setSelectedPatientId={setSelectedPatientId} 
            />
          )}

          {(activeTab === 'patients' || activeTab === 'docDentalCharts') && (
            <Patients 
              selectedPatientId={selectedPatientId} 
              setSelectedPatientId={setSelectedPatientId}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'appointments' && (
            <Appointments 
              selectedPatientId={selectedPatientId} 
              setSelectedPatientId={setSelectedPatientId}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'doctors' && <DoctorManagement />}

          {isReportsRouteActive && (
            <ReportsHub
              initialSection={resolveReportsInitialSection()}
              setActiveTab={setActiveTab}
              setSelectedPatientId={setSelectedPatientId}
            />
          )}

          {activeTab === 'operations' && <OperationsAndMaintenance />}

          {activeTab === 'notifications' && <NotificationsCenter />}

          {activeTab === 'systemAdmin' && <SystemAdminCenter setActiveTab={setActiveTab} />}

          {activeTab === 'docProfile' && <DoctorWorkspace section="profile" setActiveTab={setActiveTab} setSelectedPatientId={setSelectedPatientId} />}
          {activeTab === 'docPlanning' && <DoctorWorkspace section="planning" setActiveTab={setActiveTab} setSelectedPatientId={setSelectedPatientId} />}
          {activeTab === 'docImaging' && <DoctorWorkspace section="imaging" setActiveTab={setActiveTab} setSelectedPatientId={setSelectedPatientId} />}
          {activeTab === 'docFollowups' && <DoctorWorkspace section="followups" setActiveTab={setActiveTab} setSelectedPatientId={setSelectedPatientId} />}
          {activeTab === 'docSettings' && <DoctorWorkspace section="settings" setActiveTab={setActiveTab} setSelectedPatientId={setSelectedPatientId} />}

          {activeTab === 'treatments' && (
            <Treatments
              selectedPatientId={selectedPatientId}
              setSelectedPatientId={setSelectedPatientId}
            />
          )}

          {activeTab === 'prescriptions' && (
            <Prescriptions 
              selectedPatientId={selectedPatientId} 
              setSelectedPatientId={setSelectedPatientId}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'staffManager' && <StaffManager />}

          {activeTab === 'settings' && (
            <div className="space-y-4">
              {(effPerms.canManageBranches ||
                effPerms.canManageRoomsChairs ||
                effPerms.canManageEquipmentMaintenance ||
                effPerms.canManageSystemAdmin ||
                currentUser.role === 'admin') && (
                <div className="flex flex-wrap gap-2 border-b border-slate-200/80 pb-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="px-3 py-1.5 text-xs font-extrabold rounded-xl bg-blue-600 text-white cursor-pointer"
                  >
                    {language === 'bn' ? 'চেম্বার ও লোগো সেটিংস' : 'Chamber & Branding'}
                  </button>
                  {(effPerms.canManageBranches || effPerms.canManageRoomsChairs || effPerms.canManageEquipmentMaintenance) && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('operations')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white/70 hover:bg-white text-slate-700 cursor-pointer"
                    >
                      {language === 'bn' ? 'শাখা, রুম ও সরঞ্জাম' : 'Branches & Assets'}
                    </button>
                  )}
                  {(currentUser.role === 'admin' || effPerms.canManageSystemAdmin) && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('systemAdmin')}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white/70 hover:bg-white text-slate-700 cursor-pointer"
                    >
                      {language === 'bn' ? 'ব্যাকআপ ও সিস্টেম অ্যাডমিন' : 'Backups & System'}
                    </button>
                  )}
                </div>
              )}
              <Settings />
            </div>
          )}
        </div>

        {/* Website Footer with Powered By Company Branding */}
        {clinicSettings?.showPoweredBy !== false && (clinicSettings?.poweredByName || clinicSettings?.poweredByLogo) && (
          <footer className="no-print border-t border-white/50 bg-white/35 backdrop-blur-sm px-5 md:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-semibold text-slate-500 truncate max-w-full">
              {clinicSettings?.clinicName || clinicSettings?.softwareName || 'Dental Care Hub'}
            </span>
            <PoweredByBadge
              poweredByName={clinicSettings?.poweredByName}
              poweredByLogo={clinicSettings?.poweredByLogo}
              poweredByUrl={clinicSettings?.poweredByUrl}
              showPoweredBy={clinicSettings?.showPoweredBy}
              variant="footer"
            />
          </footer>
        )}
      </main>

      {/* Change Password Modal */}
      {isPasswordModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in font-sans">
            <div className="bg-white max-w-md w-full max-h-[90vh] overflow-y-auto p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4 my-auto animate-scale-up">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <Key className="w-4 h-4 text-blue-600" />
                <span>{language === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Account Password'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {passwordError && (
              <div className="bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded text-xs text-rose-800 font-semibold">
                {passwordError}
              </div>
            )}
            {passwordSuccess && (
              <div className="bg-emerald-50 border-l-4 border-emerald-500 p-2.5 rounded text-xs text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePasswordChangeSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {language === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'} *
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'} *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {language === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'} *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  {passwordSaving ? t('loading') : (language === 'bn' ? 'সংরক্ষণ করুন' : 'Save Password')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}
