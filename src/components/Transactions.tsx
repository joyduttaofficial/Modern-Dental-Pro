import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Transaction } from '../types';
import { ModalPortal, ConfirmDialog } from './ModalPortal';
import { 
  TrendingUp, 
  TrendingDown, 
  Plus, 
  Trash2, 
  Calendar, 
  Filter, 
  Receipt, 
  X, 
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Activity,
  AlertCircle,
  CheckCircle2,
  Printer
} from 'lucide-react';
import { formatBDT, getEffectivePermissions, getTodayLocalDate, printHtmlViaIframe } from '../utils/clinicalBilling';
import {
  collectTreatmentDuePayment,
  getConfiguredPaymentMethods,
  getUnsyncedLegacyTreatmentPaid,
} from '../utils/treatmentPaymentSync';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';

export const Transactions: React.FC = () => {
  const { 
    transactions, 
    treatments, 
    patients,
    addTransaction, 
    deleteTransaction, 
    updateTreatment,
    clinicSettings, 
    language, 
    currentUser 
  } = useApp();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeSubTab, setActiveSubTab] = useState<'all' | 'patientDues'>('all');

  const configuredPaymentMethods = getConfiguredPaymentMethods(clinicSettings);

  // Outstanding Dues Receive states
  const [selectedDuePatient, setSelectedDuePatient] = useState<any | null>(null);
  const [dueReceiveAmount, setDueReceiveAmount] = useState('');
  const [duePaymentMethod, setDuePaymentMethod] = useState<string>(configuredPaymentMethods[0] || 'Cash');
  const [dueNote, setDueNote] = useState('');
  const [isSubmittingDue, setIsSubmittingDue] = useState(false);
  const [txError, setTxError] = useState('');
  const [dueError, setDueError] = useState('');
  const [pageFeedback, setPageFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isDeletingTx, setIsDeletingTx] = useState(false);

  // Form State
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [txPaymentMethod, setTxPaymentMethod] = useState<string>(configuredPaymentMethods[0] || 'Cash');
  const [date, setDate] = useState(getTodayLocalDate());
  const [description, setDescription] = useState('');

  // Translations
  const trans = {
    title: { bn: 'আয়, ব্যয় ও ইনকাম রিপোর্ট', en: 'Income & Expense Report' },
    subtitle: { bn: 'ট্রিটমেন্ট পেমেন্ট, বকেয়া আদায় এবং ক্লিনিক খরচের সম্পূর্ণ হিসাব', en: 'Unified treatment payments, due collections, and clinic expenses' },
    totalIncome: { bn: 'মোট আয় (Total Income)', en: 'Total Income' },
    totalExpense: { bn: 'মোট ব্যয় (Total Expense)', en: 'Total Expense' },
    netProfit: { bn: 'নিট লাভ (Net Profit)', en: 'Net Profit' },
    treatmentIncome: { bn: 'ট্রিটমেন্ট ও বকেয়া থেকে আয়', en: 'Treatment & Due Collections' },
    manualIncome: { bn: 'অন্যান্য উৎস থেকে আয়', en: 'Other Manual Incomes' },
    addTxBtn: { bn: 'নতুন ভাউচার এন্ট্রি', en: 'New Voucher Entry' },
    allTransactions: { bn: 'সকল লেনদেন বিবরণী', en: 'Income & Expense Statement' },
    type: { bn: 'ধরন', en: 'Type' },
    amount: { bn: 'পরিমাণ (৳)', en: 'Amount (৳)' },
    category: { bn: 'ক্যাটাগরি', en: 'Category' },
    date: { bn: 'তারিখ', en: 'Date' },
    desc: { bn: 'বর্ণনা', en: 'Description' },
    user: { bn: 'এন্ট্রিদাতা', en: 'Recorded By' },
    action: { bn: 'অ্যাকশন', en: 'Action' },
    expenseCatTitle: { bn: 'ব্যয়ের খাত সমূহ', en: 'Expense Distribution' },
    incomeExpenseTitle: { bn: 'আয় বনাম ব্যয়', en: 'Income vs Expense Trend' },
    noTx: { bn: 'কোনো লেনদেন রেকর্ড পাওয়া যায়নি।', en: 'No matching transaction history found.' },
    placeholderAmount: { bn: 'টাকার পরিমাণ', en: 'Amount in ৳' },
    placeholderDesc: { bn: 'খরচ বা আয়ের বর্ণনা', en: 'Brief explanation' },
    placeholderDate: { bn: 'তারিখ নির্বাচন করুন', en: 'Select date' },
    selectCat: { bn: 'ক্যাটাগরি নির্বাচন করুন', en: 'Select Category' },
    customCat: { bn: 'নতুন ক্যাটাগরি (ঐচ্ছিক)', en: 'Custom Category (Optional)' },
    saveTx: { bn: 'ভাউচার সেভ করুন', en: 'Save Transaction' },
    cancel: { bn: 'বাতিল', en: 'Cancel' },
    filterAll: { bn: 'সব বিবরণী', en: 'All Records' },
    filterIncomeOnly: { bn: 'শুধুমাত্র আয়', en: 'Incomes Only' },
    filterExpenseOnly: { bn: 'শুধুমাত্র ব্যয়', en: 'Expenses Only' },
    periodAll: { bn: 'সর্বদা', en: 'All Time' },
    periodToday: { bn: 'আজ', en: 'Today' },
    periodWeek: { bn: 'এই সপ্তাহ', en: 'This Week' },
    periodMonth: { bn: 'এই মাস', en: 'This Month' }
  };

  const getT = (key: keyof typeof trans) => {
    return trans[key][language === 'bn' ? 'bn' : 'en'];
  };

  // Emit virtual entries ONLY for unsynced legacy treatment payments so new/collected payments never double-count
  const treatmentIncomes: Transaction[] = treatments
    .map((t) => ({ t, unsyncedAmt: getUnsyncedLegacyTreatmentPaid(t) }))
    .filter(({ unsyncedAmt }) => unsyncedAmt > 0)
    .map(({ t, unsyncedAmt }) => ({
      id: `treat_income_${t.id}`,
      type: 'income',
      amount: unsyncedAmt,
      category: 'Treatment Fee',
      date: t.date,
      description: `${t.treatmentName} - ${t.patientName}`,
      paymentMethod: t.paymentMethod || 'Cash',
      patientName: t.patientName,
      patientId: t.patientId,
      relatedId: t.id,
      recordedBy: t.performedBy || 'system',
      recordedByName: t.performedByName || 'Doctor',
      createdAt: (t.date || getTodayLocalDate()) + 'T12:00:00.000Z'
    }));

  // Combine legacy unsynced treatment incomes and dated ledger transactions
  const combinedAll: Transaction[] = [...treatmentIncomes, ...transactions];

  // Helper to check date against selected period in local time
  const matchesPeriod = (txDateStr: string, period: string) => {
    if (period === 'all') return true;
    if (!txDateStr) return false;
    const todayStr = getTodayLocalDate();

    if (period === 'today') {
      return txDateStr === todayStr;
    }

    const txDate = new Date(txDateStr + 'T00:00:00');
    const today = new Date(todayStr + 'T00:00:00');

    if (period === 'week') {
      const oneWeekAgo = new Date(today);
      oneWeekAgo.setDate(today.getDate() - 7);
      return txDate >= oneWeekAgo;
    }

    if (period === 'month') {
      const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      return txDate >= firstDayOfMonth;
    }

    return true;
  };

  // Filter Transactions
  const filteredList = combinedAll.filter(tx => {
    const matchesType = 
      filterType === 'all' || 
      tx.type === filterType;
      
    const matchesPeriodCheck = matchesPeriod(tx.date, filterPeriod);
    
    const matchesCat = 
      selectedCategory === 'all' || 
      tx.category === selectedCategory;

    return matchesType && matchesPeriodCheck && matchesCat;
  }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Metrics Calculations based on ALL records or Filtered? (User requested "total income, and also expense")
  // Let's compute them based on the matched filters or general period selection
  const periodFilteredAll = combinedAll.filter(tx => matchesPeriod(tx.date, filterPeriod));
  
  // Group treatments by patient to calculate outstanding dues per patient
  const totalOutstandingDues = treatments.reduce((sum, curr) => {
    const due = (Number(curr.cost) || 0) - (Number(curr.paidAmount) || 0);
    return sum + (due > 0 ? due : 0);
  }, 0);

  interface PatientDueInfo {
    patientId: string;
    patientName: string;
    phone?: string;
    treatmentsCount: number;
    totalCost: number;
    totalPaid: number;
    dueAmount: number;
    lastTreatmentDate: string;
  }

  const getPatientsDuesList = (): PatientDueInfo[] => {
    const map: { [patientId: string]: PatientDueInfo } = {};
    
    treatments.forEach(t => {
      if (!t.patientId) return;
      const costNum = Number(t.cost) || 0;
      const paidNum = Number(t.paidAmount) || 0;
      const due = costNum - paidNum;
      
      if (!map[t.patientId]) {
        const patientObj = patients?.find(p => p.id === t.patientId);
        map[t.patientId] = {
          patientId: t.patientId,
          patientName: t.patientName || patientObj?.name || 'Unknown Patient',
          phone: patientObj?.phone || '',
          treatmentsCount: 0,
          totalCost: 0,
          totalPaid: 0,
          dueAmount: 0,
          lastTreatmentDate: t.date || ''
        };
      }
      
      map[t.patientId].treatmentsCount += 1;
      map[t.patientId].totalCost += costNum;
      map[t.patientId].totalPaid += paidNum;
      map[t.patientId].dueAmount += due;
      if (t.date && (!map[t.patientId].lastTreatmentDate || t.date > map[t.patientId].lastTreatmentDate)) {
        map[t.patientId].lastTreatmentDate = t.date;
      }
    });
    
    return Object.values(map)
      .filter(p => p.dueAmount > 0)
      .sort((a, b) => b.dueAmount - a.dueAmount);
  };

  const patientsDuesList = getPatientsDuesList();

  const totalIncome = periodFilteredAll
    .filter(tx => tx.type === 'income')
    .reduce((sum, curr) => sum + curr.amount, 0);

  const totalExpense = periodFilteredAll
    .filter(tx => tx.type === 'expense')
    .reduce((sum, curr) => sum + curr.amount, 0);

  const treatmentTotalIncome = periodFilteredAll
    .filter(
      (tx) =>
        tx.type === 'income' &&
        (tx.id.startsWith('treat_income_') ||
          tx.category === 'Treatment Fee' ||
          tx.category === 'Due Payment Received')
    )
    .reduce((sum, curr) => sum + curr.amount, 0);

  const manualTotalIncome = totalIncome - treatmentTotalIncome;

  const netProfit = totalIncome - totalExpense;

  // Prepare Chart Data
  // 1. Expense Breakdown by Category
  const expenseCategoriesMap: { [cat: string]: number } = {};
  periodFilteredAll
    .filter(tx => tx.type === 'expense')
    .forEach(tx => {
      const cat = tx.category || (language === 'bn' ? 'অন্যান্য' : 'Others');
      expenseCategoriesMap[cat] = (expenseCategoriesMap[cat] || 0) + tx.amount;
    });

  const expensePieData = Object.entries(expenseCategoriesMap).map(([name, value]) => ({
    name,
    value
  }));

  const COLORS = ['#ef4444', '#f97316', '#eab308', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#6b7280'];

  // 2. Trend of Income and Expenses by date over the past 30 days
  const dailyMetrics: { [date: string]: { income: number; expense: number } } = {};
  const past30Days = [...Array(30)].map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }).reverse();

  past30Days.forEach(day => {
    dailyMetrics[day] = { income: 0, expense: 0 };
  });

  periodFilteredAll.forEach(tx => {
    const day = tx.date;
    if (dailyMetrics[day] !== undefined) {
      if (tx.type === 'income') {
        dailyMetrics[day].income += tx.amount;
      } else {
        dailyMetrics[day].expense += tx.amount;
      }
    }
  });

  const trendData = Object.entries(dailyMetrics).map(([date, vals]) => {
    const [, month, day] = date.split('-');
    return {
      date: `${day}/${month}`,
      [language === 'bn' ? 'আয়' : 'Income']: vals.income,
      [language === 'bn' ? 'ব্যয়' : 'Expense']: vals.expense,
    };
  });

  // Expense categories from settings or standard list
  const activeExpenseCategories = clinicSettings?.expenseCategories || [
    "Dental Materials / ডেন্টাল সামগ্রী",
    "Rent / চেম্বার ভাড়া",
    "Staff Salary / স্টাফ বেতন",
    "Utilities / ইউটিলিটি বিল",
    "Marketing / প্রচার ও বিজ্ঞাপন",
    "Office Expense / অফিস খরচ",
    "Others / অন্যান্য"
  ];

  const showFeedback = (type: 'success' | 'error', msg: string) => {
    setPageFeedback({ type, msg });
    setTimeout(() => setPageFeedback(null), 4000);
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxError('');
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      setTxError(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকা দিন' : 'Please enter a valid amount');
      return;
    }
    if (!category) {
      setTxError(language === 'bn' ? 'অনুগ্রহ করে একটি ক্যাটাগরি সিলেক্ট করুন' : 'Please select a category');
      return;
    }

    try {
      await addTransaction({
        type: txType,
        amount: Number(amount),
        category: category,
        paymentMethod: txPaymentMethod || configuredPaymentMethods[0] || 'Cash',
        date: date,
        description: description,
        recordedBy: currentUser?.uid || 'anonymous',
        recordedByName: currentUser?.name || 'Admin'
      });
      
      // Reset form & close
      setAmount('');
      setCategory('');
      setTxPaymentMethod(configuredPaymentMethods[0] || 'Cash');
      setDescription('');
      setIsAddModalOpen(false);
      showFeedback('success', language === 'bn' ? 'ভাউচার সফলভাবে সংরক্ষিত হয়েছে!' : 'Transaction saved successfully!');
    } catch (err) {
      console.error(err);
      setTxError(language === 'bn' ? 'ভাউচার সেভ করতে সমস্যা হয়েছে!' : 'Error saving transaction!');
    }
  };

  const handleDelete = (id: string) => {
    if (id.startsWith('treat_income_')) {
      showFeedback('error', language === 'bn' ? 'এই লেনদেনটি চিকিৎসা রেকর্ড থেকে স্বয়ংক্রিয়ভাবে এসেছে। এটি ডিলিট করতে চাইলে সংশ্লিষ্ট ট্রিটমেন্ট হিস্টোরি এডিট বা ডিলিট করুন।' : 'This is an automatic clinical payment. To delete or modify, please update the Treatment record itself.');
      return;
    }
    setDeleteTargetId(id);
  };

  const handleConfirmDeleteTx = async () => {
    if (!deleteTargetId) return;
    setIsDeletingTx(true);
    try {
      await deleteTransaction(deleteTargetId);
      setDeleteTargetId(null);
      showFeedback('success', language === 'bn' ? 'লেনদেন ডিলিট করা হয়েছে।' : 'Transaction deleted.');
    } catch (err) {
      console.error(err);
      showFeedback('error', language === 'bn' ? 'লেনদেন ডিলিট করা যায়নি।' : 'Could not delete transaction.');
    } finally {
      setIsDeletingTx(false);
    }
  };

  const handleReceiveDue = async (e: React.FormEvent) => {
    e.preventDefault();
    setDueError('');
    if (!selectedDuePatient || !dueReceiveAmount) return;
    const amountToApply = Number(dueReceiveAmount);
    if (isNaN(amountToApply) || amountToApply <= 0) {
      setDueError(language === 'bn' ? 'অনুগ্রহ করে সঠিক টাকা দিন!' : 'Please enter a valid payment amount!');
      return;
    }

    setIsSubmittingDue(true);
    try {
      const result = await collectTreatmentDuePayment({
        treatments,
        updateTreatment,
        addTransaction,
        patientId: selectedDuePatient.patientId,
        patientName: selectedDuePatient.patientName,
        amount: amountToApply,
        paymentMethod: duePaymentMethod,
        note: dueNote,
        currentUser,
        language,
      });

      setSelectedDuePatient(null);
      setDueReceiveAmount('');
      setDueNote('');
      setDuePaymentMethod('Cash');
      showFeedback(
        'success',
        language === 'bn'
          ? `${formatBDT(result.appliedAmount)} বকেয়া আদায় ও আয় রিপোর্টে যুক্ত হয়েছে!`
          : `${formatBDT(result.appliedAmount)} collected and added to Income Report!`
      );
    } catch (err: any) {
      console.error(err);
      setDueError(err?.message || (language === 'bn' ? 'ত্রুটি ঘটেছে, আবার চেষ্টা করুন।' : 'Error receiving due, please try again.'));
    } finally {
      setIsSubmittingDue(false);
    }
  };

  // Get distinct categories in current view for filtering dropdown
  const distinctCategories = Array.from(new Set(combinedAll.map(t => t.category))).filter(Boolean);

  const effPerms = getEffectivePermissions(currentUser);
  const canManage = Boolean(
    effPerms.canManageTransactions ||
      effPerms.canRecordPayments ||
      effPerms.canViewFinancialReports ||
      currentUser?.role === 'receptionist'
  );

  const handlePrintIncomeReport = () => {
    const clinicName = clinicSettings?.clinicName || 'Modern Dental Pro';
    const rowsHtml = filteredList
      .slice(0, 120)
      .map(
        (tx) => `<tr>
          <td>${tx.date}</td>
          <td>${tx.type === 'income' ? 'INCOME' : 'EXPENSE'}</td>
          <td>${tx.category}${tx.paymentMethod ? ` (${tx.paymentMethod})` : ''}</td>
          <td>${(tx.description || '-').replace(/</g, '&lt;')}</td>
          <td style="text-align:right;font-weight:700;color:${tx.type === 'income' ? '#047857' : '#dc2626'}">${formatBDT(tx.amount)}</td>
        </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${clinicName} - Income Report</title>
    <style>
      @page { size: A4; margin: 14mm; }
      body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; padding: 16px; }
      h1 { margin: 0 0 4px; font-size: 20px; }
      .sub { color: #475569; font-size: 12px; margin-bottom: 16px; }
      .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
      .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; font-variant-numeric: tabular-nums; }
      .kpi span { font-size: 10px; text-transform: uppercase; color: #64748b; display: block; }
      .kpi strong { font-size: 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
      th { background: #f1f5f9; text-align: left; padding: 7px 8px; border-bottom: 1px solid #cbd5e1; font-size: 11px; text-transform: uppercase; }
      td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; }
    </style></head><body>
      <h1>${clinicName} — ${language === 'bn' ? 'আয় ও ব্যয় রিপোর্ট' : 'Income & Expense Report'}</h1>
      <div class="sub">${language === 'bn' ? 'প্রিন্টের তারিখ' : 'Printed'}: ${getTodayLocalDate()} · Period: ${filterPeriod.toUpperCase()}</div>
      <div class="kpis">
        <div class="kpi"><span>${language === 'bn' ? 'মোট আয়' : 'Total Income'}</span><strong>${formatBDT(totalIncome)}</strong></div>
        <div class="kpi"><span>${language === 'bn' ? 'মোট ব্যয়' : 'Total Expense'}</span><strong>${formatBDT(totalExpense)}</strong></div>
        <div class="kpi"><span>${language === 'bn' ? 'নিট লাভ' : 'Net Profit'}</span><strong>${formatBDT(netProfit)}</strong></div>
        <div class="kpi"><span>${language === 'bn' ? 'বকেয়া পাওনা' : 'Outstanding Dues'}</span><strong>${formatBDT(totalOutstandingDues)}</strong></div>
      </div>
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body></html>`;
    printHtmlViaIframe(html);
  };

  return (
    <div className="space-y-6">
      
      {/* Upper header line */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800 tracking-tight flex items-center space-x-2">
            <Receipt className="w-6 h-6 text-blue-600" />
            <span>{getT('title')}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">{getT('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pageFeedback && (
            <div className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border shadow-xs ${
              pageFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}>
              {pageFeedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{pageFeedback.msg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handlePrintIncomeReport}
            className="flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-2xs transition cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{language === 'bn' ? 'রিপোর্ট প্রিন্ট' : 'Print Report'}</span>
          </button>

          {canManage && (
            <button
              onClick={() => {
                setTxError('');
                setTxType('expense');
                setIsAddModalOpen(true);
              }}
              className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-lg shadow-blue-100 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4.5 h-4.5" />
              <span>{getT('addTxBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Date Period Selector Header block */}
      <div className="flex flex-wrap items-center gap-2 bg-white/40 border border-white/60 p-2.5 rounded-2xl">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-2 flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5" />
          {language === 'bn' ? 'সময়কাল নির্বাচন' : 'Accounting Period'}:
        </span>
        <div className="flex flex-wrap gap-1">
          {(['all', 'today', 'week', 'month'] as const).map((period) => (
            <button
              key={period}
              onClick={() => setFilterPeriod(period)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterPeriod === period ? 'bg-blue-600 text-white' : 'bg-white/60 text-slate-650 hover:bg-white'}`}
            >
              {period === 'all' && getT('periodAll')}
              {period === 'today' && getT('periodToday')}
              {period === 'week' && getT('periodWeek')}
              {period === 'month' && getT('periodMonth')}
            </button>
          ))}
        </div>
      </div>

      {/* Analytics Card Blocks */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        
        {/* Total Income Card */}
        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100 rounded-3xl p-6 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-15 text-emerald-800">
            <TrendingUp className="w-16 h-16" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">{getT('totalIncome')}</span>
            <h3 className="text-2xl font-extrabold text-emerald-950 mt-1">৳ {totalIncome.toLocaleString()}</h3>
          </div>
          <div className="mt-4 pt-4 border-t border-emerald-100/50 flex justify-between text-[11px] text-emerald-800 font-bold">
            <span>{getT('treatmentIncome')}:</span>
            <span>৳ {treatmentTotalIncome.toLocaleString()}</span>
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-emerald-700 font-medium">
            <span>{getT('manualIncome')}:</span>
            <span>৳ {manualTotalIncome.toLocaleString()}</span>
          </div>
        </div>

        {/* Total Expense Card */}
        <div className="bg-gradient-to-br from-rose-50 to-orange-50 border border-rose-100 rounded-3xl p-6 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-15 text-rose-800">
            <TrendingDown className="w-16 h-16" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-rose-800 uppercase tracking-wider block">{getT('totalExpense')}</span>
            <h3 className="text-2xl font-extrabold text-rose-950 mt-1">৳ {totalExpense.toLocaleString()}</h3>
          </div>
          <div className="mt-6 pt-4 border-t border-rose-100/50 flex justify-between text-[11px] text-rose-800 font-bold">
            <span>{language === 'bn' ? 'সরাসরি চেম্বার খরচ' : 'Direct Chamber Cost'}:</span>
            <span>৳ {totalExpense.toLocaleString()}</span>
          </div>
        </div>

        {/* Net Cash Flow / Profit Card */}
        <div className={`bg-gradient-to-br border rounded-3xl p-6 shadow-sm flex flex-col justify-between relative overflow-hidden ${netProfit >= 0 ? 'from-blue-50 to-indigo-50 border-blue-100' : 'from-amber-50 to-red-50 border-amber-100'}`}>
          <div className="absolute right-3 top-3 opacity-15 text-blue-800">
            <Wallet className="w-16 h-16" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">{getT('netProfit')}</span>
            <h3 className={`text-2xl font-extrabold mt-1 ${netProfit >= 0 ? 'text-blue-950' : 'text-red-850'}`}>৳ {netProfit.toLocaleString()}</h3>
          </div>
          <div className="mt-6 pt-4 border-t border-blue-100/50 flex justify-between text-[11px] text-slate-500 font-medium">
            <span>{language === 'bn' ? 'লাভ মার্জিন' : 'Profit Margin'}:</span>
            <span className={`font-bold ${netProfit >= 0 ? 'text-emerald-700' : 'text-red-650'}`}>
              {totalIncome > 0 ? `${Math.round((netProfit / totalIncome) * 100)}%` : '0%'}
            </span>
          </div>
        </div>

        {/* Total Clinical Outstanding Dues Card */}
        <div className="bg-gradient-to-br from-amber-50 to-yellow-50 border border-amber-100 rounded-3xl p-6 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-15 text-amber-800">
            <Activity className="w-16 h-16" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
              {language === 'bn' ? 'রোগীদের মোট বকেয়া (Dues)' : 'Outstanding Patient Dues'}
            </span>
            <h3 className="text-2xl font-extrabold text-amber-950 mt-1">৳ {totalOutstandingDues.toLocaleString()}</h3>
          </div>
          <div className="mt-6 pt-4 border-t border-amber-100/50 flex justify-between text-[11px] text-amber-900 font-bold">
            <span>{language === 'bn' ? 'বকেয়া রোগী সংখ্যা' : 'Dues Pending Patients'}:</span>
            <span>{patientsDuesList.length} {language === 'bn' ? 'জন' : 'patients'}</span>
          </div>
        </div>

      </div>

      {/* Interactive Recharts visual columns */}
      {totalIncome > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Income vs Expense chart */}
          <div className="lg:col-span-7 bg-white border border-slate-100 rounded-3xl p-6 shadow-xs">
            <h4 className="text-xs font-extrabold text-slate-700 tracking-tight uppercase mb-4 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-blue-600" />
              {getT('incomeExpenseTitle')}
            </h4>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #f1f5f9', fontSize: 11 }} />
                  <Legend wrapperStyle={{ fontSize: 11, fontWeight: 'bold' }} />
                  <Bar dataKey={language === 'bn' ? 'আয়' : 'Income'} fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey={language === 'bn' ? 'ব্যয়' : 'Expense'} fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Expense Category Breakdown Chart */}
          <div className="lg:col-span-5 bg-white border border-slate-100 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
            <div>
              <h4 className="text-xs font-extrabold text-slate-700 tracking-tight uppercase mb-4 flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-blue-600" />
                {getT('expenseCatTitle')}
              </h4>
              {expensePieData.length > 0 ? (
                <div className="h-48 flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={expensePieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {expensePieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 12, fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Ledger legend */}
                  <div className="w-1/2 space-y-1.5 max-h-48 overflow-y-auto pl-3 text-left">
                    {expensePieData.map((item, index) => (
                      <div key={item.name} className="flex items-center space-x-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                        <span className="text-[10px] text-slate-650 font-bold truncate block w-24" title={item.name}>{item.name.split(' / ')[language === 'bn' ? 1 : 0] || item.name}</span>
                        <span className="text-[10px] text-slate-500 font-semibold shrink-0">৳{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="h-48 flex flex-col items-center justify-center text-slate-400 text-xs font-medium">
                  <p>{language === 'bn' ? 'কোনো ব্যয়ের রেকর্ড নেই' : 'No expenses recorded in this period'}</p>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Main Ledger Statements and Filters list */}
      <div className="bg-white border border-slate-100 rounded-3xl shadow-xs overflow-hidden">
        
        {/* Subheader and Filters block with Tab switching */}
        <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 bg-slate-50/50">
          <div className="flex border-b border-transparent gap-4">
            <button
              onClick={() => setActiveSubTab('all')}
              className={`pb-1 text-sm font-extrabold transition relative cursor-pointer ${
                activeSubTab === 'all' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span>{getT('allTransactions')}</span>
              {activeSubTab === 'all' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
            </button>
            
            <button
              onClick={() => setActiveSubTab('patientDues')}
              className={`pb-1 text-sm font-extrabold transition relative cursor-pointer ${
                activeSubTab === 'patientDues' ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span>{language === 'bn' ? 'রোগীদের বকেয়া খতিয়ান (Dues Ledger)' : 'Outstanding Patient Dues Ledger'}</span>
              {activeSubTab === 'patientDues' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 rounded-full" />}
            </button>
          </div>
          
          {activeSubTab === 'all' && (
            <div className="flex flex-wrap gap-2.5">
              
              {/* Filter Type */}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="bg-white text-slate-650 border border-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl outline-hidden focus:border-blue-500 cursor-pointer"
              >
                <option value="all">{getT('filterAll')}</option>
                <option value="income">{getT('filterIncomeOnly')}</option>
                <option value="expense">{getT('filterExpenseOnly')}</option>
              </select>

              {/* Filter Category */}
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-white text-slate-650 border border-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl outline-hidden focus:border-blue-500 cursor-pointer max-w-xs"
              >
                <option value="all">
                  {language === 'bn' ? 'সকল ক্যাটাগরি' : 'All Categories'}
                </option>
                {distinctCategories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat.split(' / ')[language === 'bn' ? 1 : 0] || cat}
                  </option>
                ))}
              </select>

            </div>
          )}
        </div>

        {activeSubTab === 'patientDues' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-450 uppercase text-[10px] font-bold tracking-widest bg-slate-50/20">
                  <th className="px-6 py-4">{language === 'bn' ? 'রোগীর নাম' : 'Patient Name'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'মোবাইল নম্বর' : 'Phone'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'ট্রিটমেন্ট সংখ্যা' : 'Treatments Count'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'মোট চার্জ (৳)' : 'Total Bill (৳)'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'মোট পরিশোধ (৳)' : 'Paid (৳)'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'বকেয়া পাওনা (৳)' : 'Outstanding Due (৳)'}</th>
                  <th className="px-6 py-4">{language === 'bn' ? 'সর্বশেষ ট্রিটমেন্ট তারিখ' : 'Last Treatment'}</th>
                  <th className="px-6 py-4 text-right">{language === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {patientsDuesList.length > 0 ? (
                  patientsDuesList.map((due) => (
                    <tr key={due.patientId} className="hover:bg-slate-50/40 transition">
                      <td className="px-6 py-3.5 font-bold text-slate-800">
                        {due.patientName}
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-slate-500">
                        {due.phone || (language === 'bn' ? 'নেই' : 'N/A')}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-slate-500">
                        {due.treatmentsCount}
                      </td>
                      <td className="px-6 py-3.5 font-bold text-slate-800">
                        ৳ {due.totalCost.toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-bold text-emerald-600">
                        ৳ {due.totalPaid.toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-black text-rose-600">
                        ৳ {due.dueAmount.toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 text-slate-500 font-semibold">
                        {due.lastTreatmentDate || '-'}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDuePatient(due);
                            setDueReceiveAmount(due.dueAmount.toString());
                            setDuePaymentMethod(configuredPaymentMethods[0] || 'Cash');
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] px-3.5 py-1.5 rounded-xl shadow-xs transition transform hover:scale-105 cursor-pointer"
                        >
                          {language === 'bn' ? 'বকেয়া গ্রহণ' : 'Receive Due'}
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-400 font-medium italic">
                      {language === 'bn' ? 'কোনো রোগীর বকেয়া পাওনা নেই!' : 'No patients have outstanding dues!'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-slate-450 uppercase text-[10px] font-bold tracking-widest bg-slate-50/20">
                <th className="px-6 py-4">{getT('type')}</th>
                <th className="px-6 py-4">{getT('amount')}</th>
                <th className="px-6 py-4">{getT('category')}</th>
                <th className="px-6 py-4">{getT('date')}</th>
                <th className="px-6 py-4">{getT('desc')}</th>
                <th className="px-6 py-4">{getT('user')}</th>
                <th className="px-6 py-4 text-right">{getT('action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredList.length > 0 ? (
                filteredList.map((tx) => {
                  const isClinicalIncome = tx.id.startsWith('treat_income_');
                  
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/40 transition">
                      
                      {/* Type Badge */}
                      <td className="px-6 py-3.5">
                        <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${tx.type === 'income' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-rose-50 text-rose-700 border border-rose-100'}`}>
                          {tx.type === 'income' ? (
                            <>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              <span>{language === 'bn' ? 'আয়' : 'IN'}</span>
                            </>
                          ) : (
                            <>
                              <ArrowDownRight className="w-3.5 h-3.5" />
                              <span>{language === 'bn' ? 'ব্যয়' : 'OUT'}</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="px-6 py-3.5 font-bold text-slate-900">
                        ৳ {tx.amount.toLocaleString()}
                      </td>

                      {/* Category */}
                      <td className="px-6 py-3.5 font-semibold text-slate-600">
                        <div>{tx.category.split(' / ')[language === 'bn' ? 1 : 0] || tx.category}</div>
                        {tx.paymentMethod && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {tx.paymentMethod}
                          </span>
                        )}
                      </td>

                      {/* Date */}
                      <td className="px-6 py-3.5 font-medium text-slate-500 tabular-nums">
                        {tx.date}
                      </td>

                      {/* Description / Related Patient */}
                      <td className="px-6 py-3.5 font-medium text-slate-800 max-w-xs truncate" title={tx.description}>
                        {tx.description || '-'}
                        {(isClinicalIncome || tx.category === 'Treatment Fee' || tx.category === 'Due Payment Received') && (
                          <span className="block text-[10px] text-blue-600 font-bold mt-0.5">
                            {tx.category === 'Due Payment Received'
                              ? language === 'bn' ? '● বকেয়া আদায়' : '● Due payment collected'
                              : language === 'bn' ? '● ট্রিটমেন্ট পেমেন্ট' : '● Treatment payment'}
                          </span>
                        )}
                      </td>

                      {/* Recorded By */}
                      <td className="px-6 py-3.5 text-slate-500">
                        <span className="font-semibold block">{tx.recordedByName || 'Doctor'}</span>
                        <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">
                          {tx.recordedBy === 'default_doctor' ? 'Admin' : 'Staff'}
                        </span>
                      </td>

                      {/* Delete Action button */}
                      <td className="px-6 py-3.5 text-right">
                        {isClinicalIncome ? (
                          <span className="text-[10px] text-slate-400 font-semibold italic bg-slate-50 border border-slate-100 px-2 py-1 rounded-lg">
                            {language === 'bn' ? 'লকড' : 'System lock'}
                          </span>
                        ) : (
                          canManage && (
                            <button
                              onClick={() => handleDelete(tx.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition inline-flex items-center"
                              title="Delete transaction log"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </td>

                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400 font-bold">
                    {getT('noTx')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

    </div>

    {/* Add Custom Voucher Entry Modal */}
      {isAddModalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
            onClick={() => setIsAddModalOpen(false)}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 my-auto animate-scale-up"
              onClick={(e) => e.stopPropagation()}
            >
              
              {/* Modal Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
                <h3 className="text-sm font-extrabold text-slate-800 tracking-tight flex items-center gap-1.5">
                  <Receipt className="w-5 h-5 text-blue-600" />
                  {getT('addTxBtn')}
                </h3>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 hover:bg-slate-200/50 text-slate-450 hover:text-slate-850 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleAddTransaction} className="p-6 space-y-4 overflow-y-auto flex-1">
                {txError && (
                  <div className="bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded-xl text-xs font-semibold text-rose-800">
                    {txError}
                  </div>
                )}
                
                {/* Type Switcher */}
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1.5">{language === 'bn' ? 'লেনদেনের ধরন' : 'Voucher Type'}</label>
                  <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setTxType('expense');
                        setCategory('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${txType === 'expense' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      <ArrowDownRight className="w-4 h-4 text-rose-500" />
                      {getT('filterExpenseOnly')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTxType('income');
                        setCategory('');
                      }}
                      className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${txType === 'income' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      <ArrowUpRight className="w-4 h-4 text-emerald-500" />
                      {getT('filterIncomeOnly')}
                    </button>
                  </div>
                </div>

                {/* Amount BDT */}
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{getT('amount')}</label>
                  <input
                    type="number"
                    required
                    placeholder={getT('placeholderAmount')}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-bold"
                  />
                </div>

                {/* Category Select */}
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{getT('category')}</label>
                  {txType === 'expense' ? (
                    <select
                      required
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-semibold cursor-pointer"
                    >
                      <option value="">{getT('selectCat')}</option>
                      {activeExpenseCategories.map(cat => (
                        <option key={cat} value={cat}>
                          {cat.split(' / ')[language === 'bn' ? 1 : 0] || cat}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder={language === 'bn' ? 'আয়ের খাত (যেমন: কনসালটেশন ফি, পার্টনার ইনভেস্টমেন্ট)' : 'Income stream (e.g. consulting, dental lab)'}
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-semibold"
                    />
                  )}
                </div>

                {/* Custom Category Input if Expense & want custom name */}
                {txType === 'expense' && (
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">{getT('customCat')}</label>
                    <input
                      type="text"
                      placeholder={language === 'bn' ? 'অন্য কোনো খাতের নাম লিখুন' : 'Enter alternative expense name'}
                      onChange={(e) => {
                        if (e.target.value.trim()) {
                          setCategory(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-250 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-semibold"
                    />
                  </div>
                )}

                {/* Date & Payment Method */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{getT('date')}</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-medium"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{language === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}</label>
                    <select
                      value={txPaymentMethod}
                      onChange={(e) => setTxPaymentMethod(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white font-semibold cursor-pointer"
                    >
                      {configuredPaymentMethods.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Description Input */}
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{getT('desc')}</label>
                  <textarea
                    placeholder={getT('placeholderDesc')}
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs outline-hidden focus:border-blue-500 focus:bg-white"
                  />
                </div>

                {/* Form Buttons */}
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                  >
                    {getT('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold bg-blue-650 hover:bg-blue-750 text-white rounded-xl transition shadow-lg shadow-blue-100 cursor-pointer"
                  >
                    {getT('saveTx')}
                  </button>
                </div>

              </form>

            </div>
          </div>
        </ModalPortal>
      )}

      {/* Receive Patient Due Modal */}
      {selectedDuePatient && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
            onClick={() => {
              setSelectedDuePatient(null);
              setDueReceiveAmount('');
            }}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 my-auto animate-scale-up"
              onClick={(e) => e.stopPropagation()}
            >
              
              {/* Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center shrink-0">
                <h3 className="text-sm font-extrabold text-slate-800 tracking-tight flex items-center gap-1.5">
                  <Receipt className="w-5 h-5 text-emerald-600" />
                  {language === 'bn' ? 'বকেয়া পেমেন্ট সংগ্রহ' : 'Receive Patient Due Amount'}
                </h3>
                <button
                  onClick={() => {
                    setSelectedDuePatient(null);
                    setDueReceiveAmount('');
                  }}
                  className="p-1.5 hover:bg-slate-200/50 text-slate-450 hover:text-slate-850 rounded-lg transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Content & Form */}
              <form onSubmit={handleReceiveDue} className="p-6 space-y-4 overflow-y-auto flex-1">
                {dueError && (
                  <div className="bg-rose-50 border-l-4 border-rose-500 p-2.5 rounded-xl text-xs font-semibold text-rose-800">
                    {dueError}
                  </div>
                )}
                
                {/* Patient Quick Details Card */}
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100/80 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'রোগী' : 'Patient'}</span>
                    <span className="text-xs font-extrabold text-slate-850">{selectedDuePatient.patientName}</span>
                  </div>
                  {selectedDuePatient.phone && (
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{language === 'bn' ? 'মোবাইল' : 'Phone'}</span>
                      <span className="text-xs font-semibold text-slate-650">{selectedDuePatient.phone}</span>
                    </div>
                  )}
                  <div className="border-t border-slate-200/60 pt-2 flex justify-between items-center">
                    <span className="text-[10px] text-rose-800 font-bold uppercase tracking-wider">{language === 'bn' ? 'সর্বমোট বকেয়া পাওনা' : 'Total Outstanding Due'}</span>
                    <span className="text-sm font-black text-rose-600">৳ {selectedDuePatient.dueAmount.toLocaleString()}</span>
                  </div>
                </div>

                {/* Amount & Payment Method */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block">{language === 'bn' ? 'সংগৃহীত টাকা (৳)' : 'Amount Received (৳)'}</label>
                    <input
                      type="number"
                      min={1}
                      value={dueReceiveAmount}
                      onChange={(e) => setDueReceiveAmount(e.target.value)}
                      max={selectedDuePatient.dueAmount}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition tabular-nums"
                      placeholder={language === 'bn' ? 'টাকার পরিমাণ লিখুন' : 'Enter received amount'}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block">{language === 'bn' ? 'মাধ্যম' : 'Method'}</label>
                    <select
                      value={duePaymentMethod}
                      onChange={(e) => setDuePaymentMethod(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition"
                    >
                      {configuredPaymentMethods.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setDueReceiveAmount(selectedDuePatient.dueAmount.toString())}
                    className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold transition cursor-pointer"
                  >
                    {language === 'bn' ? 'সম্পূর্ণ বকেয়া পরিশোধ' : 'Receive Full Outstanding'}
                  </button>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-450 uppercase tracking-widest block mb-1">{language === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'}</label>
                  <input
                    type="text"
                    value={dueNote}
                    onChange={(e) => setDueNote(e.target.value)}
                    placeholder={language === 'bn' ? 'যেমন: কাউন্টার নগদ বা বিকাশ রেফারেন্স' : 'e.g., Counter cash or bKash ref'}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                  />
                </div>

                {/* Real-time Ledger Simulation / Auto distribution */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h4 className="text-[10px] font-bold text-slate-450 uppercase tracking-widest">{language === 'bn' ? 'অটো-বিতরণ বিবরণী' : 'Payment Distribution Breakdown'}</h4>
                  
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl bg-slate-50/30 overflow-hidden text-xs">
                    {treatments
                      .filter(t => t.patientId === selectedDuePatient.patientId)
                      .map(t => ({
                        ...t,
                        due: (Number(t.cost) || 0) - (Number(t.paidAmount) || 0)
                      }))
                      .filter(t => t.due > 0)
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((t, idx, arr) => {
                        let cumulativeInput = Number(dueReceiveAmount) || 0;
                        for (let i = 0; i < idx; i++) {
                          const prevDue = arr[i].due;
                          cumulativeInput = Math.max(0, cumulativeInput - prevDue);
                        }
                        const paidThisTime = Math.min(cumulativeInput, t.due);
                        const nextDue = t.due - paidThisTime;

                        return (
                          <div key={t.id} className="p-3 flex justify-between items-center hover:bg-white transition gap-2">
                            <div>
                              <p className="font-bold text-slate-800">{t.treatmentName}</p>
                              <p className="text-[9px] text-slate-400 font-semibold">{t.date}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-medium text-slate-500">
                                {language === 'bn' ? 'বকেয়া ছিল:' : 'Due:'} ৳ {t.due.toLocaleString()}
                              </p>
                              {paidThisTime > 0 && (
                                <p className="text-[10px] text-emerald-600 font-extrabold">
                                  {language === 'bn' ? 'জমা:' : 'Paid:'} +৳ {paidThisTime.toLocaleString()}
                                </p>
                              )}
                              <p className="text-[10px] text-slate-650 font-bold">
                                {language === 'bn' ? 'নতুন বকেয়া:' : 'Remaining:'} ৳ {nextDue.toLocaleString()}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Form Buttons */}
                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDuePatient(null);
                      setDueReceiveAmount('');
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
                    {isSubmittingDue ? '...' : (language === 'bn' ? 'পেমেন্ট কনফার্ম করুন' : 'Confirm & Log Payment')}
                  </button>
                </div>

              </form>

            </div>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        title={language === 'bn' ? 'লেনদেন মুছে ফেলুন' : 'Delete Transaction'}
        message={language === 'bn' ? 'আপনি কি লেনদেনটি ডিলিট করতে চান?' : 'Are you sure you want to delete this transaction record?'}
        confirmLabel={isDeletingTx ? '...' : (language === 'bn' ? 'হ্যাঁ, মুছে ফেলুন' : 'Yes, Delete')}
        cancelLabel={getT('cancel')}
        isProcessing={isDeletingTx}
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => setDeleteTargetId(null)}
      />

    </div>
  );
};
