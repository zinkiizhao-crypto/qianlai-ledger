import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Hammer,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tags,
  Trash2,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import type {
  AnalyticsSummary,
  BudgetsResponse,
  Category,
  Family,
  Member,
  RecurringBill,
  Transaction,
} from './types';
import {
  currentMonth,
  formatDayHeading,
  formatMonthLabel,
  formatYuan,
  shiftMonth,
  todayIso,
} from './utils/format';
import { parseQuickInput } from './utils/quickParse';
import { AuthScreen } from './components/AuthScreen';
import { CategoryDonut, TrendBarChart } from './components/Charts';
import { TxModal } from './components/TxModal';
import { BudgetModal } from './components/BudgetModal';
import { RecurringModal } from './components/RecurringModal';
import { CategoryModal } from './components/CategoryModal';
import { FamilyModal } from './components/FamilyModal';
import { ReceiptModal } from './components/ReceiptModal';
import { ToastContainer, type ToastItem } from './components/Toast';

type ActiveTab = 'overview' | 'recurring' | 'parenting' | 'renovation' | 'ledger';

export function App() {
  const [ready, setReady] = useState(false);
  const [family, setFamily] = useState<Family | null>(null);
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [month, setMonth] = useState(currentMonth());
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [budgets, setBudgets] = useState<BudgetsResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalTx, setTotalTx] = useState(0);
  const [recurringBills, setRecurringBills] = useState<RecurringBill[]>([]);
  const [variableDrafts, setVariableDrafts] = useState<Record<string, string>>({});

  // Filters
  const [filterType, setFilterType] = useState('');
  const [filterMember, setFilterMember] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [searchQ, setSearchQ] = useState('');

  // Modals & UI state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [initialCategoryId, setInitialCategoryId] = useState<string | undefined>(undefined);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [quickText, setQuickText] = useState('');
  const [quickSubmitting, setQuickSubmitting] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const loadFamilyContext = useCallback(async () => {
    const [meRes, famRes] = await Promise.all([api.me(), api.getFamily()]);
    setCurrentMember(meRes.member);
    setFamily(famRes.family);
    setMembers(famRes.members);
    setCategories(famRes.categories);
  }, []);

  const loadMonthData = useCallback(async () => {
    const [sumRes, budRes, recRes, txRes] = await Promise.all([
      api.getAnalyticsSummary(month),
      api.getBudgets(month),
      api.getRecurring(month),
      api.getTransactions({
        month,
        type: filterType || undefined,
        memberId: filterMember || undefined,
        categoryId: filterCategory || undefined,
        q: searchQ.trim() || undefined,
        limit: '200',
      }),
    ]);
    setSummary(sumRes);
    setBudgets(budRes);
    setRecurringBills(recRes.items);
    const drafts: Record<string, string> = {};
    for (const b of recRes.items) {
      drafts[b.id] = (b.amountCents / 100).toFixed(2);
    }
    setVariableDrafts(drafts);
    setTransactions(txRes.items);
    setTotalTx(txRes.total);
  }, [month, filterType, filterMember, filterCategory, searchQ]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setReady(true);
      return;
    }
    loadFamilyContext()
      .catch(() => {
        setStoredToken(null);
        setFamily(null);
        setCurrentMember(null);
      })
      .finally(() => setReady(true));
  }, [loadFamilyContext]);

  useEffect(() => {
    if (family && currentMember) {
      loadMonthData().catch(console.error);
    }
  }, [family, currentMember, loadMonthData]);

  // Global keyboard shortcuts (N = Quick Add, 1-4 = Switch Tabs, Esc = Close Modals)
  useEffect(() => {
    if (!family || !currentMember) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setTxModalOpen(false);
        setBudgetModalOpen(false);
        setRecurringModalOpen(false);
        setCategoryModalOpen(false);
        setFamilyModalOpen(false);
        setReceiptModalOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'n') {
        e.preventDefault();
        setEditingTx(null);
        setInitialCategoryId(undefined);
        setTxModalOpen(true);
      } else if (k === '1') {
        setActiveTab('overview');
      } else if (k === '2') {
        setActiveTab('recurring');
      } else if (k === '3') {
        setActiveTab('parenting');
      } else if (k === '4') {
        setActiveTab('renovation');
      } else if (k === '5') {
        setActiveTab('ledger');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [family, currentMember]);

  const groupByDay = useCallback((list: Transaction[]) => {
    const map = new Map<
      string,
      { date: string; items: Transaction[]; expenseCents: number; incomeCents: number }
    >();
    for (const tx of list) {
      let group = map.get(tx.occurredOn);
      if (!group) {
        group = { date: tx.occurredOn, items: [], expenseCents: 0, incomeCents: 0 };
        map.set(tx.occurredOn, group);
      }
      group.items.push(tx);
      if (tx.type === 'expense') group.expenseCents += tx.amountCents;
      else group.incomeCents += tx.amountCents;
    }
    return Array.from(map.values());
  }, []);

  const groupedTransactions = useMemo(
    () => groupByDay(transactions),
    [groupByDay, transactions]
  );

  function handleLogout() {
    setStoredToken(null);
    setFamily(null);
    setCurrentMember(null);
    setSummary(null);
    setTransactions([]);
  }

  async function handleCopyInvite() {
    if (!family) return;
    await navigator.clipboard.writeText(family.inviteCode).catch(() => {});
    setCopiedCode(true);
    showToast(`已复制家庭邀请码：${family.inviteCode}`);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function handleDeleteTx(id: string) {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === id ? null : prev));
      }, 3000);
      return;
    }
    setConfirmDeleteId(null);
    await api.deleteTransaction(id);
    showToast('已删除账单记录');
    await loadMonthData();
  }

  function openNewTx(presetCategoryId?: string) {
    setEditingTx(null);
    setInitialCategoryId(presetCategoryId);
    setTxModalOpen(true);
  }

  const parsedQuick = useMemo(
    () => parseQuickInput(quickText, categories),
    [quickText, categories]
  );

  async function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedQuick || quickSubmitting) return;
    setQuickSubmitting(true);
    try {
      await api.createTransaction({
        type: parsedQuick.type,
        amountCents: parsedQuick.amountCents,
        categoryId: parsedQuick.category.id,
        memberId: currentMember?.id,
        occurredOn: todayIso(),
        note: parsedQuick.note,
      });
      showToast(
        `已速记：${parsedQuick.category.name} ${formatYuan(parsedQuick.amountCents)}`
      );
      setQuickText('');
      await loadMonthData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '速记失败', 'error');
    } finally {
      setQuickSubmitting(false);
    }
  }

  async function handleDuplicateTx(tx: Transaction) {
    await api.createTransaction({
      type: tx.type,
      amountCents: tx.amountCents,
      categoryId: tx.category.id,
      memberId: tx.member.id,
      occurredOn: todayIso(),
      note: tx.note,
      isFixed: tx.isFixed,
    });
    showToast(`已再记一笔：${tx.category.name} ${formatYuan(tx.amountCents)}`);
    await loadMonthData();
  }

  const hasActiveFilters = Boolean(filterType || filterMember || filterCategory || searchQ.trim());

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-500">
          <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
          正在加载家庭账本...
        </div>
      </div>
    );
  }

  if (!family || !currentMember) {
    return (
      <AuthScreen
        onSuccess={async () => {
          await loadFamilyContext();
        }}
      />
    );
  }

  const totalBudgetLimit = budgets?.totalBudget?.limitCents ?? null;
  const totalSpent = summary?.expenseCents ?? 0;
  const totalIncome = summary?.incomeCents ?? 0;
  const balance = summary?.balanceCents ?? 0;
  const fixedSpent = summary?.fixedExpenseCents ?? 0;
  const parentingTotal = summary?.parentingExpenseCents ?? 0;
  const renovationTotal = summary?.renovationExpenseCents ?? 0;
  const renovationAllTime = summary?.renovationAllTimeCents ?? 0;
  const otherDailySpent = Math.max(0, totalSpent - fixedSpent - parentingTotal - renovationTotal);

  const fixedShare = totalSpent > 0 ? Math.round((fixedSpent / totalSpent) * 100) : 0;
  const parentingExpenseShare =
    totalSpent > 0 ? Math.round((parentingTotal / totalSpent) * 100) : 0;
  const renovationExpenseShare =
    totalSpent > 0 ? Math.round((renovationTotal / totalSpent) * 100) : 0;
  const otherShare =
    totalSpent > 0
      ? Math.max(0, 100 - fixedShare - parentingExpenseShare - renovationExpenseShare)
      : 0;

  const budgetPct =
    totalBudgetLimit && totalBudgetLimit > 0
      ? Math.min(100, Math.round((totalSpent / totalBudgetLimit) * 100))
      : 0;
  const isOverBudget = totalBudgetLimit !== null && totalSpent > totalBudgetLimit;

  // Remaining days in selected month for daily allowance insight
  const nowDate = new Date();
  const [selY, selM] = month.split('-').map(Number);
  const daysInMonth = new Date(selY, selM, 0).getDate();
  const isCurrentMonth =
    selY === nowDate.getFullYear() && selM === nowDate.getMonth() + 1;
  const remainingDays = isCurrentMonth ? Math.max(1, daysInMonth - nowDate.getDate() + 1) : daysInMonth;
  const remainingBudgetCents =
    totalBudgetLimit !== null ? totalBudgetLimit - totalSpent : null;
  const dailyAllowanceCents =
    remainingBudgetCents !== null && remainingBudgetCents > 0
      ? Math.round(remainingBudgetCents / remainingDays)
      : 0;

  const prevMonthTrend = summary?.trend?.[summary.trend.length - 2];
  const momDeltaPct =
    prevMonthTrend && prevMonthTrend.expenseCents > 0
      ? Math.round(((totalSpent - prevMonthTrend.expenseCents) / prevMonthTrend.expenseCents) * 1000) /
        10
      : null;

  const exportUrl = api.exportCsvUrl({
    month,
    type: filterType || undefined,
    memberId: filterMember || undefined,
    categoryId: filterCategory || undefined,
    q: searchQ.trim() || undefined,
  });

  const parentingCats = categories.filter(
    (c) => c.type === 'expense' && c.groupName === 'parenting'
  );
  const parentingCatIds = new Set(parentingCats.map((c) => c.id));
  const parentingTransactions = transactions.filter((t) => parentingCatIds.has(t.category.id));
  const parentingSpentMap = Object.fromEntries(
    (summary?.byCategory || [])
      .filter((c) => c.type === 'expense' && c.groupName === 'parenting')
      .map((c) => [c.categoryId, c.totalCents])
  );

  const renovationCats = categories.filter(
    (c) => c.type === 'expense' && c.groupName === 'renovation'
  );
  const renovationCatIds = new Set(renovationCats.map((c) => c.id));
  const renovationTransactions = transactions.filter((t) => renovationCatIds.has(t.category.id));
  const renovationSpentMap = Object.fromEntries(
    (summary?.byCategory || [])
      .filter((c) => c.type === 'expense' && c.groupName === 'renovation')
      .map((c) => [c.categoryId, c.totalCents])
  );

  const unpaidRecurringBills = recurringBills.filter((b) => !b.paidTx);
  const paidRecurringCount = recurringBills.length - unpaidRecurringBills.length;
  const totalRecurringPlanned = recurringBills.reduce((s, b) => s + b.amountCents, 0);

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: '总览', icon: LayoutDashboard },
    {
      id: 'recurring',
      label: '固定账单',
      icon: CalendarClock,
      badge: unpaidRecurringBills.length > 0 ? unpaidRecurringBills.length : undefined,
    },
    { id: 'parenting', label: '育儿专账', icon: Baby },
    { id: 'renovation', label: '新家装修', icon: Hammer },
    { id: 'ledger', label: '账单明细', icon: ListOrdered },
  ];

  const renderTxRow = (tx: Transaction) => (
    <div
      key={tx.id}
      className="group px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-2xs"
          style={{ backgroundColor: tx.category.color }}
        >
          {tx.category.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-sm font-semibold text-slate-900">{tx.category.name}</span>
            {tx.isFixed && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                固定
              </span>
            )}
            <span
              className="px-1.5 py-0.5 rounded-md text-[10px] font-medium text-white"
              style={{ backgroundColor: tx.member.avatarColor }}
            >
              {tx.member.name}
            </span>
          </div>
          {tx.note && <div className="text-xs text-slate-400 truncate mt-0.5">{tx.note}</div>}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span
          className={`text-sm sm:text-base font-bold tabular-nums ${
            tx.type === 'expense' ? 'text-slate-900' : 'text-emerald-600'
          }`}
        >
          {tx.type === 'expense' ? '-' : '+'}
          {formatYuan(tx.amountCents)}
        </span>

        <div className="flex items-center gap-1 sm:opacity-50 sm:group-hover:opacity-100 transition">
          <button
            type="button"
            onClick={() => handleDuplicateTx(tx)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer transition"
            title="今天再记一笔"
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(tx);
              setInitialCategoryId(undefined);
              setTxModalOpen(true);
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer transition"
            title="编辑"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteTx(tx.id)}
            className={`rounded-lg cursor-pointer transition text-[11px] font-semibold ${
              confirmDeleteId === tx.id
                ? 'px-2 py-1 bg-rose-600 text-white'
                : 'p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50'
            }`}
            title="删除"
          >
            {confirmDeleteId === tx.id ? '确认删除' : <Trash2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] pb-24 sm:pb-14">
      <ToastContainer toasts={toasts} />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand + Family */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Wallet className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFamilyModalOpen(true)}
                  className="text-sm sm:text-base font-bold text-slate-900 truncate tracking-tight hover:text-blue-600 transition cursor-pointer text-left"
                  title="查看家庭成员与导出月报"
                >
                  {family.name}
                </button>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  title="点击复制家庭邀请码"
                  className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-[11px] font-mono text-slate-600 cursor-pointer transition"
                >
                  {family.inviteCode}
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 text-slate-400" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: currentMember.avatarColor }}
                />
                <span>{currentMember.name}</span>
              </div>
            </div>
          </div>

          {/* Desktop Segmented Navigation */}
          <nav className="hidden lg:flex items-center bg-slate-100/90 border border-slate-200/60 p-1 rounded-2xl shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-bold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Month Switcher & Primary CTA */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-slate-100/90 border border-slate-200/60 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="p-1.5 rounded-lg hover:bg-white hover:shadow-2xs text-slate-600 cursor-pointer transition"
                aria-label="上个月"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMonth(currentMonth())}
                title="回到本月"
                className="px-2 sm:px-2.5 text-xs font-semibold text-slate-800 whitespace-nowrap tabular-nums cursor-pointer hover:text-blue-600 transition"
              >
                {formatMonthLabel(month)}
              </button>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="p-1.5 rounded-lg hover:bg-white hover:shadow-2xs text-slate-600 cursor-pointer transition"
                aria-label="下个月"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setReceiptModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold cursor-pointer transition"
              title="上传或粘贴消费截图自动记账"
            >
              <Camera className="w-3.5 h-3.5" />
              截图记账
            </button>

            <button
              type="button"
              onClick={() => openNewTx()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-semibold shadow-xs cursor-pointer transition"
            >
              <Plus className="w-3.5 h-3.5" />
              记一笔
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="退出登录"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Budget Alerts */}
        {summary && summary.alerts.length > 0 && (
          <div className="space-y-2">
            {summary.alerts.map((alert, idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm bg-white shadow-2xs ${
                  alert.level === 'exceeded'
                    ? 'border-rose-200 text-rose-800'
                    : 'border-amber-200 text-amber-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                      alert.level === 'exceeded'
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-amber-50 text-amber-600'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <span className="tabular-nums">
                    <strong>{alert.label}</strong>
                    {alert.level === 'exceeded' ? ' 已超支！' : ' 已接近预算上限（超过 80%）：'}
                    已花 {formatYuan(alert.spentCents)} / 预算 {formatYuan(alert.limitCents)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setBudgetModalOpen(true)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer transition"
                >
                  调整预算
                </button>
              </div>
            ))}
          </div>
        )}

        {/* ==================== VIEW 1: OVERVIEW ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* Hero Financial Command Card */}
            <section className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-[0_4px_20px_-6px_rgba(15,23,42,0.05)]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                {/* Left: Core Cashflow & Daily Safe-to-Spend */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      {formatMonthLabel(month)} · 家庭财务概览
                    </span>
                    <button
                      type="button"
                      onClick={() => setBudgetModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-[11px] font-medium text-slate-700 cursor-pointer transition"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      {totalBudgetLimit !== null ? '调整预算' : '设置月度预算'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3">
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs text-slate-400">本月总支出</span>
                        {momDeltaPct !== null && (
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.2 rounded-full tabular-nums ${
                              momDeltaPct > 0
                                ? 'bg-rose-50 text-rose-600'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            较上月 {momDeltaPct > 0 ? `+${momDeltaPct}%` : `${momDeltaPct}%`}
                          </span>
                        )}
                      </div>
                      <div className="text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums tracking-tight">
                        {formatYuan(totalSpent)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 mb-0.5">本月总收入</div>
                      <div className="text-xl sm:text-2xl font-bold text-emerald-600 tabular-nums">
                        {formatYuan(totalIncome)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 mb-0.5">本月净结余</div>
                      <div
                        className={`text-xl sm:text-2xl font-bold tabular-nums ${
                          balance >= 0 ? 'text-slate-800' : 'text-rose-600'
                        }`}
                      >
                        {formatYuan(balance)}
                      </div>
                    </div>
                  </div>

                  {/* Safe-to-Spend & Budget Progress */}
                  {totalBudgetLimit !== null ? (
                    <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/60 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-700 tabular-nums">
                          月度预算 {formatYuan(totalBudgetLimit)} · 已用{' '}
                          <strong className={isOverBudget ? 'text-rose-600' : 'text-slate-900'}>
                            {budgetPct}%
                          </strong>
                        </span>
                        <span className="tabular-nums text-slate-600">
                          {isOverBudget ? (
                            <span className="text-rose-600 font-semibold">
                              已超支 {formatYuan(totalSpent - totalBudgetLimit)}
                            </span>
                          ) : (
                            <>
                              剩余 <strong className="text-slate-900">{formatYuan(remainingBudgetCents!)}</strong>
                              <span className="text-slate-400">
                                {' '}
                                · 日均可用 {formatYuan(dailyAllowanceCents)}
                              </span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isOverBudget
                              ? 'bg-rose-500'
                              : budgetPct >= 80
                              ? 'bg-amber-500'
                              : 'bg-slate-900'
                          }`}
                          style={{ width: `${budgetPct}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">
                      提示：设置月度总预算后，系统会自动计算剩余日均可用额度与超支预警。
                    </div>
                  )}
                </div>

                {/* Right: 3-Way Expense Structure Breakdown */}
                <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-6 space-y-3.5">
                  <div className="text-xs font-semibold text-slate-700">支出结构拆解</div>

                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
                    <div
                      className="h-full bg-indigo-500 rounded-l-full transition-all duration-300"
                      style={{ width: `${fixedShare}%` }}
                    />
                    <div
                      className="h-full bg-pink-500 transition-all duration-300"
                      style={{ width: `${parentingExpenseShare}%` }}
                    />
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${renovationExpenseShare}%` }}
                    />
                    <div
                      className="h-full bg-slate-400 rounded-r-full transition-all duration-300"
                      style={{ width: `${otherShare}%` }}
                    />
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('recurring')}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                        固定刚性支出（房/车/水电）
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatYuan(fixedSpent)}{' '}
                        <span className="text-slate-400 font-normal">({fixedShare}%)</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('parenting')}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                        育儿专属支出
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatYuan(parentingTotal)}{' '}
                        <span className="text-slate-400 font-normal">({parentingExpenseShare}%)</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('renovation')}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition cursor-pointer text-xs"
                    >
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        新家装修支出
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatYuan(renovationTotal)}{' '}
                        <span className="text-slate-400 font-normal">({renovationExpenseShare}%)</span>
                      </span>
                    </button>

                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 text-xs">
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                        日常弹性消费
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatYuan(otherDailySpent)}{' '}
                        <span className="text-slate-400 font-normal">({otherShare}%)</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 1-Second Smart Quick-Entry Bar */}
            <form
              onSubmit={handleQuickSubmit}
              className="bg-white rounded-2xl px-4 py-3 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-2.5"
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="w-7 h-7 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  placeholder="极速一行记账：输入「38.5 餐饮 牛肉面」或「198 奶粉 爱他美」按回车直记..."
                  className="w-full text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                {parsedQuick ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 text-[11px] font-medium text-slate-700 tabular-nums">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: parsedQuick.category.color }}
                    />
                    <span>{parsedQuick.category.name}</span>
                    <span className="font-bold text-slate-900">
                      {parsedQuick.type === 'income' ? '+' : '-'}
                      {formatYuan(parsedQuick.amountCents)}
                    </span>
                    {parsedQuick.note && (
                      <span className="text-slate-400 max-w-[90px] truncate">
                        · {parsedQuick.note}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="hidden md:inline text-[11px] text-slate-400">
                    按 <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">N</kbd> 打开完整记账
                  </span>
                )}
                <button
                  type="submit"
                  disabled={!parsedQuick || quickSubmitting}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  回车入账
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer transition"
                >
                  <Camera className="w-3.5 h-3.5" />
                  截图识别
                </button>
              </div>
            </form>

            {/* Asymmetric 2-Column Bento */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 7 cols: Charts */}
              <div className="lg:col-span-7 space-y-5">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-slate-900">支出分类占比</h2>
                    <span className="text-[11px] text-slate-400">点击分类可下钻明细</span>
                  </div>
                  <CategoryDonut
                    items={summary?.byCategory || []}
                    totalCents={summary?.expenseCents || 0}
                    onSelectCategory={(catId) => {
                      setFilterCategory(catId);
                      setFilterType('expense');
                      setActiveTab('ledger');
                    }}
                  />
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-bold text-slate-900">近 6 个月收支趋势</h2>
                    <span className="text-[11px] text-slate-400">点击柱体切换月份</span>
                  </div>
                  <TrendBarChart
                    trend={summary?.trend || []}
                    activeMonth={month}
                    onSelectMonth={(ym) => setMonth(ym)}
                  />
                </div>
              </div>

              {/* Right 5 cols: Pending Fixed Bills + Members + Recent Activity */}
              <div className="lg:col-span-5 space-y-5">
                {/* Pending Recurring Snapshot */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-3.5">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 text-indigo-600" />
                      <h2 className="text-sm font-bold text-slate-900">本月固定账单</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('recurring')}
                      className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      全部 ({paidRecurringCount}/{recurringBills.length})
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  {unpaidRecurringBills.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/60 text-xs text-emerald-700 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      本月固定账单已全部入账！
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {unpaidRecurringBills.slice(0, 4).map((bill) => (
                        <div
                          key={bill.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 truncate">
                              {bill.name}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              每月 {bill.dayOfMonth} 日 · {formatYuan(bill.amountCents)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.payRecurring(bill.id, { month });
                              showToast(`已入账：${bill.name}`);
                              await loadMonthData();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium cursor-pointer shrink-0 transition"
                          >
                            入账
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Category Budgets Health */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-3.5">
                    <h2 className="text-sm font-bold text-slate-900">分类预算健康度</h2>
                    <button
                      type="button"
                      onClick={() => setBudgetModalOpen(true)}
                      className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      管理预算
                    </button>
                  </div>
                  {(budgets?.categoryBudgets || []).length === 0 ? (
                    <div className="text-xs text-slate-400 py-2">
                      暂未设置分类预算，点击右上角可针对餐饮、买菜等单独设限。
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {budgets!.categoryBudgets.map((cb) => {
                        const pct =
                          cb.limitCents > 0
                            ? Math.min(100, Math.round((cb.spentCents / cb.limitCents) * 100))
                            : 0;
                        const over = cb.spentCents > cb.limitCents;
                        const warn = !over && pct >= 80;
                        return (
                          <button
                            key={cb.id}
                            type="button"
                            onClick={() => {
                              setFilterCategory(cb.categoryId);
                              setFilterType('expense');
                              setActiveTab('ledger');
                            }}
                            className="w-full text-left group cursor-pointer"
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="flex items-center gap-1.5 font-medium text-slate-700 group-hover:text-slate-900">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: cb.categoryColor }}
                                />
                                {cb.categoryName}
                              </span>
                              <span className="tabular-nums text-[11px] text-slate-500">
                                <strong
                                  className={
                                    over
                                      ? 'text-rose-600'
                                      : warn
                                      ? 'text-amber-600'
                                      : 'text-slate-800'
                                  }
                                >
                                  {formatYuan(cb.spentCents)}
                                </strong>{' '}
                                / {formatYuan(cb.limitCents)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  over
                                    ? 'bg-rose-500'
                                    : warn
                                    ? 'bg-amber-500'
                                    : 'bg-slate-900'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Family Members Breakdown */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                  <div className="flex items-center justify-between mb-3.5">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-slate-500" />
                      家庭成员收支
                    </h2>
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      {copiedCode ? '已复制' : `邀请码: ${family.inviteCode}`}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(summary?.byMember || []).map((m) => (
                      <button
                        key={m.memberId}
                        type="button"
                        onClick={() => {
                          setFilterMember(m.memberId);
                          setActiveTab('ledger');
                        }}
                        className="w-full text-left flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100/90 border border-slate-100 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: m.avatarColor }}
                          >
                            {m.name.slice(0, 1)}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-slate-800">{m.name}</div>
                            <div className="text-[10px] text-slate-400 tabular-nums">
                              {m.count} 笔
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs tabular-nums">
                          <div className="font-semibold text-rose-600">
                            -{formatYuan(m.expenseCents)}
                          </div>
                          {m.incomeCents > 0 && (
                            <div className="text-[10px] text-emerald-600">
                              +{formatYuan(m.incomeCents)}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent 5 Transactions Preview */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">近期账单</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('ledger')}
                  className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  查看全部 {totalTx} 笔明细
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {transactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">本月暂无账单记录</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {transactions.slice(0, 5).map(renderTxRow)}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== VIEW 2: RECURRING FIXED BILLS ==================== */}
        {activeTab === 'recurring' && (
          <div className="space-y-5">
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-indigo-600 mb-1">
                    {formatMonthLabel(month)} · 固定周期账单
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                    <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                      预计 {formatYuan(totalRecurringPlanned)}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      已入账 {paidRecurringCount} / {recurringBills.length} 项（实际已扣{' '}
                      <strong className="text-slate-800">{formatYuan(fixedSpent)}</strong>）
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {unpaidRecurringBills.length > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.payAllRecurring(month);
                        showToast(`已将 ${res.createdCount} 笔固定账单入账`);
                        await loadMonthData();
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition shadow-xs"
                    >
                      一键全部入账
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setRecurringModalOpen(true)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                  >
                    管理固定账单
                  </button>
                </div>
              </div>
            </section>

            {recurringBills.length === 0 ? (
              <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 text-sm text-slate-400">
                暂无固定账单，点击右上角「管理固定账单」添加房贷、车贷、车位费、水电燃气等项目
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recurringBills.map((bill) => {
                  const paid = bill.paidTx;
                  return (
                    <div
                      key={bill.id}
                      className={`bg-white rounded-2xl p-5 border transition ${
                        paid
                          ? 'border-emerald-200/80 bg-emerald-50/15'
                          : 'border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-9 h-9 rounded-xl text-white text-xs font-bold flex items-center justify-center shrink-0"
                            style={{ backgroundColor: bill.category.color }}
                          >
                            {bill.category.name.slice(0, 1)}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              {bill.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              每月 {bill.dayOfMonth} 日 · {bill.member.name}
                            </div>
                          </div>
                        </div>
                        {paid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            已入账
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold shrink-0">
                            待入账
                          </span>
                        )}
                      </div>

                      {bill.note && (
                        <div className="text-xs text-slate-500 mt-3">{bill.note}</div>
                      )}

                      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        {paid ? (
                          <>
                            <span className="text-lg font-bold text-slate-900 tabular-nums">
                              {formatYuan(paid.amountCents)}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              入账日 {paid.occurredOn}
                            </span>
                          </>
                        ) : (
                          <>
                            {bill.isVariable ? (
                              <div className="flex items-center gap-1">
                                <span className="text-sm text-slate-400">¥</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={variableDrafts[bill.id] ?? ''}
                                  onChange={(e) =>
                                    setVariableDrafts((prev) => ({
                                      ...prev,
                                      [bill.id]: e.target.value,
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            ) : (
                              <span className="text-lg font-bold text-slate-900 tabular-nums">
                                {formatYuan(bill.amountCents)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const draftNum = Number(variableDrafts[bill.id]);
                                const overrideCents =
                                  bill.isVariable && Number.isFinite(draftNum) && draftNum > 0
                                    ? Math.round(draftNum * 100)
                                    : undefined;
                                await api.payRecurring(bill.id, {
                                  month,
                                  amountCents: overrideCents,
                                });
                                showToast(`已入账：${bill.name}`);
                                await loadMonthData();
                              }}
                              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-medium cursor-pointer shrink-0 transition"
                            >
                              确认入账
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== VIEW 3: PARENTING HUB ==================== */}
        {activeTab === 'parenting' && (
          <div className="space-y-5">
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-pink-50 text-pink-600 flex items-center justify-center">
                    <Baby className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-pink-600">
                      {formatMonthLabel(month)} · 育儿专属账本
                    </div>
                    <div className="flex items-baseline gap-3 mt-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                        {formatYuan(parentingTotal)}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        占家庭总支出 {parentingExpenseShare}%
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openNewTx(parentingCats[0]?.id)}
                  className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition shadow-xs"
                >
                  + 记一笔育儿支出
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {parentingCats.map((cat) => {
                  const spent = parentingSpentMap[cat.id] || 0;
                  const pct =
                    parentingTotal > 0 ? Math.round((spent / parentingTotal) * 100) : 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => openNewTx(cat.id)}
                      className="group text-left p-3.5 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/70 hover:border-pink-300 hover:shadow-xs transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {cat.name}
                          </span>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-slate-300 group-hover:text-pink-500 transition shrink-0" />
                      </div>
                      <div className="mt-2.5 text-base font-bold text-slate-900 tabular-nums">
                        {formatYuan(spent)}
                      </div>
                      <div className="mt-2 h-1 w-full bg-slate-200/70 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${spent > 0 ? Math.max(6, pct) : 0}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Parenting Transactions List */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">本月育儿消费明细</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {parentingTransactions.length} 笔
                </span>
              </div>
              {parentingTransactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  本月暂无育儿支出，点击上方任意育儿类目即可快速记一笔
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {parentingTransactions.map(renderTxRow)}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== VIEW 4: RENOVATION HUB ==================== */}
        {activeTab === 'renovation' && (
          <div className="space-y-5">
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Hammer className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-amber-700">
                      {formatMonthLabel(month)} · 新家装修专栏
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-0.5">
                      <span className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                        {formatYuan(renovationTotal)}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        占本月支出 {renovationExpenseShare}% · 累计装修总投入{' '}
                        <strong className="text-slate-800">{formatYuan(renovationAllTime)}</strong>
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openNewTx(renovationCats[0]?.id)}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition shadow-xs"
                >
                  + 记一笔装修支出
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {renovationCats.map((cat) => {
                  const spent = renovationSpentMap[cat.id] || 0;
                  const pct =
                    renovationTotal > 0 ? Math.round((spent / renovationTotal) * 100) : 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => openNewTx(cat.id)}
                      className="group text-left p-3.5 rounded-2xl bg-slate-50/70 hover:bg-white border border-slate-200/70 hover:border-amber-300 hover:shadow-xs transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            {cat.name}
                          </span>
                        </div>
                        <Plus className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 transition shrink-0" />
                      </div>
                      <div className="mt-2.5 text-base font-bold text-slate-900 tabular-nums">
                        {formatYuan(spent)}
                      </div>
                      <div className="mt-2 h-1 w-full bg-slate-200/70 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${spent > 0 ? Math.max(6, pct) : 0}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Renovation Transactions List */}
            <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">本月装修消费明细</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {renovationTransactions.length} 笔
                </span>
              </div>
              {renovationTransactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  本月暂无装修支出，点击上方任意装修类目即可快速记一笔
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {renovationTransactions.map(renderTxRow)}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== VIEW 5: FULL LEDGER ==================== */}
        {activeTab === 'ledger' && (
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">账单明细</h2>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-xs font-medium tabular-nums">
                  {totalTx} 笔
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterType('');
                      setFilterMember('');
                      setFilterCategory('');
                      setSearchQ('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 ml-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    清除筛选
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="搜索备注/分类/成员"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    className="w-full sm:w-44 pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:border-blue-500 transition"
                  />
                </div>

                <div className="inline-flex bg-slate-100 p-0.5 rounded-xl text-xs font-medium">
                  {[
                    { id: '', label: '全部' },
                    { id: 'expense', label: '支出' },
                    { id: 'income', label: '收入' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilterType(opt.id)}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        filterType === opt.id
                          ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterMember('')}
                    className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                      filterMember === ''
                        ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    全员
                  </button>
                  {members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFilterMember(filterMember === m.id ? '' : m.id)}
                      className={`px-2 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                        filterMember === m.id
                          ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: m.avatarColor }}
                      />
                      {m.name}
                    </button>
                  ))}
                </div>

                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">全部分类</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
                >
                  <Tags className="w-3.5 h-3.5" />
                  分类管理
                </button>

                <a
                  href={exportUrl}
                  download
                  onClick={() => showToast('正在导出 CSV 账单文件')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  导出 CSV
                </a>
              </div>
            </div>

            {groupedTransactions.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-400">
                当前筛选条件下暂无账单记录，点击右上角「记一笔」开始记录吧
              </div>
            ) : (
              <div>
                {groupedTransactions.map((group) => (
                  <div key={group.date}>
                    <div className="px-4 sm:px-5 py-2 bg-slate-50/90 border-y border-slate-100 flex items-center justify-between text-[11px] font-medium text-slate-500">
                      <span>{formatDayHeading(group.date)}</span>
                      <div className="flex items-center gap-3 tabular-nums">
                        {group.expenseCents > 0 && (
                          <span>支 {formatYuan(group.expenseCents)}</span>
                        )}
                        {group.incomeCents > 0 && (
                          <span className="text-emerald-600">
                            收 {formatYuan(group.incomeCents)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="divide-y divide-slate-100/80">
                      {group.items.map(renderTxRow)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile & Tablet Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/80 px-2 py-1.5 flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-medium cursor-pointer transition ${
                active ? 'text-slate-900 font-semibold' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="absolute top-0.5 right-2 w-4 h-4 rounded-full bg-indigo-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => openNewTx()}
          className="w-11 h-11 rounded-2xl bg-slate-900 text-white shadow-md flex items-center justify-center active:scale-95 transition cursor-pointer"
          aria-label="记一笔"
        >
          <Plus className="w-5 h-5" />
        </button>
      </nav>

      <TxModal
        open={txModalOpen}
        editing={editingTx}
        initialCategoryId={initialCategoryId}
        recentTransactions={transactions}
        categories={categories}
        members={members}
        currentMemberId={currentMember.id}
        onClose={() => setTxModalOpen(false)}
        onSaved={() => {
          showToast(editingTx ? '账单已更新' : '记账成功');
          loadMonthData();
        }}
      />

      <BudgetModal
        open={budgetModalOpen}
        month={month}
        categories={categories}
        budgets={budgets}
        onClose={() => setBudgetModalOpen(false)}
        onSaved={() => {
          showToast('月度预算已保存');
          loadMonthData();
        }}
      />

      <RecurringModal
        open={recurringModalOpen}
        bills={recurringBills}
        categories={categories}
        members={members}
        currentMemberId={currentMember.id}
        onClose={() => setRecurringModalOpen(false)}
        onChanged={loadMonthData}
      />

      <CategoryModal
        open={categoryModalOpen}
        categories={categories}
        onClose={() => setCategoryModalOpen(false)}
        onChanged={async () => {
          await loadFamilyContext();
          await loadMonthData();
        }}
      />

      <FamilyModal
        open={familyModalOpen}
        family={family}
        members={members}
        currentMemberId={currentMember.id}
        month={month}
        exportUrl={exportUrl}
        onCopyInvite={handleCopyInvite}
        onClose={() => setFamilyModalOpen(false)}
      />

      <ReceiptModal
        open={receiptModalOpen}
        categories={categories}
        members={members}
        currentMemberId={currentMember.id}
        onClose={() => setReceiptModalOpen(false)}
        onSaved={(count) => {
          showToast(`已从截图自动入账 ${count} 笔`);
          loadMonthData();
        }}
      />
    </div>
  );
}

export default App;
