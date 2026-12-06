const api = require('../../utils/api');
const { formatYuan, formatMonthLabel, currentMonth } = require('../../utils/format');

Page({
  data: {
    group: 'parenting',
    month: '',
    monthLabel: '',
    totalText: '¥0.00',
    allTimeText: '¥0.00',
    sharePct: 0,
    cards: [],
    txList: [],
  },

  onShow() {
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/auth/auth' });
      return;
    }
    const app = getApp();
    const month = app.globalData.currentMonth || currentMonth();
    this.setData({ month, monthLabel: formatMonthLabel(month) });
    this.loadData();
  },

  onPullDownRefresh() {
    this.loadData().finally(() => wx.stopPullDownRefresh());
  },

  switchGroup(e) {
    this.setData({ group: e.currentTarget.dataset.group }, () => this.loadData());
  },

  async loadData() {
    const app = getApp();
    const { month, group } = this.data;
    try {
      const [famRes, sumRes, txRes] = await Promise.all([
        api.getFamily(),
        api.getAnalyticsSummary(month),
        api.getTransactions({ month, type: 'expense', limit: '200' }),
      ]);
      app.globalData.categories = famRes.categories;

      const cats = (famRes.categories || []).filter(
        (c) => c.type === 'expense' && c.groupName === group
      );
      const catIdSet = new Set(cats.map((c) => c.id));
      const spentMap = {};
      for (const c of sumRes.byCategory || []) {
        if (c.type === 'expense' && c.groupName === group) {
          spentMap[c.categoryId] = c.totalCents;
        }
      }

      const groupTotal =
        group === 'parenting'
          ? sumRes.parentingExpenseCents || 0
          : sumRes.renovationExpenseCents || 0;
      const totalExp = sumRes.expenseCents || 0;
      const sharePct = totalExp > 0 ? Math.round((groupTotal / totalExp) * 1000) / 10 : 0;

      const cards = cats.map((c) => {
        const spent = spentMap[c.id] || 0;
        const pct = groupTotal > 0 ? Math.max(spent > 0 ? 8 : 0, Math.round((spent / groupTotal) * 100)) : 0;
        return {
          ...c,
          spentText: formatYuan(spent),
          pct,
        };
      });

      const txList = (txRes.items || [])
        .filter((t) => catIdSet.has(t.category.id))
        .map((t) => ({
          ...t,
          catShort: t.category.name.slice(0, 1),
          amountText: formatYuan(t.amountCents),
        }));

      this.setData({
        totalText: formatYuan(groupTotal),
        allTimeText: formatYuan(sumRes.renovationAllTimeCents || 0),
        sharePct,
        cards,
        txList,
      });
    } catch (err) {
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    }
  },

  quickAddFirst() {
    const first = this.data.cards[0];
    wx.navigateTo({ url: `/pages/add/add${first ? '?catId=' + first.id : ''}` });
  },

  quickAddCat(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/add/add?catId=${id}` });
  },

  editTx(e) {
    const id = e.currentTarget.dataset.id;
    const tx = this.data.txList.find((t) => t.id === id);
    if (!tx) return;
    wx.navigateTo({ url: `/pages/add/add?edit=${encodeURIComponent(JSON.stringify(tx))}` });
  },
});
