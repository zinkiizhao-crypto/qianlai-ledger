import { useState } from 'react';
import type { AnalyticsSummary } from '../types';
import { formatYuan } from '../utils/format';

function formatCompactYuan(cents: number): string {
  const yuan = cents / 100;
  if (yuan >= 10000) return `¥${(yuan / 10000).toFixed(1)}w`;
  if (yuan >= 1000) return `¥${(yuan / 1000).toFixed(0)}k`;
  return `¥${yuan.toFixed(0)}`;
}

export function CategoryDonut({
  items,
  totalCents,
  onSelectCategory,
}: {
  items: AnalyticsSummary['byCategory'];
  totalCents: number;
  onSelectCategory?: (categoryId: string) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const expenses = items.filter((i) => i.type === 'expense');

  if (expenses.length === 0 || totalCents === 0) {
    return (
      <div className="h-52 flex flex-col items-center justify-center text-sm text-slate-400">
        <div className="w-16 h-16 rounded-full border-4 border-slate-100 mb-2" />
        本月暂无支出数据
      </div>
    );
  }

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeItem = hoveredId ? expenses.find((e) => e.categoryId === hoveredId) : null;
  const activePct = activeItem
    ? Math.round((activeItem.totalCents / totalCents) * 1000) / 10
    : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="16"
          />
          {expenses.map((item) => {
            const pct = item.totalCents / totalCents;
            const dash = pct * circumference;
            const isActive = hoveredId === item.categoryId;
            const isDimmed = hoveredId !== null && !isActive;
            const seg = (
              <circle
                key={item.categoryId}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth={isActive ? '20' : '16'}
                strokeDasharray={`${Math.max(dash - 2, 0)} ${circumference}`}
                strokeDashoffset={-offset}
                opacity={isDimmed ? 0.25 : 1}
                className="transition-all duration-200 cursor-pointer"
                onMouseEnter={() => setHoveredId(item.categoryId)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectCategory?.(item.categoryId)}
              />
            );
            offset += dash;
            return seg;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-5">
          <span className="text-[11px] font-medium text-slate-400 truncate max-w-full">
            {activeItem ? activeItem.name : '本月总支出'}
          </span>
          <span className="text-base font-bold text-slate-900 tabular-nums tracking-tight mt-0.5">
            {formatYuan(activeItem ? activeItem.totalCents : totalCents)}
          </span>
          {activePct !== null && (
            <span className="text-[11px] font-semibold text-slate-600 tabular-nums mt-0.5">
              占 {activePct}%
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 w-full space-y-1.5 max-h-52 overflow-y-auto pr-1">
        {expenses.map((item) => {
          const pct = Math.round((item.totalCents / totalCents) * 1000) / 10;
          const isActive = hoveredId === item.categoryId;
          return (
            <button
              key={item.categoryId}
              type="button"
              onMouseEnter={() => setHoveredId(item.categoryId)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectCategory?.(item.categoryId)}
              className={`w-full text-left px-2.5 py-1.5 rounded-xl transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15 ${
                isActive ? 'bg-slate-100/90' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-slate-800 font-medium truncate">{item.name}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{pct}%</span>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums shrink-0 ml-2">
                  {formatYuan(item.totalCents)}
                </span>
              </div>
              <div className="mt-1.5 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(2, pct)}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TrendBarChart({
  trend,
  activeMonth,
  onSelectMonth,
}: {
  trend: AnalyticsSummary['trend'];
  activeMonth?: string;
  onSelectMonth?: (month: string) => void;
}) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const maxVal = Math.max(
    ...trend.flatMap((t) => [t.incomeCents, t.expenseCents]),
    10000
  );

  const hoveredItem = hoveredMonth ? trend.find((t) => t.month === hoveredMonth) : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500 min-h-[22px]">
        {hoveredItem ? (
          <div className="text-[11px] font-medium text-slate-700 tabular-nums flex items-center gap-2.5 bg-slate-50 px-2.5 py-0.5 rounded-lg border border-slate-200/70">
            <span className="font-bold text-slate-900">
              {Number(hoveredItem.month.split('-')[1])}月
            </span>
            <span className="text-emerald-600">收 {formatYuan(hoveredItem.incomeCents)}</span>
            <span className="text-rose-600">支 {formatYuan(hoveredItem.expenseCents)}</span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">悬停查看明细 · 点击柱体切换月份</span>
        )}
        <div className="flex items-center gap-3 shrink-0 text-[11px]">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-emerald-500" />
            收入
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-slate-900" />
            支出
          </span>
        </div>
      </div>

      <div className="relative h-48 pt-4 flex gap-2">
        {/* Y-Axis Scale Labels */}
        <div className="flex flex-col justify-between pb-6 text-[10px] text-slate-400 tabular-nums text-right pr-1 select-none w-9 shrink-0">
          <span>{formatCompactYuan(maxVal)}</span>
          <span>{formatCompactYuan(maxVal / 2)}</span>
          <span>¥0</span>
        </div>

        {/* Plot Area */}
        <div className="relative flex-1 h-full">
          <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between pointer-events-none">
            <div className="border-t border-dashed border-slate-200/70 w-full" />
            <div className="border-t border-dashed border-slate-200/70 w-full" />
            <div className="border-t border-slate-200 w-full" />
          </div>

          <div className="relative grid grid-cols-6 gap-2 sm:gap-3 items-end h-full">
            {trend.map((t) => {
              const incH = Math.max(4, Math.round((t.incomeCents / maxVal) * 100));
              const expH = Math.max(4, Math.round((t.expenseCents / maxVal) * 100));
              const label = `${Number(t.month.split('-')[1])}月`;
              const isSelected = t.month === activeMonth;
              const isHovered = t.month === hoveredMonth;

              return (
                <button
                  key={t.month}
                  type="button"
                  onMouseEnter={() => setHoveredMonth(t.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  onClick={() => onSelectMonth?.(t.month)}
                  className={`flex flex-col items-center h-full justify-end gap-1.5 rounded-xl px-1 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15 ${
                    isHovered ? 'bg-slate-50/90' : ''
                  }`}
                >
                  <div className="flex items-end gap-1 sm:gap-1.5 w-full justify-center flex-1 pb-0.5">
                    <div
                      className="w-2.5 sm:w-3.5 bg-emerald-500/90 hover:bg-emerald-500 rounded-t-md transition-all duration-300"
                      style={{ height: `${t.incomeCents > 0 ? incH : 2}%` }}
                    />
                    <div
                      className="w-2.5 sm:w-3.5 bg-slate-900/85 hover:bg-slate-900 rounded-t-md transition-all duration-300"
                      style={{ height: `${t.expenseCents > 0 ? expH : 2}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md ${
                      isSelected
                        ? 'bg-slate-900 text-white font-semibold'
                        : 'text-slate-500'
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
