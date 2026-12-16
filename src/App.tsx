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
import { Transactions } from './components/Transactions';
import { AppLogo, BrandTitle, PoweredByBadge } from './components/BrandLogo';
import { GlobalPatientSearch } from './components/GlobalPatientSearch';
import { sanitizeImageSrc } from './utils/imageHelper';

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
  Settings as SettingsIcon,
  Receipt,
  Heart,
  Pill,
  Smile,
  Hospital,
  BriefcaseMedical,
  Key,
  CheckCircle2
} from 'lucide-react';
import { UserPermissions } from './types';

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
  const { currentUser, language, setLanguage, logoutUser, changeOwnPassword, t, loading, clinicSettings } = useApp();
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(undefined);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
    const isAdmin = currentUser.role === 'admin';
    if (isAdmin) return;

    const permissionMap: Record<string, keyof UserPermissions> = {
      patients: 'canManagePatients',
      appointments: 'canManageAppointments',
      treatments: 'canManageTreatments',
      prescriptions: 'canManagePrescriptions',
      transactions: 'canManageTransactions',
      staffManager: 'canManageStaff',
      settings: 'canManageSettings'
    };

    const reqField = permissionMap[activeTab];
    if (reqField && !currentUser.permissions?.[reqField]) {
      setActiveTab('dashboard');
    }
    if (activeTab === 'staffManager' && currentUser.role !== 'doctor') {
      setActiveTab('dashboard');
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

  // Side bar Navigation items with custom authorization guard
  const navigationItems = [
    { id: 'dashboard', label: t('dashboard'), icon: LayoutDashboard, permissionField: null },
    { id: 'patients', label: t('patients'), icon: Users, permissionField: 'canManagePatients' },
    { id: 'appointments', label: t('appointments'), icon: CalendarClock, permissionField: 'canManageAppointments' },
    { id: 'treatments', label: t('treatments'), icon: Activity, permissionField: 'canManageTreatments' },
    { id: 'prescriptions', label: t('prescriptions'), icon: FileText, permissionField: 'canManagePrescriptions' },
    { id: 'transactions', label: language === 'bn' ? 'আয় ও ব্যয় হিসাব' : 'Ledger & Financials', icon: Receipt, permissionField: 'canManageTransactions' },
    { id: 'staffManager', label: t('staffManager'), icon: ShieldCheck, permissionField: 'canManageStaff', isDoctorOnly: true },
    { id: 'settings', label: language === 'bn' ? 'সেটিংস ও প্রিসেট' : 'Chamber Settings', icon: SettingsIcon, permissionField: 'canManageSettings' },
  ];

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-teal-50 to-indigo-100 flex flex-col lg:flex-row font-sans text-slate-800">
      
      {/* 1. Sidebar Panel (Hidden when printing!) */}
      <aside className={`no-print lg:w-64 glass-sidebar text-slate-700 flex flex-col shrink-0 transition-transform ${isMobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 w-64 bg-white/95 text-slate-800' : 'hidden lg:flex'}`}>
        
        {/* Brand logo line */}
        <div className="p-6 border-b border-white/40 flex items-center justify-between space-x-3">
          <div className="flex items-center space-x-3 min-w-0">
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

          {/* Close button for Mobile Menu */}
          {isMobileMenuOpen && (
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="lg:hidden p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition shrink-0"
              title={language === 'bn' ? 'মেনু বন্ধ করুন' : 'Close Menu'}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation list items */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navigationItems.map(item => {
            const isAdmin = currentUser.role === 'admin';
            const isDoc = currentUser.role === 'doctor';

            // Enforce Super Admin and granular per-user permissions
            if (item.isDoctorOnly && !isAdmin && !(isDoc && currentUser.permissions?.canManageStaff)) return null;
            if (item.permissionField && !isAdmin) {
              const field = item.permissionField as keyof UserPermissions;
              if (!currentUser.permissions || !currentUser.permissions[field]) return null;
            }

            const IconComp = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                onClick={() => handleTabChange(item.id)}
                className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition text-xs font-bold ${
                  isActive 
                    ? 'bg-blue-600/15 text-blue-700 shadow-sm border border-blue-600/10' 
                    : 'text-slate-600 hover:bg-white/50 hover:text-slate-900'
                }`}
              >
                <IconComp className={`w-4.5 h-4.5 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User context footer block inside sidebar */}
        <div className="p-4 border-t border-white/40 bg-white/25 backdrop-blur flex items-center justify-between gap-2 rounded-b-2xl">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-slate-800 text-xs truncate">{currentUser.name}</p>
            <span className="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-800 border border-blue-200 uppercase mt-0.5 truncate max-w-full">
              {currentUser.role === 'admin'
                ? (language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin')
                : currentUser.designation
                  ? currentUser.designation
                  : currentUser.role === 'doctor'
                    ? (language === 'bn' ? 'ডক্টর' : 'Doctor')
                    : (language === 'bn' ? 'সহকারী স্টাফ' : 'Staff / Assistant')}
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
        
        {/* Mobile Search Bar Container (Hidden on large screens and when printing) */}
        <div className="lg:hidden no-print px-4 pt-4 pb-1">
          <GlobalPatientSearch 
            setSelectedPatientId={setSelectedPatientId} 
            setActiveTab={setActiveTab} 
          />
        </div>
        
        {/* Workspace Top Bar (Hidden when printing!) */}
        <header className="no-print glass-header px-8 py-4 hidden lg:flex justify-between items-center sticky top-0 z-10">
          <div>
            <h2 className="text-sm font-extrabold text-slate-800 tracking-tight">
              {activeTab === 'dashboard' && (language === 'bn' ? 'ক্লিনিক ম্যানেজমেন্ট ড্যাশবোর্ড' : 'Practice Analytics Dashboard')}
              {activeTab === 'patients' && (language === 'bn' ? 'রোগীদের ডিজিটাল প্রোফাইল এবং ডাটা ফাইল' : 'Comprehensive Clinical Case Files')}
              {activeTab === 'appointments' && (language === 'bn' ? 'সিরিয়াল সিডিউলিং ম্যানেজার' : 'Appointment Execution Board')}
              {activeTab === 'treatments' && (language === 'bn' ? 'ট্রিটমেন্ট লগ ও পেমেন্ট রেকর্ড' : 'Clinical Treatment logs & cleared fees')}
              {activeTab === 'prescriptions' && (language === 'bn' ? 'আরএক্স জেনারেটর' : 'Interactive Digital Rx Pad')}
              {activeTab === 'transactions' && (language === 'bn' ? 'রিয়েল-টাইম আয় ও ব্যয় ক্যাশ বুক' : 'Real-time Income & Expense Ledger')}
              {activeTab === 'staffManager' && (language === 'bn' ? 'নিবন্ধিত স্টাফদের অনুমতি তালিকা' : 'Staff Accounts & Control policies')}
              {activeTab === 'settings' && (language === 'bn' ? 'সিস্টেম সেটিংস ও প্রিসেট ওষুধ' : 'Clinical Chamber Presets & Configurations')}
            </h2>
          </div>

          {/* Global Patient Search Bar (Desktop) */}
          <div className="flex-1 max-w-xs xl:max-w-sm mx-6">
            <GlobalPatientSearch 
              setSelectedPatientId={setSelectedPatientId} 
              setActiveTab={setActiveTab} 
            />
          </div>

          <div className="flex items-center space-x-4">
            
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
                  {currentUser.role === 'admin'
                    ? (language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin')
                    : currentUser.designation
                      ? currentUser.designation
                      : currentUser.role === 'doctor'
                        ? (language === 'bn' ? 'ডক্টর' : 'Doctor')
                        : (language === 'bn' ? 'সহকারী স্টাফ' : 'Staff / Assistant')}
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

          {activeTab === 'patients' && (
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

          {activeTab === 'treatments' && <Treatments />}

          {activeTab === 'prescriptions' && (
            <Prescriptions 
              selectedPatientId={selectedPatientId} 
              setSelectedPatientId={setSelectedPatientId}
              setActiveTab={setActiveTab}
            />
          )}

          {activeTab === 'transactions' && <Transactions />}

          {activeTab === 'staffManager' && <StaffManager />}

          {activeTab === 'settings' && <Settings />}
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
        <div className="no-print fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white max-w-md w-full p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4">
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
