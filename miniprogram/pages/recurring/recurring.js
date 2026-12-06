const api = require('../../utils/api');
const { formatYuan, formatMonthLabel, currentMonth } = require('../../utils/format');

Page({
  data: {
    month: '',
    monthLabel: '',
    bills: [],
    plannedText: '¥0.00',
    paidCount: 0,
    hasUnpaid: false,
    drafts: {},
    showAdd: false,
    newName: '',
    newAmount: '',
    days: Array.from({ length: 31 }, (_, i) => i + 1),
    dayIdx: 0,
    expenseCats: [],
    catNames: [],
    catIdx: 0,
    isVariable: false,
  },

  onShow() {
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/auth/auth' });
      return;
    }
    const app = getApp();
    const month = app.globalData.currentMonth || currentMonth();
    const expCats = (app.globalData.categories || []).filter((c) => c.type === 'expense');
    this.setData({
      month,
      monthLabel: formatMonthLabel(month),
      expenseCats: expCats,
      catNames: expCats.map((c) => c.name),
    });
    this.loadBills();
  },

  onPullDownRefresh() {
    this.loadBills().finally(() => wx.stopPullDownRefresh());
  },

  async loadBills() {
    try {
      const res = await api.getRecurring(this.data.month);
      const drafts = {};
      let planned = 0;
      let paidCount = 0;
      const bills = (res.items || []).map((b) => {
        planned += b.amountCents;
        if (b.paidTx) paidCount++;
        drafts[b.id] = (b.amountCents / 100).toFixed(2);
        return {
          ...b,
          catShort: b.category.name.slice(0, 1),
          amountText: formatYuan(b.amountCents),
          paidAmountText: b.paidTx ? formatYuan(b.paidTx.amountCents) : '',
        };
      });
      this.setData({
        bills,
        drafts,
        plannedText: formatYuan(planned),
        paidCount,
        hasUnpaid: paidCount < bills.length,
      });
    } catch (err) {
      wx.showToast({ title: err.message || '加载失败', icon: 'none' });
    }
  },

  toggleAdd() {
    this.setData({ showAdd: !this.data.showAdd });
  },

  onInput(e) {
    this.setData({ [e.currentTarget.dataset.key]: e.detail.value });
  },

  onDayChange(e) {
    this.setData({ dayIdx: Number(e.detail.value) });
  },

  onCatChange(e) {
    this.setData({ catIdx: Number(e.detail.value) });
  },

  onVarChange(e) {
    this.setData({ isVariable: e.detail.value });
  },

  onDraftInput(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ [`drafts.${id}`]: e.detail.value });
  },

  async createBill() {
    const { newName, newAmount, days, dayIdx, expenseCats, catIdx, isVariable } = this.data;
    const amt = Number(newAmount);
    if (!newName.trim() || !Number.isFinite(amt) || amt <= 0) {
      wx.showToast({ title: '请填写名称与有效金额', icon: 'none' });
      return;
    }
    const app = getApp();
    const cat = expenseCats[catIdx];
    if (!cat) return;
    try {
      await api.createRecurring({
        name: newName.trim(),
        amountCents: Math.round(amt * 100),
        dayOfMonth: days[dayIdx],
        categoryId: cat.id,
        memberId: app.globalData.member ? app.globalData.member.id : undefined,
        isVariable,
      });
      wx.showToast({ title: '已添加', icon: 'success' });
      this.setData({ showAdd: false, newName: '', newAmount: '', isVariable: false });
      this.loadBills();
    } catch (err) {
      wx.showToast({ title: err.message || '添加失败', icon: 'none' });
    }
  },

  async payOne(e) {
    const id = e.currentTarget.dataset.id;
    const bill = this.data.bills.find((b) => b.id === id);
    if (!bill) return;
    const draftNum = Number(this.data.drafts[id]);
    const overrideCents =
      bill.isVariable && Number.isFinite(draftNum) && draftNum > 0
        ? Math.round(draftNum * 100)
        : undefined;
    try {
      await api.payRecurring(id, { month: this.data.month, amountCents: overrideCents });
      wx.showToast({ title: `已入账 ${bill.name}`, icon: 'success' });
      this.loadBills();
    } catch (err) {
      wx.showToast({ title: err.message || '入账失败', icon: 'none' });
    }
  },

  async payAll() {
    try {
      const res = await api.payAllRecurring(this.data.month);
      wx.showToast({ title: `已入账 ${res.createdCount} 笔`, icon: 'success' });
      this.loadBills();
    } catch (err) {
      wx.showToast({ title: err.message || '入账失败', icon: 'none' });
    }
  },

  deleteBill(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除固定账单',
      content: '确定删除该项吗？（历史流水不受影响）',
      success: async (res) => {
        if (!res.confirm) return;
        await api.deleteRecurring(id);
        this.loadBills();
      },
    });
  },
});
