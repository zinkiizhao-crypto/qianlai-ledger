const api = require('../../utils/api');

Page({
  data: {
    familyName: '',
    inviteCode: '',
    currentMemberId: '',
    members: [],
  },

  onShow() {
    const app = getApp();
    const fam = app.globalData.family || {};
    const me = app.globalData.member || {};
    const members = (app.globalData.members || []).map((m) => ({
      ...m,
      shortName: m.name.slice(0, 1),
    }));
    this.setData({
      familyName: fam.name || '',
      inviteCode: fam.inviteCode || '',
      currentMemberId: me.id || '',
      members,
    });
  },

  copyCode() {
    wx.setClipboardData({
      data: this.data.inviteCode,
      success: () => wx.showToast({ title: '已复制邀请码', icon: 'success' }),
    });
  },

  goCategories() {
    wx.navigateTo({ url: '/pages/categories/categories' });
  },

  logout() {
    api.setToken('');
    wx.reLaunch({ url: '/pages/auth/auth' });
  },
});
