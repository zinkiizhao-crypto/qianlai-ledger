import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Category, Member, TxType } from '../types';
import { api } from '../api';
import { todayIso } from '../utils/format';

interface ParsedRow {
  localId: string;
  note: string;
  amountYuan: string;
  type: TxType;
  categoryId: string;
}

interface Props {
  open: boolean;
  categories: Category[];
  members: Member[];
  currentMemberId: string;
  onClose: () => void;
  onSaved: (count: number) => void;
}

export function ReceiptModal({
  open,
  categories,
  members,
  currentMemberId,
  onClose,
  onSaved,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rawText, setRawText] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [memberId, setMemberId] = useState(currentMemberId);
  const [rows, setRows] = useState<ParsedRow[]>([]);

  const expenseCats = categories.filter((c) => c.type === 'expense');

  useEffect(() => {
    if (!open) return;
    setPreviewUrl('');
    setScanning(false);
    setSaving(false);
    setError('');
    setRawText('');
    setShowRaw(false);
    setOccurredOn(todayIso());
    setMemberId(currentMemberId);
    setRows([]);
  }, [open, currentMemberId]);

  const resizeImageToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        const img = new Image();
        img.onerror = () => resolve(rawUrl);
        img.onload = () => {
          const maxW = 1080;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });

  const processFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件（PNG / JPG / WEBP）');
      return;
    }
    setError('');
    setScanning(true);
    setRows([]);
    setRawText('');

    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setPreviewUrl(dataUrl);
      const res = await api.parseReceipt(dataUrl);
      setRawText(res.rawText || '');
      if (res.date) setOccurredOn(res.date);
      if (res.items.length > 0) {
        setRows(
          res.items.map((item, idx) => ({
            localId: `${Date.now()}-${idx}`,
            note: item.note,
            amountYuan: (item.amountCents / 100).toFixed(2),
            type: item.type,
            categoryId: item.categoryId || expenseCats[0]?.id || '',
          }))
        );
      } else {
        setError('未识别到明确金额，你可以手动点「+ 补一条」或换一张更清晰的截图');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败');
    } finally {
      setScanning(false);
    }
  }, [expenseCats]);

  // Support Ctrl+V / Cmd+V paste image directly while modal is open
  useEffect(() => {
    if (!open) return;
    function onPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            processFile(file);
            break;
          }
        }
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, processFile]);

  if (!open) return null;

  function addEmptyRow() {
    setRows((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random()}`,
        note: '',
        amountYuan: '',
        type: 'expense',
        categoryId: expenseCats[0]?.id || '',
      },
    ]);
  }

  async function handleSaveAll() {
    setError('');
    const valid = rows.filter((r) => Number(r.amountYuan) > 0 && r.categoryId);
    if (valid.length === 0) {
      setError('请至少保留一条有效金额的记录');
      return;
    }
    setSaving(true);
    try {
      for (const r of valid) {
        await api.createTransaction({
          type: r.type,
          amountCents: Math.round(Number(r.amountYuan) * 100),
          categoryId: r.categoryId,
          memberId,
          occurredOn,
          note: r.note.trim(),
        });
      }
      onSaved(valid.length);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '入账失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Camera className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">截图识别记账</h2>
              <p className="text-[11px] text-slate-500">
                支持微信/支付宝账单、电商订单或购物小票截图（可直接 Cmd+V 粘贴）
              </p>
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

        {/* Upload / Drop Zone */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) processFile(f);
          }}
        />

        {!previewUrl ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) processFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 rounded-2xl p-8 text-center cursor-pointer transition"
          >
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
            <div className="text-sm font-semibold text-slate-700">
              点击上传截图，或直接拖拽 / Cmd+V 粘贴图片
            </div>
            <div className="text-xs text-slate-400 mt-1">
              本地 Vision OCR 自动提取商品名称、金额与匹配分类
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 mb-4">
            <div className="sm:col-span-4 bg-slate-50 rounded-2xl border border-slate-200/80 p-2 flex flex-col items-center justify-center">
              <img
                src={previewUrl}
                alt="截图预览"
                className="max-h-48 rounded-xl object-contain"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
              >
                重新上传截图
              </button>
            </div>

            <div className="sm:col-span-8 flex flex-col justify-between space-y-3">
              {scanning ? (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-xs text-slate-500 gap-2">
                  <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                  正在使用本地 Vision OCR 解析物品与金额...
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      识别结果（{rows.length} 条）
                    </div>
                    <div className="flex items-center gap-2">
                      {rawText && (
                        <button
                          type="button"
                          onClick={() => setShowRaw((s) => !s)}
                          className="text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showRaw ? '隐藏原文' : '查看识别原文'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={addEmptyRow}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        补一条
                      </button>
                    </div>
                  </div>

                  {showRaw && (
                    <pre className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl p-2.5 max-h-24 overflow-y-auto whitespace-pre-wrap">
                      {rawText}
                    </pre>
                  )}

                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {rows.map((row) => (
                      <div
                        key={row.localId}
                        className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-wrap sm:flex-nowrap items-center gap-2"
                      >
                        <input
                          type="text"
                          placeholder="物品/商户备注"
                          value={row.note}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.localId === row.localId ? { ...r, note: e.target.value } : r
                              )
                            )
                          }
                          className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-blue-500"
                        />
                        <div className="flex items-center gap-1 w-24 shrink-0">
                          <span className="text-xs text-slate-400">¥</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={row.amountYuan}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.localId === row.localId
                                    ? { ...r, amountYuan: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums focus:outline-none focus:border-blue-500"
                          />
                        </div>
                        <select
                          value={row.categoryId}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.localId === row.localId
                                  ? { ...r, categoryId: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs max-w-[120px]"
                        >
                          {expenseCats.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) => prev.filter((r) => r.localId !== row.localId))
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <select
                      value={memberId}
                      onChange={(e) => setMemberId(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          成员：{m.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={occurredOn}
                      onChange={(e) => setOccurredOn(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2 mb-3">
            {error}
          </div>
        )}

        {previewUrl && !scanning && (
          <button
            type="button"
            disabled={saving || rows.length === 0}
            onClick={handleSaveAll}
            className="w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            {saving ? '入账中...' : `确认自动入账（${rows.length} 笔）`}
          </button>
        )}
      </div>
    </div>
  );
}
