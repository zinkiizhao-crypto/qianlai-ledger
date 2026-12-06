import type {
  AnalyticsSummary,
  BudgetsResponse,
  Category,
  CategoryGroup,
  Family,
  Member,
  RecurringBill,
  Transaction,
  TxType,
} from './types';

const TOKEN_KEY = 'family_ledger_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export interface AuthResponse {
  token: string;
  member: Member;
  family: Family;
}

export const api = {
  createFamily: (body: {
    account: string;
    pin: string;
    familyName?: string;
    memberName?: string;
  }) =>
    request<AuthResponse>('/api/auth/create-family', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  joinFamily: (body: {
    inviteCode: string;
    account: string;
    pin: string;
    memberName?: string;
  }) =>
    request<AuthResponse>('/api/auth/join-family', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { account?: string; inviteCode?: string; memberName?: string; pin: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  demoLogin: () =>
    request<AuthResponse>('/api/auth/demo', {
      method: 'POST',
    }),

  me: () => request<{ member: Member; family: Family }>('/api/auth/me'),

  getFamily: () =>
    request<{ family: Family; members: Member[]; categories: Category[] }>('/api/family'),

  createCategory: (body: {
    name: string;
    type: TxType;
    color?: string;
    groupName?: CategoryGroup;
  }) =>
    request<Category>('/api/family/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteCategory: (id: string) =>
    request<{ ok: boolean }>(`/api/family/categories/${id}`, { method: 'DELETE' }),

  getTransactions: (params: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) sp.set(k, v);
    });
    return request<{ items: Transaction[]; total: number }>(`/api/transactions?${sp.toString()}`);
  },

  createTransaction: (body: {
    type: TxType;
    amountCents: number;
    categoryId: string;
    memberId?: string;
    note?: string;
    occurredOn: string;
    isFixed?: boolean;
  }) =>
    request<Transaction>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateTransaction: (
    id: string,
    body: {
      type?: TxType;
      amountCents?: number;
      categoryId?: string;
      memberId?: string;
      note?: string;
      occurredOn?: string;
      isFixed?: boolean;
    }
  ) =>
    request<Transaction>(`/api/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteTransaction: (id: string) =>
    request<{ ok: boolean }>(`/api/transactions/${id}`, { method: 'DELETE' }),

  exportCsvUrl: (params: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) sp.set(k, v);
    });
    const token = getStoredToken();
    if (token) sp.set('token', token);
    return `/api/transactions/export?${sp.toString()}`;
  },

  getAnalyticsSummary: (month: string) =>
    request<AnalyticsSummary>(`/api/analytics/summary?month=${encodeURIComponent(month)}`),

  getBudgets: (month: string) =>
    request<BudgetsResponse>(`/api/budgets?month=${encodeURIComponent(month)}`),

  saveBudget: (body: { month: string; categoryId: string | null; limitCents: number }) =>
    request('/api/budgets', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  getRecurring: (month: string) =>
    request<{ month: string; items: RecurringBill[] }>(
      `/api/recurring?month=${encodeURIComponent(month)}`
    ),

  createRecurring: (body: {
    name: string;
    amountCents: number;
    dayOfMonth: number;
    categoryId: string;
    memberId: string;
    isVariable?: boolean;
    note?: string;
  }) =>
    request('/api/recurring', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteRecurring: (id: string) =>
    request<{ ok: boolean }>(`/api/recurring/${id}`, { method: 'DELETE' }),

  payRecurring: (id: string, body: { month: string; amountCents?: number }) =>
    request(`/api/recurring/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  payAllRecurring: (month: string) =>
    request<{ ok: boolean; createdCount: number }>('/api/recurring/pay-all', {
      method: 'POST',
      body: JSON.stringify({ month }),
    }),

  parseReceipt: (imageBase64: string) =>
    request<{
      rawText: string;
      date: string;
      items: Array<{
        note: string;
        amountCents: number;
        type: TxType;
        categoryId: string;
        categoryName: string;
      }>;
    }>('/api/ocr/parse', {
      method: 'POST',
      body: JSON.stringify({ imageBase64 }),
    }),
};
