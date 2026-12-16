import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Activity, Search, Trash2, ShieldCheck, CheckCircle } from 'lucide-react';

export const Treatments: React.FC = () => {
  const { 
    treatments, 
    updateTreatment, 
    deleteTreatment, 
    language, 
    t,
    currentUser
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTreatmentForDue, setSelectedTreatmentForDue] = useState<any | null>(null);
  const [duePayAmount, setDuePayAmount] = useState('');
  const [isDueModalOpen, setIsDueModalOpen] = useState(false);
  const [isSubmittingDue, setIsSubmittingDue] = useState(false);

  const canManage = currentUser?.role === 'admin' || (currentUser?.permissions?.canManageTreatments ?? (currentUser?.role === 'doctor'));

  // Filter listings
  const filtered = treatments.filter(entry => {
    const term = searchTerm.toLowerCase();
    return (
      entry.patientName.toLowerCase().includes(term) ||
      entry.treatmentName.toLowerCase().includes(term) ||
      (entry.toothNumber && entry.toothNumber.includes(term))
    );
  });

  const handleDelete = async (id: string) => {
    if (window.confirm(language === 'bn' ? 'আপনি কি নিশ্চিত যে এই ট্রিটমেন্ট রেকর্ড ডিলিট করতে চান?' : 'Are you sure you want to delete this treatment record?')) {
      try {
        await deleteTreatment(id);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleStatus = async (id: string, currentStatus: string) => {
    if (!canManage) return;
    const nextStatus = currentStatus === 'Completed' ? 'In Progress' : 'Completed';
    try {
      await updateTreatment(id, { status: nextStatus });
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateTreatmentDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTreatmentForDue || !duePayAmount) return;
    const payAmt = Number(duePayAmount);
    if (isNaN(payAmt) || payAmt <= 0) {
      alert(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকা দিন!' : 'Please enter a valid amount!');
      return;
    }
    const currentPaid = selectedTreatmentForDue.paidAmount || 0;
    const currentCost = selectedTreatmentForDue.cost || 0;
    const remainingDue = currentCost - currentPaid;
    if (payAmt > remainingDue) {
      alert(language === 'bn' ? `আপনি সর্বোচ্চ ${remainingDue} ৳ বকেয়া গ্রহণ করতে পারবেন!` : `Maximum allowable due payment is ${remainingDue} ৳!`);
      return;
    }

    setIsSubmittingDue(true);
    try {
      const updatedPaid = currentPaid + payAmt;
      await updateTreatment(selectedTreatmentForDue.id, {
        paidAmount: updatedPaid,
        status: updatedPaid >= currentCost ? 'Completed' : selectedTreatmentForDue.status
      });
      setIsDueModalOpen(false);
      setSelectedTreatmentForDue(null);
      setDuePayAmount('');
      alert(language === 'bn' ? 'পেমেন্ট সফলভাবে আপডেট করা হয়েছে!' : 'Payment received and updated successfully!');
    } catch (err) {
      console.error(err);
      alert(language === 'bn' ? 'ত্রুটি ঘটেছে, আবার চেষ্টা করুন।' : 'Error updating payment, please try again.');
    } finally {
      setIsSubmittingDue(false);
    }
  };

  return (
    <div className="glass-card p-6 rounded-3xl border border-white/60 shadow-sm font-sans">
      
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-slate-800 flex items-center">
          <Activity className="w-5 h-5 mr-2 text-blue-650" />
          {language === 'bn' ? 'সকল ট্রিটমেন্টের ও পেমেন্ট রেকর্ড' : 'Clinical Treatment Registries'}
        </h2>
        <p className="text-slate-400 text-xs mt-0.5">
          {language === 'bn' 
            ? 'ট্রিটমেন্ট পদ্ধতি, দাঁতের বিবরণ, বিলিং ও পরিষদ ডাটা ট্র্যাক করার সম্পূর্ণ লগ' 
            : 'Track dental clinical protocols, tooth diagrams, fees, and payments collection histories'}
        </p>
      </div>

      {/* Filter and Search */}
      <div className="relative mb-5 max-w-md">
        <input
          id="treat-search-input"
          type="text"
          placeholder={t('search')}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-white/45 border border-white/65 rounded-xl pl-9 pr-4 py-2 text-xs focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
        />
        <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
      </div>

      {/* Responsive table */}
      <div className="overflow-x-auto rounded-2xl border border-white/50 bg-white/10 backdrop-blur-xs">
        <table className="w-full text-left border-collapse min-w-[750px]">
          <thead>
            <tr className="bg-white/30 text-[11px] font-bold text-slate-600 uppercase tracking-wider border-b border-white/40">
              <th className="px-5 py-3">{t('patientName')}</th>
              <th className="px-5 py-3">{t('treatmentName')}</th>
              <th className="px-5 py-3">{t('toothNumber')}</th>
              <th className="px-5 py-3">{t('cost')} & {t('totalPaid')}</th>
              <th className="px-5 py-3">{t('status')}</th>
              <th className="px-5 py-3 text-right">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/20 text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-12 text-slate-400 font-semibold">
                  {t('noData')}
                </td>
              </tr>
            ) : (
              filtered.map(entry => {
                const isCompleted = entry.status === 'Completed';
                const dueAmount = entry.cost - entry.paidAmount;

                return (
                  <tr key={entry.id} className="hover:bg-white/20 transition">
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-800">{entry.patientName}</p>
                      <p className="text-[10px] text-slate-450 font-semibold mt-0.5">{entry.date}</p>
                    </td>
                    <td className="px-5 py-4 font-bold text-slate-750">
                      {entry.treatmentName}
                    </td>
                    <td className="px-5 py-4">
                      {entry.toothNumber ? (
                        <span className="bg-white/50 border border-white/60 text-slate-700 px-2.5 py-1 rounded text-[10px] font-bold">
                          Tooth {entry.toothNumber}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-[11px] font-medium">-</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="space-y-0.5">
                        <p className="font-extrabold text-slate-800">{entry.cost.toLocaleString()} ৳</p>
                        <p className="text-[10px] text-blue-700 font-bold">
                          {language === 'bn' ? 'পরিশোধ:' : 'Paid:'} {entry.paidAmount.toLocaleString()} ৳
                        </p>
                        {dueAmount > 0 && (
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-amber-700 font-bold">
                              {language === 'bn' ? 'বকেয়া:' : 'Due:'} {dueAmount.toLocaleString()} ৳
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedTreatmentForDue(entry);
                                  setDuePayAmount(dueAmount.toString());
                                  setIsDueModalOpen(true);
                                }}
                                className="text-[9px] bg-amber-55/70 hover:bg-amber-100 text-amber-850 border border-amber-200 px-1.5 py-0.5 rounded font-extrabold cursor-pointer transition"
                              >
                                {language === 'bn' ? 'পরিশোধ নিন' : 'Receive'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <button
                        id={`btn-treat-toggle-${entry.id}`}
                        disabled={!canManage}
                        onClick={() => handleToggleStatus(entry.id, entry.status)}
                        className={`inline-flex items-center text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider transition ${
                          isCompleted 
                            ? 'bg-emerald-100/70 border border-emerald-300/30 text-emerald-800 hover:bg-emerald-200' 
                            : 'bg-blue-105 border border-blue-200/20 text-blue-800 hover:bg-blue-200'
                        }`}
                        title={canManage ? "Click to toggle" : undefined}
                      >
                        <CheckCircle className="w-3.5 h-3.5 mr-1" />
                        <span>{isCompleted ? t('completed') : t('inProgress')}</span>
                      </button>
                    </td>
                    <td className="px-5 py-4 text-right">
                      {currentUser?.uid === entry.performedBy || currentUser?.role === 'admin' || canManage ? (
                        <button
                          id={`btn-delete-treat-${entry.id}`}
                          onClick={() => handleDelete(entry.id)}
                          className="p-1.5 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-400 transition"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic font-semibold">No permissions</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Receive Treatment Due Modal */}
      {isDueModalOpen && selectedTreatmentForDue && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100 flex flex-col space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">
                {language === 'bn' ? 'বকেয়া পেমেন্ট গ্রহণ করুন' : 'Receive Due Payment'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsDueModalOpen(false);
                  setSelectedTreatmentForDue(null);
                }}
                className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-1.5">
                <p className="font-bold text-slate-700">
                  {language === 'bn' ? 'রোগীর নাম:' : 'Patient Name:'} <span className="text-slate-900 font-extrabold">{selectedTreatmentForDue.patientName}</span>
                </p>
                <p className="font-bold text-slate-700">
                  {language === 'bn' ? 'ট্রিটমেন্ট পদ্ধতি:' : 'Treatment Protocol:'} <span className="text-slate-900 font-extrabold">{selectedTreatmentForDue.treatmentName}</span>
                </p>
                <p className="font-bold text-slate-700">
                  {language === 'bn' ? 'মোট চার্জ:' : 'Total Cost:'} <span className="text-slate-900 font-extrabold">{selectedTreatmentForDue.cost.toLocaleString()} ৳</span>
                </p>
                <p className="font-bold text-emerald-700">
                  {language === 'bn' ? 'পরিশোধিত:' : 'Paid:'} <span className="font-extrabold">{selectedTreatmentForDue.paidAmount.toLocaleString()} ৳</span>
                </p>
                <p className="font-bold text-amber-700">
                  {language === 'bn' ? 'বকেয়া পাওনা:' : 'Outstanding Due:'} <span className="font-extrabold">{(selectedTreatmentForDue.cost - selectedTreatmentForDue.paidAmount).toLocaleString()} ৳</span>
                </p>
              </div>

              <form onSubmit={handleUpdateTreatmentDue} className="space-y-4 pt-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">
                    {language === 'bn' ? 'পেমেন্ট গ্রহণ করুন (৳)' : 'Receive Payment Amount (৳)'}
                  </label>
                  <input
                    type="number"
                    value={duePayAmount}
                    onChange={(e) => setDuePayAmount(e.target.value)}
                    max={selectedTreatmentForDue.cost - selectedTreatmentForDue.paidAmount}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                    placeholder="Enter amount"
                    required
                  />
                  <div className="flex gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setDuePayAmount((selectedTreatmentForDue.cost - selectedTreatmentForDue.paidAmount).toString())}
                      className="text-[10px] bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                    >
                      {language === 'bn' ? 'সম্পূর্ণ বকেয়া পরিশোধ' : 'Pay Full Due'}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDueModalOpen(false);
                      setSelectedTreatmentForDue(null);
                    }}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
                  >
                    {language === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingDue}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-md transition cursor-pointer flex items-center gap-1"
                  >
                    {isSubmittingDue ? '...' : (language === 'bn' ? 'পেমেন্ট সেভ করুন' : 'Confirm Payment')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
