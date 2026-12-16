import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { AppLogo, BrandTitle, PoweredByBadge } from './BrandLogo';
import {
  Key,
  Mail,
  User,
  ShieldCheck,
  Languages,
  UserCheck,
  Eye,
  EyeOff,
  Building2,
  Lock,
  ArrowRight,
  Users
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

  return (
    <div id="login-container" className="min-h-screen bg-gradient-to-br from-blue-50 via-teal-50 to-indigo-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans">
      
      {/* Language switcher on top right */}
      <div className="absolute top-4 right-4 flex items-center space-x-2 bg-white/50 backdrop-blur px-3 py-1.5 rounded-full shadow-sm border border-white/70">
        <Languages className="w-4 h-4 text-blue-600" />
        <button
          id="btn-lang-bn"
          type="button"
          onClick={() => setLanguage('bn')}
          className={`text-xs font-semibold px-2 py-0.5 rounded transition ${language === 'bn' ? 'bg-blue-100 text-blue-800' : 'text-slate-600 hover:text-slate-900'}`}
        >
          বাংলা
        </button>
        <button
          id="btn-lang-en"
          type="button"
          onClick={() => setLanguage('en')}
          className={`text-xs font-semibold px-2 py-0.5 rounded transition ${language === 'en' ? 'bg-blue-100 text-blue-800' : 'text-slate-600 hover:text-slate-900'}`}
        >
          English
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto h-20 w-20 flex items-center justify-center filter drop-shadow-md">
          <AppLogo
            softwareLogoType={clinicSettings?.softwareLogoType}
            softwareLogoImage={clinicSettings?.softwareLogoImage}
            logoColor={clinicSettings?.logoColor}
            alt={clinicSettings?.softwareName || 'System Logo'}
            className="h-20 w-20 shrink-0"
          />
        </div>

        <h2 id="login-heading" className="mt-4 flex justify-center">
          <BrandTitle
            size="lg"
            showSubtitle={false}
            softwareName={clinicSettings?.softwareName}
            logoColor={clinicSettings?.logoColor}
            language={language}
          />
        </h2>

        <p className="mt-2 text-center text-xs font-black uppercase tracking-widest text-teal-800">
          {isStaffPortal
            ? (language === 'bn' ? 'ইউজার ও স্টাফ লগইন পোর্টাল' : 'Staff & User Login Portal')
            : isSetupMode && !hasSuperAdmin
              ? (language === 'bn' ? 'প্রথমবার সুপার অ্যাডমিন সেটআপ' : 'First-Time Super Admin Setup')
              : (language === 'bn'
                  ? (clinicSettings?.loginTitleBn || 'সুপার অ্যাডমিন লগইন পোর্টাল')
                  : (clinicSettings?.loginTitleEn || 'Super Admin Login Portal'))}
        </p>

        <p className="mt-1 text-center text-[11px] text-slate-500 font-bold">
          {isStaffPortal
            ? (language === 'bn'
                ? 'সুপার অ্যাডমিন কর্তৃক তৈরি ডক্টর, সহকারী ও স্টাফ অ্যাকাউন্ট লগইন'
                : 'Dedicated sign-in for Doctors, Assistants & Staff created by Super Admin')
            : (language === 'bn'
                ? (clinicSettings?.loginSubtitleBn || 'ডিজিটাল পেশেন্ট ও প্রেসক্রিপশন ম্যানেজমেন্ট সিস্টেম')
                : (clinicSettings?.loginSubtitleEn || 'Clinic Owner & System Administrator Access'))}
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="glass-card-heavy py-7 px-5 rounded-3xl shadow-xl border border-white/80 sm:px-8 bg-white/75 backdrop-blur-md">
          
          {/* Dual Portal Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/70 mb-6">
            <button
              id="portal-tab-staff"
              type="button"
              onClick={() => handlePortalSwitch('staff')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                isStaffPortal
                  ? 'bg-white text-teal-700 shadow-sm border border-teal-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'ইউজার / স্টাফ লগইন' : 'User / Staff Login'}</span>
            </button>

            <button
              id="portal-tab-admin"
              type="button"
              onClick={() => handlePortalSwitch('admin')}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                !isStaffPortal
                  ? 'bg-white text-blue-700 shadow-sm border border-blue-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin'}</span>
            </button>
          </div>

          {/* Portal Context Banner */}
          {isStaffPortal ? (
            <div className="mb-5 rounded-2xl bg-teal-50/70 border border-teal-200/70 p-3.5 flex items-start gap-3">
              <div className="p-2 bg-teal-100 text-teal-700 rounded-xl shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-xs font-extrabold text-teal-900">
                  {language === 'bn' ? 'সুপার অ্যাডমিন তৈরি ইউজার পোর্টাল' : 'Super Admin Provisioned User Access'}
                </p>
                <p className="text-[11px] text-teal-700 font-medium mt-0.5 leading-snug">
                  {language === 'bn'
                    ? 'আপনার সুপার অ্যাডমিন যে ইমেইল ও পাসওয়ার্ড তৈরি করে দিয়েছেন, সেটি দিয়ে লগইন করুন।'
                    : 'Sign in with the email and password assigned to you by your Clinic Super Admin.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="mb-5 rounded-2xl bg-blue-50/70 border border-blue-200/70 p-3.5 flex items-start gap-3">
              <div className="p-2 bg-blue-100 text-blue-700 rounded-xl shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-xs font-extrabold text-blue-900">
                  {isSetupMode && !hasSuperAdmin
                    ? (language === 'bn' ? 'প্রাথমিক সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন' : 'Initialize Clinic Super Admin')
                    : (language === 'bn' ? 'সুপার অ্যাডমিন কন্ট্রোল পোর্টাল' : 'Super Admin Control Portal')}
                </p>
                <p className="text-[11px] text-blue-700 font-medium mt-0.5 leading-snug">
                  {isSetupMode && !hasSuperAdmin
                    ? (language === 'bn'
                        ? 'সিস্টেমে এখনো কোনো সুপার অ্যাডমিন নেই। প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি করে শুরু করুন।'
                        : 'No Super Admin account exists yet. Create the master Super Admin account to manage clinic staff.')
                    : (language === 'bn'
                        ? 'অন্যান্য ইউজার তৈরি, পারমিশন কন্ট্রোল এবং সম্পূর্ণ ক্লিনিক পরিচালনার জন্য।'
                        : 'Master administrator login to manage clinic operations and create user accounts.')}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div id="login-error-msg" className="mb-4 bg-rose-50 border-l-4 border-rose-500 p-3.5 rounded-xl text-xs text-rose-800 font-semibold space-y-2">
              <p>{error}</p>
              {showStaffSwitchHint && (
                <button
                  type="button"
                  onClick={handleSwitchAndSignInStaff}
                  className="inline-flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition shadow-xs cursor-pointer"
                >
                  <span>{language === 'bn' ? 'স্টাফ পোর্টালে সুইচ করে লগইন করুন' : 'Switch to User/Staff Login & Sign In'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            {portal === 'admin' && isSetupMode && !hasSuperAdmin && (
              <>
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'bn' ? 'সুপার অ্যাডমিন / প্রধান ডাক্তারের নাম' : 'Super Admin / Doctor Name'} *
                  </label>
                  <div className="relative">
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: ডাঃ আশরাফুল ইসলাম' : 'e.g. Dr. Ashraful Islam'}
                      className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl bg-white/80 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm outline-none transition"
                    />
                    <User className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-clinic" className="block text-xs font-bold text-slate-700 mb-1">
                    {language === 'bn' ? 'ক্লিনিক / চেম্বারের নাম' : 'Clinic / Chamber Name'}
                  </label>
                  <div className="relative">
                    <input
                      id="reg-clinic"
                      type="text"
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: মডার্ন ডেন্টাল কেয়ার' : 'e.g. Modern Dental Care'}
                      className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl bg-white/80 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm outline-none transition"
                    />
                    <Building2 className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'ইমেইল এড্রেস' : 'Email Address'} *
              </label>
              <div className="relative">
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isStaffPortal ? 'staff@clinic.com' : 'admin@clinic.com'}
                  className={`w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl bg-white/80 focus:bg-white focus:ring-2 text-sm outline-none transition ${
                    isStaffPortal ? 'focus:ring-teal-500 focus:border-teal-500' : 'focus:ring-blue-500 focus:border-blue-500'
                  }`}
                />
                <Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 mb-1">
                {language === 'bn' ? 'পাসওয়ার্ড' : 'Password'} *
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`w-full pl-10 pr-10 py-2.5 border border-slate-200 rounded-xl bg-white/80 focus:bg-white focus:ring-2 text-sm outline-none transition ${
                    isStaffPortal ? 'focus:ring-teal-500 focus:border-teal-500' : 'focus:ring-blue-500 focus:border-blue-500'
                  }`}
                />
                <Key className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {portal === 'admin' && isSetupMode && !hasSuperAdmin && (
              <div>
                <label htmlFor="reg-confirm-password" className="block text-xs font-bold text-slate-700 mb-1">
                  {language === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'} *
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl bg-white/80 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm outline-none transition"
                  />
                  <Lock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                </div>
              </div>
            )}

            <div className="pt-1">
              <button
                id="btn-login-submit"
                type="submit"
                disabled={loading}
                className={`w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent rounded-xl shadow-lg text-sm font-bold text-white transition disabled:opacity-50 cursor-pointer ${
                  isStaffPortal
                    ? 'bg-gradient-to-r from-teal-600 to-emerald-700 hover:from-teal-700 hover:to-emerald-800 shadow-teal-200/60 focus:ring-2 focus:ring-offset-2 focus:ring-teal-500'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 shadow-blue-200/60 focus:ring-2 focus:ring-offset-2 focus:ring-blue-500'
                }`}
              >
                {loading ? (
                  t('loading')
                ) : portal === 'admin' && isSetupMode && !hasSuperAdmin ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{language === 'bn' ? 'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন' : 'Create Super Admin Account'}</span>
                  </>
                ) : isStaffPortal ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>{language === 'bn' ? 'ইউজার পোর্টালে লগইন করুন' : 'Sign In as User / Staff'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{language === 'bn' ? 'সুপার অ্যাডমিন লগইন করুন' : 'Sign In as Super Admin'}</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Footer info depending on portal */}
          <div className="mt-6 pt-4 border-t border-slate-200/70 text-center">
            {isStaffPortal ? (
              <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                {language === 'bn'
                  ? 'নতুন ইউজার তৈরি বা পাসওয়ার্ড ভুলে গেলে আপনার ক্লিনিকের সুপার অ্যাডমিনের সাথে যোগাযোগ করুন।'
                  : 'Need an account or forgot your password? Contact your Clinic Super Admin to create or reset your credentials.'}
              </p>
            ) : !hasSuperAdmin ? (
              <button
                id="btn-switch-auth"
                type="button"
                onClick={() => {
                  setIsSetupMode(!isSetupMode);
                  setError('');
                }}
                className="text-xs font-bold text-blue-600 hover:text-blue-700 transition cursor-pointer"
              >
                {isSetupMode
                  ? (language === 'bn' ? 'ইতিমধ্যেই সুপার অ্যাডমিন আছে? লগইন করুন' : 'Already have a Super Admin account? Sign In')
                  : (language === 'bn' ? 'নতুন সুপার অ্যাডমিন সেটআপ করুন' : 'First-time setup? Create Super Admin')}
              </button>
            ) : (
              <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                {language === 'bn'
                  ? 'ডক্টর, অ্যাসিস্ট্যান্ট বা অন্যান্য ইউজার লগইন করতে উপরের "ইউজার / স্টাফ লগইন" ট্যাব ব্যবহার করুন।'
                  : 'Staff, Doctors, and Assistants created by Super Admin should sign in via the "User / Staff Login" tab above.'}
              </p>
            )}
          </div>
        </div>

        {/* Powered By Company Badge */}
        {clinicSettings?.showPoweredBy !== false && (clinicSettings?.poweredByName || clinicSettings?.poweredByLogo) && (
          <div className="mt-6 flex justify-center">
            <PoweredByBadge
              poweredByName={clinicSettings?.poweredByName}
              poweredByLogo={clinicSettings?.poweredByLogo}
              poweredByUrl={clinicSettings?.poweredByUrl}
              showPoweredBy={clinicSettings?.showPoweredBy}
              variant="login"
            />
          </div>
        )}
      </div>
    </div>
  );
};
