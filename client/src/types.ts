export type TxType = 'expense' | 'income';

export interface Member {
  id: string;
  name: string;
  avatarColor: string;
  role: string;
}

export interface Family {
  id: string;
  name: string;
  inviteCode: string;
}

export type CategoryGroup = 'general' | 'parenting' | 'renovation';

export interface Category {
  id: string;
  name: string;
  type: TxType;
  icon: string;
  color: string;
  isDefault: boolean;
  groupName?: CategoryGroup;
}

export interface Transaction {
  id: string;
  type: TxType;
  amountCents: number;
  note: string;
  occurredOn: string;
  isFixed?: boolean;
  recurringBillId?: string | null;
  createdAt: string;
  updatedAt: string;
  member: {
    id: string;
    name: string;
    avatarColor: string;
  };
  category: {
    id: string;
    name: string;
    icon: string;
    color: string;
  };
}

export interface AnalyticsSummary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  fixedExpenseCents: number;
  variableExpenseCents: number;
  parentingExpenseCents: number;
  renovationExpenseCents: number;
  renovationAllTimeCents: number;
  balanceCents: number;
  txCount: number;
  totalBudgetCents: number | null;
  byCategory: Array<{
    categoryId: string;
    name: string;
    color: string;
    icon: string;
    groupName?: CategoryGroup;
    type: TxType;
    totalCents: number;
    count: number;
  }>;
  byMember: Array<{
    memberId: string;
    name: string;
    avatarColor: string;
    expenseCents: number;
    incomeCents: number;
    count: number;
  }>;
  trend: Array<{
    month: string;
    incomeCents: number;
    expenseCents: number;
  }>;
  alerts: Array<{
    scope: 'total' | 'category';
    categoryId?: string;
    label: string;
    limitCents: number;
    spentCents: number;
    level: 'warning' | 'exceeded';
  }>;
}

export interface BudgetsResponse {
  month: string;
  totalSpentCents: number;
  totalBudget: {
    id: string;
    month: string;
    limitCents: number;
    spentCents: number;
  } | null;
  categoryBudgets: Array<{
    id: string;
    month: string;
    categoryId: string;
    categoryName: string;
    categoryColor: string;
    categoryIcon: string;
    limitCents: number;
    spentCents: number;
  }>;
}

export interface RecurringBill {
  id: string;
  name: string;
  amountCents: number;
  dayOfMonth: number;
  isVariable: boolean;
  note: string;
  category: {
    id: string;
    name: string;
    color: string;
  };
  member: {
    id: string;
    name: string;
    avatarColor: string;
  };
  paidTx: {
    id: string;
    amountCents: number;
    occurredOn: string;
  } | null;
}
