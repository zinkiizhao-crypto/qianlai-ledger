const api = require('../../utils/api');
const {
  formatYuan,
  currentMonth,
  shiftMonth,
  formatMonthLabel,
  todayIso,
  parseQuickInput,
} = require('../../utils/format');

Page({
  data: {
    familyName: '',
    memberName: '',
    inviteCode: '',
    month: '',
    monthLabel: '',
    expenseText: '¥0.00',
    incomeText: '¥0.00',
    balanceText: '¥0.00',
    balanceNeg: false,
    momText: '',
    momUp: false,
    totalBudgetText: '',
    budgetPct: 0,
    isOverBudget: false,
    budgetRemainText: '',
    fixedText: '¥0.00',
    parentingText: '¥0.00',
    renovationText: '¥0.00',
    otherText: '¥0.00',
    fixedShare: 0,
    parentingShare: 0,
    renovationShare: 0,
    otherShare: 0,
    alerts: [],
    topCategories: [],
    categoryBudgets: [],
    membersSummary: [],
    recentTx: [],
    quickText: '',
    quickPreview: '',
  },

  onShow() {
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/auth/auth' });
      return;
    }
    const app = getApp();
    if (!app.globalData.currentMonth) {
      app.globalData.currentMonth = currentMonth();
    }
    this.setData({
      month: app.globalData.currentMonth,
      monthLabel: formatMonthLabel(app.globalData.currentMonth),
    });
    this.loadAll();
  },

  onPullDownRefresh() {
    this.loadAll().finally(() => wx.stopPullDownRefresh());
  },

  async loadAll() {
    const app = getApp();
    const month = app.globalData.currentMonth;
    try {
      const [meRes, famRes, sumRes, budRes, txRes] = await Promise.all([
        api.me(),
        api.getFamily(),
        api.getAnalyticsSummary(month),
        api.getBudgets(month),
        api.getTransactions({ month, limit: '5' }),
      ]);

      app.globalData.family = famRes.family;
      app.globalData.member = meRes.member;
      app.globalData.members = famRes.members;
      app.globalData.categories = famRes.categories;

      const totalSpent = sumRes.expenseCents || 0;
      const fixed = sumRes.fixedExpenseCents || 0;
      const parenting = sumRes.parentingExpenseCents || 0;
      const renovation = sumRes.renovationExpenseCents || 0;
      const other = Math.max(0, totalSpent - fixed - parenting - renovation);

      const fixedShare = totalSpent > 0 ? Math.round((fixed / totalSpent) * 100) : 0;
      const parentingShare = totalSpent > 0 ? Math.round((parenting / totalSpent) * 100) : 0;
      const renovationShare = totalSpent > 0 ? Math.round((renovation / totalSpent) * 100) : 0;
      const otherShare =
        totalSpent > 0 ? Math.max(0, 100 - fixedShare - parentingShare - renovationShare) : 0;

      const totalBudgetLimit = budRes.totalBudget ? budRes.totalBudget.limitCents : null;
      const budgetPct =
        totalBudgetLimit && totalBudgetLimit > 0
          ? Math.min(100, Math.round((totalSpent / totalBudgetLimit) * 100))
          : 0;
      const isOverBudget = totalBudgetLimit !== null && totalSpent > totalBudgetLimit;

      const prevTrend = sumRes.trend && sumRes.trend[sumRes.trend.length - 2];
      let momText = '';
      let momUp = false;
      if (prevTrend && prevTrend.expenseCents > 0) {
        const delta =
          Math.round(((totalSpent - prevTrend.expenseCents) / prevTrend.expenseCents) * 1000) / 10;
        momUp = delta > 0;
        momText = `较上月 ${delta > 0 ? '+' + delta : delta}%`;
      }

      const topCategories = (sumRes.byCategory || [])
        .filter((c) => c.type === 'expense')
        .slice(0, 6)
        .map((c) => ({
          ...c,
          pct: totalSpent > 0 ? Math.round((c.totalCents / totalSpent) * 1000) / 10 : 0,
          amountText: formatYuan(c.totalCents),
        }));

      const categoryBudgets = (budRes.categoryBudgets || []).map((cb) => {
        const pct = cb.limitCents > 0 ? Math.min(100, Math.round((cb.spentCents / cb.limitCents) * 100)) : 0;
        return {
          ...cb,
          pct,
          over: cb.spentCents > cb.limitCents,
          warn: cb.spentCents <= cb.limitCents && pct >= 80,
          spentText: formatYuan(cb.spentCents),
          limitText: formatYuan(cb.limitCents),
        };
      });

      const membersSummary = (sumRes.byMember || []).map((m) => ({
        ...m,
        shortName: m.name.slice(0, 1),
        expenseText: formatYuan(m.expenseCents),
        incomeText: formatYuan(m.incomeCents),
      }));

      const recentTx = (txRes.items || []).map((t) => ({
        ...t,
        catShort: t.category.name.slice(0, 1),
        amountText: formatYuan(t.amountCents),
      }));

      const alerts = (sumRes.alerts || []).map((a) => ({
        ...a,
        spentText: formatYuan(a.spentCents),
        limitText: formatYuan(a.limitCents),
      }));

      this.setData({
        familyName: famRes.family ? famRes.family.name : '',
        memberName: meRes.member ? meRes.member.name : '',
        inviteCode: famRes.family ? famRes.family.inviteCode : '',
        expenseText: formatYuan(totalSpent),
        incomeText: formatYuan(sumRes.incomeCents || 0),
        balanceText: formatYuan(sumRes.balanceCents || 0),
        balanceNeg: (sumRes.balanceCents || 0) < 0,
        momText,
        momUp,
        totalBudgetText: totalBudgetLimit !== null ? formatYuan(totalBudgetLimit) : '',
        budgetPct,
        isOverBudget,
        budgetRemainText:
          totalBudgetLimit !== null
            ? isOverBudget
              ? `超支 ${formatYuan(totalSpent - totalBudgetLimit)}`
              : `剩余 ${formatYuan(totalBudgetLimit - totalSpent)}`
            : '',
        fixedText: formatYuan(fixed),
        parentingText: formatYuan(parenting),
        renovationText: formatYuan(renovation),
        otherText: formatYuan(other),
        fixedShare,
        parentingShare,
        renovationShare,
        otherShare,
        alerts,
        topCategories,
        categoryBudgets,
        membersSummary,
        recentTx,
      });
    } catch (err) {
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    }
  },

  prevMonth() {
    const app = getApp();
    app.globalData.currentMonth = shiftMonth(app.globalData.currentMonth, -1);
    this.setData({
      month: app.globalData.currentMonth,
      monthLabel: formatMonthLabel(app.globalData.currentMonth),
    });
    this.loadAll();
  },

  nextMonth() {
    const app = getApp();
    app.globalData.currentMonth = shiftMonth(app.globalData.currentMonth, 1);
    this.setData({
      month: app.globalData.currentMonth,
      monthLabel: formatMonthLabel(app.globalData.currentMonth),
    });
    this.loadAll();
  },

  resetMonth() {
    const app = getApp();
    app.globalData.currentMonth = currentMonth();
    this.setData({
      month: app.globalData.currentMonth,
      monthLabel: formatMonthLabel(app.globalData.currentMonth),
    });
    this.loadAll();
  },

  onQuickInput(e) {
    const val = e.detail.value;
    const app = getApp();
    const parsed = parseQuickInput(val, app.globalData.categories || []);
    this.setData({
      quickText: val,
      quickPreview: parsed
        ? `${parsed.category.name} ${parsed.type === 'income' ? '+' : '-'}${formatYuan(
            parsed.amountCents
          )}${parsed.note ? ' · ' + parsed.note : ''}`
        : '',
    });
  },

  async submitQuick() {
    const app = getApp();
    const parsed = parseQuickInput(this.data.quickText, app.globalData.categories || []);
    if (!parsed) {
      wx.showToast({ title: '请输入如：38.5 餐饮 牛肉面', icon: 'none' });
      return;
    }
    try {
      await api.createTransaction({
        type: parsed.type,
        amountCents: parsed.amountCents,
        categoryId: parsed.category.id,
        memberId: app.globalData.member ? app.globalData.member.id : undefined,
        occurredOn: todayIso(),
        note: parsed.note,
      });
      wx.showToast({ title: `已入账 ${formatYuan(parsed.amountCents)}`, icon: 'success' });
      this.setData({ quickText: '', quickPreview: '' });
      this.loadAll();
    } catch (err) {
      wx.showToast({ title: err.message || '入账失败', icon: 'none' });
    }
  },

  goAdd() {
    wx.navigateTo({ url: '/pages/add/add' });
  },

  goAddOcr() {
    wx.navigateTo({ url: '/pages/add/add?mode=ocr' });
  },

  editTx(e) {
    const id = e.currentTarget.dataset.id;
    const tx = this.data.recentTx.find((t) => t.id === id);
    if (!tx) return;
    wx.navigateTo({
      url: `/pages/add/add?edit=${encodeURIComponent(JSON.stringify(tx))}`,
    });
  },

  goBudget() {
    wx.navigateTo({ url: '/pages/budget/budget' });
  },

  goFamily() {
    wx.navigateTo({ url: '/pages/family/family' });
  },

  goTab(e) {
    wx.switchTab({ url: e.currentTarget.dataset.url });
  },
});
