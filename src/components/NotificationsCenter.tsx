import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ClinicNotification } from '../types';
import { ConfirmDialog } from './ModalPortal';
import { getEffectivePermissions } from '../utils/clinicalBilling';
import { Bell, Check, CheckCircle2, AlertCircle, RefreshCw, Settings, Trash2 } from 'lucide-react';

export const NotificationsCenter: React.FC = () => {
  const {
    currentUser,
    language,
    notifications,
    notificationSettings,
    markNotificationRead,
    retryNotification,
    deleteNotification,
    deleteNotificationsBatch,
    updateNotificationSettings
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const isSuperAdmin = currentUser?.role === 'admin';
  const canConfigure = effPerms.canManageSettings || effPerms.canManageSystemAdmin;

  const [tab, setTab] = useState<'feed' | 'settings'>('feed');
  const [filterMode, setFilterMode] = useState<'all' | 'unread' | 'failed'>('all');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicNotification | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [gwForm, setGwForm] = useState({
    enableInApp: true,
    enableEmail: false,
    enableSms: false,
    enableWhatsApp: false,
    emailWebhookUrl: '',
    smsWebhookUrl: '',
    whatsappWebhookUrl: ''
  });

  useEffect(() => {
    if (notificationSettings) {
      setGwForm({
        enableInApp: notificationSettings.enableInApp !== false,
        enableEmail: Boolean(notificationSettings.enableEmail),
        enableSms: Boolean(notificationSettings.enableSms),
        enableWhatsApp: Boolean(notificationSettings.enableWhatsApp),
        emailWebhookUrl: notificationSettings.emailWebhookUrl || '',
        smsWebhookUrl: notificationSettings.smsWebhookUrl || '',
        whatsappWebhookUrl: notificationSettings.whatsappWebhookUrl || ''
      });
    }
  }, [notificationSettings]);

  const scopedNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => {
      if (n.targetUserId && n.targetUserId === currentUser.uid) return true;
      if (currentUser.role === 'admin') return true;
      return n.targetRoles.includes(currentUser.role);
    });
  }, [notifications, currentUser]);

  const filtered = useMemo(() => {
    return scopedNotifications.filter((n) => {
      const isRead = n.isReadBy?.includes(currentUser?.uid || '');
      if (filterMode === 'unread' && isRead) return false;
      if (filterMode === 'failed' && n.deliveryStatus !== 'Failed' && n.deliveryStatus !== 'Gateway Not Configured') return false;
      return true;
    });
  }, [scopedNotifications, filterMode, currentUser?.uid]);

  const unreadCount = scopedNotifications.filter((n) => !n.isReadBy?.includes(currentUser?.uid || '')).length;

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Bell className="w-5 h-5 text-blue-600" />
              <span>Notifications & Reminder Center</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-xs font-extrabold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time clinical alerts, appointment updates, equipment warnings, and external gateway status
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('feed')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'feed' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Notifications Feed
            </button>
            {canConfigure && (
              <button
                type="button"
                onClick={() => setTab('settings')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  tab === 'settings' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Gateway Settings</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            notice.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            {notice.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{notice.msg}</span>
          </div>
        )}

        {tab === 'feed' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${scopedNotifications.length})` },
                    { id: 'unread', label: `Unread (${unreadCount})` },
                    { id: 'failed', label: 'Delivery Attention' }
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      filterMode === f.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {isSuperAdmin && filtered.length > 0 && (
                <button
                  id="btn-delete-visible-notifs"
                  type="button"
                  onClick={() => setConfirmBulkDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn'
                      ? `সব ডিলিট (${filtered.length})`
                      : `Delete Visible (${filtered.length})`}
                  </span>
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {filtered.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-10 border border-dashed border-slate-200 rounded-2xl">
                  {language === 'bn' ? 'এই তালিকায় কোনো নোটিফিকেশন নেই।' : 'No notifications in this view.'}
                </p>
              ) : (
                filtered.map((n) => {
                  const isRead = n.isReadBy?.includes(currentUser?.uid || '');
                  return (
                    <div
                      key={n.id}
                      className={`p-4 rounded-2xl border flex flex-wrap items-start justify-between gap-3 text-xs ${
                        isRead ? 'bg-slate-50/50 border-slate-200' : 'bg-blue-50/50 border-blue-200'
                      }`}
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900 text-sm">{n.title}</span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold">
                            {n.channel.toUpperCase()} · {n.deliveryStatus}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">{n.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                        <p className="text-slate-600">{n.message}</p>
                        {n.deliveryError && <p className="text-[11px] text-rose-700 font-semibold">{n.deliveryError}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isRead && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(n.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Mark Read</span>
                          </button>
                        )}
                        {(n.deliveryStatus === 'Failed' || n.deliveryStatus === 'Gateway Not Configured') && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await retryNotification(n);
                              setNotice({
                                type: res.deliveryStatus === 'Sent' || res.deliveryStatus === 'Delivered (In-App)' ? 'success' : 'error',
                                msg: `Retry status: ${res.deliveryStatus}`
                              });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button
                            id={`btn-delete-notif-${n.id}`}
                            type="button"
                            onClick={() => setDeleteTarget(n)}
                            title={language === 'bn' ? 'নোটিফিকেশন ডিলিট করুন' : 'Delete notification'}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{language === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {tab === 'settings' && canConfigure && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateNotificationSettings(gwForm);
                setNotice({ type: 'success', msg: 'Notification gateway configuration saved.' });
              } catch (err: any) {
                setNotice({ type: 'error', msg: err?.message || 'Could not save gateway settings.' });
              }
            }}
            className="space-y-4 text-xs border-t border-slate-100 pt-4"
          >
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
              External SMS, Email, and WhatsApp channels remain honestly marked as <strong>Gateway Not Configured</strong> until valid HTTP webhook endpoints are configured below. In-App alerts are always delivered live.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={gwForm.enableInApp} onChange={(e) => setGwForm({ ...gwForm, enableInApp: e.target.checked })} />
                  <span>In-App Real-Time Notifications (Enabled)</span>
                </label>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={gwForm.enableEmail} onChange={(e) => setGwForm({ ...gwForm, enableEmail: e.target.checked })} />
                  <span>Enable Email Webhook Gateway</span>
                </label>
                <input
                  type="url"
                  placeholder="https://your-email-relay.example.com/send"
                  value={gwForm.emailWebhookUrl}
                  onChange={(e) => setGwForm({ ...gwForm, emailWebhookUrl: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={gwForm.enableSms} onChange={(e) => setGwForm({ ...gwForm, enableSms: e.target.checked })} />
                  <span>Enable SMS Webhook Gateway</span>
                </label>
                <input
                  type="url"
                  placeholder="https://your-sms-gateway.example.com/send"
                  value={gwForm.smsWebhookUrl}
                  onChange={(e) => setGwForm({ ...gwForm, smsWebhookUrl: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={gwForm.enableWhatsApp} onChange={(e) => setGwForm({ ...gwForm, enableWhatsApp: e.target.checked })} />
                  <span>Enable WhatsApp Webhook Gateway</span>
                </label>
                <input
                  type="url"
                  placeholder="https://your-whatsapp-webhook.example.com/send"
                  value={gwForm.whatsappWebhookUrl}
                  onChange={(e) => setGwForm({ ...gwForm, whatsappWebhookUrl: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
            </div>

            <button type="submit" className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">
              Save Gateway Settings
            </button>
          </form>
        )}
      </div>

      {/* Super Admin Single Notification Delete Dialog */}
      {isSuperAdmin && (
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          title={language === 'bn' ? 'নোটিফিকেশন ডিলিট করুন' : 'Delete Notification'}
          message={
            deleteTarget
              ? language === 'bn'
                ? `আপনি কি নিশ্চিত যে "${deleteTarget.title}" নোটিফিকেশনটি স্থায়ীভাবে ডিলিট করতে চান?`
                : `Are you sure you want to permanently delete "${deleteTarget.title}"?`
              : ''
          }
          confirmLabel={
            deleting
              ? (language === 'bn' ? 'ডিলিট হচ্ছে...' : 'Deleting...')
              : (language === 'bn' ? 'ডিলিট করুন' : 'Delete')
          }
          cancelLabel={language === 'bn' ? 'বাতিল' : 'Cancel'}
          isProcessing={deleting}
          onConfirm={async () => {
            if (!deleteTarget || deleting) return;
            setDeleting(true);
            try {
              await deleteNotification(deleteTarget.id);
              setDeleteTarget(null);
              setNotice({
                type: 'success',
                msg: language === 'bn' ? 'নোটিফিকেশন ডিলিট করা হয়েছে।' : 'Notification deleted.',
              });
            } catch (err: any) {
              setDeleteTarget(null);
              setNotice({
                type: 'error',
                msg: err?.message || (language === 'bn' ? 'নোটিফিকেশন ডিলিট করা যায়নি।' : 'Could not delete notification.'),
              });
            } finally {
              setDeleting(false);
            }
          }}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        />
      )}

      {/* Super Admin Bulk Visible Notifications Delete Dialog */}
      {isSuperAdmin && (
        <ConfirmDialog
          isOpen={confirmBulkDelete}
          title={language === 'bn' ? 'দৃশ্যমান সকল নোটিফিকেশন ডিলিট করুন' : 'Delete Visible Notifications'}
          message={
            language === 'bn'
              ? `আপনি কি নিশ্চিত যে বর্তমান ফিল্টারে থাকা ${filtered.length}টি নোটিফিকেশন স্থায়ীভাবে ডিলিট করতে চান?`
              : `Are you sure you want to permanently delete all ${filtered.length} visible notification(s)?`
          }
          confirmLabel={
            deleting
              ? (language === 'bn' ? 'ডিলিট হচ্ছে...' : 'Deleting...')
              : (language === 'bn' ? `হ্যাঁ, ${filtered.length}টি ডিলিট করুন` : `Delete ${filtered.length}`)
          }
          cancelLabel={language === 'bn' ? 'বাতিল' : 'Cancel'}
          isProcessing={deleting}
          onConfirm={async () => {
            if (deleting || filtered.length === 0) return;
            setDeleting(true);
            try {
              const count = await deleteNotificationsBatch(filtered.map((item) => item.id));
              setConfirmBulkDelete(false);
              setNotice({
                type: 'success',
                msg:
                  language === 'bn'
                    ? `${count}টি নোটিফিকেশন সফলভাবে ডিলিট করা হয়েছে।`
                    : `Deleted ${count} notification(s).`,
              });
            } catch (err: any) {
              setConfirmBulkDelete(false);
              setNotice({
                type: 'error',
                msg: err?.message || (language === 'bn' ? 'নোটিফিকেশন ডিলিট করা যায়নি।' : 'Could not delete notifications.'),
              });
            } finally {
              setDeleting(false);
            }
          }}
          onCancel={() => {
            if (!deleting) setConfirmBulkDelete(false);
          }}
        />
      )}
    </div>
  );
};
