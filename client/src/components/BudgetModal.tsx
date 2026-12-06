import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import type { BudgetsResponse, Category } from '../types';
import { api } from '../api';
import { formatMonthLabel, formatYuan } from '../utils/format';

interface Props {
  open: boolean;
  month: string;
  categories: Category[];
  budgets: BudgetsResponse | null;
  onClose: () => void;
  onSaved: () => void;
}

export function BudgetModal({ open, month, categories, budgets, onClose, onSaved }: Props) {
  const [totalInput, setTotalInput] = useState('');
  const [catInputs, setCatInputs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const expenseCategories = categories.filter((c) => c.type === 'expense');

  useEffect(() => {
    if (!open) return;
    setError('');
    setTotalInput(
      budgets?.totalBudget ? String(budgets.totalBudget.limitCents / 100) : ''
    );
    const map: Record<string, string> = {};
    for (const cb of budgets?.categoryBudgets || []) {
      map[cb.categoryId] = String(cb.limitCents / 100);
    }
    setCatInputs(map);
  }, [open, budgets]);

  if (!open) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const totalCents = totalInput.trim() ? Math.round(Number(totalInput) * 100) : 0;
      if (!Number.isFinite(totalCents) || totalCents < 0) {
        throw new Error('总预算金额无效');
      }
      await api.saveBudget({ month, categoryId: null, limitCents: totalCents });

      for (const cat of expenseCategories) {
        const raw = (catInputs[cat.id] || '').trim();
        const cents = raw ? Math.round(Number(raw) * 100) : 0;
        if (!Number.isFinite(cents) || cents < 0) {
          throw new Error(`${cat.name} 预算金额无效`);
        }
        const hadPrev = budgets?.categoryBudgets.some((b) => b.categoryId === cat.id);
        if (cents > 0 || hadPrev) {
          await api.saveBudget({ month, categoryId: cat.id, limitCents: cents });
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存预算失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              预算设置 · {formatMonthLabel(month)}
            </h2>
            <p className="text-xs text-slate-500">
              本月已支出 {formatYuan(budgets?.totalSpentCents || 0)}，留空或填 0 表示不限制
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-100">
            <label className="block text-xs font-semibold text-blue-900 mb-1.5">
              家庭月度总预算（元）
            </label>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="例如：10000"
              value={totalInput}
              onChange={(e) => setTotalInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-600">分类预算（可选）</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {expenseCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-xs font-medium text-slate-700 truncate">
                      {cat.name}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="不限"
                    value={catInputs[cat.id] || ''}
                    onChange={(e) =>
                      setCatInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-right focus:outline-none focus:border-blue-500"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-60"
          >
            {saving ? '保存中...' : '保存预算'}
          </button>
        </form>
      </div>
    </div>
  );
}
