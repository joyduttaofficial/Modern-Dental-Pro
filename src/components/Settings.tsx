import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { PresetMedicine } from '../types';
import { AppLogo, BrandLogo, BrandTitle, PoweredByBadge } from './BrandLogo';
import { compressImageToDataUrl, sanitizeExternalUrl, sanitizeImageSrc } from '../utils/imageHelper';
import {
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_TREATMENT_STATUSES,
  DENTAL_TREATMENT_PRESETS,
  getConfiguredPaymentMethods,
  getConfiguredQuickTreatmentPresets,
  getConfiguredTreatmentStatuses,
} from '../utils/treatmentPaymentSync';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import {
  PRESCRIPTION_THEMES,
  PrescriptionHeaderStyle,
  findDoctorForUser,
  getPrescriptionThemePalette,
  resolveDoctorPrescriptionConfig,
} from '../utils/prescriptionConfig';
import { 
  Settings2, 
  User, 
  MapPin, 
  Clock, 
  Pill, 
  ListPlus, 
  Activity, 
  Trash2, 
  Plus, 
  Save, 
  Tag, 
  Clipboard,
  PhoneCall,
  CheckSquare,
  Sparkles,
  Palette,
  Heart,
  Smile,
  ShieldCheck,
  Hospital,
  BriefcaseMedical,
  FileText,
  Database,
  Download,
  FileSpreadsheet,
  FileJson,
  ShieldAlert,
  Calendar,
  Upload,
  Image as ImageIcon,
  Globe,
  X,
  Building2,
  AlertCircle,
  CreditCard,
  RotateCcw
} from 'lucide-react';

export const Settings: React.FC = () => {
  const { 
    clinicSettings, 
    updateClinicSettings, 
    doctors,
    updateDoctorProfile,
    language, 
    t, 
    currentUser,
    patients,
    transactions,
    appointments,
    treatments,
    prescriptions
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'profile' | 'branding' | 'prescriptionStyle' | 'statusMethods' | 'presets' | 'medicines' | 'backup'>('profile');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effPerms = getEffectivePermissions(currentUser);
  const canManageGlobalSettings = Boolean(
    currentUser?.role === 'admin' ||
      currentUser?.role === 'clinic_admin' ||
      effPerms.canManageSettings
  );
  const myDoctorProfile = findDoctorForUser(currentUser, doctors);
  const isDoctorUser = currentUser?.role === 'doctor';
  const canEditSelectedTarget = Boolean(canManageGlobalSettings || (isDoctorUser && myDoctorProfile));
  // Legacy alias used across clinic-wide tabs (branding, statusMethods, presets, medicines, backup)
  const isDoctor = canManageGlobalSettings;

  // Target selector for Per-Doctor Prescription Details & Design
  const [selectedRxTargetId, setSelectedRxTargetId] = useState<string>(() => {
    if (myDoctorProfile?.id) return myDoctorProfile.id;
    return doctors[0]?.id || 'clinic_default';
  });

  // Ensure doctor-only accounts remain locked to their own profile once doctors finish loading
  useEffect(() => {
    if (isDoctorUser && !canManageGlobalSettings) {
      if (activeSubTab !== 'profile' && activeSubTab !== 'prescriptionStyle') {
        setActiveSubTab('profile');
      }
      if (myDoctorProfile?.id && selectedRxTargetId !== myDoctorProfile.id) {
        setSelectedRxTargetId(myDoctorProfile.id);
      }
    } else if (
      selectedRxTargetId !== 'clinic_default' &&
      !doctors.some((d) => d.id === selectedRxTargetId)
    ) {
      setSelectedRxTargetId(myDoctorProfile?.id || doctors[0]?.id || 'clinic_default');
    }
  }, [isDoctorUser, canManageGlobalSettings, activeSubTab, myDoctorProfile?.id, doctors, selectedRxTargetId]);

  const selectedRxDoctor =
    selectedRxTargetId === 'clinic_default'
      ? undefined
      : doctors.find((d) => d.id === selectedRxTargetId);

  // Form State - Doctor & Clinic Rx Profile
  const [doctorName, setDoctorName] = useState('');
  const [doctorDegree, setDoctorDegree] = useState('');
  const [doctorSpeciality, setDoctorSpeciality] = useState('');
  const [doctorReg, setDoctorReg] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [doctorSignature, setDoctorSignature] = useState('');
  const [defaultVisitFee, setDefaultVisitFee] = useState(500);

  // Form State - Software Branding
  const [softwareName, setSoftwareName] = useState('');
  const [softwareSubtitle, setSoftwareSubtitle] = useState('');
  const [softwareLogoType, setSoftwareLogoType] = useState('Stethoscope');
  const [softwareLogoImage, setSoftwareLogoImage] = useState('');
  const [logoColor, setLogoColor] = useState('blue');
  const [loginTitleBn, setLoginTitleBn] = useState('');
  const [loginTitleEn, setLoginTitleEn] = useState('');
  const [loginSubtitleBn, setLoginSubtitleBn] = useState('');
  const [loginSubtitleEn, setLoginSubtitleEn] = useState('');

  // Form State - Powered By Company Branding
  const [showPoweredBy, setShowPoweredBy] = useState(true);
  const [poweredByName, setPoweredByName] = useState('');
  const [poweredByLogo, setPoweredByLogo] = useState('');
  const [poweredByUrl, setPoweredByUrl] = useState('');
  const [uploadingSystemLogo, setUploadingSystemLogo] = useState(false);
  const [uploadingCompanyLogo, setUploadingCompanyLogo] = useState(false);

  // Form State - Prescription Styling
  const [prescriptionThemeColor, setPrescriptionThemeColor] = useState('emerald');
  const [prescriptionHeaderStyle, setPrescriptionHeaderStyle] = useState<PrescriptionHeaderStyle>('classic');
  const [prescriptionFooterBn, setPrescriptionFooterBn] = useState('');
  const [prescriptionFooterEn, setPrescriptionFooterEn] = useState('');

  // Add Preset Field States
  const [newSymptom, setNewSymptom] = useState('');
  const [newDiagnosis, setNewDiagnosis] = useState('');
  const [newAdvice, setNewAdvice] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newTreatmentStatus, setNewTreatmentStatus] = useState('');
  const [newPaymentMethod, setNewPaymentMethod] = useState('');
  const [newQuickPresetEn, setNewQuickPresetEn] = useState('');
  const [newQuickPresetBn, setNewQuickPresetBn] = useState('');
  const [newQuickPresetCost, setNewQuickPresetCost] = useState('');

  // Add Preset Medicine States
  const [newMedName, setNewMedName] = useState('');
  const [newMedDosage, setNewMedDosage] = useState('1+0+1');
  const [newMedDuration, setNewMedDuration] = useState('5 days');
  const [newMedInstructions, setNewMedInstructions] = useState('After meal');
  const [newMedCategory, setNewMedCategory] = useState('');

  // Sync per-doctor (or clinic default) prescription profile & design fields
  useEffect(() => {
    const resolved = resolveDoctorPrescriptionConfig(selectedRxDoctor, clinicSettings);
    setDoctorName(resolved.displayName);
    setDoctorDegree(resolved.degree);
    setDoctorSpeciality(resolved.speciality);
    setDoctorReg(resolved.reg);
    setClinicName(resolved.chamberName);
    setClinicAddress(resolved.chamberAddress);
    setClinicPhone(resolved.chamberPhone);
    setDoctorSignature(resolved.signature);
    setDefaultVisitFee(resolved.consultationFee);
    setPrescriptionThemeColor(resolved.themeColor);
    setPrescriptionHeaderStyle(resolved.headerStyle);
    setPrescriptionFooterBn(resolved.footerBn);
    setPrescriptionFooterEn(resolved.footerEn);
  }, [selectedRxDoctor, clinicSettings]);

  // Sync global software branding state with clinicSettings
  useEffect(() => {
    if (clinicSettings) {
      setSoftwareName(clinicSettings.softwareName || 'ডেন্টাল ম্যানেজার PRO');
      setSoftwareSubtitle(clinicSettings.softwareSubtitle || 'Dental Care Hub');
      setSoftwareLogoType(clinicSettings.softwareLogoType || 'Stethoscope');
      setSoftwareLogoImage(clinicSettings.softwareLogoImage || '');
      setLogoColor(clinicSettings.logoColor || 'blue');
      setLoginTitleBn(clinicSettings.loginTitleBn || 'ডেন্টাল ক্লিনিক লগইন পোর্টাল');
      setLoginTitleEn(clinicSettings.loginTitleEn || 'Dental Practice Login Portal');
      setLoginSubtitleBn(clinicSettings.loginSubtitleBn || 'ডিজিটাল পেশেন্ট ও প্রেসক্রিপশন ম্যানেজমেন্ট সিস্টেম');
      setLoginSubtitleEn(clinicSettings.loginSubtitleEn || 'Digital Patient, Prescription & Staff Assistant Hub');

      setShowPoweredBy(clinicSettings.showPoweredBy !== false);
      setPoweredByName(clinicSettings.poweredByName || '');
      setPoweredByLogo(clinicSettings.poweredByLogo || '');
      setPoweredByUrl(clinicSettings.poweredByUrl || '');
    }
  }, [clinicSettings]);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const showError = (msg: string) => {
    setSuccessMsg(null);
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(null), 4500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorName.trim() || !clinicName.trim()) {
      showError(language === 'bn' ? 'ডক্টরের নাম ও ক্লিনিকের নাম আবশ্যিক!' : 'Doctor and Clinic name are required!');
      return;
    }

    try {
      if (selectedRxDoctor) {
        await updateDoctorProfile(selectedRxDoctor.id, {
          prescriptionDisplayName: doctorName.trim(),
          prescriptionDegree: doctorDegree.trim(),
          prescriptionSpeciality: doctorSpeciality.trim(),
          prescriptionReg: doctorReg.trim(),
          prescriptionChamberName: clinicName.trim(),
          prescriptionChamberAddress: clinicAddress.trim(),
          prescriptionChamberPhone: clinicPhone.trim(),
          signatureStamp: doctorSignature.trim(),
          consultationFee: Math.max(0, Number(defaultVisitFee) || 0),
        });
        showSuccess(
          language === 'bn'
            ? `${selectedRxDoctor.fullName} এর প্রেসক্রিপশন ও চেম্বার তথ্য সংরক্ষণ করা হয়েছে!`
            : `Prescription details saved for ${selectedRxDoctor.fullName}!`
        );
      } else {
        await updateClinicSettings({
          doctorName: doctorName.trim(),
          doctorDegree: doctorDegree.trim(),
          doctorSpeciality: doctorSpeciality.trim(),
          doctorReg: doctorReg.trim(),
          clinicName: clinicName.trim(),
          clinicAddress: clinicAddress.trim(),
          clinicPhone: clinicPhone.trim(),
          doctorSignature: doctorSignature.trim(),
          defaultVisitFee: Math.max(0, Number(defaultVisitFee) || 0),
        });
        showSuccess(language === 'bn' ? 'ডিফল্ট ডক্টর ও চেম্বার প্রোফাইল আপডেট করা হয়েছে!' : 'Default doctor and chamber settings updated!');
      }
    } catch (err: any) {
      console.error(err);
      showError(err?.message || t('error'));
    }
  };

  const handleSystemLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingSystemLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file, 256);
      setSoftwareLogoImage(compressed);
      setErrorMsg(null);
    } catch (err: any) {
      showError(err?.message || (language === 'bn' ? 'সিস্টেম লোগো আপলোড করা যায়নি।' : 'Could not process system logo image.'));
    } finally {
      setUploadingSystemLogo(false);
    }
  };

  const handleCompanyLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCompanyLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file, 160);
      setPoweredByLogo(compressed);
      setErrorMsg(null);
    } catch (err: any) {
      showError(err?.message || (language === 'bn' ? 'কোম্পানি লোগো আপলোড করা যায়নি।' : 'Could not process company logo image.'));
    } finally {
      setUploadingCompanyLogo(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!softwareName.trim()) {
      showError(language === 'bn' ? 'সফটওয়্যার নাম আবশ্যিক!' : 'Software name is required!');
      return;
    }

    if (softwareLogoImage.trim() && !sanitizeImageSrc(softwareLogoImage)) {
      showError(language === 'bn' ? 'সিস্টেম লোগোর ইমেজ লিংকটি সঠিক নয় (https:// বা আপলোড ব্যবহার করুন)।' : 'Invalid system logo image URL. Please upload an image or use a valid https:// URL.');
      return;
    }

    if (poweredByLogo.trim() && !sanitizeImageSrc(poweredByLogo)) {
      showError(language === 'bn' ? 'কোম্পানি লোগোর ইমেজ লিংকটি সঠিক নয় (https:// বা আপলোড ব্যবহার করুন)।' : 'Invalid company logo image URL. Please upload an image or use a valid https:// URL.');
      return;
    }

    const cleanCompanyUrl = poweredByUrl.trim() ? (sanitizeExternalUrl(poweredByUrl) || '') : '';
    if (poweredByUrl.trim() && !cleanCompanyUrl) {
      showError(language === 'bn' ? 'কোম্পানির ওয়েবসাইট লিংকটি সঠিক নয়।' : 'Please enter a valid company website URL.');
      return;
    }

    try {
      await updateClinicSettings({
        softwareName: softwareName.trim(),
        softwareSubtitle: softwareSubtitle.trim(),
        softwareLogoType,
        softwareLogoImage: sanitizeImageSrc(softwareLogoImage) || '',
        logoColor,
        loginTitleBn,
        loginTitleEn,
        loginSubtitleBn,
        loginSubtitleEn,
        showPoweredBy,
        poweredByName: poweredByName.trim(),
        poweredByLogo: sanitizeImageSrc(poweredByLogo) || '',
        poweredByUrl: cleanCompanyUrl
      });
      showSuccess(language === 'bn' ? 'সফটওয়্যার লোগো ও ব্র্যান্ডিং সেটিংস আপডেট করা হয়েছে!' : 'Software logo & branding settings updated successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'ব্র্যান্ডিং সেটিংস সংরক্ষণ করা যায়নি!' : 'Failed to save branding settings.');
    }
  };

  const handleSavePrescriptionStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (selectedRxDoctor) {
        await updateDoctorProfile(selectedRxDoctor.id, {
          prescriptionThemeColor,
          prescriptionHeaderStyle,
          prescriptionFooterBn,
          prescriptionFooterEn,
        });
        showSuccess(
          language === 'bn'
            ? `${selectedRxDoctor.fullName} এর প্রেসক্রিপশন ডিজাইন ও থিম আপডেট করা হয়েছে!`
            : `Prescription design & theme updated for ${selectedRxDoctor.fullName}!`
        );
      } else {
        await updateClinicSettings({
          prescriptionThemeColor,
          prescriptionFooterBn,
          prescriptionFooterEn
        });
        showSuccess(language === 'bn' ? 'ডিফল্ট প্রেসক্রিপশন ডিজাইন ও কালার থিম আপডেট করা হয়েছে!' : 'Default prescription theme and footer updated!');
      }
    } catch (err: any) {
      console.error(err);
      showError(err?.message || t('error'));
    }
  };

  // Add Item Helpers
  const handleAddSymptom = async () => {
    if (!newSymptom.trim()) return;
    const updated = [...(clinicSettings?.presetSymptoms || []), newSymptom.trim()];
    await updateClinicSettings({ presetSymptoms: updated });
    setNewSymptom('');
    showSuccess(language === 'bn' ? 'লক্ষণ প্রিসেট যোগ করা হয়েছে!' : 'Symptom preset added!');
  };

  const handleAddDiagnosis = async () => {
    if (!newDiagnosis.trim()) return;
    const updated = [...(clinicSettings?.presetDiagnosis || []), newDiagnosis.trim()];
    await updateClinicSettings({ presetDiagnosis: updated });
    setNewDiagnosis('');
    showSuccess(language === 'bn' ? 'রোগ নির্ণয় প্রিসেট যোগ করা হয়েছে!' : 'Diagnosis preset added!');
  };

  const handleAddAdvice = async () => {
    if (!newAdvice.trim()) return;
    const updated = [...(clinicSettings?.presetAdvices || []), newAdvice.trim()];
    await updateClinicSettings({ presetAdvices: updated });
    setNewAdvice('');
    showSuccess(language === 'bn' ? 'উপদেশ প্রিসেট যোগ করা হয়েছে!' : 'Advice preset added!');
  };

  const handleAddCategory = async () => {
    if (!newCategory.trim()) return;
    const updated = [...(clinicSettings?.drugCategories || []), newCategory.trim()];
    await updateClinicSettings({ drugCategories: updated });
    setNewCategory('');
    showSuccess(language === 'bn' ? 'ওষুধের ক্যাটাগরি যোগ করা হয়েছে!' : 'Drug category added!');
  };

  const handleAddPresetMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedName.trim()) {
      showError(language === 'bn' ? 'ওষুধের নাম লিখুন!' : 'Please enter medicine name!');
      return;
    }

    const newItem: PresetMedicine = {
      name: newMedName.trim(),
      dosage: newMedDosage,
      duration: newMedDuration,
      instructions: newMedInstructions,
      category: newMedCategory || (clinicSettings?.drugCategories?.[0] || 'Uncategorized')
    };

    const updated = [...(clinicSettings?.presetMedicines || []), newItem];
    await updateClinicSettings({ presetMedicines: updated });
    
    setNewMedName('');
    setNewMedDosage('1+0+1');
    setNewMedDuration('5 days');
    setNewMedInstructions('After meal');
    showSuccess(language === 'bn' ? 'প্রিসেট ওষুধটি সংরক্ষণ করা হয়েছে!' : 'Preset medicine saved successfully!');
  };

  // Delete Helpers
  const handleDeleteSymptom = async (idx: number) => {
    const updated = (clinicSettings?.presetSymptoms || []).filter((_, i) => i !== idx);
    await updateClinicSettings({ presetSymptoms: updated });
  };

  const handleDeleteDiagnosis = async (idx: number) => {
    const updated = (clinicSettings?.presetDiagnosis || []).filter((_, i) => i !== idx);
    await updateClinicSettings({ presetDiagnosis: updated });
  };

  const handleDeleteAdvice = async (idx: number) => {
    const updated = (clinicSettings?.presetAdvices || []).filter((_, i) => i !== idx);
    await updateClinicSettings({ presetAdvices: updated });
  };

  const handleDeleteCategory = async (idx: number) => {
    const updated = (clinicSettings?.drugCategories || []).filter((_, i) => i !== idx);
    await updateClinicSettings({ drugCategories: updated });
  };

  const handleDeletePresetMedicine = async (idx: number) => {
    const updated = (clinicSettings?.presetMedicines || []).filter((_, i) => i !== idx);
    await updateClinicSettings({ presetMedicines: updated });
  };

  // Treatment Statuses & Payment Methods Helpers
  const activeTreatmentStatuses = getConfiguredTreatmentStatuses(clinicSettings);
  const activePaymentMethods = getConfiguredPaymentMethods(clinicSettings);

  const handleAddTreatmentStatus = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newTreatmentStatus.trim();
    if (!trimmed) {
      showError(language === 'bn' ? 'স্ট্যাটাসের নাম লিখুন!' : 'Please enter a status name!');
      return;
    }
    if (activeTreatmentStatuses.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      showError(language === 'bn' ? 'এই স্ট্যাটাসটি ইতিমধ্যে রয়েছে!' : 'This treatment status already exists!');
      return;
    }
    try {
      const updated = [...activeTreatmentStatuses, trimmed];
      await updateClinicSettings({ treatmentStatuses: updated });
      setNewTreatmentStatus('');
      showSuccess(language === 'bn' ? 'নতুন ট্রিটমেন্ট স্ট্যাটাস যোগ করা হয়েছে!' : 'Treatment status added!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleDeleteTreatmentStatus = async (idx: number) => {
    if (activeTreatmentStatuses.length <= 1) {
      showError(language === 'bn' ? 'অন্তত ১টি ট্রিটমেন্ট স্ট্যাটাস থাকতে হবে!' : 'At least one treatment status must remain!');
      return;
    }
    try {
      const updated = activeTreatmentStatuses.filter((_, i) => i !== idx);
      await updateClinicSettings({ treatmentStatuses: updated });
      showSuccess(language === 'bn' ? 'ট্রিটমেন্ট স্ট্যাটাস মুছে ফেলা হয়েছে!' : 'Treatment status removed!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleResetTreatmentStatuses = async () => {
    try {
      await updateClinicSettings({ treatmentStatuses: DEFAULT_TREATMENT_STATUSES });
      showSuccess(language === 'bn' ? 'ডিফল্ট ট্রিটমেন্ট স্ট্যাটাস রিসেট করা হয়েছে!' : 'Treatment statuses reset to defaults!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleAddPaymentMethod = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newPaymentMethod.trim();
    if (!trimmed) {
      showError(language === 'bn' ? 'পেমেন্ট মেথডের নাম লিখুন!' : 'Please enter a payment method name!');
      return;
    }
    if (activePaymentMethods.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
      showError(language === 'bn' ? 'এই পেমেন্ট মেথডটি ইতিমধ্যে রয়েছে!' : 'This payment method already exists!');
      return;
    }
    try {
      const updated = [...activePaymentMethods, trimmed];
      await updateClinicSettings({ paymentMethods: updated });
      setNewPaymentMethod('');
      showSuccess(language === 'bn' ? 'নতুন পেমেন্ট মেথড যোগ করা হয়েছে!' : 'Payment method added!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleDeletePaymentMethod = async (idx: number) => {
    if (activePaymentMethods.length <= 1) {
      showError(language === 'bn' ? 'অন্তত ১টি পেমেন্ট মেথড থাকতে হবে!' : 'At least one payment method must remain!');
      return;
    }
    try {
      const updated = activePaymentMethods.filter((_, i) => i !== idx);
      await updateClinicSettings({ paymentMethods: updated });
      showSuccess(language === 'bn' ? 'পেমেন্ট মেথড মুছে ফেলা হয়েছে!' : 'Payment method removed!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleResetPaymentMethods = async () => {
    try {
      await updateClinicSettings({ paymentMethods: DEFAULT_PAYMENT_METHODS });
      showSuccess(language === 'bn' ? 'ডিফল্ট পেমেন্ট মেথড রিসেট করা হয়েছে!' : 'Payment methods reset to defaults!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const activeQuickTreatmentPresets = getConfiguredQuickTreatmentPresets(clinicSettings);

  const handleAddQuickTreatmentPreset = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const enTrimmed = newQuickPresetEn.trim();
    const bnTrimmed = newQuickPresetBn.trim();
    const primaryLabel = enTrimmed || bnTrimmed;
    if (!primaryLabel) {
      showError(language === 'bn' ? 'ট্রিটমেন্টের নাম লিখুন!' : 'Please enter a treatment preset name!');
      return;
    }

    const finalEn = enTrimmed || bnTrimmed;
    const finalBn = bnTrimmed || enTrimmed;
    const duplicate = activeQuickTreatmentPresets.some(
      (p) =>
        p.en.trim().toLowerCase() === finalEn.toLowerCase() ||
        p.bn.trim().toLowerCase() === finalBn.toLowerCase()
    );
    if (duplicate) {
      showError(language === 'bn' ? 'এই ট্রিটমেন্ট প্রিসেটটি ইতিমধ্যে রয়েছে!' : 'This quick treatment preset already exists!');
      return;
    }

    const costNum = Math.max(0, Number(newQuickPresetCost) || 0);
    const newPreset = {
      id: `qp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      en: finalEn,
      bn: finalBn,
      defaultCost: costNum,
    };

    try {
      const updated = [...activeQuickTreatmentPresets, newPreset];
      await updateClinicSettings({ quickTreatmentPresets: updated });
      setNewQuickPresetEn('');
      setNewQuickPresetBn('');
      setNewQuickPresetCost('');
      showSuccess(language === 'bn' ? 'নতুন কুইক ট্রিটমেন্ট প্রিসেট যোগ করা হয়েছে!' : 'Quick treatment preset added!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleDeleteQuickTreatmentPreset = async (idx: number) => {
    try {
      const updated = activeQuickTreatmentPresets.filter((_, i) => i !== idx);
      await updateClinicSettings({ quickTreatmentPresets: updated });
      showSuccess(language === 'bn' ? 'কুইক ট্রিটমেন্ট প্রিসেট মুছে ফেলা হয়েছে!' : 'Quick treatment preset deleted!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  const handleResetQuickTreatmentPresets = async () => {
    try {
      await updateClinicSettings({ quickTreatmentPresets: DENTAL_TREATMENT_PRESETS });
      showSuccess(language === 'bn' ? 'ডিফল্ট কুইক ট্রিটমেন্ট প্রিসেট রিসেট করা হয়েছে!' : 'Quick treatment presets reset to defaults!');
    } catch (err) {
      console.error(err);
      showError(t('error'));
    }
  };

  // Icon Preview helper
  const getLogoIconComponent = (iconName: string) => {
    switch (iconName) {
      case 'ModernPro': return <BrandLogo className="w-8 h-8" />;
      case 'Heart': return <Heart className="w-5 h-5 text-white" />;
      case 'Activity': return <Activity className="w-5 h-5 text-white" />;
      case 'Pill': return <Pill className="w-5 h-5 text-white" />;
      case 'Shield': return <ShieldCheck className="w-5 h-5 text-white" />;
      case 'Smile': return <Smile className="w-5 h-5 text-white" />;
      case 'Hospital': return <Hospital className="w-5 h-5 text-white" />;
      case 'BriefcaseMedical': return <BriefcaseMedical className="w-5 h-5 text-white" />;
      case 'Stethoscope':
      default:
        return <Settings2 className="w-5 h-5 text-white" />;
    }
  };

  // Color background helper
  const getLogoBgClass = (color: string) => {
    switch (color) {
      case 'indigo': return 'bg-indigo-600';
      case 'emerald': return 'bg-emerald-600';
      case 'rose': return 'bg-rose-600';
      case 'purple': return 'bg-purple-600';
      case 'amber': return 'bg-amber-600';
      case 'violet': return 'bg-violet-600';
      case 'teal': return 'bg-teal-600';
      case 'blue':
      default:
        return 'bg-blue-600';
    }
  };

  const getPrescriptionThemeDetails = (color: string) => {
    switch (color) {
      case 'blue': return { border: 'border-blue-600', text: 'text-blue-800', light: 'bg-blue-50' };
      case 'indigo': return { border: 'border-indigo-600', text: 'text-indigo-800', light: 'bg-indigo-50' };
      case 'violet': return { border: 'border-violet-600', text: 'text-violet-800', light: 'bg-violet-50' };
      case 'slate': return { border: 'border-slate-600', text: 'text-slate-800', light: 'bg-slate-50' };
      case 'rose': return { border: 'border-rose-600', text: 'text-rose-800', light: 'bg-rose-50' };
      case 'teal': return { border: 'border-teal-600', text: 'text-teal-800', light: 'bg-teal-50' };
      case 'purple': return { border: 'border-purple-600', text: 'text-purple-800', light: 'bg-purple-50' };
      case 'emerald':
      default:
        return { border: 'border-emerald-600', text: 'text-emerald-800', light: 'bg-emerald-50' };
    }
  };

  // CSV escaping helper
  const escapeCSV = (val: any): string => {
    if (val === undefined || val === null) return '';
    let str = String(val);
    str = str.replace(/"/g, '""');
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str}"`;
    }
    return str;
  };

  // Browser download trigger helper
  const downloadFile = (content: string, fileName: string, contentType: string) => {
    const blob = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Patients Export
  const exportPatientsCSV = () => {
    try {
      const headers = ['Patient ID', 'Name', 'Age', 'Gender', 'Phone', 'Address', 'Blood Group', 'Medical History', 'Registered At'];
      const rows = patients.map(p => [
        p.id || '',
        p.name || '',
        p.age || '',
        p.gender || '',
        p.phone || '',
        p.address || '',
        p.bloodGroup || '',
        (p.medicalHistory || []).join('; '),
        p.registeredAt || ''
      ]);

      const csvContent = [headers.join(','), ...rows.map(r => r.map(escapeCSV).join(','))].join('\n');
      downloadFile(csvContent, `dental_patients_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
      showSuccess(language === 'bn' ? 'রোগীদের তালিকা CSV ফাইলটি ডাউনলোড হয়েছে!' : 'Patients list downloaded as CSV successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'এক্সপোর্ট করতে সমস্যা হয়েছে!' : 'Export failed!');
    }
  };

  const exportPatientsJSON = () => {
    try {
      const jsonContent = JSON.stringify(patients, null, 2);
      downloadFile(jsonContent, `dental_patients_${new Date().toISOString().split('T')[0]}.json`, 'application/json;charset=utf-8;');
      showSuccess(language === 'bn' ? 'রোগীদের তালিকা JSON ফাইলটি ডাউনলোড হয়েছে!' : 'Patients list downloaded as JSON successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'এক্সপোর্ট করতে সমস্যা হয়েছে!' : 'Export failed!');
    }
  };

  // Financial Registry Export
  const exportTransactionsCSV = () => {
    try {
      const headers = ['Transaction ID', 'Type', 'Amount', 'Category', 'Date', 'Description', 'Related Patient Name', 'Recorded By', 'Created At'];
      const rows = transactions.map(t => [
        t.id || '',
        t.type || '',
        t.amount || 0,
        t.category || '',
        t.date || '',
        t.description || '',
        t.patientName || '',
        t.recordedByName || t.recordedBy || '',
        t.createdAt || ''
      ]);

      const csvContent = [headers.join(','), ...rows.map(r => r.map(escapeCSV).join(','))].join('\n');
      downloadFile(csvContent, `dental_financial_transactions_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
      showSuccess(language === 'bn' ? 'লেনদেনের তথ্য CSV ফাইলটি ডাউনলোড হয়েছে!' : 'Financial records downloaded as CSV successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'এক্সপোর্ট করতে সমস্যা হয়েছে!' : 'Export failed!');
    }
  };

  const exportTransactionsJSON = () => {
    try {
      const jsonContent = JSON.stringify(transactions, null, 2);
      downloadFile(jsonContent, `dental_financial_transactions_${new Date().toISOString().split('T')[0]}.json`, 'application/json;charset=utf-8;');
      showSuccess(language === 'bn' ? 'লেনদেনের তথ্য JSON ফাইলটি ডাউনলোড হয়েছে!' : 'Financial records downloaded as JSON successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'এক্সপোর্ট করতে সমস্যা হয়েছে!' : 'Export failed!');
    }
  };

  // Full Database Export
  const exportFullBackupJSON = () => {
    try {
      const backupData = {
        exportedAt: new Date().toISOString(),
        exportedBy: currentUser?.name || currentUser?.email || 'Admin',
        softwareName: softwareName || 'ডেন্টাল ম্যানেজার PRO',
        version: '1.0.0',
        patients,
        transactions,
        appointments,
        treatments,
        prescriptions,
        clinicSettings
      };

      const jsonContent = JSON.stringify(backupData, null, 2);
      downloadFile(jsonContent, `dental_practice_full_backup_${new Date().toISOString().split('T')[0]}.json`, 'application/json;charset=utf-8;');
      showSuccess(language === 'bn' ? 'সম্পূর্ণ সফটওয়্যার ব্যাকআপ JSON ডাউনলোড হয়েছে!' : 'Full clinical database backup JSON downloaded successfully!');
    } catch (err) {
      console.error(err);
      showError(language === 'bn' ? 'এক্সপোর্ট করতে সমস্যা হয়েছে!' : 'Full export failed!');
    }
  };

  return (
    <div className="font-sans max-w-6xl mx-auto">
      
      {/* Settings Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-5 mb-6 border-b border-white/40">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 flex items-center">
            <Settings2 className="w-5.5 h-5.5 mr-2 text-blue-600" />
            {language === 'bn' ? 'সফটওয়্যার কন্ট্রোল ও সেটিংস প্যানেল' : 'Software Settings & Personalization'}
          </h2>
          <p className="text-slate-400 text-xs mt-0.5">
            {language === 'bn' 
              ? 'সফটওয়্যার নাম, লোগো, লগইন পেজ, ডক্টরের লেটারহেড প্যাড এবং ড্রপডাউন ওষুধের তালিকা কাস্টমাইজ করুন' 
              : 'Configure software logo, name, logins, Rx templates and clinical catalog directory'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3 md:mt-0">
          {successMsg && (
            <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs px-4 py-2 rounded-xl flex items-center space-x-1.5 shadow-sm">
              <span>✓ {successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs px-4 py-2 rounded-xl flex items-center space-x-1.5 shadow-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </div>

      {!canEditSelectedTarget && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs font-semibold text-amber-800 mb-6 flex items-center space-x-2">
          <span>⚠️ {language === 'bn' ? 'বিজ্ঞপ্তি: সেটিংস কাস্টমাইজেশন শুধুমাত্র ডাক্তার, এডমিন এবং অনুমতিপ্রাপ্ত সহকারী স্টাফদের জন্য সংরক্ষিত।' : 'Notice: Customization of settings and templates is restricted to Doctors/Admins and authorized staff.'}</span>
        </div>
      )}

      {/* Main Settings Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        
        {/* Navigation Rail / Sidebar Tabs */}
        <div className="space-y-1.5 lg:col-span-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('profile')}
            className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
              activeSubTab === 'profile' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
            }`}
          >
            <User className="w-4.5 h-4.5 shrink-0" />
            <span>{language === 'bn' ? 'ডক্টরের প্রেসক্রিপশন তথ্য' : 'Doctor Rx Profile'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('prescriptionStyle')}
            className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
              activeSubTab === 'prescriptionStyle' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
            }`}
          >
            <Palette className="w-4.5 h-4.5 shrink-0" />
            <span>{language === 'bn' ? 'প্রেসক্রিপশন ডিজাইন ও কালার' : 'Doctor Rx Design & Theme'}</span>
          </button>

          {canManageGlobalSettings && (
            <>
              <button
                type="button"
                onClick={() => setActiveSubTab('branding')}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
                  activeSubTab === 'branding' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
                }`}
              >
                <Sparkles className="w-4.5 h-4.5 shrink-0" />
                <span>{language === 'bn' ? 'সফটওয়্যার ও লগইন পেজ' : 'Branding & Login Page'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('statusMethods')}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
                  activeSubTab === 'statusMethods' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
                }`}
              >
                <CreditCard className="w-4.5 h-4.5 shrink-0" />
                <span>{language === 'bn' ? 'স্ট্যাটাস, মেথড ও ট্রিটমেন্ট প্রিসেট' : 'Status, Methods & Presets'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('presets')}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
                  activeSubTab === 'presets' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
                }`}
              >
                <ListPlus className="w-4.5 h-4.5 shrink-0" />
                <span>{language === 'bn' ? 'লক্ষণ, রোগ ও উপদেশ প্রিসেট' : 'Diagnostic Rx Presets'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('medicines')}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
                  activeSubTab === 'medicines' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
                }`}
              >
                <Pill className="w-4.5 h-4.5 shrink-0" />
                <span>{language === 'bn' ? 'ওষুধ ক্যাটালগ ও ক্যাটাগরি' : 'Rx Medicines Directory'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('backup')}
                className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex items-center space-x-2.5 transition cursor-pointer ${
                  activeSubTab === 'backup' ? 'bg-blue-600 text-white shadow shadow-blue-100' : 'bg-white/40 border border-white/50 text-slate-650 hover:bg-white hover:text-slate-800'
                }`}
              >
                <Database className="w-4.5 h-4.5 shrink-0" />
                <span>{language === 'bn' ? 'ব্যাকআপ ও ডাটা এক্সপোর্ট' : 'Backup & Export Data'}</span>
              </button>
            </>
          )}
        </div>

        {/* Content Pane */}
        <div className="lg:col-span-3">
          
          {/* TAB 1: Doctor and Chamber Profiles */}
          {activeSubTab === 'profile' && (
            <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm space-y-6">
              {/* Per-Doctor Target Switcher */}
              <div className="bg-blue-50/70 border border-blue-200/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold text-blue-900 uppercase tracking-wider block">
                    {language === 'bn' ? 'কোন ডক্টরের প্রেসক্রিপশন তথ্য এডিট করবেন?' : 'Select Doctor for Prescription Letterhead'}
                  </span>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {selectedRxDoctor
                      ? (language === 'bn'
                          ? `${selectedRxDoctor.fullName} (${selectedRxDoctor.doctorCode}) এর নিজস্ব প্রেসক্রিপশন তথ্য ও স্বাক্ষর এডিট করছেন।`
                          : `Editing custom prescription details for ${selectedRxDoctor.fullName} (${selectedRxDoctor.doctorCode}).`)
                      : (language === 'bn'
                          ? 'সকল ডক্টরের জন্য ডিফল্ট ক্লিনিক টেমপ্লেট এডিট করছেন।'
                          : 'Editing clinic default fallback template used when a doctor has no custom override.')}
                  </p>
                </div>
                <select
                  aria-label="Select Doctor for Prescription Profile"
                  disabled={isDoctorUser && !canManageGlobalSettings}
                  value={selectedRxTargetId}
                  onChange={(e) => setSelectedRxTargetId(e.target.value)}
                  className="border border-blue-200 bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 min-w-[230px] disabled:bg-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} ({d.specialization})
                    </option>
                  ))}
                  {canManageGlobalSettings && (
                    <option value="clinic_default">
                      {language === 'bn' ? 'ক্লিনিক ডিফল্ট (সকল ডক্টরের ব্যাকআপ)' : 'Clinic Default (Fallback)'}
                    </option>
                  )}
                </select>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-6">
                
                {/* Doctor details */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <User className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '১. ডক্টরের শিক্ষাগত ও প্রেসক্রিপশন তথ্য' : '1. Doctor Prescription Header Details'}
                  </h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'প্রেসক্রিপশনে ডক্টরের নাম' : 'Doctor Display Name on Rx'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={doctorName}
                        onChange={(e) => setDoctorName(e.target.value)}
                        placeholder="e.g. Dr. Ashraful Islam"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'ডিগ্রী / শিক্ষাগত যোগ্যতা' : 'Degree Qualifications'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={doctorDegree}
                        onChange={(e) => setDoctorDegree(e.target.value)}
                        placeholder="e.g. BDS (Dhaka University)"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'ডেন্টাল স্পেশালিটি / পদবি' : 'Clinical Specialty Description'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={doctorSpeciality}
                        onChange={(e) => setDoctorSpeciality(e.target.value)}
                        placeholder="e.g. Oral & Dental Surgeon • Endodontist"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'বিএমডিসি নিবন্ধন নম্বর (BMDC Reg No)' : 'Registration / BMDC Reg No'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={doctorReg}
                        onChange={(e) => setDoctorReg(e.target.value)}
                        placeholder="e.g. 12589"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'ভিজিট / কনসালটেশন ফি (টাকা ৳)' : 'Consultation Fee (৳)'}</label>
                      <input
                        type="number"
                        disabled={!canEditSelectedTarget}
                        value={defaultVisitFee}
                        onChange={(e) => setDefaultVisitFee(Number(e.target.value))}
                        placeholder="e.g. 500"
                        min="0"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Chamber / Clinic Details */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <MapPin className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '২. চেম্বার / ক্লিনিকের বিবরণ (প্রেসক্রিপশন হেডার)' : '2. Chamber / Clinic Letterhead Info'}
                  </h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'ক্লিনিক বা চেম্বারের নাম' : 'Chamber Name'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        placeholder="e.g. Hasimukh Dental Clinic"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'চেম্বারের সংক্ষিপ্ত ঠিকানা' : 'Chamber Address'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={clinicAddress}
                        onChange={(e) => setClinicAddress(e.target.value)}
                        placeholder="e.g. Dhanmondi-32, Dhaka, Bangladesh"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'সিরিয়াল / হটলাইন নাম্বার' : 'Appointment Phone / Hotline'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={clinicPhone}
                        onChange={(e) => setClinicPhone(e.target.value)}
                        placeholder="e.g. +8801700000000"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'অনুমোদিত সীল সই বা ডক্টরের স্বাক্ষরের লেখা' : 'Signature Stamp Footer Text'}</label>
                      <input
                        type="text"
                        disabled={!canEditSelectedTarget}
                        value={doctorSignature}
                        onChange={(e) => setDoctorSignature(e.target.value)}
                        placeholder="e.g. Dr. Ashraful Islam, MDS Dentist"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {canEditSelectedTarget && (
                  <div className="flex justify-end pt-3">
                    <button
                      type="submit"
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition flex items-center space-x-1.5 shadow cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {selectedRxDoctor
                          ? (language === 'bn' ? `${selectedRxDoctor.fullName} এর তথ্য সংরক্ষণ করুন` : `Save ${selectedRxDoctor.fullName} Rx Details`)
                          : (language === 'bn' ? 'সংরক্ষণ ও আপডেট করুন' : 'Save Profiles & Header')}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB 2: Software Branding Customizer */}
          {activeSubTab === 'branding' && (
            <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm space-y-6">
              <form onSubmit={handleSaveBranding} className="space-y-6">
                
                {/* Brand Config */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <Sparkles className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '১. সফটওয়্যার টাইটেল ও সিস্টেম লোগো' : '1. Software Title & System Logo'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'সফটওয়্যারের নাম' : 'Software Name'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        required
                        value={softwareName}
                        onChange={(e) => setSoftwareName(e.target.value)}
                        placeholder="e.g. ডেন্টাল ম্যানেজার PRO"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'সফটওয়্যার স্লোগান / সাবটাইটেল' : 'Software Subtitle'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={softwareSubtitle}
                        onChange={(e) => setSoftwareSubtitle(e.target.value)}
                        placeholder="e.g. Dental Care Hub"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'ডিফল্ট লোগো আইকন (ছবি না দিলে)' : 'Fallback Icon Style'}</label>
                      <select
                        disabled={!isDoctor}
                        value={softwareLogoType}
                        onChange={(e) => setSoftwareLogoType(e.target.value)}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition"
                      >
                        <option value="ModernPro">Modern Dental Pro (৩ডি প্রিমিয়াম)</option>
                        <option value="Stethoscope">Stethoscope (স্টেথোস্কোপ)</option>
                        <option value="Heart">Heart (হার্ট/হৃদয়)</option>
                        <option value="Activity">Activity (পালস লাইন)</option>
                        <option value="Pill">Pill (ওষুধ ক্যাপসুল)</option>
                        <option value="Smile">Smile (হাসিমুখ ডেন্টাল)</option>
                        <option value="Hospital">Hospital (ক্লিনিক বিল্ডিং)</option>
                        <option value="BriefcaseMedical">Medical Bag (ফার্স্ট এইড)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'লোগো ও ব্রান্ড কালার' : 'Logo Theme Color'}</label>
                      <select
                        disabled={!isDoctor}
                        value={logoColor}
                        onChange={(e) => setLogoColor(e.target.value)}
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition"
                      >
                        <option value="blue">Classic Blue (নীল)</option>
                        <option value="indigo">Royal Indigo (গাঢ় নীল)</option>
                        <option value="emerald">Deep Emerald (সবুজ)</option>
                        <option value="rose">Red Rose (লাল)</option>
                        <option value="purple">Royal Purple (বেগুনি)</option>
                        <option value="amber">Warm Amber (হলুদ/কমলা)</option>
                        <option value="violet">Neon Violet (বেগুনী)</option>
                        <option value="teal">Ocean Teal (টিয়া/নীল)</option>
                      </select>
                    </div>
                  </div>

                  {/* Custom System Logo Image Upload / URL */}
                  <div className="mt-4 p-4 rounded-2xl bg-blue-50/40 border border-blue-100 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4 text-blue-600" />
                          {language === 'bn' ? 'কাস্টম সিস্টেম লোগো আপলোড করুন (Login ও Website)' : 'Custom System Logo Image (Login & Website)'}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {language === 'bn'
                            ? 'নিজস্ব PNG/JPG লোগো আপলোড করুন অথবা ছবির URL দিন। এটি লগইন পেজ, সাইডবার এবং ব্রাউজার ট্যাবে দেখাবে।'
                            : 'Upload your clinic/software logo (PNG, JPG, WebP) or paste an image URL. Displayed on Login page, Website Header, and Browser Tab.'}
                        </p>
                      </div>

                      {isDoctor && (
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer shadow-xs">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingSystemLogo
                                ? (language === 'bn' ? 'প্রসেস হচ্ছে...' : 'Uploading...')
                                : (language === 'bn' ? 'লোগো আপলোড' : 'Upload Logo')}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/svg+xml"
                              onChange={handleSystemLogoUpload}
                              disabled={uploadingSystemLogo}
                              className="hidden"
                            />
                          </label>

                          {softwareLogoImage && (
                            <button
                              type="button"
                              onClick={() => setSoftwareLogoImage('')}
                              className="inline-flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{language === 'bn' ? 'মুছুন' : 'Reset'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        {language === 'bn' ? 'অথবা সিস্টেম লোগো URL (ঐচ্ছিক)' : 'Or System Logo Image URL (Optional)'}
                      </label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={softwareLogoImage.startsWith('data:image/') ? '' : softwareLogoImage}
                        onChange={(e) => setSoftwareLogoImage(e.target.value)}
                        placeholder={
                          softwareLogoImage.startsWith('data:image/')
                            ? (language === 'bn' ? 'আপলোডকৃত কাস্টম লোগো সংযুক্ত আছে (বদলাতে নতুন URL দিন বা মুছুন)' : 'Uploaded logo attached (paste a URL to replace or click Reset)')
                            : 'https://example.com/system-logo.png'
                        }
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  {/* Logo Live Preview */}
                  <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center space-x-3.5 max-w-md">
                    <div className="shrink-0">
                      <span className="text-[10px] uppercase font-extrabold tracking-widest text-slate-400 block mb-1">
                        {language === 'bn' ? 'লাইভ প্রিভিউ' : 'Live Logo Preview'}
                      </span>
                      <AppLogo
                        softwareLogoType={softwareLogoType}
                        softwareLogoImage={softwareLogoImage}
                        logoColor={logoColor}
                        alt={softwareName || 'System Logo'}
                        className="w-12 h-12 shrink-0"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase font-extrabold tracking-widest text-slate-400 block mb-0.5">
                        {language === 'bn' ? 'ওয়েবসাইট ও লগইন প্রিভিউ' : 'Website & Login Preview'}
                      </span>
                      <BrandTitle
                        size="md"
                        showSubtitle={true}
                        softwareName={softwareName}
                        softwareSubtitle={softwareSubtitle}
                        logoColor={logoColor}
                        language={language}
                      />
                    </div>
                  </div>
                </div>

                {/* Login Page Customizer details */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <User className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '২. লগইন পেজ কাস্টমাইজেশন' : '2. Login Page Customizer'}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'লগইন পেজ টাইটেল (বাংলা)' : 'Login Title (Bengali)'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={loginTitleBn}
                        onChange={(e) => setLoginTitleBn(e.target.value)}
                        placeholder="যেমন: ডেন্টাল ক্লিনিক লগইন পোর্টাল"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'লগইন পেজ টাইটেল (ইংরেজি)' : 'Login Title (English)'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={loginTitleEn}
                        onChange={(e) => setLoginTitleEn(e.target.value)}
                        placeholder="e.g. Dental Practice Login Portal"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'লগইন পেজ সাবটাইটেল (বাংলা)' : 'Login Subtitle (Bengali)'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={loginSubtitleBn}
                        onChange={(e) => setLoginSubtitleBn(e.target.value)}
                        placeholder="যেমন: পেশেন্ট ও প্রেসক্রিপশন ম্যানেজমেন্ট সিস্টেম"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'লগইন পেজ সাবটাইটেল (ইংরেজি)' : 'Login Subtitle (English)'}</label>
                      <input
                        type="text"
                        disabled={!isDoctor}
                        value={loginSubtitleEn}
                        onChange={(e) => setLoginSubtitleEn(e.target.value)}
                        placeholder="e.g. Digital Patient, Prescription & Staff Assistant Hub"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Powered By Company Name & Logo */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <Building2 className="w-4 h-4 mr-1.5 text-teal-600" />
                    {language === 'bn' ? '৩. পাওয়ার্ড বাই (Powered By) কোম্পানি নাম ও লোগো' : '3. "Powered By" Company Name & Logo'}
                  </h3>

                  <div className="space-y-4">
                    <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/70 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isDoctor}
                        checked={showPoweredBy}
                        onChange={(e) => setShowPoweredBy(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-800 block">
                          {language === 'bn'
                            ? 'লগইন পেজ এবং ওয়েবসাইটের ফুটারে "Powered by" ব্র্যান্ডিং দেখান'
                            : 'Show "Powered by" company badge on Login Page & Website Footer'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {language === 'bn'
                            ? 'চালু থাকলে কোম্পানির নাম ও লোগো লগইন স্ক্রিন এবং মূল ওয়েবসাইটের নিচে দেখাবে।'
                            : 'When enabled and configured, your company name and logo appear on the Login screen and Website footer.'}
                        </span>
                      </div>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {language === 'bn' ? 'পাওয়ার্ড বাই কোম্পানির নাম' : 'Powered By Company Name'}
                        </label>
                        <input
                          type="text"
                          disabled={!isDoctor}
                          value={poweredByName}
                          onChange={(e) => setPoweredByName(e.target.value)}
                          placeholder={language === 'bn' ? 'যেমন: Modern Innovix' : 'e.g. Modern Innovix'}
                          className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {language === 'bn' ? 'কোম্পানির ওয়েবসাইট লিংক (ঐচ্ছিক)' : 'Company Website URL (Optional)'}
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            disabled={!isDoctor}
                            value={poweredByUrl}
                            onChange={(e) => setPoweredByUrl(e.target.value)}
                            placeholder="https://yourcompany.com"
                            className="w-full pl-8 pr-3 py-2 border border-slate-205 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition disabled:bg-slate-100"
                          />
                          <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                        </div>
                      </div>
                    </div>

                    {/* Company Logo Uploader */}
                    <div className="p-4 rounded-2xl bg-teal-50/40 border border-teal-100 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                            <ImageIcon className="w-4 h-4 text-teal-600" />
                            {language === 'bn' ? 'কোম্পানির লোগো আপলোড করুন' : 'Powered By Company Logo'}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {language === 'bn'
                              ? 'ছোট বর্গাকার PNG/JPG লোগো আপলোড করুন অথবা URL দিন।'
                              : 'Upload a clean company logo (PNG, JPG, WebP) or enter an image URL.'}
                          </p>
                        </div>

                        {isDoctor && (
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="inline-flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer shadow-xs">
                              <Upload className="w-3.5 h-3.5" />
                              <span>
                                {uploadingCompanyLogo
                                  ? (language === 'bn' ? 'প্রসেস হচ্ছে...' : 'Uploading...')
                                  : (language === 'bn' ? 'কোম্পানি লোগো' : 'Upload Logo')}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                onChange={handleCompanyLogoUpload}
                                disabled={uploadingCompanyLogo}
                                className="hidden"
                              />
                            </label>

                            {poweredByLogo && (
                              <button
                                type="button"
                                onClick={() => setPoweredByLogo('')}
                                className="inline-flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-3 py-2 rounded-xl transition cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>{language === 'bn' ? 'মুছুন' : 'Remove'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {language === 'bn' ? 'অথবা কোম্পানি লোগো URL (ঐচ্ছিক)' : 'Or Company Logo Image URL (Optional)'}
                        </label>
                        <input
                          type="text"
                          disabled={!isDoctor}
                          value={poweredByLogo.startsWith('data:image/') ? '' : poweredByLogo}
                          onChange={(e) => setPoweredByLogo(e.target.value)}
                          placeholder={
                            poweredByLogo.startsWith('data:image/')
                              ? (language === 'bn' ? 'আপলোডকৃত কোম্পানি লোগো সংযুক্ত আছে' : 'Uploaded company logo attached (paste URL to replace or click Remove)')
                              : 'https://example.com/company-logo.png'
                          }
                          className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-teal-500 bg-white outline-none transition disabled:bg-slate-100"
                        />
                      </div>

                      {/* Live Preview of Powered By Badge */}
                      <div className="pt-2 border-t border-teal-100/70 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                          {language === 'bn' ? 'লগইন ও ওয়েবসাইট প্রিভিউ:' : 'Login & Website Preview:'}
                        </span>
                        {showPoweredBy && (poweredByName.trim() || sanitizeImageSrc(poweredByLogo)) ? (
                          <PoweredByBadge
                            poweredByName={poweredByName}
                            poweredByLogo={poweredByLogo}
                            poweredByUrl={poweredByUrl}
                            showPoweredBy={showPoweredBy}
                            variant="preview"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            {showPoweredBy
                              ? (language === 'bn' ? 'প্রিভিউ দেখতে কোম্পানির নাম বা লোগো দিন' : 'Enter a company name or upload a logo to preview')
                              : (language === 'bn' ? 'পাওয়ার্ড বাই ব্যাজ বর্তমানে বন্ধ আছে' : 'Powered by badge is currently hidden')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {isDoctor && (
                  <div className="flex justify-end pt-3">
                    <button
                      type="submit"
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition flex items-center space-x-1.5 shadow cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{language === 'bn' ? 'ব্র্যান্ডিং সংরক্ষণ করুন' : 'Save Software Branding'}</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB 3: Prescription Styling & Design */}
          {activeSubTab === 'prescriptionStyle' && (
            <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm space-y-6">
              {/* Per-Doctor Target Switcher */}
              <div className="bg-blue-50/70 border border-blue-200/70 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold text-blue-900 uppercase tracking-wider block">
                    {language === 'bn' ? 'কোন ডক্টরের প্রেসক্রিপশন ডিজাইন বদলাবেন?' : 'Select Doctor for Prescription Design'}
                  </span>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {selectedRxDoctor
                      ? (language === 'bn'
                          ? `${selectedRxDoctor.fullName} এর জন্য আলাদা কালার, লেআউট স্টাইল এবং ফুটার নোট সেট করুন।`
                          : `Customize color palette, header layout, and footer note for ${selectedRxDoctor.fullName}.`)
                      : (language === 'bn'
                          ? 'ডিফল্ট ক্লিনিক প্রেসক্রিপশন ডিজাইন সেট করুন।'
                          : 'Editing clinic default prescription theme & footer.')}
                  </p>
                </div>
                <select
                  aria-label="Select Doctor for Prescription Design"
                  disabled={isDoctorUser && !canManageGlobalSettings}
                  value={selectedRxTargetId}
                  onChange={(e) => setSelectedRxTargetId(e.target.value)}
                  className="border border-blue-200 bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 min-w-[230px] disabled:bg-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} ({d.specialization})
                    </option>
                  ))}
                  {canManageGlobalSettings && (
                    <option value="clinic_default">
                      {language === 'bn' ? 'ক্লিনিক ডিফল্ট (সকল ডক্টরের ব্যাকআপ)' : 'Clinic Default (Fallback)'}
                    </option>
                  )}
                </select>
              </div>

              <form onSubmit={handleSavePrescriptionStyle} className="space-y-6">
                
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <Palette className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '১. প্রেসক্রিপশন প্যাড থিম কালার' : '1. Prescription Letterhead Theme'}
                  </h3>

                  <div className="space-y-3">
                    <label className="block text-[11px] font-semibold text-slate-500">{language === 'bn' ? 'প্রেসক্রিপশন প্যাডের কালার প্যালেট বেছে নিন' : 'Select color scheme for patient prescription output'}</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {Object.values(PRESCRIPTION_THEMES).map((scheme) => (
                        <button
                          key={scheme.id}
                          type="button"
                          disabled={!canEditSelectedTarget}
                          onClick={() => setPrescriptionThemeColor(scheme.id)}
                          className={`p-3 rounded-2xl text-left border transition flex items-center space-x-2 cursor-pointer ${
                            prescriptionThemeColor === scheme.id
                              ? 'border-blue-500 bg-blue-50/55 ring-2 ring-blue-500/10 font-bold'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full ${scheme.swatchBg} shrink-0 block`} />
                          <span className="text-[11px] text-slate-700 truncate">{scheme.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Header Design Style Selector */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <Sparkles className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '২. লেটারহেড ডিজাইন স্টাইল' : '2. Letterhead Layout Design'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        id: 'classic' as PrescriptionHeaderStyle,
                        title: language === 'bn' ? 'ক্লাসিক স্প্লিট' : 'Classic Split',
                        desc: language === 'bn' ? 'বামে ডক্টর, ডানে চেম্বার তথ্য' : 'Doctor left, chamber right',
                      },
                      {
                        id: 'modern' as PrescriptionHeaderStyle,
                        title: language === 'bn' ? 'মডার্ন ব্যানার' : 'Modern Banner',
                        desc: language === 'bn' ? 'রঙিন হেডার ব্যানার সহ আধুনিক প্যাড' : 'Colored top header banner',
                      },
                      {
                        id: 'centered' as PrescriptionHeaderStyle,
                        title: language === 'bn' ? 'সেন্টার্ড ক্লিনিক্যাল' : 'Centered Header',
                        desc: language === 'bn' ? 'মাঝখানে বড় চেম্বার ও ডক্টর তথ্য' : 'Centered hospital-style pad',
                      },
                    ].map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        disabled={!canEditSelectedTarget}
                        onClick={() => setPrescriptionHeaderStyle(layout.id)}
                        className={`p-3.5 rounded-2xl text-left border transition cursor-pointer ${
                          prescriptionHeaderStyle === layout.id
                            ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-extrabold text-slate-800">{layout.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{layout.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Footer notes */}
                <div>
                  <h3 className="text-xs font-extrabold text-slate-700/80 uppercase tracking-widest flex items-center mb-4 border-b border-slate-100 pb-1">
                    <FileText className="w-4 h-4 mr-1.5 text-blue-600" />
                    {language === 'bn' ? '৩. প্রেসক্রিপশন ফুটারে রোগীর প্রতি বার্তা / নোট' : '3. Patient Prescription Footer Message'}
                  </h3>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'প্যাডের ফুটার বার্তা (বাংলা)' : 'Footer Note (Bengali)'}</label>
                      <textarea
                        disabled={!canEditSelectedTarget}
                        rows={2}
                        value={prescriptionFooterBn}
                        onChange={(e) => setPrescriptionFooterBn(e.target.value)}
                        placeholder="যেমন: পুনরায় আসার সময় এই প্রেসক্রিপশনটি সাথে নিয়ে আসবেন।"
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition resize-none disabled:bg-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{language === 'bn' ? 'প্যাডের ফুটার বার্তা (ইংরেজি)' : 'Footer Note (English)'}</label>
                      <textarea
                        disabled={!canEditSelectedTarget}
                        rows={2}
                        value={prescriptionFooterEn}
                        onChange={(e) => setPrescriptionFooterEn(e.target.value)}
                        placeholder="e.g. Please bring this prescription on your next visit."
                        className="w-full border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-white outline-none transition resize-none disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Color & Layout Preview */}
                {(() => {
                  const previewPalette = getPrescriptionThemePalette(prescriptionThemeColor);
                  return (
                    <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
                      <span className="text-[10px] uppercase font-extrabold tracking-widest text-slate-400 block">
                        Interactive Rx Pad Preview ({doctorName || 'Doctor'})
                      </span>
                      
                      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white space-y-3 p-3">
                        {prescriptionHeaderStyle === 'modern' ? (
                          <div className={`${previewPalette.bannerBg} text-white rounded-xl p-3 flex justify-between items-start`}>
                            <div>
                              <div className="font-extrabold text-xs">{doctorName || 'Dr. Ashraful Islam'}</div>
                              <div className="text-[9px] text-white/85">{doctorDegree || 'BDS'} {doctorSpeciality ? `• ${doctorSpeciality}` : ''}</div>
                              {doctorReg && <div className="text-[8px] text-white/75">Reg: {doctorReg}</div>}
                            </div>
                            <div className="text-right">
                              <div className="font-extrabold text-[10px]">{clinicName || 'Hasimukh Dental Care'}</div>
                              <div className="text-[8px] text-white/80">{clinicAddress || 'Dhanmondi, Dhaka'}</div>
                            </div>
                          </div>
                        ) : prescriptionHeaderStyle === 'centered' ? (
                          <div className={`text-center border-b-2 ${previewPalette.border} pb-2 space-y-0.5`}>
                            <div className="font-extrabold text-[11px] text-slate-800">{clinicName || 'Hasimukh Dental Care'}</div>
                            <div className={`font-extrabold text-xs ${previewPalette.text}`}>{doctorName || 'Dr. Ashraful Islam'}</div>
                            <div className="text-[9px] text-slate-500">{doctorDegree || 'BDS'} {doctorSpeciality ? `• ${doctorSpeciality}` : ''}</div>
                            <div className="text-[8px] text-slate-400">{clinicAddress || 'Dhaka'} {clinicPhone ? `• ${clinicPhone}` : ''}</div>
                          </div>
                        ) : (
                          <div className={`flex justify-between items-start border-b-2 ${previewPalette.border} pb-2`}>
                            <div>
                              <div className={`font-bold text-xs ${previewPalette.text}`}>{doctorName || 'Dr. Ashraful Islam'}</div>
                              <div className="text-[9px] text-slate-500">{doctorDegree || 'BDS'} {doctorSpeciality ? `• ${doctorSpeciality}` : ''}</div>
                              {doctorReg && <div className="text-[8px] text-slate-400">Reg: {doctorReg}</div>}
                            </div>
                            <div className="text-right">
                              <div className="font-extrabold text-[10px] text-slate-700">{clinicName || 'Hasimukh Dental Care'}</div>
                              <div className="text-[8px] text-slate-400">{clinicAddress || 'Dhanmondi, Dhaka'}</div>
                            </div>
                          </div>
                        )}
                        
                        <div className="grid grid-cols-4 gap-2 text-[9px] min-h-[50px]">
                          <div className="col-span-1 border-r border-slate-100 pr-1 space-y-2">
                            <div>
                              <div className="font-bold text-slate-700">Symptoms:</div>
                              <div className="text-slate-400 leading-tight">Tooth pain, swollen gums</div>
                            </div>
                            <div>
                              <div className="font-bold text-slate-700">Diagnosis:</div>
                              <div className={`p-1 rounded text-[8px] leading-tight font-semibold ${previewPalette.lightBg} text-slate-600`}>Dental Caries</div>
                            </div>
                          </div>
                          <div className="col-span-3 pl-1">
                            <div className={`font-bold ${previewPalette.text} text-[10px] border-b border-slate-100 pb-0.5 mb-1.5`}>℞ Medicines</div>
                            <div className="space-y-1">
                              <div className="flex justify-between font-semibold">
                                <span>1. Cap. Amoxicillin 500mg</span>
                                <span className="text-[8px] italic text-slate-400">1+1+1 (After meal)</span>
                              </div>
                              <div className="flex justify-between font-semibold">
                                <span>2. Tab. Ace 500mg</span>
                                <span className="text-[8px] italic text-slate-400">1+0+1 (If pain)</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-1.5 flex justify-between items-end text-[7px] text-slate-400">
                          <div>
                            <div>{language === 'bn' ? prescriptionFooterBn : prescriptionFooterEn}</div>
                            <div className="mt-0.5">Powered by {softwareName || 'ডেন্টাল ম্যানেজার PRO'}</div>
                          </div>
                          <div className="text-right">
                            <div className="border-t border-slate-300 w-24 pt-0.5 text-center">{doctorSignature || doctorName || 'Doctor Sign'}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {canEditSelectedTarget && (
                  <div className="flex justify-end pt-3">
                    <button
                      type="submit"
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition flex items-center space-x-1.5 shadow cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {selectedRxDoctor
                          ? (language === 'bn' ? `${selectedRxDoctor.fullName} এর ডিজাইন সংরক্ষণ করুন` : `Save ${selectedRxDoctor.fullName} Design`)
                          : (language === 'bn' ? 'ডিজাইন কাস্টমাইজেশন সংরক্ষণ করুন' : 'Save Prescription Style')}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* TAB: Treatment Status, Payment Methods & Quick Treatment Presets */}
          {activeSubTab === 'statusMethods' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {language === 'bn' ? 'ট্রিটমেন্ট স্ট্যাটাস, পেমেন্ট মেথড ও কুইক ট্রিটমেন্ট প্রিসেট' : 'Treatment Status, Payment Methods & Quick Treatment Presets'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {language === 'bn'
                    ? 'এখান থেকে ট্রিটমেন্ট স্ট্যাটাস, পেমেন্ট মেথড এবং কুইক ট্রিটমেন্ট প্রিসেট যোগ বা ডিলিট করুন। সেভ করার সাথে সাথেই ট্রিটমেন্ট, রোগীর প্রোফাইল এবং পেমেন্ট স্ক্রিনে তা দেখাবে।'
                    : 'Add or delete treatment statuses, payment methods, and quick treatment presets. Changes apply immediately across Treatments, Patient Profiles, and Billing screens.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Treatment Statuses Manager */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                        <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>{language === 'bn' ? 'ট্রিটমেন্ট স্ট্যাটাস তালিকা' : 'Treatment Statuses'}</span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">({activeTreatmentStatuses.length})</span>
                      </h4>
                    </div>
                    {isDoctor && (
                      <button
                        type="button"
                        onClick={handleResetTreatmentStatuses}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-blue-700 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{language === 'bn' ? 'ডিফল্ট' : 'Reset'}</span>
                      </button>
                    )}
                  </div>

                  {isDoctor && (
                    <form onSubmit={handleAddTreatmentStatus} className="flex items-center gap-2">
                      <input
                        id="input-new-treatment-status"
                        type="text"
                        value={newTreatmentStatus}
                        onChange={(e) => setNewTreatmentStatus(e.target.value)}
                        placeholder={language === 'bn' ? 'নতুন স্ট্যাটাস (যেমন: Lab Pending, Follow-up)' : 'New status (e.g. Lab Pending, Follow-up)'}
                        className="flex-1 min-w-0 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 bg-slate-50 focus:bg-white outline-none transition"
                      />
                      <button
                        id="btn-add-treatment-status"
                        type="submit"
                        className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{language === 'bn' ? 'যোগ করুন' : 'Add'}</span>
                      </button>
                    </form>
                  )}

                  <div className="border border-slate-200 rounded-xl bg-slate-50/40 max-h-[300px] overflow-y-auto divide-y divide-slate-200/70">
                    {activeTreatmentStatuses.map((st, idx) => {
                      const isCompletedKey = st.trim().toLowerCase() === 'completed';
                      return (
                        <div key={`${st}-${idx}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50 transition">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-slate-800 truncate">{st}</span>
                            {isCompletedKey && (
                              <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                                ({language === 'bn' ? 'সম্পন্ন' : 'Marks Done'})
                              </span>
                            )}
                          </div>
                          {isDoctor && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTreatmentStatus(idx)}
                              disabled={activeTreatmentStatuses.length <= 1}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0"
                              title={language === 'bn' ? 'স্ট্যাটাস মুছে ফেলুন' : 'Delete status'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Methods Manager */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{language === 'bn' ? 'পেমেন্ট মেথড তালিকা' : 'Payment Methods'}</span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">({activePaymentMethods.length})</span>
                      </h4>
                    </div>
                    {isDoctor && (
                      <button
                        type="button"
                        onClick={handleResetPaymentMethods}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-emerald-700 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{language === 'bn' ? 'ডিফল্ট' : 'Reset'}</span>
                      </button>
                    )}
                  </div>

                  {isDoctor && (
                    <form onSubmit={handleAddPaymentMethod} className="flex items-center gap-2">
                      <input
                        id="input-new-payment-method"
                        type="text"
                        value={newPaymentMethod}
                        onChange={(e) => setNewPaymentMethod(e.target.value)}
                        placeholder={language === 'bn' ? 'নতুন মেথড (যেমন: Rocket, Upay, Cheque)' : 'New method (e.g. Rocket, Upay, Cheque)'}
                        className="flex-1 min-w-0 border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 bg-slate-50 focus:bg-white outline-none transition"
                      />
                      <button
                        id="btn-add-payment-method"
                        type="submit"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{language === 'bn' ? 'যোগ করুন' : 'Add'}</span>
                      </button>
                    </form>
                  )}

                  <div className="border border-slate-200 rounded-xl bg-slate-50/40 max-h-[300px] overflow-y-auto divide-y divide-slate-200/70">
                    {activePaymentMethods.map((method, idx) => (
                      <div key={`${method}-${idx}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50 transition">
                        <span className="font-bold text-slate-800 truncate">{method}</span>
                        {isDoctor && (
                          <button
                            type="button"
                            onClick={() => handleDeletePaymentMethod(idx)}
                            disabled={activePaymentMethods.length <= 1}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0"
                            title={language === 'bn' ? 'পেমেন্ট মেথড মুছে ফেলুন' : 'Delete payment method'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Treatment Presets Manager */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                      <Tag className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>{language === 'bn' ? 'কুইক ট্রিটমেন্ট প্রিসেট তালিকা' : 'Quick Treatment Presets'}</span>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">({activeQuickTreatmentPresets.length})</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {language === 'bn'
                        ? 'নতুন ট্রিটমেন্ট যোগ করার সময় ১ ক্লিকে নাম ও ডিফল্ট ফি বসানোর শর্টকাট বাটন।'
                        : 'One-click treatment shortcuts with default fees shown when adding treatments.'}
                    </p>
                  </div>
                  {isDoctor && (
                    <button
                      id="btn-reset-quick-treatment-presets"
                      type="button"
                      onClick={handleResetQuickTreatmentPresets}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-indigo-700 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 transition whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{language === 'bn' ? 'ডিফল্ট' : 'Reset'}</span>
                    </button>
                  )}
                </div>

                {isDoctor && (
                  <form onSubmit={handleAddQuickTreatmentPreset} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                      <input
                        id="input-new-quick-preset-en"
                        type="text"
                        value={newQuickPresetEn}
                        onChange={(e) => setNewQuickPresetEn(e.target.value)}
                        placeholder={language === 'bn' ? 'ট্রিটমেন্ট নাম (ইংরেজি, যেমন: Teeth Whitening)' : 'Treatment Name (e.g. Teeth Whitening)'}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white outline-none transition"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        id="input-new-quick-preset-bn"
                        type="text"
                        value={newQuickPresetBn}
                        onChange={(e) => setNewQuickPresetBn(e.target.value)}
                        placeholder={language === 'bn' ? 'বাংলা নাম (ঐচ্ছিক)' : 'Bangla Label (Optional)'}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white outline-none transition"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        id="input-new-quick-preset-cost"
                        type="number"
                        min="0"
                        value={newQuickPresetCost}
                        onChange={(e) => setNewQuickPresetCost(e.target.value)}
                        placeholder={language === 'bn' ? 'ফি (৳)' : 'Fee (৳)'}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white outline-none transition"
                      />
                    </div>
                    <div className="sm:col-span-1 flex">
                      <button
                        id="btn-add-quick-treatment-preset"
                        type="submit"
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span className="sm:hidden lg:inline">{language === 'bn' ? 'যোগ' : 'Add'}</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="border border-slate-200 rounded-xl bg-slate-50/40 max-h-[340px] overflow-y-auto divide-y divide-slate-200/70">
                  {activeQuickTreatmentPresets.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      {language === 'bn'
                        ? 'কোনো কুইক ট্রিটমেন্ট প্রিসেট নেই। উপরে থেকে নতুন যোগ করুন অথবা ডিফল্ট রিসেট করুন।'
                        : 'No quick treatment presets configured. Add one above or click Reset to restore defaults.'}
                    </div>
                  ) : (
                    activeQuickTreatmentPresets.map((preset, idx) => (
                      <div
                        key={`${preset.id}-${idx}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-white hover:bg-slate-50 transition"
                      >
                        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-bold text-slate-800">{preset.en}</span>
                          {preset.bn && preset.bn !== preset.en && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-600 font-medium">{preset.bn}</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono font-bold text-slate-700 tabular-nums text-xs">
                            ৳{Number(preset.defaultCost || 0).toLocaleString()}
                          </span>
                          {isDoctor && (
                            <button
                              type="button"
                              onClick={() => handleDeleteQuickTreatmentPreset(idx)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer shrink-0"
                              title={language === 'bn' ? 'প্রিসেট মুছে ফেলুন' : 'Delete preset'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Custom Presets Symptom & Diagnosis & Advice */}
          {activeSubTab === 'presets' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Symptoms Customization */}
              <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center uppercase tracking-wide">
                  <Activity className="w-4.5 h-4.5 text-rose-500 mr-2" />
                  {language === 'bn' ? 'ওষুধ লক্ষণাবলী প্রিসেট তালিকা' : 'Preset Case Symptoms'}
                </h3>

                {isDoctor && (
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newSymptom}
                      onChange={(e) => setNewSymptom(e.target.value)}
                      placeholder={language === 'bn' ? 'নতুন লক্ষণ (যেমন: প্রবল দাঁত ব্যথা)' : 'New custom symptom'}
                      className="flex-1 border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-rose-400 bg-white outline-none transition"
                    />
                    <button
                      onClick={handleAddSymptom}
                      className="bg-rose-500 hover:bg-rose-600 text-white p-2.5 rounded-xl transition shadow-sm"
                      title={language === 'bn' ? 'লক্ষণ প্রিসেট যোগ করুন' : 'Add custom symptom preset'}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="border border-slate-100 rounded-xl p-3 bg-white/40 max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                  {(!clinicSettings?.presetSymptoms || clinicSettings.presetSymptoms.length === 0) ? (
                    <p className="text-slate-400 text-xs italic py-4 text-center">{t('noData')}</p>
                  ) : (
                    clinicSettings.presetSymptoms.map((sym, idx) => (
                      <div key={idx} className="py-2 flex justify-between items-center text-xs">
                        <span className="text-slate-750 font-bold">{sym}</span>
                        {isDoctor && (
                          <button
                            onClick={() => handleDeleteSymptom(idx)}
                            className="text-slate-350 hover:text-rose-600 p-1 rounded transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Diagnosis Customization */}
              <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center uppercase tracking-wide">
                  <Clipboard className="w-4.5 h-4.5 text-blue-500 mr-2" />
                  {language === 'bn' ? 'রোগ নির্ণয় (Diagnosis) প্রিসেট তালিকা' : 'Preset Diagnosis catalog'}
                </h3>

                {isDoctor && (
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newDiagnosis}
                      onChange={(e) => setNewDiagnosis(e.target.value)}
                      placeholder={language === 'bn' ? 'নতুন রোগ (যেমন: ডেন্টাল অ্যাবসেস)' : 'New custom diagnosis'}
                      className="flex-1 border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-400 bg-white outline-none transition"
                    />
                    <button
                      onClick={handleAddDiagnosis}
                      className="bg-blue-500 hover:bg-blue-600 text-white p-2.5 rounded-xl transition shadow-sm"
                      title={language === 'bn' ? 'রোগ প্রিসেট যোগ করুন' : 'Add custom diagnosis preset'}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="border border-slate-100 rounded-xl p-3 bg-white/40 max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                  {(!clinicSettings?.presetDiagnosis || clinicSettings.presetDiagnosis.length === 0) ? (
                    <p className="text-slate-400 text-xs italic py-4 text-center">{t('noData')}</p>
                  ) : (
                    clinicSettings.presetDiagnosis.map((diag, idx) => (
                      <div key={idx} className="py-2 flex justify-between items-center text-xs">
                        <span className="text-slate-755 font-extrabold text-indigo-900">{diag}</span>
                        {isDoctor && (
                          <button
                            onClick={() => handleDeleteDiagnosis(idx)}
                            className="text-slate-350 hover:text-rose-600 p-1 rounded transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Advices Customization */}
              <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4 md:col-span-2">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center uppercase tracking-wide">
                  <CheckSquare className="w-4.5 h-4.5 text-emerald-500 mr-2" />
                  {language === 'bn' ? 'পরামর্শ / উপদেশ সমূহ' : 'Prescription Preset Advices'}
                </h3>

                {isDoctor && (
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newAdvice}
                      onChange={(e) => setNewAdvice(e.target.value)}
                      placeholder={language === 'bn' ? 'নতুন পরামর্শ (যেমন: দিনে দুইবার ভালোমত দাঁত ব্রাশ করবেন)' : 'New advice line'}
                      className="flex-1 border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-400 bg-white outline-none transition"
                    />
                    <button
                      onClick={handleAddAdvice}
                      className="bg-emerald-500 hover:bg-emerald-600 text-white p-2.5 rounded-xl transition shadow-sm"
                      title={language === 'bn' ? 'উপদেশ প্রিসেট যোগ করুন' : 'Add custom advice preset'}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="border border-slate-100 rounded-xl p-3 bg-white/40 max-h-[220px] overflow-y-auto divide-y divide-slate-100">
                  {(!clinicSettings?.presetAdvices || clinicSettings.presetAdvices.length === 0) ? (
                    <p className="text-slate-400 text-xs italic py-4 text-center">{t('noData')}</p>
                  ) : (
                    clinicSettings.presetAdvices.map((adv, idx) => (
                      <div key={idx} className="py-2.5 flex justify-between items-start text-xs text-slate-700">
                        <span className="flex-1 leading-relaxed pr-3">• {adv}</span>
                        {isDoctor && (
                          <button
                            onClick={() => handleDeleteAdvice(idx)}
                            className="text-slate-350 hover:text-rose-600 p-1 rounded transition shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 5: Preset Medicines & Drug Categories */}
          {activeSubTab === 'medicines' && (
            <div className="space-y-6">
              
              {/* Drug Categories Header Configuration */}
              <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center uppercase tracking-wide">
                  <Tag className="w-4.5 h-4.5 text-purple-500 mr-2" />
                  {language === 'bn' ? 'ওষুধ ড্রাগ ক্যাটাগরি তালিকা' : 'Drug Prescription Custom Categories'}
                </h3>

                {isDoctor && (
                  <div className="flex space-x-2 max-w-md">
                    <input
                      type="text"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      placeholder={language === 'bn' ? 'যেমন: অ্যান্টিবায়োটিক' : 'New medicine category name'}
                      className="flex-1 border border-slate-205 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-purple-400 bg-white outline-none transition"
                    />
                    <button
                      onClick={handleAddCategory}
                      className="bg-purple-500 hover:bg-purple-600 text-white p-2.5 rounded-xl transition shadow"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 p-3 border border-slate-100 bg-white/35 rounded-2xl min-h-[60px]">
                  {(!clinicSettings?.drugCategories || clinicSettings.drugCategories.length === 0) ? (
                    <span className="text-slate-400 text-[11px] italic p-1">{t('noData')}</span>
                  ) : (
                    clinicSettings.drugCategories.map((cat, idx) => (
                      <span 
                        key={idx} 
                        className="inline-flex items-center space-x-1 px-3 py-1 rounded-full text-[11px] font-bold bg-purple-100 border border-purple-200 text-purple-800"
                      >
                        <span>{cat}</span>
                        {isDoctor && (
                          <button 
                            onClick={() => handleDeleteCategory(idx)} 
                            className="text-purple-400 hover:text-purple-900 outline-none hover:bg-purple-200/50 rounded-full p-0.5 ml-1 inline-flex"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Add Preset Medicine to Suggested Directory catalog */}
              <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4">
                <h3 className="text-xs font-extrabold text-slate-700 flex items-center uppercase tracking-wide">
                  <Pill className="w-4.5 h-4.5 text-blue-600 mr-2" />
                  {language === 'bn' ? 'নতুন প্রিসেট ওষুধ যোগ করুন' : 'Add Medicine Preset to Registry'}
                </h3>

                {isDoctor ? (
                  <form onSubmit={handleAddPresetMedicine} className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-slate-50/50 p-4 rounded-2xl border border-slate-100/50">
                    <div className="md:col-span-2">
                      <label className="block text-[10px] text-slate-450 uppercase font-bold mb-1">{t('medicineName')} *</label>
                      <input
                        type="text"
                        required
                        value={newMedName}
                        onChange={(e) => setNewMedName(e.target.value)}
                        placeholder="e.g. Tab. Ecap 400IU"
                        className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-450 uppercase font-bold mb-1">{t('dosage')} *</label>
                      <input
                        type="text"
                        required
                        value={newMedDosage}
                        onChange={(e) => setNewMedDosage(e.target.value)}
                        placeholder="e.g. 1-0-1"
                        className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-450 uppercase font-bold mb-1">{t('duration')} *</label>
                      <input
                        type="text"
                        required
                        value={newMedDuration}
                        onChange={(e) => setNewMedDuration(e.target.value)}
                        placeholder="e.g. 5 days"
                        className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-slate-450 uppercase font-bold mb-1">{t('instructions')}</label>
                      <input
                        type="text"
                        value={newMedInstructions}
                        onChange={(e) => setNewMedInstructions(e.target.value)}
                        placeholder="খাওয়ার পরে (After meal)"
                        className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
                      />
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[10px] text-slate-450 uppercase font-bold mb-1">{language === 'bn' ? 'ওষুধের ক্যাটাগরি' : 'Drug Category'}</label>
                      <select
                        value={newMedCategory}
                        onChange={(e) => setNewMedCategory(e.target.value)}
                        className="w-full border border-slate-205 bg-white rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition"
                      >
                        <option value="">{language === 'bn' ? '-- বেছে নিন --' : '-- Choose Category --'}</option>
                        {(clinicSettings?.drugCategories || []).map((cat, i) => (
                          <option key={i} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2 flex items-end">
                      <button
                        type="submit"
                        className="w-full bg-blue-650 hover:bg-blue-700 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition flex items-center justify-center space-x-1 shadow-md shadow-blue-100"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{language === 'bn' ? 'ওষুধ ক্যাটালগে যুক্ত করুন' : 'Register medicine item'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="text-slate-400 text-xs italic bg-slate-50 p-3 rounded-xl">{language === 'bn' ? 'ওষুধ এডিট করতে ডক্টর প্রোফাইলে ডেক্সটপ চেম্বার দিয়ে লগইন করুন।' : 'Only doctor can insert new medicine listings.'}</p>
                )}

                {/* Preset Medicines Directory list */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold text-slate-600/90 tracking-wider uppercase">🏠 {language === 'bn' ? 'রেজিস্ট্রিকৃত প্রিসেট ওষুধের তালিকা' : 'Registered Catalog Directory'}</h4>
                  
                  <div className="border border-slate-100 rounded-2xl overflow-hidden bg-white/45">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-450 font-bold uppercase tracking-wider text-[10px]">
                            <th className="py-2.5 px-4">{t('medicineName')}</th>
                            <th className="py-2.5 px-3">{t('dosage')}</th>
                            <th className="py-2.5 px-3">{t('duration')}</th>
                            <th className="py-2.5 px-3">{t('instructions')}</th>
                            <th className="py-2.5 px-3">{language === 'bn' ? 'ক্যাটাগরি' : 'Category'}</th>
                            {isDoctor && <th className="py-2.5 px-4 text-right"></th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                          {(!clinicSettings?.presetMedicines || clinicSettings.presetMedicines.length === 0) ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-400 italic">{t('noData')}</td>
                            </tr>
                          ) : (
                            clinicSettings.presetMedicines.map((med, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/30 transition">
                                <td className="py-2.5 px-4 font-bold text-slate-900">{med.name}</td>
                                <td className="py-2.5 px-3"><span className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-slate-800 text-[11px]">{med.dosage}</span></td>
                                <td className="py-2.5 px-3">{med.duration}</td>
                                <td className="py-2.5 px-3 italic text-emerald-700 text-[11px]">{med.instructions}</td>
                                <td className="py-2.5 px-3">
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 border border-indigo-100 text-indigo-700">{med.category}</span>
                                </td>
                                {isDoctor && (
                                  <td className="py-2.5 px-4 text-right">
                                    <button
                                      onClick={() => handleDeletePresetMedicine(idx)}
                                      className="text-slate-400 hover:text-rose-600 p-1 rounded transition"
                                      title={language === 'bn' ? 'সংরক্ষণাগার থেকে ডিলিট করুন' : 'Delete preset medicine copy'}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* TAB 6: Backup & Local Export Data Hub */}
          {activeSubTab === 'backup' && (
            <div className="space-y-6">
              
              {/* Header card */}
              <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm bg-gradient-to-br from-blue-50/40 to-indigo-50/30">
                <div className="flex items-start space-x-4">
                  <div className="bg-blue-100 p-3 rounded-2xl text-blue-600 shrink-0">
                    <Database className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-850">
                      {language === 'bn' ? 'ডাটাবেজ ব্যাকআপ এবং এক্সপোর্ট হাবে আপনাকে স্বাগতম' : 'Data Backup & Patient Export Utility'}
                    </h3>
                    <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                      {language === 'bn' 
                        ? 'আপনার ক্লিনিকের রোগীর তথ্য এবং আর্থিক হিসাব সুরক্ষিত রাখুন। আপনি যেকোনো সময় এইখান থেকে সম্পূর্ণ ডাটাবেজ ব্যাকআপ বা ক্যাটাগরি ভিত্তিক এক্সেল (CSV) ফরম্যাটে ডাটা এক্সপোর্ট করে কম্পিউটারে সংরক্ষণ করে রাখতে পারবেন।'
                        : 'Secure and download your clinic patient entries, diagnostic prescriptions, and transactions. Export custom datasets locally in Excel (CSV) or JSON formatting for offline reference and data safety.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Complete Practice Backup Block */}
              <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm bg-slate-900 text-white space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                  <div className="space-y-1">
                    <span className="bg-blue-500/20 text-blue-300 border border-blue-500/35 text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-1 rounded-full inline-block">
                      ★ Recommended Backup
                    </span>
                    <h3 className="text-base font-extrabold text-white mt-2 flex items-center">
                      <ShieldCheck className="w-5 h-5 text-emerald-400 mr-2" />
                      {language === 'bn' ? 'সম্পূর্ণ ক্লিনিক ক্লাউড ব্যাকআপ (.JSON)' : 'Complete Clinical Cloud Backup (.JSON)'}
                    </h3>
                    <p className="text-slate-300 text-xs mt-1 max-w-xl">
                      {language === 'bn'
                        ? 'এই ফাইলে আপনার ডেন্টাল ক্লিনিকের সকল পেশেন্ট, প্রেসক্রিপশন, অ্যাপয়েন্টমেন্ট, ট্রিটমেন্ট হিস্টোরি, অ্যাকাউন্টস ট্রানজেকশন এবং কাস্টম সেটিংস সব ডেটা একত্রে একটি একক ফাইলে ব্যাকআপ করা হবে।'
                        : 'Downloads all registered patients, treatments, prescription sheets, appointments, finance transaction logs, and settings parameters in a structured JSON file.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={exportFullBackupJSON}
                    className="mt-3 sm:mt-0 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs px-5 py-3 rounded-xl transition flex items-center space-x-1.5 shrink-0 shadow-lg shadow-blue-500/25 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{language === 'bn' ? 'সম্পূর্ণ ডেটাবেজ ডাউনলোড করুন' : 'Export Complete Backup'}</span>
                  </button>
                </div>

                {/* Database stats banner */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white/5 p-4 rounded-2xl border border-white/10 text-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold uppercase">{t('patients')}</span>
                    <span className="text-lg font-black text-blue-400">{patients.length}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold uppercase">{t('appointments')}</span>
                    <span className="text-lg font-black text-amber-400">{appointments.length}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold uppercase">{language === 'bn' ? 'চিকিৎসা' : 'Treatments'}</span>
                    <span className="text-lg font-black text-emerald-400">{treatments.length}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold uppercase">{language === 'bn' ? 'প্রেসক্রিপশন' : 'Prescriptions'}</span>
                    <span className="text-lg font-black text-purple-400">{prescriptions.length}</span>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <span className="text-[10px] text-slate-400 block font-bold uppercase">{language === 'bn' ? 'লেনদেন' : 'Transactions'}</span>
                    <span className="text-lg font-black text-rose-400">{transactions.length}</span>
                  </div>
                </div>
              </div>

              {/* Individual Export Modules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Patients database backup */}
                <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4 bg-white">
                  <div className="flex items-center space-x-3">
                    <div className="bg-emerald-50 p-2.5 rounded-xl text-emerald-600">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                        {language === 'bn' ? 'রোগী ডাটাবেজ ক্যাটালগ' : 'Patient Database Catalog'}
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400 block">{patients.length} {language === 'bn' ? 'জন নিবন্ধিত রোগী' : 'patients on record'}</span>
                    </div>
                  </div>
                  
                  <p className="text-slate-500 text-xs leading-relaxed">
                    {language === 'bn'
                      ? 'রোগীর নাম, বয়স, ফোন নাম্বার, ঠিকানা, ব্লাড গ্রুপ এবং মেডিকেল হিস্টোরি সহ সমস্ত ডাটা এক্সপোর্ট করুন।'
                      : 'Download clean patient demographics, medical history registries, address and age parameters.'}
                  </p>

                  <div className="flex space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={exportPatientsCSV}
                      className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Excel (CSV)</span>
                    </button>
                    <button
                      type="button"
                      onClick={exportPatientsJSON}
                      className="flex-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <FileJson className="w-4 h-4" />
                      <span>JSON File</span>
                    </button>
                  </div>
                </div>

                {/* Financial Transactions Registry Backup */}
                <div className="glass-card p-5 rounded-3xl border border-white/60 shadow-sm space-y-4 bg-white">
                  <div className="flex items-center space-x-3">
                    <div className="bg-indigo-50 p-2.5 rounded-xl text-indigo-600">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">
                        {language === 'bn' ? 'আর্থিক লেনদেন রেজিস্ট্রি' : 'Financial Registry ledger'}
                      </h4>
                      <span className="text-[10px] font-bold text-slate-400 block">
                        {transactions.length} {language === 'bn' ? 'টি এন্ট্রি রেকর্ড' : 'transaction logs'}
                      </span>
                    </div>
                  </div>

                  <p className="text-slate-500 text-xs leading-relaxed">
                    {language === 'bn'
                      ? 'ক্লিনিকের আয়-ব্যয়ের হিসাব, পেমেন্ট ক্যাটাগরি, তারিখ ও বিবরণ সহ বিস্তারিত ফিন্যান্সিয়াল রেজিস্ট্রি।'
                      : 'Download the transaction registry with billing types, categories, patient associations, and timestamps.'}
                  </p>

                  <div className="flex space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={exportTransactionsCSV}
                      className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Excel (CSV)</span>
                    </button>
                    <button
                      type="button"
                      onClick={exportTransactionsJSON}
                      className="flex-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center space-x-1.5 cursor-pointer"
                    >
                      <FileJson className="w-4 h-4" />
                      <span>JSON File</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Safety banner warning */}
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start space-x-3 text-xs text-amber-800">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {language === 'bn' ? 'সুরক্ষা ও ডাটা প্রাইভেসি সতর্কতা:' : 'Security & Patient Privacy Warning:'}
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    {language === 'bn'
                      ? 'ডাউনলোডকৃত ব্যাকআপ ফাইলগুলোতে আপনার ক্লিনিকের রোগীদের স্পর্শকাতর স্বাস্থ্য সম্পর্কিত তথ্য ও আর্থিক ডাটা থাকে। এই ফাইলগুলো সবসময় নিরাপদ রাখুন এবং কারো সাথে শেয়ার করা থেকে বিরত থাকুন।'
                      : 'Exported backup spreadsheets contain sensitive protected health information (PHI) and billing details. Please ensure these backup files are stored in a secure local drive or password-protected folder.'}
                  </p>
                </div>
              </div>

            </div>
          )}

        </div>

      </div>

    </div>
  );
};
