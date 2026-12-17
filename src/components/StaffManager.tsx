import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { UserProfile, UserPermissions, UserRole } from '../types';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import { ModalPortal } from './ModalPortal';
import {
  Shield,
  Trash2,
  Key,
  Mail,
  Check,
  X,
  ShieldAlert,
  UserPlus,
  Copy,
  Link2,
  Eye,
  EyeOff,
  RefreshCw,
  Power,
  Clock,
  CheckCircle2,
  Pencil,
  AlertTriangle,
  ShieldOff,
  Building2
} from 'lucide-react';

const ALL_RESTRICTED_PERMISSIONS: UserPermissions = {
  canManagePatients: false,
  canManageAppointments: false,
  canManageTreatments: false,
  canManagePrescriptions: false,
  canManageStaff: false,
  canManageTransactions: false,
  canManageSettings: false,
  canViewClinicalLogs: false,
  canRecordPayments: false,
  canVerifyPayments: false,
  canApproveDiscountsWaivers: false,
  canManageRefunds: false,
  canViewFinancialReports: false,
  canViewAuditLogs: false,
  canManageDoctors: false,
  canManageDoctorSchedules: false,
  canManageCommissions: false,
  canManageRoomsChairs: false,
  canManageEquipmentMaintenance: false,
  canManagePharmacy: false,
  canManageBranches: false,
  canOverrideScheduling: false,
  canManageSystemAdmin: false,
  canViewConfidentialClinicalNotes: false
};

const ALL_GRANTED_PERMISSIONS: UserPermissions = {
  canManagePatients: true,
  canManageAppointments: true,
  canManageTreatments: true,
  canManagePrescriptions: true,
  canManageStaff: true,
  canManageTransactions: true,
  canManageSettings: true,
  canViewClinicalLogs: true,
  canRecordPayments: true,
  canVerifyPayments: true,
  canApproveDiscountsWaivers: true,
  canManageRefunds: true,
  canViewFinancialReports: true,
  canViewAuditLogs: true,
  canManageDoctors: true,
  canManageDoctorSchedules: true,
  canManageCommissions: true,
  canManageRoomsChairs: true,
  canManageEquipmentMaintenance: true,
  canManagePharmacy: true,
  canManageBranches: true,
  canOverrideScheduling: true,
  canManageSystemAdmin: true,
  canViewConfidentialClinicalNotes: true
};

const getPresetForRole = (role: UserRole): UserPermissions => {
  return getEffectivePermissions({
    uid: 'preset_probe',
    name: 'Preset',
    email: 'preset@clinic.local',
    role,
    isActive: true,
    createdAt: '',
    permissions: {} as UserPermissions,
  });
};

const EXTRA_OPERATIONAL_PERMS: [keyof UserPermissions, string, string][] = [
  ['canViewClinicalLogs', 'ক্লিনিক্যাল লগ ভিউ', 'Clinical Logs & History'],
  ['canViewConfidentialClinicalNotes', 'গোপন ক্লিনিক্যাল নোট দেখা', 'View Confidential Clinical Notes'],
  ['canRecordPayments', 'পেমেন্ট এন্ট্রি', 'Record Payments'],
  ['canVerifyPayments', 'পেমেন্ট ভেরিফিকেশন', 'Verify & Clear Payments'],
  ['canApproveDiscountsWaivers', 'ডিসকাউন্ট ও মওকুফ', 'Discounts & Waivers'],
  ['canManageRefunds', 'রিফান্ড ব্যবস্থাপনা', 'Manage Refunds'],
  ['canViewFinancialReports', 'আর্থিক রিপোর্ট ভিউ', 'Financial Reports'],
  ['canViewAuditLogs', 'অডিট লগ ভিউ', 'View Audit Trail'],
  ['canManageDoctors', 'ডক্টর ম্যানেজমেন্ট', 'Manage Doctors'],
  ['canManageDoctorSchedules', 'শিডিউল ও ছুটি ম্যানেজ', 'Doctor Schedules & Leave'],
  ['canManageCommissions', 'কমিশন ও বেতন হিসাব', 'Commissions & Payouts'],
  ['canManageRoomsChairs', 'রুম ও ডেন্টাল চেয়ার', 'Rooms & Dental Chairs'],
  ['canManageEquipmentMaintenance', 'ইকুইপমেন্ট ও মেইনটেন্যান্স', 'Equipment & Maintenance'],
  ['canManageBranches', 'শাখা (Branch) পরিচালনা', 'Manage Branches'],
  ['canOverrideScheduling', 'সিডিউল কনফ্লিক্ট ওভাররাইড', 'Override Schedule Conflicts'],
  ['canManageSystemAdmin', 'সিস্টেম অ্যাডমিন ও ব্যাকআপ', 'System Admin & Backups'],
];

export const StaffManager: React.FC = () => {
  const {
    staffUsers,
    branches,
    patients,
    addStaffUser,
    updateStaffUser,
    deleteStaffUser,
    logoutUser,
    language,
    t,
    currentUser
  } = useApp();

  const [isAddMode, setIsAddMode] = useState(false);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [selectedRole, setSelectedRole] = useState<UserRole>('assistant');
  const [selectedBranchId, setSelectedBranchId] = useState('branch_main');
  const [selectedAllowedBranchIds, setSelectedAllowedBranchIds] = useState<string[]>(['branch_main']);
  const [selectedLinkedPatientId, setSelectedLinkedPatientId] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Action feedback banners
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  // Copy feedback & newly created user credentials banner
  const [linkCopied, setLinkCopied] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    role: string;
  } | null>(null);
  const [credsCopied, setCredsCopied] = useState(false);

  // Reset password modal state
  const [resetUser, setResetUser] = useState<UserProfile | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetMustChange, setResetMustChange] = useState(true);
  const [resetError, setResetError] = useState('');

  // Edit user modal state
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('assistant');
  const [editBranchId, setEditBranchId] = useState('branch_main');
  const [editAllowedBranchIds, setEditAllowedBranchIds] = useState<string[]>(['branch_main']);
  const [editLinkedPatientId, setEditLinkedPatientId] = useState('');
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // In-app delete confirmation modal state (replaces window.confirm which can be blocked in iframes)
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<
    { mode: 'single'; user: UserProfile } | { mode: 'all_others' } | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Default permissions for assistant account
  const [permissions, setPermissions] = useState<UserPermissions>(getPresetForRole('assistant'));

  const canAccessStaffManager =
    currentUser?.role === 'admin' ||
    Boolean(getEffectivePermissions(currentUser).canManageStaff);

  const staffLoginUrl = `${window.location.origin}${window.location.pathname}?portal=staff`;

  const showTempSuccess = (msg: string) => {
    setActionError('');
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(''), 3000);
  };

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
    let out = '';
    const array = new Uint8Array(10);
    crypto.getRandomValues(array);
    for (let i = 0; i < array.length; i++) {
      out += chars[array[i] % chars.length];
    }
    return out;
  };

  const handleCopyLoginLink = async () => {
    try {
      await navigator.clipboard.writeText(staffLoginUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2500);
    } catch (e) {
      console.error('Failed to copy link', e);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const text =
      language === 'bn'
        ? `লগইন পোর্টাল: ${staffLoginUrl}\nনাম: ${createdCredentials.name}\nইমেইল: ${createdCredentials.email}\nপাসওয়ার্ড: ${createdCredentials.password}`
        : `Staff Login URL: ${staffLoginUrl}\nName: ${createdCredentials.name}\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCredsCopied(true);
      setTimeout(() => setCredsCopied(false), 2500);
    } catch (e) {
      console.error('Failed to copy credentials', e);
    }
  };

  const handleTogglePermission = (field: keyof UserPermissions) => {
    setPermissions({
      ...permissions,
      [field]: !permissions[field]
    });
  };

  const handleToggleActiveUserPermission = async (user: UserProfile, field: keyof UserPermissions) => {
    if (!canAccessStaffManager) return;
    setActionError('');
    try {
      const updatedPermissions = {
        ...user.permissions,
        [field]: !user.permissions?.[field]
      };
      await updateStaffUser(user.uid, { permissions: updatedPermissions });
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || (language === 'bn' ? 'পারমিশন আপডেট করা যায়নি!' : 'Failed to update permission.'));
    }
  };

  const handleSetAllPermissionsForUser = async (user: UserProfile, grantAll: boolean) => {
    if (!canAccessStaffManager) return;
    setActionError('');
    try {
      const isSelf = user.uid === currentUser?.uid;
      const nextPerms: UserPermissions = grantAll
        ? { ...ALL_GRANTED_PERMISSIONS }
        : {
            ...ALL_RESTRICTED_PERMISSIONS,
            // Keep own Staff Management access when clearing permissions on self so admin isn't locked out accidentally
            canManageStaff: isSelf ? Boolean(user.permissions?.canManageStaff) : false
          };
      await updateStaffUser(user.uid, { permissions: nextPerms });
      showTempSuccess(
        grantAll
          ? (language === 'bn' ? `${user.name} কে সব পারমিশন দেওয়া হয়েছে।` : `All permissions granted to ${user.name}.`)
          : (language === 'bn' ? `${user.name} এর সব পারমিশন বাতিল করা হয়েছে।` : `All permissions cleared for ${user.name}.`)
      );
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || (language === 'bn' ? 'পারমিশন পরিবর্তন করা যায়নি!' : 'Failed to update permissions.'));
    }
  };

  const handleToggleUserStatus = async (user: UserProfile) => {
    if (!canAccessStaffManager || user.uid === currentUser?.uid) return;
    setActionError('');
    try {
      await updateStaffUser(user.uid, { isActive: user.isActive === false });
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || (language === 'bn' ? 'অ্যাকাউন্ট স্ট্যাটাস পরিবর্তন করা যায়নি!' : 'Failed to update user status.'));
    }
  };

  const handleRegisterStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !email.trim() || !password) {
      setFormError(language === 'bn' ? 'সবগুলো তথ্য পূরণ করুন!' : 'Please fill all required fields!');
      return;
    }
    if (password.length < 6) {
      setFormError(language === 'bn' ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে!' : 'Password must be at least 6 characters!');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = email.toLowerCase().trim();
      const newStaff = {
        uid: `staff_${Date.now()}`,
        name: name.trim(),
        designation: designation.trim(),
        email: cleanEmail,
        role: selectedRole,
        branchId: selectedBranchId || 'branch_main',
        allowedBranchIds: selectedAllowedBranchIds.length > 0 ? selectedAllowedBranchIds : [selectedBranchId || 'branch_main'],
        linkedPatientId: selectedRole === 'patient' ? selectedLinkedPatientId || undefined : undefined,
        isActive: true,
        mustChangePassword,
        permissions,
        password
      };

      await addStaffUser(newStaff);
      setCreatedCredentials({
        name: name.trim(),
        email: cleanEmail,
        password,
        role: selectedRole
      });
      setIsAddMode(false);
      // Reset form
      setName('');
      setDesignation('');
      setEmail('');
      setPassword('');
      setMustChangePassword(true);
      setSelectedRole('assistant');
      setSelectedBranchId('branch_main');
      setSelectedAllowedBranchIds(['branch_main']);
      setSelectedLinkedPatientId('');
      setPermissions(getPresetForRole('assistant'));
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || (language === 'bn' ? 'ইউজার তৈরি করতে সমস্যা হয়েছে!' : 'Failed to create user!'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (user: UserProfile) => {
    setEditUser(user);
    setEditName(user.name);
    setEditDesignation(user.designation || '');
    setEditEmail(user.email);
    setEditRole(user.role);
    setEditBranchId(user.branchId || 'branch_main');
    setEditAllowedBranchIds(
      user.allowedBranchIds && user.allowedBranchIds.length > 0
        ? user.allowedBranchIds
        : [user.branchId || 'branch_main']
    );
    setEditLinkedPatientId(user.linkedPatientId || '');
    setEditError('');
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEditError('');

    if (!editName.trim() || !editEmail.trim()) {
      setEditError(language === 'bn' ? 'নাম এবং ইমেইল আবশ্যিক!' : 'Name and email are required!');
      return;
    }

    setEditSaving(true);
    try {
      await updateStaffUser(editUser.uid, {
        name: editName.trim(),
        designation: editDesignation.trim(),
        email: editEmail.toLowerCase().trim(),
        role: editRole,
        branchId: editBranchId || 'branch_main',
        allowedBranchIds: editAllowedBranchIds.length > 0 ? editAllowedBranchIds : [editBranchId || 'branch_main'],
        linkedPatientId: editRole === 'patient' ? editLinkedPatientId || undefined : undefined
      });
      setEditUser(null);
      showTempSuccess(language === 'bn' ? 'ইউজারের তথ্য আপডেট করা হয়েছে!' : 'User details updated successfully!');
    } catch (err: any) {
      setEditError(err?.message || (language === 'bn' ? 'তথ্য আপডেট করা যায়নি!' : 'Failed to update user details.'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser) return;
    setResetError('');

    if (resetPasswordValue.length < 6) {
      setResetError(language === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'New password must be at least 6 characters.');
      return;
    }

    try {
      await updateStaffUser(resetUser.uid, {
        password: resetPasswordValue,
        mustChangePassword: resetMustChange
      });
      setCreatedCredentials({
        name: resetUser.name,
        email: resetUser.email,
        password: resetPasswordValue,
        role: resetUser.role
      });
      setResetUser(null);
      setResetPasswordValue('');
    } catch (err: any) {
      setResetError(err?.message || (language === 'bn' ? 'পাসওয়ার্ড রিসেট করা যায়নি।' : 'Could not reset password.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmTarget) return;
    setIsDeleting(true);
    setActionError('');

    try {
      if (deleteConfirmTarget.mode === 'single') {
        const target = deleteConfirmTarget.user;
        await deleteStaffUser(target.uid);
        setDeleteConfirmTarget(null);
        if (target.uid === currentUser?.uid) {
          logoutUser();
          return;
        }
        showTempSuccess(
          language === 'bn'
            ? `${target.name} এর অ্যাকাউন্ট সফলভাবে মুছে ফেলা হয়েছে।`
            : `User "${target.name}" has been deleted.`
        );
      } else {
        const otherUsers = staffUsers.filter((u) => u.uid !== currentUser?.uid);
        for (const u of otherUsers) {
          await deleteStaffUser(u.uid);
        }
        setDeleteConfirmTarget(null);
        showTempSuccess(
          language === 'bn'
            ? `অন্যান্য সকল ইউজার (${otherUsers.length} জন) মুছে ফেলা হয়েছে।`
            : `Deleted all ${otherUsers.length} other user account(s).`
        );
      }
    } catch (err: any) {
      console.error(err);
      setActionError(err?.message || (language === 'bn' ? 'অ্যাকাউন্ট মুছে ফেলতে সমস্যা হয়েছে!' : 'Failed to delete user account!'));
      setDeleteConfirmTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  if (!canAccessStaffManager) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center max-w-lg mx-auto font-sans">
        <ShieldAlert className="w-16 h-16 text-rose-500 mx-auto mb-4 animate-bounce" />
        <h2 className="text-lg font-bold text-slate-800">{t('doctorOnlyFeature')}</h2>
        <p className="text-slate-500 text-xs mt-2 leading-relaxed">
          {t('cannotManageStaff')}
        </p>
      </div>
    );
  }

  const otherUsersCount = staffUsers.filter((u) => u.uid !== currentUser?.uid).length;

  return (
    <div className="space-y-6 font-sans">

      {/* 1. Header Row */}
      <div className="glass-card p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 rounded-3xl border border-white/60 shadow-sm">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 flex items-center">
            <Shield className="w-5.5 h-5.5 mr-2 text-blue-600" />
            {language === 'bn' ? 'সুপার অ্যাডমিন ইউজার ও স্টাফ ম্যানেজমেন্ট' : 'Super Admin User & Access Control'}
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            {language === 'bn'
              ? 'অন্যান্য ডক্টর, সহকারী বা স্টাফ অ্যাকাউন্ট তৈরি করুন, পাসওয়ার্ড সেট করুন ও পারমিশন কন্ট্রোল করুন'
              : 'Create login accounts for Doctors & Staff, share the User Login Portal link, and manage or delete access permissions'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            id="btn-copy-staff-login-link"
            type="button"
            onClick={handleCopyLoginLink}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs px-3.5 py-2.5 rounded-xl flex items-center space-x-1.5 transition shadow-2xs cursor-pointer"
          >
            {linkCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Link2 className="w-4 h-4 text-teal-600" />}
            <span>
              {linkCopied
                ? (language === 'bn' ? 'লগইন লিংক কপি হয়েছে!' : 'Login Link Copied!')
                : (language === 'bn' ? 'স্টাফ লগইন লিংক কপি করুন' : 'Copy Staff Login Link')}
            </span>
          </button>

          <button
            id="btn-rx-add-staff-mode"
            type="button"
            onClick={() => {
              setIsAddMode(!isAddMode);
              setFormError('');
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center space-x-1.5 transition shadow shadow-blue-200/40 cursor-pointer"
          >
            {isAddMode ? (
              <span>{t('cancel')}</span>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>{language === 'bn' ? 'নতুন ইউজার তৈরি করুন' : 'Create New User'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Global Action Banners */}
      {actionError && (
        <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-2xl text-xs text-rose-800 font-bold flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-2xl text-xs text-emerald-800 font-bold flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button type="button" onClick={() => setActionSuccess('')} className="p-1 hover:bg-emerald-100 rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Created / Updated Credentials Share Banner */}
      {createdCredentials && (
        <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 animate-fade-in">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                {language === 'bn'
                  ? `${createdCredentials.name} এর লগইন তথ্য প্রস্তুত!`
                  : `Login credentials ready for ${createdCredentials.name}!`}
              </span>
            </div>
            <p className="text-xs text-emerald-800 font-medium">
              <span className="font-bold">{language === 'bn' ? 'ইমেইল:' : 'Email:'}</span> {createdCredentials.email}
              <span className="mx-2 text-emerald-400">•</span>
              <span className="font-bold">{language === 'bn' ? 'পাসওয়ার্ড:' : 'Password:'}</span>{' '}
              <code className="bg-white px-2 py-0.5 rounded border border-emerald-200 font-mono font-bold">
                {createdCredentials.password}
              </code>
            </p>
            <p className="text-[11px] text-emerald-700">
              {language === 'bn' ? 'লগইন পোর্টাল:' : 'User Login Portal:'}{' '}
              <span className="font-mono underline">{staffLoginUrl}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCredentials}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              {credsCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{credsCopied ? (language === 'bn' ? 'কপি হয়েছে' : 'Copied') : (language === 'bn' ? 'লগইন তথ্য কপি করুন' : 'Copy Credentials')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              className="p-2 text-emerald-700 hover:bg-emerald-100 rounded-xl transition cursor-pointer"
              title={t('close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Add Staff Interactive Panel */}
      {isAddMode && (
        <div className="bg-white border border-emerald-100 rounded-3xl p-6 shadow-md shadow-emerald-50/20 max-w-3xl animate-fade-in">
          <h3 className="font-extrabold text-slate-800 text-sm mb-4">
            👤 {language === 'bn' ? 'নতুন ইউজার অ্যাকাউন্ট ও পারমিশন সেটআপ' : 'New User Account & Permission Setup'}
          </h3>

          {formError && (
            <div className="mb-4 bg-rose-50 border-l-4 border-rose-500 p-3 rounded-xl text-xs text-rose-800 font-semibold">
              {formError}
            </div>
          )}

          <form onSubmit={handleRegisterStaffSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="st-name" className="block text-xs font-semibold text-slate-600 mb-1">{t('staffName')} *</label>
                <input
                  id="st-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: তাসনিম সুলতানা' : 'e.g. Tasnim Sultana'}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="st-designation" className="block text-xs font-semibold text-slate-600 mb-1">
                  {language === 'bn' ? 'পদবী / টাইটেল (ঐচ্ছিক)' : 'Job Title / Designation (Optional)'}
                </label>
                <input
                  id="st-designation"
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder={language === 'bn' ? 'যেমন: রিসেপশনিস্ট / ডেন্টাল সার্জন' : 'e.g. Front Desk / Dental Surgeon'}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="st-email" className="block text-xs font-semibold text-slate-600 mb-1">{t('emailAddress')} *</label>
                <input
                  id="st-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tasnim@clinic.com"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition"
                />
              </div>

              <div>
                <label htmlFor="st-role" className="block text-xs font-semibold text-slate-600 mb-1">{language === 'bn' ? 'রোল (অ্যাক্সেস লেভেল) *' : 'Access Role *'}</label>
                <select
                  id="st-role"
                  value={selectedRole}
                  onChange={(e) => {
                    const role = e.target.value as UserRole;
                    setSelectedRole(role);
                    setPermissions(getPresetForRole(role));
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition cursor-pointer"
                >
                  <option value="assistant">{language === 'bn' ? 'সহকারী (Assistant Staff)' : 'Assistant Staff'}</option>
                  <option value="receptionist">{language === 'bn' ? 'রিসেপশনিস্ট / ফ্রন্ট ডেস্ক' : 'Receptionist / Front Desk'}</option>
                  <option value="accountant">{language === 'bn' ? 'অ্যাকাউন্ট্যান্ট (পেমেন্ট ভেরিফায়ার)' : 'Accountant (Payment Verifier)'}</option>
                  <option value="doctor">{language === 'bn' ? 'ডক্টর (Chamber Doctor)' : 'Chamber Doctor'}</option>
                  <option value="maintenance_manager">{language === 'bn' ? 'মেইনটেন্যান্স ম্যানেজার' : 'Maintenance Manager'}</option>
                  <option value="technician">{language === 'bn' ? 'টেকনিশিয়ান / ইঞ্জিনিয়ার' : 'Technician'}</option>
                  <option value="patient">{language === 'bn' ? 'পেশেন্ট পোর্টাল অ্যাকাউন্ট' : 'Patient Portal'}</option>
                  <option value="clinic_admin">{language === 'bn' ? 'ক্লিনিক অ্যাডমিন' : 'Clinic Admin'}</option>
                  <option value="admin">{language === 'bn' ? 'সুপার অ্যাডমিন (Super Admin)' : 'Super Admin'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {language === 'bn' ? 'প্রাথমিক শাখা (Primary Branch)' : 'Primary Branch'}
                </label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => {
                    const b = e.target.value;
                    setSelectedBranchId(b);
                    if (!selectedAllowedBranchIds.includes(b)) {
                      setSelectedAllowedBranchIds((prev) => [...prev, b]);
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none cursor-pointer"
                >
                  {branches.length === 0 ? (
                    <option value="branch_main">Main Branch</option>
                  ) : (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name} ({b.branchCode})</option>
                    ))
                  )}
                </select>
              </div>

              {selectedRole === 'patient' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {language === 'bn' ? 'রোগীর প্রোফাইল লিংক করুন *' : 'Link Patient Record *'}
                  </label>
                  <select
                    required
                    value={selectedLinkedPatientId}
                    onChange={(e) => setSelectedLinkedPatientId(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none cursor-pointer"
                  >
                    <option value="">-- Select Patient --</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.patientCode || p.phone})</option>
                    ))}
                  </select>
                </div>
              )}

              {branches.length > 1 && (
                <div className="md:col-span-2 bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <span className="block text-[11px] font-bold text-slate-600 mb-2">
                    {language === 'bn' ? 'অনুমোদিত শাখাসমূহ (Allowed Branches)' : 'Allowed Branches Access'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {branches.map((b) => (
                      <label key={b.id} className="inline-flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedAllowedBranchIds.includes(b.id)}
                          onChange={(e) =>
                            setSelectedAllowedBranchIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                            )
                          }
                        />
                        <span>{b.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="md:col-span-2">
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="st-pass" className="block text-xs font-semibold text-slate-600">
                    {t('password')} * <span className="text-[10px] text-slate-400">({language === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'min 6 chars'})</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generateRandomPassword());
                      setShowPassword(true);
                    }}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{language === 'bn' ? 'পাসওয়ার্ড জেনারেট করুন' : 'Generate Strong Password'}</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="st-pass"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-slate-200 rounded-xl pl-3 pr-10 py-2 text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <label className="mt-2 inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    {language === 'bn'
                      ? 'প্রথমবার লগইনের পর ইউজারকে পাসওয়ার্ড পরিবর্তনের পরামর্শ দিন'
                      : 'Prompt user to change password after first sign-in'}
                  </span>
                </label>
              </div>
            </div>

            {/* Permissions toggle checklist inside build form */}
            <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                <span className="text-xs font-extrabold text-slate-600">{t('permissions')}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPermissions({ ...ALL_GRANTED_PERMISSIONS })}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition cursor-pointer"
                  >
                    {language === 'bn' ? 'সব অনুমতি দিন' : 'Allow All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermissions({ ...ALL_RESTRICTED_PERMISSIONS })}
                    className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 hover:bg-rose-200 transition cursor-pointer"
                  >
                    {language === 'bn' ? 'সব বাতিল করুন' : 'Clear All'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{t('permissionPatients')}</span>
                  <input
                    type="checkbox"
                    checked={permissions.canManagePatients}
                    onChange={() => handleTogglePermission('canManagePatients')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{t('permissionAppointments')}</span>
                  <input
                    type="checkbox"
                    checked={permissions.canManageAppointments}
                    onChange={() => handleTogglePermission('canManageAppointments')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{t('permissionTreatments')}</span>
                  <input
                    type="checkbox"
                    checked={permissions.canManageTreatments}
                    onChange={() => handleTogglePermission('canManageTreatments')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{t('permissionPrescriptions')}</span>
                  <input
                    type="checkbox"
                    checked={permissions.canManagePrescriptions}
                    onChange={() => handleTogglePermission('canManagePrescriptions')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'লেনদেন ও হিসাব বুক দেখতে ও লিখতে পারবে' : 'Can Manage Financial Ledger'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canManageTransactions)}
                    onChange={() => handleTogglePermission('canManageTransactions')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'স্টাফ ও প্রিভিলেজ ম্যানেজ করতে পারবে' : 'Can Manage Staff & Privileges'}</span>
                  <input
                    type="checkbox"
                    checked={permissions.canManageStaff}
                    onChange={() => handleTogglePermission('canManageStaff')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'চেম্বার সেটিংস পরিবর্তন করতে পারবে' : 'Can Manage Chamber Settings'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canManageSettings)}
                    onChange={() => handleTogglePermission('canManageSettings')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'ক্লিনিক্যাল ট্রিটমেন্ট লগ ও ইতিহাস দেখতে পারবে' : 'Can View Clinical Logs & History'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canViewClinicalLogs)}
                    onChange={() => handleTogglePermission('canViewClinicalLogs')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'পেমেন্ট ও রসিদ এন্ট্রি করতে পারবে' : 'Can Record Payments'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canRecordPayments)}
                    onChange={() => handleTogglePermission('canRecordPayments')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'পেমেন্ট ভেরিফাই ও ক্লিয়ার করতে পারবে' : 'Can Verify & Clear Payments'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canVerifyPayments)}
                    onChange={() => handleTogglePermission('canVerifyPayments')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'ডিসকাউন্ট ও ফি মওকুফ অনুমোদন' : 'Can Approve Discounts & Waivers'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canApproveDiscountsWaivers)}
                    onChange={() => handleTogglePermission('canApproveDiscountsWaivers')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'রিফান্ড অনুমোদন করতে পারবে' : 'Can Manage Refunds'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canManageRefunds)}
                    onChange={() => handleTogglePermission('canManageRefunds')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'আর্থিক ও ক্লিয়ারড ফি রিপোর্ট দেখতে পারবে' : 'Can View Financial Reports'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canViewFinancialReports)}
                    onChange={() => handleTogglePermission('canViewFinancialReports')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                  <span>{language === 'bn' ? 'সিকিউরিটি অডিট লগ দেখতে পারবে' : 'Can View Audit Logs'}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(permissions.canViewAuditLogs)}
                    onChange={() => handleTogglePermission('canViewAuditLogs')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                </label>

                {EXTRA_OPERATIONAL_PERMS.filter(([k]) => !['canViewClinicalLogs', 'canRecordPayments', 'canVerifyPayments', 'canApproveDiscountsWaivers', 'canManageRefunds', 'canViewFinancialReports', 'canViewAuditLogs'].includes(k)).map(([k, bnLabel, enLabel]) => (
                  <label key={k} className="flex items-center justify-between p-2.5 bg-white border border-slate-100 rounded-lg text-xs font-bold text-slate-700 cursor-pointer">
                    <span>{language === 'bn' ? bnLabel : enLabel}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(permissions[k])}
                      onChange={() => handleTogglePermission(k)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                id="btn-confirm-add-staff"
                type="submit"
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs py-2.5 px-6 rounded-xl transition shadow cursor-pointer"
              >
                {isSubmitting ? t('loading') : (language === 'bn' ? 'ইউজার অ্যাকাউন্ট তৈরি করুন' : 'Create User Account')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. List of Registered Users */}
      <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <h3 className="font-extrabold text-slate-800 text-sm">
            👥 {language === 'bn' ? 'সিস্টেমের সকল ইউজার, স্টাফ ও পারমিশন তালিকা' : 'Registered Users, Staff & Access Permissions'}
          </h3>

          {otherUsersCount > 0 && (
            <button
              id="btn-delete-all-other-users"
              type="button"
              onClick={() => setDeleteConfirmTarget({ mode: 'all_others' })}
              className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {language === 'bn'
                  ? `অন্যান্য সকল ইউজার মুছুন (${otherUsersCount})`
                  : `Delete All Other Users (${otherUsersCount})`}
              </span>
            </button>
          )}
        </div>

        {staffUsers.length === 0 ? (
          <div className="text-center py-12 text-slate-400 font-semibold text-xs border border-dashed border-white/50 rounded-2xl bg-white/30">
            {language === 'bn' ? 'এখনো কোনো অ্যাকাউন্ট তৈরি করা হয়নি।' : 'No user accounts created yet. Click Create New User to add staff.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {staffUsers.map(user => {
              const isSelf = user.uid === currentUser?.uid;
              const isActive = user.isActive !== false;

              return (
                <div
                  key={user.uid}
                  id={`staff-${user.uid}`}
                  className={`border p-5 rounded-2xl backdrop-blur-xs flex flex-col justify-between hover:shadow-xs transition duration-200 ${
                    isActive ? 'border-white/70 bg-white/45' : 'border-rose-200/80 bg-rose-50/35'
                  }`}
                >
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-slate-800 text-sm flex flex-wrap items-center gap-1.5">
                          <span>{user.name}</span>
                          {isSelf && (
                            <span className="px-2 py-0.5 text-[9px] rounded-full font-bold bg-blue-100 text-blue-800 border border-blue-200">
                              {language === 'bn' ? 'আপনি' : 'You'}
                            </span>
                          )}
                          <span className={`px-2 py-0.5 text-[9px] rounded-full font-bold uppercase ${
                            user.role === 'admin' || user.role === 'clinic_admin'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : user.role === 'doctor'
                                ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                                : user.role === 'accountant'
                                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}>
                            {user.role === 'admin'
                              ? (language === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin')
                              : user.role === 'clinic_admin'
                                ? (language === 'bn' ? 'ক্লিনিক অ্যাডমিন' : 'Clinic Admin')
                                : user.role === 'doctor'
                                  ? (language === 'bn' ? 'ডক্টর' : 'Doctor')
                                  : user.role === 'accountant'
                                    ? (language === 'bn' ? 'অ্যাকাউন্ট্যান্ট' : 'Accountant')
                                    : user.role === 'receptionist'
                                      ? (language === 'bn' ? 'রিসেপশনিস্ট' : 'Receptionist')
                                      : user.role === 'pharmacist'
                                        ? (language === 'bn' ? 'ফার্মাসিস্ট' : 'Pharmacist')
                                        : user.role === 'maintenance_manager'
                                          ? (language === 'bn' ? 'মেইনটেন্যান্স ম্যানেজার' : 'Maint. Manager')
                                          : user.role === 'technician'
                                            ? (language === 'bn' ? 'টেকনিশিয়ান' : 'Technician')
                                            : user.role === 'patient'
                                              ? (language === 'bn' ? 'রোগী' : 'Patient Portal')
                                              : (language === 'bn' ? 'সহকারী' : 'Assistant')}
                          </span>
                          {!isActive && (
                            <span className="px-2 py-0.5 text-[9px] rounded-full font-bold uppercase bg-rose-100 text-rose-700 border border-rose-200">
                              {language === 'bn' ? 'স্থগিত' : 'Suspended'}
                            </span>
                          )}
                        </h4>
                        {user.designation && (
                          <p className="text-[11px] font-bold text-slate-500 mt-0.5">{user.designation}</p>
                        )}
                        <p className="text-xs text-slate-500 mt-1 flex items-center font-semibold truncate">
                          <Mail className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" /> {user.email}
                        </p>
                        {user.branchId && (
                          <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-blue-500" />
                            <span>{branches.find((b) => b.id === user.branchId)?.name || user.branchId}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
                          className="p-1.5 bg-white/70 text-slate-500 hover:text-indigo-600 rounded-lg shadow-xs border border-white/80 hover:border-indigo-100 transition cursor-pointer"
                          title={language === 'bn' ? 'ইউজার তথ্য এডিট করুন' : 'Edit User'}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResetUser(user);
                            setResetPasswordValue('');
                            setResetMustChange(true);
                            setResetError('');
                          }}
                          className="p-1.5 bg-white/70 text-slate-500 hover:text-blue-600 rounded-lg shadow-xs border border-white/80 hover:border-blue-100 transition cursor-pointer"
                          title={language === 'bn' ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Password'}
                        >
                          <Key className="w-4 h-4" />
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(user)}
                            className={`p-1.5 bg-white/70 rounded-lg shadow-xs border border-white/80 transition cursor-pointer ${
                              isActive ? 'text-emerald-600 hover:text-amber-600' : 'text-rose-600 hover:text-emerald-600'
                            }`}
                            title={isActive ? (language === 'bn' ? 'অ্যাকাউন্ট স্থগিত করুন' : 'Suspend Account') : (language === 'bn' ? 'অ্যাকাউন্ট সক্রিয় করুন' : 'Activate Account')}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          id={`btn-delete-staff-${user.uid}`}
                          type="button"
                          onClick={() => setDeleteConfirmTarget({ mode: 'single', user })}
                          className="p-1.5 bg-white/70 text-slate-400 hover:text-rose-600 rounded-lg shadow-xs border border-white/80 hover:border-rose-100 transition cursor-pointer"
                          title={t('delete')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Permissions Checklist Toggles list directly for active user */}
                    <div className="mt-4 pt-3 border-t border-white/30 space-y-2 text-xs">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{t('permissions')}:</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSetAllPermissionsForUser(user, true)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer"
                          >
                            {language === 'bn' ? 'সব চালু' : 'Allow All'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetAllPermissionsForUser(user, false)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldOff className="w-2.5 h-2.5" />
                            <span>{language === 'bn' ? 'সব বাতিল' : 'Clear All'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 mt-2">
                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{t('permissionPatients')}</span>
                          <button
                            id={`toggle-staff-${user.uid}-patients`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManagePatients')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManagePatients ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManagePatients ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{t('permissionAppointments')}</span>
                          <button
                            id={`toggle-staff-${user.uid}-appointments`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManageAppointments')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManageAppointments ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManageAppointments ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{t('permissionTreatments')}</span>
                          <button
                            id={`toggle-staff-${user.uid}-treatments`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManageTreatments')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManageTreatments ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManageTreatments ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{t('permissionPrescriptions')}</span>
                          <button
                            id={`toggle-staff-${user.uid}-prescriptions`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManagePrescriptions')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManagePrescriptions ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManagePrescriptions ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{language === 'bn' ? 'লেনদেন ও হিসাব' : 'Financial Ledger'}</span>
                          <button
                            id={`toggle-staff-${user.uid}-transactions`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManageTransactions')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManageTransactions ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManageTransactions ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{language === 'bn' ? 'স্টাফ ও প্রিভিলেজ' : 'Staff & Privileges'}</span>
                          <button
                            id={`toggle-staff-${user.uid}-staff`}
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleToggleActiveUserPermission(user, 'canManageStaff')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer disabled:opacity-60 ${
                              user.permissions?.canManageStaff ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManageStaff ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        <div className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                          <span className="font-bold text-slate-700">{language === 'bn' ? 'চেম্বার সেটিংস' : 'Chamber Settings'}</span>
                          <button
                            id={`toggle-staff-${user.uid}-settings`}
                            type="button"
                            onClick={() => handleToggleActiveUserPermission(user, 'canManageSettings')}
                            className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                              user.permissions?.canManageSettings ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {user.permissions?.canManageSettings ? 'Active' : 'Restricted'}
                          </button>
                        </div>

                        {EXTRA_OPERATIONAL_PERMS.map(([permKey, bnLabel, enLabel]) => (
                          <div key={permKey} className="flex justify-between items-center bg-white/55 p-2 rounded-xl border border-white/70">
                            <span className="font-bold text-slate-700">{language === 'bn' ? bnLabel : enLabel}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleActiveUserPermission(user, permKey)}
                              className={`text-xs px-2.5 py-1 rounded-md font-extrabold transition cursor-pointer ${
                                user.permissions?.[permKey] ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' : 'bg-rose-100/80 text-rose-800 border border-rose-200'
                              }`}
                            >
                              {user.permissions?.[permKey] ? 'Active' : 'Restricted'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-[10px] text-slate-400 font-medium mt-3 pt-2 border-t border-white/30">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {user.lastLoginAt
                        ? `${language === 'bn' ? 'সর্বশেষ লগইন:' : 'Last login:'} ${new Date(user.lastLoginAt).toLocaleDateString()}`
                        : (language === 'bn' ? 'এখনো লগইন করেননি' : 'Never logged in')}
                    </span>
                    <span className="italic">
                      Created: {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
            <div className="bg-white max-w-md w-full max-h-[90vh] overflow-y-auto p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4 my-auto animate-scale-up">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>
                  {deleteConfirmTarget.mode === 'all_others'
                    ? (language === 'bn' ? 'সকল স্টাফ ইউজার মুছে ফেলুন' : 'Delete All Other Users')
                    : (language === 'bn' ? 'ইউজার অ্যাকাউন্ট মুছে ফেলুন' : 'Delete User Account')}
                </span>
              </h3>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteConfirmTarget.mode === 'single' ? (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  {language === 'bn'
                    ? `আপনি কি নিশ্চিত যে "${deleteConfirmTarget.user.name}" (${deleteConfirmTarget.user.email}) এর অ্যাকাউন্ট ও সকল অ্যাক্সেস পারমিশন স্থায়ীভাবে মুছে ফেলতে চান?`
                    : `Are you sure you want to permanently delete "${deleteConfirmTarget.user.name}" (${deleteConfirmTarget.user.email}) and all of their access permissions?`}
                </p>
                {deleteConfirmTarget.user.uid === currentUser?.uid && (
                  <p className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 font-semibold">
                    {language === 'bn'
                      ? 'সতর্কতা: এটি আপনার নিজের অ্যাকাউন্ট। মুছে ফেললে আপনি সাথে সাথে লগআউট হয়ে যাবেন এবং নতুন সুপার অ্যাডমিন তৈরি করতে পারবেন।'
                      : 'Warning: This is your own account. Deleting it will immediately sign you out so you can create a fresh Super Admin if needed.'}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                {language === 'bn'
                  ? `আপনি কি নিশ্চিত যে আপনার নিজের অ্যাকাউন্ট বাদে বাকি সকল (${otherUsersCount} জন) ইউজার এবং তাদের পারমিশন মুছে ফেলতে চান?`
                  : `Are you sure you want to permanently delete all ${otherUsersCount} other user account(s) and their permissions?`}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                id="btn-confirm-delete-staff"
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? t('loading') : (language === 'bn' ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete')}</span>
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
            <div className="bg-white max-w-md w-full max-h-[90vh] overflow-y-auto p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4 my-auto animate-scale-up">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-indigo-600" />
                <span>{language === 'bn' ? 'ইউজার প্রোফাইল এডিট' : 'Edit User Profile'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded text-xs text-rose-800 font-semibold">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEditUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">{t('staffName')} *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {language === 'bn' ? 'পদবী / টাইটেল' : 'Designation / Title'}
                </label>
                <input
                  type="text"
                  value={editDesignation}
                  onChange={(e) => setEditDesignation(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">{t('emailAddress')} *</label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">{language === 'bn' ? 'রোল' : 'Access Role'} *</label>
                <select
                  value={editRole}
                  disabled={editUser.uid === currentUser?.uid}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-indigo-500 outline-none disabled:bg-slate-100"
                >
                  <option value="assistant">{language === 'bn' ? 'সহকারী (Assistant Staff)' : 'Assistant Staff'}</option>
                  <option value="receptionist">{language === 'bn' ? 'রিসেপশনিস্ট / ফ্রন্ট ডেস্ক' : 'Receptionist / Front Desk'}</option>
                  <option value="accountant">{language === 'bn' ? 'অ্যাকাউন্ট্যান্ট' : 'Accountant'}</option>
                  <option value="doctor">{language === 'bn' ? 'ডক্টর (Chamber Doctor)' : 'Chamber Doctor'}</option>
                  <option value="maintenance_manager">{language === 'bn' ? 'মেইনটেন্যান্স ম্যানেজার' : 'Maintenance Manager'}</option>
                  <option value="technician">{language === 'bn' ? 'টেকনিশিয়ান / ইঞ্জিনিয়ার' : 'Technician'}</option>
                  <option value="patient">{language === 'bn' ? 'পেশেন্ট পোর্টাল অ্যাকাউন্ট' : 'Patient Portal'}</option>
                  <option value="clinic_admin">{language === 'bn' ? 'ক্লিনিক অ্যাডমিন' : 'Clinic Admin'}</option>
                  <option value="admin">{language === 'bn' ? 'সুপার অ্যাডমিন (Super Admin)' : 'Super Admin'}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {language === 'bn' ? 'প্রাথমিক শাখা (Primary Branch)' : 'Primary Branch'}
                </label>
                <select
                  value={editBranchId}
                  onChange={(e) => {
                    const b = e.target.value;
                    setEditBranchId(b);
                    if (!editAllowedBranchIds.includes(b)) {
                      setEditAllowedBranchIds((prev) => [...prev, b]);
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                >
                  {branches.length === 0 ? (
                    <option value="branch_main">Main Branch</option>
                  ) : (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name} ({b.branchCode})</option>
                    ))
                  )}
                </select>
              </div>

              {editRole === 'patient' && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {language === 'bn' ? 'রোগীর প্রোফাইল লিংক করুন' : 'Linked Patient Record'}
                  </label>
                  <select
                    value={editLinkedPatientId}
                    onChange={(e) => setEditLinkedPatientId(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                  >
                    <option value="">-- Select Patient --</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.patientCode || p.phone})</option>
                    ))}
                  </select>
                </div>
              )}

              {branches.length > 1 && (
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <span className="block text-[11px] font-bold text-slate-600 mb-2">
                    {language === 'bn' ? 'অনুমোদিত শাখাসমূহ (Allowed Branches)' : 'Allowed Branches Access'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {branches.map((b) => (
                      <label key={b.id} className="inline-flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editAllowedBranchIds.includes(b.id)}
                          onChange={(e) =>
                            setEditAllowedBranchIds((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                            )
                          }
                        />
                        <span>{b.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  {editSaving ? t('loading') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <ModalPortal>
          <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
            <div className="bg-white max-w-md w-full max-h-[90vh] overflow-y-auto p-6 rounded-3xl shadow-2xl border border-slate-100 space-y-4 my-auto animate-scale-up">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <Key className="w-4 h-4 text-blue-600" />
                <span>{language === 'bn' ? 'ইউজার পাসওয়ার্ড রিসেট' : 'Reset User Password'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
              <p className="font-extrabold text-slate-800">{resetUser.name}</p>
              <p className="text-slate-500 mt-0.5">{resetUser.email}</p>
            </div>

            {resetError && (
              <div className="bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded text-xs text-rose-800 font-semibold">
                {resetError}
              </div>
            )}

            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-slate-600">
                    {language === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'} *
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetPasswordValue(generateRandomPassword())}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{language === 'bn' ? 'জেনারেট করুন' : 'Generate'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  placeholder="Min 6 characters"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetMustChange}
                  onChange={(e) => setResetMustChange(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>
                  {language === 'bn'
                    ? 'লগইনের পর পাসওয়ার্ড পরিবর্তনের পরামর্শ দিন'
                    : 'Prompt user to change password on next login'}
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  {language === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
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
