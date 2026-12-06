import { useState, useEffect } from 'react';
import { X, Calendar, User } from 'lucide-react';
import type { Category, Member, Transaction, TxType } from '../types';
import { api } from '../api';
import { todayIso } from '../utils/format';

interface Props {
  open: boolean;
  editing: Transaction | null;
  initialCategoryId?: string;
  recentTransactions?: Transaction[];
  categories: Category[];
  members: Member[];
  currentMemberId: string;
  onClose: () => void;
  onSaved: () => void;
}

const QUICK_AMOUNTS = [20, 50, 100, 200, 500];

function offsetIsoDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function TxModal({
  open,
  editing,
  initialCategoryId,
  recentTransactions = [],
  categories,
  members,
  currentMemberId,
  onClose,
  onSaved,
}: Props) {
  const [type, setType] = useState<TxType>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [memberId, setMemberId] = useState(currentMemberId);
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [isFixed, setIsFixed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setType(editing.type);
      setAmount((editing.amountCents / 100).toFixed(2));
      setCategoryId(editing.category.id);
      setMemberId(editing.member.id);
      setOccurredOn(editing.occurredOn);
      setNote(editing.note);
      setIsFixed(Boolean(editing.isFixed));
    } else {
      setType('expense');
      setAmount('');
      const firstExp = categories.find((c) => c.type === 'expense');
      setCategoryId(initialCategoryId || firstExp?.id || '');
      setMemberId(currentMemberId);
      setOccurredOn(todayIso());
      setNote('');
      setIsFixed(false);
    }
  }, [open, editing, initialCategoryId, categories, currentMemberId]);

  useEffect(() => {
    if (!open) return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id || '');
    }
  }, [type, open, filteredCategories, categoryId]);

  if (!open) return null;

  const today = offsetIsoDate(0);
  const yesterday = offsetIsoDate(-1);

  async function submitTx(keepOpen: boolean) {
    setError('');
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('请输入大于 0 的金额');
      return;
    }
    const amountCents = Math.round(num * 100);
    setSaving(true);
    try {
      if (editing) {
        await api.updateTransaction(editing.id, {
          type,
          amountCents,
          categoryId,
          memberId,
          occurredOn,
          note,
          isFixed: type === 'expense' ? isFixed : false,
        });
      } else {
        await api.createTransaction({
          type,
          amountCents,
          categoryId,
          memberId,
          occurredOn,
          note,
          isFixed: type === 'expense' ? isFixed : false,
        });
      }
      onSaved();
      if (keepOpen && !editing) {
        setAmount('');
        setNote('');
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitTx(false);
  }

  const quickTemplates = !editing
    ? recentTransactions
        .filter((t) => t.type === 'expense')
        .filter(
          (t, idx, arr) =>
            arr.findIndex(
              (x) =>
                x.category.id === t.category.id &&
                x.amountCents === t.amountCents &&
                x.note === t.note
            ) === idx
        )
        .slice(0, 4)
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">
              {editing ? '编辑账单' : '记一笔'}
            </h2>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl text-xs font-medium">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  type === 'expense'
                    ? 'bg-rose-500 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                支出
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  type === 'income'
                    ? 'bg-emerald-500 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                收入
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount Input + Quick Chips */}
          <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80">
            <div className="flex items-baseline gap-2">
              <span
                className={`text-2xl font-bold ${
                  type === 'expense' ? 'text-rose-500' : 'text-emerald-600'
                }`}
              >
                ¥
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                autoFocus
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full text-3xl font-bold text-slate-900 bg-transparent tabular-nums focus:outline-none"
              />
            </div>
            {!editing && (
              <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-200/60">
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAmount(String(val))}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-600 tabular-nums cursor-pointer transition"
                  >
                    ¥{val}
                  </button>
                ))}
                {quickTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setType(tpl.type);
                      setAmount((tpl.amountCents / 100).toFixed(2));
                      setCategoryId(tpl.category.id);
                      setNote(tpl.note);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200/70 text-[11px] font-medium text-blue-700 tabular-nums cursor-pointer transition truncate max-w-[140px]"
                    title={`一键填入：${tpl.category.name} ¥${(tpl.amountCents / 100).toFixed(0)} ${tpl.note}`}
                  >
                    {tpl.category.name} ¥{(tpl.amountCents / 100).toFixed(0)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Categories */}
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">选择分类</label>
            {type === 'expense' ? (
              <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                <div className="flex flex-wrap gap-1.5">
                  {filteredCategories
                    .filter((c) => c.groupName !== 'parenting' && c.groupName !== 'renovation')
                    .map((cat) => {
                      const active = cat.id === categoryId;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryId(cat.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </button>
                      );
                    })}
                </div>
                {filteredCategories.some((c) => c.groupName === 'parenting') && (
                  <div className="p-2.5 rounded-2xl bg-pink-50/50 border border-pink-100">
                    <div className="text-[11px] font-semibold text-pink-700 mb-1.5">
                      育儿专属支出
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filteredCategories
                        .filter((c) => c.groupName === 'parenting')
                        .map((cat) => {
                          const active = cat.id === categoryId;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCategoryId(cat.id)}
                              className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                                active
                                  ? 'bg-pink-600 text-white border-pink-600 shadow-2xs'
                                  : 'bg-white text-slate-700 border-pink-200/80 hover:border-pink-300'
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              {cat.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
                {filteredCategories.some((c) => c.groupName === 'renovation') && (
                  <div className="p-2.5 rounded-2xl bg-amber-50/50 border border-amber-100">
                    <div className="text-[11px] font-semibold text-amber-800 mb-1.5">
                      新家装修支出
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filteredCategories
                        .filter((c) => c.groupName === 'renovation')
                        .map((cat) => {
                          const active = cat.id === categoryId;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCategoryId(cat.id)}
                              className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                                active
                                  ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                                  : 'bg-white text-slate-700 border-amber-200/80 hover:border-amber-300'
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: cat.color }}
                              />
                              {cat.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredCategories.map((cat) => {
                  const active = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Member & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3 h-3" /> 成员
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMemberId(m.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                      memberId === m.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: m.avatarColor }}
                    />
                    {m.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> 日期
                </span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOccurredOn(today)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    occurredOn === today
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  今天
                </button>
                <button
                  type="button"
                  onClick={() => setOccurredOn(yesterday)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    occurredOn === yesterday
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  昨天
                </button>
                <input
                  type="date"
                  required
                  value={occurredOn}
                  onChange={(e) => setOccurredOn(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div>
            <input
              type="text"
              maxLength={200}
              placeholder="添加备注（例如：周末超市采购、宝宝奶粉...）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
            />
          </div>

          {type === 'expense' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={isFixed}
                onChange={(e) => setIsFixed(e.target.checked)}
                className="rounded border-slate-300"
              />
              标记为「固定刚性支出」（如房贷、车贷、车位费、水电燃气）
            </label>
          )}

          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex gap-2.5">
            {!editing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => submitTx(true)}
                className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                保存并再记一笔
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-semibold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              {saving ? '保存中...' : editing ? '保存修改' : '确认记账'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
