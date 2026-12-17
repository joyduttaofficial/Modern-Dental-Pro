import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { ModalPortal } from './ModalPortal';
import { formatBDT, getEffectivePermissions, getTodayLocalDate } from '../utils/clinicalBilling';
import { PharmacyItem } from '../types';
import { Pill, Plus, Search, AlertTriangle, PackageCheck, Minus, X, FileText } from 'lucide-react';

export const PharmacyInventory: React.FC = () => {
  const {
    currentUser,
    pharmacyItems,
    branches,
    prescriptions,
    savePharmacyItem,
    dispensePharmacyStock,
  } = useApp();

  const effPerms = getEffectivePermissions(currentUser);
  const canManage = Boolean(effPerms.canManagePharmacy || currentUser?.role === 'admin' || currentUser?.role === 'clinic_admin');

  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<PharmacyItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const [skuCode, setSkuCode] = useState('');
  const [medicineName, setMedicineName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [category, setCategory] = useState('Antibiotic');
  const [unit, setUnit] = useState('Tab');
  const [stockQuantity, setStockQuantity] = useState(50);
  const [reorderLevel, setReorderLevel] = useState(10);
  const [unitPrice, setUnitPrice] = useState(10);
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [branchId, setBranchId] = useState(branches[0]?.id || 'branch_main');

  const today = getTodayLocalDate();

  const openModal = (item?: PharmacyItem) => {
    setEditing(item || null);
    setSkuCode(item?.skuCode || '');
    setMedicineName(item?.medicineName || '');
    setGenericName(item?.genericName || '');
    setCategory(item?.category || 'Antibiotic');
    setUnit(item?.unit || 'Tab');
    setStockQuantity(item?.stockQuantity ?? 50);
    setReorderLevel(item?.reorderLevel ?? 10);
    setUnitPrice(item?.unitPrice ?? 10);
    setBatchNumber(item?.batchNumber || '');
    setExpiryDate(item?.expiryDate || '');
    setSupplierName(item?.supplierName || '');
    setBranchId(item?.branchId || branches[0]?.id || 'branch_main');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await savePharmacyItem({
        id: editing?.id,
        skuCode,
        medicineName: medicineName.trim(),
        genericName: genericName.trim(),
        category,
        unit,
        stockQuantity,
        reorderLevel,
        unitPrice,
        batchNumber: batchNumber.trim(),
        expiryDate,
        supplierName: supplierName.trim(),
        branchId,
      });
      setIsModalOpen(false);
      setFeedback({ type: 'success', msg: `Saved ${medicineName}.` });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Failed to save item.' });
    }
  };

  const handleAdjustStock = async (item: PharmacyItem, delta: number) => {
    setFeedback(null);
    try {
      await dispensePharmacyStock(item, delta);
      setFeedback({
        type: 'success',
        msg: `${delta > 0 ? 'Restocked' : 'Dispensed'} ${Math.abs(delta)} ${item.unit} of ${item.medicineName}.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err?.message || 'Stock adjustment failed.' });
    }
  };

  const filtered = useMemo(() => {
    return pharmacyItems.filter((item) => {
      if (branchFilter && item.branchId !== branchFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          item.medicineName.toLowerCase().includes(q) ||
          (item.genericName || '').toLowerCase().includes(q) ||
          item.skuCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [pharmacyItems, branchFilter, searchTerm]);

  const lowStockCount = pharmacyItems.filter((i) => i.stockQuantity <= i.reorderLevel).length;
  const expiredCount = pharmacyItems.filter((i) => i.expiryDate && i.expiryDate <= today).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Pill className="w-6 h-6 text-teal-600" />
            <span>Pharmacy Inventory & Dispensing Desk</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track dental medicines, batch expiries, low-stock reorder alerts, and dispense against doctor prescriptions.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Medicine Stock</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/90 border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Total Medicine SKUs</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">{pharmacyItems.length}</p>
        </div>
        <div className="bg-white/90 border border-amber-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-amber-700 uppercase">Low Stock Alerts</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">{lowStockCount}</p>
        </div>
        <div className="bg-white/90 border border-rose-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-rose-700 uppercase">Expired Batches</p>
          <p className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">{expiredCount}</p>
        </div>
      </div>

      <div className="bg-white/90 border border-slate-200 rounded-2xl p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medicine, generic, SKU..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs"
          />
        </div>
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold">
          <option value="">All Branches</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="py-2 pr-3">SKU</th>
              <th className="py-2 px-3">Medicine</th>
              <th className="py-2 px-3">Category</th>
              <th className="py-2 px-3 text-right">Unit Price</th>
              <th className="py-2 px-3 text-right">In Stock</th>
              <th className="py-2 px-3">Batch / Expiry</th>
              <th className="py-2 pl-3 text-right">Dispense / Restock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">No pharmacy inventory items found.</td></tr>
            ) : (
              filtered.map((item) => {
                const isLow = item.stockQuantity <= item.reorderLevel;
                const isExpired = Boolean(item.expiryDate && item.expiryDate <= today);
                return (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-600">{item.skuCode}</td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900">{item.medicineName}</p>
                      {item.genericName && <p className="text-[11px] text-slate-500">{item.genericName}</p>}
                    </td>
                    <td className="py-2.5 px-3">{item.category}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatBDT(item.unitPrice)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-extrabold">
                      <span className={isLow ? 'text-amber-700' : 'text-emerald-700'}>
                        {item.stockQuantity} {item.unit}
                      </span>
                      {isLow && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 inline ml-1" />}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {item.batchNumber || '-'} · <span className={isExpired ? 'text-rose-700 font-bold' : ''}>{item.expiryDate || 'N/A'}</span>
                    </td>
                    <td className="py-2.5 pl-3 text-right space-x-1.5 whitespace-nowrap">
                      {canManage && (
                        <>
                          <button type="button" onClick={() => handleAdjustStock(item, -1)} className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer">
                            <Minus className="w-3 h-3 inline" /> 1
                          </button>
                          <button type="button" onClick={() => handleAdjustStock(item, 10)} className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold cursor-pointer">
                            +10
                          </button>
                          <button type="button" onClick={() => openModal(item)} className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer">
                            Edit
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Recent Doctor Prescriptions Queue */}
      <div className="bg-white/90 border border-slate-200 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600" />
          <span>Recent Prescriptions for Dispensing Verification</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {prescriptions.slice(0, 6).map((rx) => (
            <div key={rx.id} className="border border-slate-100 rounded-xl p-3 text-xs flex justify-between items-start gap-2">
              <div>
                <p className="font-bold text-slate-800">{rx.patientName}</p>
                <p className="text-[11px] text-slate-500">{rx.date} · Dr. {rx.doctorName || 'Dentist'}</p>
                <p className="text-[11px] text-slate-600 mt-1">{rx.medicines.map((m) => m.name).join(', ')}</p>
              </div>
              <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 font-bold shrink-0">
                <PackageCheck className="w-3.5 h-3.5 inline mr-1" />{rx.medicines.length} items
              </span>
            </div>
          ))}
        </div>
      </div>

      {isModalOpen && (
        <ModalPortal>
          <div className="no-print fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white max-w-lg w-full rounded-3xl shadow-2xl border border-slate-100 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">{editing ? 'Edit Medicine' : 'Add Medicine to Inventory'}</h3>
                <button type="button" onClick={() => setIsModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>
              <form onSubmit={handleSave} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Medicine Name *</label>
                    <input type="text" required value={medicineName} onChange={(e) => setMedicineName(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Generic Name</label>
                    <input type="text" value={genericName} onChange={(e) => setGenericName(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">SKU Code</label>
                    <input type="text" value={skuCode} onChange={(e) => setSkuCode(e.target.value)} placeholder="Auto if empty" className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Category</label>
                    <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Stock Qty</label>
                    <input type="number" min={0} value={stockQuantity} onChange={(e) => setStockQuantity(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Unit (Tab/Cap/Vial)</label>
                    <input type="text" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Reorder Alert Level</label>
                    <input type="number" min={0} value={reorderLevel} onChange={(e) => setReorderLevel(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Unit Price (BDT)</label>
                    <input type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Batch Number</label>
                    <input type="text" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Expiry Date</label>
                    <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2" />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">Cancel</button>
                  <button type="submit" className="px-5 py-2 rounded-xl bg-teal-600 text-white font-bold">Save Stock</button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};
