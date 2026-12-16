import React, { useState, useEffect } from 'react';
import { 
  Heart, 
  Activity, 
  Pill, 
  ShieldCheck, 
  Smile, 
  Hospital, 
  BriefcaseMedical, 
  Stethoscope,
  Building2
} from 'lucide-react';
import { sanitizeImageSrc, sanitizeExternalUrl } from '../utils/imageHelper';

export const getLogoIcon = (iconName?: string) => {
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

export const getLogoColorClasses = (colorName?: string) => {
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

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = "w-10 h-10" }) => {
  return (
    <svg
      viewBox="0 0 500 500"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* LEFT TOOTH LOBE (Teal - Cyan Shades) */}
      <path
        d="M240 110C170 90 160 180 170 230C175 260 185 290 188 320C193 370 178 410 215 440C230 452 245 435 242 400C238 350 205 320 200 260C195 200 205 150 240 130V110Z"
        fill="url(#brandTealGrad)"
      />
      
      {/* RIGHT TOOTH LOBE (Dark Blue - Navy Shades) */}
      <path
        d="M260 110C330 90 340 180 330 230C325 260 315 290 312 320C307 370 322 410 285 440C270 452 255 435 258 400C262 350 295 320 300 260C305 200 295 150 260 130V110Z"
        fill="url(#brandBlueGrad)"
      />

      {/* SWEEPING SMILE ARC (Deep Indigo/Dark Navy) */}
      <path
        d="M150 280C140 310 180 345 230 345C310 345 375 270 395 180C397 170 390 172 385 178C355 240 295 315 230 315C185 315 160 295 150 280Z"
        fill="#0f172a"
      />

      {/* RISING DENTAL PROGRESS ARROW (Vibrant Teal/Cyan) */}
      <path
        d="M230 285L330 185"
        stroke="url(#brandTealGrad)"
        strokeWidth="18"
        strokeLinecap="round"
      />
      <path
        d="M335 180L335 225M335 180L290 180"
        stroke="url(#brandTealGrad)"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* LEFT SWEEP HOOK/SMILE RETURN ARROW */}
      <path
        d="M150 280L165 260M150 280L135 260"
        stroke="#0f172a"
        strokeWidth="12"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <defs>
        <linearGradient id="brandTealGrad" x1="160" y1="100" x2="250" y2="440" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0d9488" />
          <stop offset="60%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        
        <linearGradient id="brandBlueGrad" x1="250" y1="100" x2="340" y2="440" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="60%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#1e40af" />
        </linearGradient>
      </defs>
    </svg>
  );
};

interface AppLogoProps {
  softwareLogoType?: string;
  softwareLogoImage?: string;
  logoColor?: string;
  className?: string;
  alt?: string;
}

export const AppLogo: React.FC<AppLogoProps> = ({ 
  softwareLogoType = 'ModernPro', 
  softwareLogoImage,
  logoColor = 'teal', 
  className = "w-10 h-10",
  alt = "System Logo"
}) => {
  const [imgError, setImgError] = useState(false);
  const safeImageSrc = sanitizeImageSrc(softwareLogoImage);

  useEffect(() => {
    setImgError(false);
  }, [softwareLogoImage]);

  if (safeImageSrc && !imgError) {
    return (
      <div className={`${className} rounded-xl bg-white/95 border border-white/80 shadow-md p-1 flex items-center justify-center overflow-hidden shrink-0`}>
        <img
          src={safeImageSrc}
          alt={alt}
          onError={() => setImgError(true)}
          className="w-full h-full object-contain rounded-lg"
        />
      </div>
    );
  }

  if (softwareLogoType === 'ModernPro' || !softwareLogoType) {
    return <BrandLogo className={className} />;
  }
  
  const colors = getLogoColorClasses(logoColor);
  const IconComponent = getLogoIcon(softwareLogoType);
  
  return (
    <div className={`${className} ${colors.bg} rounded-xl flex items-center justify-center text-white shadow-lg ${colors.shadow} shrink-0`}>
      <IconComponent className="w-[55%] h-[55%]" />
    </div>
  );
};

interface BrandTitleProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
  softwareName?: string;
  softwareSubtitle?: string;
  logoColor?: string;
  language?: 'en' | 'bn';
}

export const BrandTitle: React.FC<BrandTitleProps> = ({
  size = 'md',
  showSubtitle = true,
  className = "",
  softwareName,
  softwareSubtitle,
  logoColor = 'teal',
  language = 'en'
}) => {
  const displayTitle = softwareName || (language === 'bn' ? 'ডেন্টাল ম্যানেজার PRO' : 'Modern Dental Pro');
  const displaySubtitle = softwareSubtitle || 'Dental Care Hub';
  
  const titleClass = size === 'sm' 
    ? "text-sm font-black tracking-tight" 
    : size === 'md'
      ? "text-base font-black tracking-tight"
      : "text-2xl font-black tracking-tight";
      
  const colors = getLogoColorClasses(logoColor);
  
  return (
    <div className={`font-sans flex flex-col ${className}`}>
      <span className={`${titleClass} bg-clip-text text-transparent bg-gradient-to-r ${colors.gradient}`}>
        {displayTitle}
      </span>
      {showSubtitle && (
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5 leading-none">
          {displaySubtitle}
        </span>
      )}
    </div>
  );
};

interface PoweredByBadgeProps {
  poweredByName?: string;
  poweredByLogo?: string;
  poweredByUrl?: string;
  showPoweredBy?: boolean;
  variant?: 'login' | 'footer' | 'preview';
  className?: string;
}

export const PoweredByBadge: React.FC<PoweredByBadgeProps> = ({
  poweredByName,
  poweredByLogo,
  poweredByUrl,
  showPoweredBy = true,
  variant = 'login',
  className = ''
}) => {
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [poweredByLogo]);

  if (showPoweredBy === false) return null;

  const cleanName = poweredByName?.trim() || '';
  const safeLogo = sanitizeImageSrc(poweredByLogo);
  const safeUrl = sanitizeExternalUrl(poweredByUrl);

  if (!cleanName && !safeLogo) {
    return null;
  }

  const containerStyle =
    variant === 'login'
      ? 'inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-white/70 backdrop-blur-md border border-white/80 shadow-sm text-slate-700'
      : variant === 'preview'
        ? 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-xs text-slate-700'
        : 'inline-flex items-center gap-2 text-slate-600';

  const content = (
    <>
      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        Powered by
      </span>
      <span className="inline-flex items-center gap-1.5">
        {safeLogo && !logoError ? (
          <img
            src={safeLogo}
            alt={cleanName || 'Company Logo'}
            onError={() => setLogoError(true)}
            className="w-5 h-5 rounded-md object-contain bg-white border border-slate-200/70 p-0.5 shrink-0"
          />
        ) : (
          <span className="w-5 h-5 rounded-md bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-500 shrink-0">
            <Building2 className="w-3 h-3" />
          </span>
        )}
        {cleanName && (
          <span className="text-xs font-extrabold text-slate-800 tracking-tight">
            {cleanName}
          </span>
        )}
      </span>
    </>
  );

  if (safeUrl) {
    return (
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`${containerStyle} hover:border-blue-300 hover:text-blue-700 transition ${className}`}
      >
        {content}
      </a>
    );
  }

  return (
    <div className={`${containerStyle} ${className}`}>
      {content}
    </div>
  );
};

