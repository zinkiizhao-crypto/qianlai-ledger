App({
  globalData: {
    // 默认连接已上线的云端服务；本地调试可改为 http://localhost:3001
    apiBase: 'https://qianlai-ledger.onrender.com',
    currentMonth: '',
    family: null,
    member: null,
    members: [],
    categories: [],
  },

  onLaunch() {
    const d = new Date();
    this.globalData.currentMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  },
});
