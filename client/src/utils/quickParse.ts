import type { Category, TxType } from '../types';

export interface ParsedQuickTx {
  type: TxType;
  amountCents: number;
  category: Category;
  note: string;
}

/**
 * Parse a quick shorthand string like:
 * - "38.5 餐饮 牛肉面"
 * - "198 奶粉 爱他美"
 * - "+5000 工资"
 * - "25.5" (falls back to default expense category)
 */
export function parseQuickInput(raw: string, categories: Category[]): ParsedQuickTx | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(/\s+/);
  const first = tokens[0];
  const isExplicitIncome = first.startsWith('+');
  const numStr = first.replace(/^[+¥￥]/, '');
  const amount = Number(numStr);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const amountCents = Math.round(amount * 100);
  const rest = tokens.slice(1);

  let type: TxType = isExplicitIncome ? 'income' : 'expense';
  const incomeCats = categories.filter((c) => c.type === 'income');
  const expenseCats = categories.filter((c) => c.type === 'expense');

  let matchedCat: Category | undefined;
  let noteTokens = rest;

  if (rest.length > 0) {
    const kw = rest[0].toLowerCase();
    // Try matching expense or income categories by substring
    const pool = isExplicitIncome ? incomeCats : [...expenseCats, ...incomeCats];
    matchedCat = pool.find(
      (c) => c.name.toLowerCase().includes(kw) || kw.includes(c.name.toLowerCase())
    );
    if (matchedCat) {
      type = matchedCat.type;
      noteTokens = rest.slice(1);
    }
  }

  if (!matchedCat) {
    const fallbackPool = type === 'income' ? incomeCats : expenseCats;
    matchedCat =
      fallbackPool.find((c) => c.name === '餐饮美食') ||
      fallbackPool.find((c) => c.name === '其他支出') ||
      fallbackPool[0];
  }

  if (!matchedCat) return null;

  return {
    type,
    amountCents,
    category: matchedCat,
    note: noteTokens.join(' ').slice(0, 200),
  };
}
