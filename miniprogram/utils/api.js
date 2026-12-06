const TOKEN_KEY = 'qianlai_token';

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || '';
}

function setToken(token) {
  if (token) {
    wx.setStorageSync(TOKEN_KEY, token);
  } else {
    wx.removeStorageSync(TOKEN_KEY);
  }
}

function request(path, method = 'GET', data = undefined, skipAuthRedirect = false) {
  const app = getApp();
  const base = app.globalData.apiBase;
  const token = getToken();

  const header = { 'Content-Type': 'application/json' };
  if (token) {
    header.Authorization = `Bearer ${token}`;
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${base}${path}`,
      method,
      data,
      header,
      timeout: 25000,
      success(res) {
        if (res.statusCode === 401) {
          setToken('');
          if (!skipAuthRedirect) {
            wx.reLaunch({ url: '/pages/auth/auth' });
          }
          reject(new Error((res.data && res.data.error) || '请重新登录'));
          return;
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(new Error((res.data && res.data.error) || `请求失败 (${res.statusCode})`));
        }
      },
      fail(err) {
        reject(new Error(err.errMsg || '网络请求失败，请检查网络连接'));
      },
    });
  });
}

module.exports = {
  getToken,
  setToken,
  login: (body) => request('/api/auth/login', 'POST', body, true),
  createFamily: (body) => request('/api/auth/create-family', 'POST', body, true),
  joinFamily: (body) => request('/api/auth/join-family', 'POST', body, true),
  me: () => request('/api/auth/me', 'GET'),
  getFamily: () => request('/api/family', 'GET'),
  createCategory: (body) => request('/api/family/categories', 'POST', body),
  deleteCategory: (id) => request(`/api/family/categories/${id}`, 'DELETE'),
  getTransactions: (params = {}) => {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');
    return request(`/api/transactions${qs ? '?' + qs : ''}`, 'GET');
  },
  createTransaction: (body) => request('/api/transactions', 'POST', body),
  updateTransaction: (id, body) => request(`/api/transactions/${id}`, 'PUT', body),
  deleteTransaction: (id) => request(`/api/transactions/${id}`, 'DELETE'),
  getAnalyticsSummary: (month) =>
    request(`/api/analytics/summary?month=${encodeURIComponent(month)}`, 'GET'),
  getBudgets: (month) => request(`/api/budgets?month=${encodeURIComponent(month)}`, 'GET'),
  saveBudget: (body) => request('/api/budgets', 'PUT', body),
  getRecurring: (month) => request(`/api/recurring?month=${encodeURIComponent(month)}`, 'GET'),
  createRecurring: (body) => request('/api/recurring', 'POST', body),
  deleteRecurring: (id) => request(`/api/recurring/${id}`, 'DELETE'),
  payRecurring: (id, body) => request(`/api/recurring/${id}/pay`, 'POST', body),
  payAllRecurring: (month) => request('/api/recurring/pay-all', 'POST', { month }),
  parseReceipt: (imageBase64) => request('/api/ocr/parse', 'POST', { imageBase64 }),
};
