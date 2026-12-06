const api = require('../../utils/api');

Page({
  data: {
    type: 'expense',
    list: [],
    name: '',
    groupName: 'general',
  },

  onLoad() {
    this.refresh();
  },

  async refresh() {
    const res = await api.getFamily();
    const app = getApp();
    app.globalData.categories = res.categories || [];
    this.filterList();
  },

  filterList() {
    const app = getApp();
    const list = (app.globalData.categories || []).filter((c) => c.type === this.data.type);
    this.setData({ list });
  },

  setType(e) {
    this.setData({ type: e.currentTarget.dataset.type }, () => this.filterList());
  },

  setGroup(e) {
    this.setData({ groupName: e.currentTarget.dataset.g });
  },

  onName(e) {
    this.setData({ name: e.detail.value });
  },

  async addCat() {
    const { name, type, groupName } = this.data;
    if (!name.trim()) return;
    try {
      await api.createCategory({
        name: name.trim(),
        type,
        color: '#2563eb',
        groupName: type === 'expense' ? groupName : 'general',
      });
      wx.showToast({ title: '已添加', icon: 'success' });
      this.setData({ name: '' });
      this.refresh();
    } catch (err) {
      wx.showToast({ title: err.message || '添加失败', icon: 'none' });
    }
  },

  async delCat(e) {
    try {
      await api.deleteCategory(e.currentTarget.dataset.id);
      wx.showToast({ title: '已删除', icon: 'success' });
      this.refresh();
    } catch (err) {
      wx.showToast({ title: err.message || '无法删除', icon: 'none' });
    }
  },
});
