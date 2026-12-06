const api = require('../../utils/api');
const { formatYuan, formatMonthLabel, currentMonth } = require('../../utils/format');

Page({
  data: {
    month: '',
    monthLabel: '',
    searchQ: '',
    filterType: '',
    filterMember: '',
    members: [],
    totalTx: 0,
    groups: [],
  },

  onShow() {
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/auth/auth' });
      return;
    }
    const app = getApp();
    const month = app.globalData.currentMonth || currentMonth();
    this.setData({
      month,
      monthLabel: formatMonthLabel(month),
      members: app.globalData.members || [],
    });
    this.loadTx();
  },

  onPullDownRefresh() {
    this.loadTx().finally(() => wx.stopPullDownRefresh());
  },

  onSearchInput(e) {
    this.setData({ searchQ: e.detail.value });
  },

  setType(e) {
    this.setData({ filterType: e.currentTarget.dataset.val }, () => this.loadTx());
  },

  setMember(e) {
    const val = e.currentTarget.dataset.val;
    this.setData(
      { filterMember: this.data.filterMember === val ? '' : val },
      () => this.loadTx()
    );
  },

  async loadTx() {
    try {
      const res = await api.getTransactions({
        month: this.data.month,
        type: this.data.filterType || undefined,
        memberId: this.data.filterMember || undefined,
        q: this.data.searchQ.trim() || undefined,
        limit: '200',
      });

      const map = {};
      const order = [];
      for (const tx of res.items || []) {
        if (!map[tx.occurredOn]) {
          map[tx.occurredOn] = {
            date: tx.occurredOn,
            items: [],
            expenseCents: 0,
            incomeCents: 0,
          };
          order.push(map[tx.occurredOn]);
        }
        const g = map[tx.occurredOn];
        g.items.push({
          ...tx,
          catShort: tx.category.name.slice(0, 1),
          amountText: formatYuan(tx.amountCents),
        });
        if (tx.type === 'expense') g.expenseCents += tx.amountCents;
        else g.incomeCents += tx.amountCents;
      }

      const groups = order.map((g) => ({
        ...g,
        expenseText: formatYuan(g.expenseCents),
        incomeText: formatYuan(g.incomeCents),
      }));

      this.setData({
        totalTx: res.total || 0,
        groups,
      });
    } catch (err) {
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    }
  },

  editTx(e) {
    const tx = e.currentTarget.dataset.tx;
    wx.navigateTo({ url: `/pages/add/add?edit=${encodeURIComponent(JSON.stringify(tx))}` });
  },

  deleteTx(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认删除',
      content: '确定删除这条账单记录吗？',
      success: async (res) => {
        if (!res.confirm) return;
        await api.deleteTransaction(id);
        wx.showToast({ title: '已删除', icon: 'success' });
        this.loadTx();
      },
    });
  },

  goAdd() {
    wx.navigateTo({ url: '/pages/add/add' });
  },

  goCategories() {
    wx.navigateTo({ url: '/pages/categories/categories' });
  },
});
