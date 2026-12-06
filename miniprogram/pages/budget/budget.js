const api = require('../../utils/api');
const { formatYuan, formatMonthLabel, currentMonth } = require('../../utils/format');

Page({
  data: {
    month: '',
    monthLabel: '',
    spentText: '¥0.00',
    totalInput: '',
    cats: [],
    catInputs: {},
    prevCatIds: [],
    saving: false,
  },

  async onLoad() {
    const app = getApp();
    const month = app.globalData.currentMonth || currentMonth();
    const expCats = (app.globalData.categories || []).filter((c) => c.type === 'expense');
    this.setData({ month, monthLabel: formatMonthLabel(month), cats: expCats });

    try {
      const res = await api.getBudgets(month);
      const map = {};
      const prevIds = [];
      for (const cb of res.categoryBudgets || []) {
        map[cb.categoryId] = String(cb.limitCents / 100);
        prevIds.push(cb.categoryId);
      }
      this.setData({
        spentText: formatYuan(res.totalSpentCents || 0),
        totalInput: res.totalBudget ? String(res.totalBudget.limitCents / 100) : '',
        catInputs: map,
        prevCatIds: prevIds,
      });
    } catch (err) {
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    }
  },

  onTotalInput(e) {
    this.setData({ totalInput: e.detail.value });
  },

  onCatInput(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ [`catInputs.${id}`]: e.detail.value });
  },

  async saveAll() {
    if (this.data.saving) return;
    this.setData({ saving: true });
    try {
      const { month, totalInput, cats, catInputs, prevCatIds } = this.data;
      const totalCents = totalInput.trim() ? Math.round(Number(totalInput) * 100) : 0;
      await api.saveBudget({ month, categoryId: null, limitCents: totalCents });

      for (const cat of cats) {
        const raw = (catInputs[cat.id] || '').trim();
        const cents = raw ? Math.round(Number(raw) * 100) : 0;
        if (cents > 0 || prevCatIds.includes(cat.id)) {
          await api.saveBudget({ month, categoryId: cat.id, limitCents: cents });
        }
      }

      wx.showToast({ title: '预算已保存', icon: 'success' });
      wx.navigateBack();
    } catch (err) {
      wx.showToast({ title: err.message || '保存失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },
});
