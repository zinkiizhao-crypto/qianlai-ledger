import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { Category, CategoryGroup, TxType } from '../types';
import { api } from '../api';

interface Props {
  open: boolean;
  categories: Category[];
  onClose: () => void;
  onChanged: () => void;
}

const PRESET_COLORS = [
  '#4f46e5',
  '#2563eb',
  '#0891b2',
  '#10b981',
  '#eab308',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
];

export function CategoryModal({ open, categories, onClose, onChanged }: Props) {
  const [type, setType] = useState<TxType>('expense');
  const [name, setName] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [groupName, setGroupName] = useState<CategoryGroup>('general');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const list = categories.filter((c) => c.type === type);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.createCategory({
        name: name.trim(),
        type,
        color,
        groupName: type === 'expense' ? groupName : 'general',
      });
      setName('');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: Category) {
    setError('');
    try {
      await api.deleteCategory(cat.id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">收支分类管理</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium mb-4">
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`py-2 rounded-lg transition cursor-pointer ${
              type === 'expense' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            支出分类
          </button>
          <button
            type="button"
            onClick={() => setType('income')}
            className={`py-2 rounded-lg transition cursor-pointer ${
              type === 'income' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            收入分类
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mb-5">
          {list.map((cat) => (
            <div
              key={cat.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
              <span>{cat.name}</span>
              {cat.groupName === 'parenting' && (
                <span className="px-1 py-0.2 rounded bg-pink-100 text-pink-700 text-[10px]">
                  育儿
                </span>
              )}
              {cat.groupName === 'renovation' && (
                <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[10px]">
                  装修
                </span>
              )}
              {!cat.isDefault && (
                <button
                  type="button"
                  onClick={() => handleDelete(cat)}
                  className="text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
                  title="删除自定义分类"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAdd} className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
          <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            新增{type === 'expense' ? '支出' : '收入'}分类
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              maxLength={16}
              placeholder="输入分类名称（如：宠物、保险）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              添加
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500">颜色：</span>
            {PRESET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-5 h-5 rounded-full cursor-pointer transition ${
                  color === c ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          {type === 'expense' && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>归属板块：</span>
              {[
                { id: 'general', label: '日常/固定' },
                { id: 'parenting', label: '育儿支出' },
                { id: 'renovation', label: '新家装修' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupName(g.id as CategoryGroup)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition ${
                    groupName === g.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          )}
          {error && (
            <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2">
              {error}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
