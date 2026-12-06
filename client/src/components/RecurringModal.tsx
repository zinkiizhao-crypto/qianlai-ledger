import { useState, useEffect } from 'react';
import { Trash2, Plus, X } from 'lucide-react';
import type { Category, Member, RecurringBill } from '../types';
import { api } from '../api';
import { formatYuan } from '../utils/format';

interface Props {
  open: boolean;
  bills: RecurringBill[];
  categories: Category[];
  members: Member[];
  currentMemberId: string;
  onClose: () => void;
  onChanged: () => void;
}

export function RecurringModal({
  open,
  bills,
  categories,
  members,
  currentMemberId,
  onClose,
  onChanged,
}: Props) {
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [categoryId, setCategoryId] = useState('');
  const [memberId, setMemberId] = useState(currentMemberId);
  const [isVariable, setIsVariable] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setName('');
    setAmount('');
    setDayOfMonth('1');
    setCategoryId(expenseCategories[0]?.id || '');
    setMemberId(currentMemberId);
    setIsVariable(false);
    setNote('');
  }, [open, currentMemberId]);

  if (!open) return null;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('请输入大于 0 的金额');
      return;
    }
    setSaving(true);
    try {
      await api.createRecurring({
        name,
        amountCents: Math.round(num * 100),
        dayOfMonth: Number(dayOfMonth),
        categoryId,
        memberId,
        isVariable,
        note,
      });
      setName('');
      setAmount('');
      setNote('');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('确定删除这项固定账单吗？（已生成的历史流水不会受影响）')) return;
    await api.deleteRecurring(id);
    onChanged();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">固定周期账单管理</h2>
            <p className="text-xs text-slate-500">
              配置房贷、车贷、车位费、水电燃气等每月固定项目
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

        {/* Existing bills */}
        <div className="space-y-2 mb-6">
          {bills.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center bg-slate-50 rounded-2xl">
              暂无固定账单，请在下方添加
            </div>
          ) : (
            bills.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200/80 bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: b.category.color }}
                    />
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {b.name}
                    </span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-200/70 text-slate-600">
                      每月 {b.dayOfMonth} 日
                    </span>
                    {b.isVariable && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700">
                        浮动金额
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {b.category.name} · {b.member.name}
                    {b.note ? ` · ${b.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-slate-900">
                    {formatYuan(b.amountCents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(b.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add form */}
        <form onSubmit={handleAdd} className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            添加固定账单
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              placeholder="名称（如：房贷）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
            />
            <input
              type="number"
              required
              step="0.01"
              min="0.01"
              placeholder="默认金额（元）"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
            />
            <select
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  每月 {d} 日扣款
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  分类：{c.name}
                </option>
              ))}
            </select>
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  责任成员：{m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={isVariable}
                onChange={(e) => setIsVariable(e.target.checked)}
                className="rounded border-slate-300"
              />
              每月金额会浮动（如水电燃气，入账时可微调）
            </label>
            <input
              type="text"
              placeholder="备注（可选）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs sm:w-44"
            />
          </div>

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
          >
            {saving ? '添加中...' : '添加到固定账单'}
          </button>
        </form>
      </div>
    </div>
  );
}
