import { Copy, Download, Printer, Share2, Shield, Users, X } from 'lucide-react';
import type { Family, Member } from '../types';
import { formatMonthLabel } from '../utils/format';

interface Props {
  open: boolean;
  family: Family;
  members: Member[];
  currentMemberId: string;
  month: string;
  exportUrl: string;
  onCopyInvite: () => void;
  onClose: () => void;
}

export function FamilyModal({
  open,
  family,
  members,
  currentMemberId,
  month,
  exportUrl,
  onCopyInvite,
  onClose,
}: Props) {
  if (!open) return null;

  function handlePrint() {
    onClose();
    setTimeout(() => {
      window.print();
    }, 150);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="animate-modal-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-6 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">{family.name}</h2>
              <p className="text-xs text-slate-500">共 {members.length} 位家庭成员</p>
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

        {/* Invite Box */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 mb-5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
              <Share2 className="w-3 h-3" />
              家庭邀请码（家人加入时填写）
            </div>
            <div className="text-xl font-bold font-mono tracking-widest text-slate-900 mt-0.5">
              {family.inviteCode}
            </div>
          </div>
          <button
            type="button"
            onClick={onCopyInvite}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition"
          >
            <Copy className="w-3.5 h-3.5" />
            复制邀请码
          </button>
        </div>

        {/* Members List */}
        <div className="mb-5">
          <div className="text-xs font-semibold text-slate-600 mb-2.5">家庭成员列表</div>
          <div className="space-y-2">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.name.slice(0, 1)}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      {m.name}
                      {m.id === currentMemberId && (
                        <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-600 text-[10px]">
                          当前登录
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  {m.role === 'admin' && <Shield className="w-3 h-3 text-amber-500" />}
                  {m.role === 'admin' ? '创建者' : '成员'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Export & Print Tools */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer transition"
          >
            <Printer className="w-3.5 h-3.5" />
            打印 / PDF 月报
          </button>
          <a
            href={exportUrl}
            download
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            导出 {formatMonthLabel(month)} CSV
          </a>
        </div>
      </div>
    </div>
  );
}
