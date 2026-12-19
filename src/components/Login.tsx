import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { AppLogo } from './BrandLogo';
import {
  Mail,
  User,
  Eye,
  EyeOff,
  Building2,
  Lock,
  ArrowRight,
  ShieldCheck,
  UserCheck
} from 'lucide-react';

type LoginPortal = 'staff' | 'admin';

export const Login: React.FC = () => {
  const {
    loginUser,
    registerDoctor,
    language,
    setLanguage,
    t,
    clinicSettings,
    hasSuperAdmin
  } = useApp();

  const getInitialPortal = (): LoginPortal => {
    const params = new URLSearchParams(window.location.search);
    const portalParam = params.get('portal');
    if (portalParam === 'staff') return 'staff';
    if (portalParam === 'admin') return 'admin';
    return hasSuperAdmin ? 'staff' : 'admin';
  };

  const [portal, setPortal] = useState<LoginPortal>(getInitialPortal);
  const [isSetupMode, setIsSetupMode] = useState<boolean>(!hasSuperAdmin);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [name, setName] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [error, setError] = useState('');
  const [showStaffSwitchHint, setShowStaffSwitchHint] = useState(false);
  const [loading, setLoading] = useState(false);

  // Sync setup mode if hasSuperAdmin updates after initial Firestore load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const portalParam = params.get('portal');
    if (!hasSuperAdmin) {
      if (portalParam !== 'staff') {
        setPortal('admin');
        setIsSetupMode(true);
      }
    } else {
      setIsSetupMode(false);
    }
  }, [hasSuperAdmin]);

  const handlePortalSwitch = (target: LoginPortal) => {
    setPortal(target);
    setError('');
    setShowForgotHelp(false);
    setShowStaffSwitchHint(false);
    if (target === 'staff') {
      setIsSetupMode(false);
    } else if (!hasSuperAdmin) {
      setIsSetupMode(true);
    }
    const url = new URL(window.location.href);
    url.searchParams.set('portal', target);
    window.history.replaceState({}, '', url.toString());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setShowForgotHelp(false);
    setShowStaffSwitchHint(false);
    setLoading(true);

    try {
      if (portal === 'admin' && isSetupMode && !hasSuperAdmin) {
        if (!name.trim() || !email.trim() || !password) {
          throw new Error(language === 'bn' ? 'সবগুলো আবশ্যিক ঘর পূরণ করুন' : 'Please fill all required fields');
        }
        if (password.length < 6) {
          throw new Error(language === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' : 'Password must be at least 6 characters');
        }
        if (password !== confirmPassword) {
          throw new Error(language === 'bn' ? 'পাসওয়ার্ড দুটি মিলছে না' : 'Passwords do not match');
        }
        await registerDoctor(name, email, password, clinicName);
      } else {
        if (!email.trim() || !password) {
          throw new Error(language === 'bn' ? 'ইমেইল এবং পাসওয়ার্ড প্রদান করুন' : 'Please provide email and password');
        }
        await loginUser(email, password, portal);
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred');
      if (err?.code === 'USE_STAFF_PORTAL') {
        setShowStaffSwitchHint(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchAndSignInStaff = async () => {
    setPortal('staff');
    setIsSetupMode(false);
    setError('');
    setShowStaffSwitchHint(false);
    setLoading(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('portal', 'staff');
      window.history.replaceState({}, '', url.toString());
      await loginUser(email, password, 'staff');
    } catch (err: any) {
      setError(err?.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const isStaffPortal = portal === 'staff';
  const brandName = clinicSettings?.softwareName?.trim() || 'Modern Dental Pro';
  const poweredByName = clinicSettings?.poweredByName?.trim() || '';
  const showPoweredBy = clinicSettings?.showPoweredBy !== false && Boolean(poweredByName);
  const subBrandLine = showPoweredBy
    ? `POWERED BY ${poweredByName.toUpperCase()}`
    : (language === 'bn' ? 'ডেন্টাল ক্লিনিক ম্যানেজমেন্ট' : 'DENTAL CLINIC MANAGEMENT');

  return (
    <div id="login-container" className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 font-sans bg-white">
      {/* Left Half: Pure White Clean Login Form */}
      <div className="relative flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-10 bg-white">
        {/* Minimal Language Toggle */}
        <div className="absolute top-5 right-5 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/70 p-0.5">
          <button
            id="btn-lang-bn"
            type="button"
            onClick={() => setLanguage('bn')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
              language === 'bn' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            বাংলা
          </button>
          <button
            id="btn-lang-en"
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
              language === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            English
          </button>
        </div>

        <div className="w-full max-w-[390px] mx-auto">
          {/* Brand Header Lockup */}
          <div className="flex items-center gap-3.5 mb-10">
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200/80 shadow-md shadow-slate-200/60 flex items-center justify-center p-1.5 shrink-0">
              <AppLogo
                softwareLogoType={clinicSettings?.softwareLogoType}
                softwareLogoImage={clinicSettings?.softwareLogoImage}
                logoColor={clinicSettings?.logoColor}
                alt={brandName}
                className="w-9 h-9 object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-950 tracking-tight leading-tight truncate">
                {brandName}
              </h2>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 mt-0.5 truncate">
                {subBrandLine}
              </p>
            </div>
          </div>

          {/* Welcome Heading */}
          <h1 id="login-heading" className="text-2xl sm:text-[28px] font-extrabold text-slate-950 tracking-tight">
            {portal === 'admin' && isSetupMode && !hasSuperAdmin
              ? (language === 'bn' ? 'সুপার অ্যাডমিন সেটআপ' : 'Super Admin Setup')
              : (language === 'bn' ? 'স্বাগতম' : 'Welcome Back')}
          </h1>

          {/* Compact Dual Portal Switcher */}
          <div className="mt-5 mb-6 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/90 border border-slate-200/70">
            <button
              id="portal-tab-staff"
              type="button"
              onClick={() => handlePortalSwitch('staff')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                isStaffPortal
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'ইউজার / স্টাফ' : 'User / Staff'}</span>
            </button>
            <button
              id="portal-tab-admin"
              type="button"
              onClick={() => handlePortalSwitch('admin')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                !isStaffPortal
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin'}</span>
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div id="login-error-msg" className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3 text-xs font-semibold text-rose-800 space-y-2">
              <p>{error}</p>
              {showStaffSwitchHint && (
                <button
                  type="button"
                  onClick={handleSwitchAndSignInStaff}
                  className="inline-flex items-center gap-1.5 bg-[#050814] hover:bg-slate-800 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  <span>{language === 'bn' ? 'স্টাফ পোর্টালে লগইন করুন' : 'Switch to User / Staff & Sign In'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Form */}
          <form className="space-y-5" onSubmit={handleSubmit}>
            {portal === 'admin' && isSetupMode && !hasSuperAdmin && (
              <>
                <div>
                  <label htmlFor="reg-name" className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5">
                    {language === 'bn' ? 'সুপার অ্যাডমিনের নাম *' : 'Super Admin / Doctor Name *'}
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: ডাঃ আশরাফুল ইসলাম' : 'e.g. Dr. Ashraful Islam'}
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-indigo-500/15 transition"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-clinic" className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5">
                    {language === 'bn' ? 'ক্লিনিক / চেম্বারের নাম' : 'Clinic / Chamber Name'}
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      id="reg-clinic"
                      type="text"
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: মডার্ন ডেন্টাল কেয়ার' : 'e.g. Modern Dental Care'}
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-indigo-500/15 transition"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="login-email" className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5">
                {language === 'bn' ? 'ইমেইল এড্রেস *' : 'USER EMAIL *'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isStaffPortal ? 'staff@clinic.com' : 'admin@clinic.com'}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-indigo-500/15 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  {language === 'bn' ? 'পাসওয়ার্ড *' : 'PASSWORD *'}
                </label>
                {!isSetupMode && (
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((prev) => !prev)}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 transition cursor-pointer"
                  >
                    {language === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-indigo-500/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 p-0.5 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {showForgotHelp && (
                <p className="mt-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                  {isStaffPortal
                    ? (language === 'bn'
                        ? 'পাসওয়ার্ড রিসেট করতে আপনার ক্লিনিকের সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।'
                        : 'Please ask your Clinic Super Admin to reset your account password from Staff Management.')
                    : (language === 'bn'
                        ? 'সুপার অ্যাডমিন পাসওয়ার্ড পরিবর্তনের জন্য সিস্টেম অ্যাডমিনিস্ট্রেটরের সাথে যোগাযোগ করুন।'
                        : 'For Super Admin credential recovery, contact your system administrator.')}
                </p>
              )}
            </div>

            {portal === 'admin' && isSetupMode && !hasSuperAdmin && (
              <div>
                <label htmlFor="reg-confirm-password" className="block text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 mb-1.5">
                  {language === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন *' : 'CONFIRM PASSWORD *'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input
                    id="reg-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-indigo-500/15 transition"
                  />
                </div>
              </div>
            )}

            <button
              id="btn-login-submit"
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#050814] hover:bg-slate-900 text-white text-xs font-extrabold uppercase tracking-[0.12em] shadow-lg shadow-slate-900/15 transition disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span>{t('loading')}</span>
              ) : portal === 'admin' && isSetupMode && !hasSuperAdmin ? (
                <>
                  <span>{language === 'bn' ? 'সুপার অ্যাডমিন তৈরি করুন' : 'CREATE SUPER ADMIN'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <span>{language === 'bn' ? 'ওয়ার্কস্পেসে লগইন করুন' : 'AUTHENTICATE WORKSPACE'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {!isStaffPortal && !hasSuperAdmin && (
            <div className="mt-5 text-center">
              <button
                id="btn-switch-auth"
                type="button"
                onClick={() => {
                  setIsSetupMode(!isSetupMode);
                  setError('');
                }}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 transition cursor-pointer"
              >
                {isSetupMode
                  ? (language === 'bn' ? 'ইতিমধ্যেই সুপার অ্যাডমিন আছে? লগইন করুন' : 'Already have a Super Admin account? Sign In')
                  : (language === 'bn' ? 'নতুন সুপার অ্যাডমিন সেটআপ করুন' : 'First-time setup? Create Super Admin')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Half: Deep Midnight Indigo Ambient Showcase */}
      <div className="relative hidden lg:flex items-center justify-center p-12 overflow-hidden bg-[linear-gradient(135deg,#090b18_0%,#17163b_52%,#1d1a4a_100%)]">
        {/* Subtle Ambient Violet Glow */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_48%,rgba(88,80,236,0.28),transparent_58%)] pointer-events-none" />
        {/* Delicate Grid Overlay */}
        <div className="absolute inset-0 opacity-[0.07] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:64px_64px] pointer-events-none" />

        {/* Frosted Center Emblem Card */}
        <div className="relative z-10 w-full max-w-[390px] rounded-[28px] border border-white/[0.14] bg-white/[0.06] backdrop-blur-xl px-10 py-12 text-center shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)]">
          {/* Dashed Outer Ring + Circular White Emblem */}
          <div className="mx-auto w-fit p-3.5 rounded-full border border-dashed border-white/25">
            <div className="w-28 h-28 rounded-full bg-white shadow-[0_0_50px_rgba(129,140,248,0.35)] flex items-center justify-center p-4">
              <AppLogo
                softwareLogoType={clinicSettings?.softwareLogoType}
                softwareLogoImage={clinicSettings?.softwareLogoImage}
                logoColor={clinicSettings?.logoColor}
                alt={brandName}
                className="w-20 h-20 object-contain"
              />
            </div>
          </div>

          <h2 className="mt-7 text-2xl font-extrabold text-white tracking-tight">
            {brandName}
          </h2>
          <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-200/80">
            {subBrandLine}
          </p>

          <div className="my-7 h-px w-full bg-white/10" />

          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
            {language === 'bn' ? 'সিস্টেম অথেনটিকেশন' : 'AUTHENTICATING SYSTEM'}
          </p>
          <p className="mt-1.5 text-xs font-semibold text-white/90">
            {showPoweredBy
              ? `Powered by ${poweredByName}`
              : isStaffPortal
              ? (language === 'bn' ? 'ডক্টর ও স্টাফ পোর্টাল' : 'Doctor & Staff Portal')
              : (language === 'bn' ? 'সুপার অ্যাডমিন পোর্টাল' : 'Super Admin Portal')}
          </p>
        </div>
      </div>
    </div>
  );
};
