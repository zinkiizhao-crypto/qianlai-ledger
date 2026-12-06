const api = require('../../utils/api');

Page({
  data: {
    mode: 'login',
    account: '',
    inviteCode: '',
    memberName: '',
    familyName: '',
    pin: '',
    loading: false,
    error: '',
  },

  switchMode(e) {
    this.setData({
      mode: e.currentTarget.dataset.mode,
      error: '',
    });
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key;
    let val = e.detail.value;
    if (key === 'inviteCode') val = val.toUpperCase();
    this.setData({ [key]: val });
  },

  async handleSubmit() {
    const { mode, account, inviteCode, memberName, familyName, pin, loading } = this.data;
    if (loading) return;
    if (!account.trim() || pin.trim().length < 4) {
      this.setData({ error: '请填写账号，且密码至少 4 位' });
      return;
    }

    this.setData({ loading: true, error: '' });
    try {
      let res;
      if (mode === 'register') {
        res = await api.createFamily({
          account: account.trim(),
          pin: pin.trim(),
          memberName: memberName.trim() || undefined,
          familyName: familyName.trim() || undefined,
        });
      } else if (mode === 'join') {
        if (!inviteCode.trim()) {
          throw new Error('请输入家庭邀请码');
        }
        res = await api.joinFamily({
          inviteCode: inviteCode.trim(),
          account: account.trim(),
          pin: pin.trim(),
          memberName: memberName.trim() || undefined,
        });
      } else {
        res = await api.login({
          account: account.trim(),
          pin: pin.trim(),
        });
      }

      api.setToken(res.token);
      wx.switchTab({ url: '/pages/overview/overview' });
    } catch (err) {
      this.setData({ error: err.message || '操作失败' });
    } finally {
      this.setData({ loading: false });
    }
  },
});
