import { useState } from 'react';
import {
  Wallet,
  Users,
  KeyRound,
  CalendarClock,
  Baby,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api, setStoredToken, type AuthResponse } from '../api';

interface Props {
  onSuccess: (auth: AuthResponse) => void;
}

type Mode = 'login' | 'register' | 'join';

export function AuthScreen({ onSuccess }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [account, setAccount] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [memberName, setMemberName] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let res: AuthResponse;
      if (mode === 'register') {
        res = await api.createFamily({
          account,
          pin,
          memberName: memberName || undefined,
          familyName: familyName || undefined,
        });
      } else if (mode === 'join') {
        res = await api.joinFamily({
          inviteCode,
          account,
          pin,
          memberName: memberName || undefined,
        });
      } else {
        res = await api.login({ account, pin });
      }
      setStoredToken(res.token);
      onSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-[28px] shadow-[0_20px_60px_-15px_rgba(15,23,42,0.08)] border border-slate-200/80 overflow-hidden">
        {/* Left Editorial Brand Panel */}
        <div className="lg:col-span-5 bg-slate-50/80 border-b lg:border-b-0 lg:border-r border-slate-200/70 p-7 sm:p-9 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 mb-8">
              <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                <Wallet className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold text-slate-900 tracking-tight">钱来</div>
                <div className="text-[11px] font-medium text-slate-400">
                  QianLai · 家庭共享账本
                </div>
              </div>
            </div>

            <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 leading-snug tracking-tight">
              把每一笔家庭收支，
              <br />
              理得清清楚楚。
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-3 leading-relaxed">
              专为家庭设计的共享账本：日常消费、固定账单、育儿专账、新家装修与截图自动记账，一处掌控。
            </p>

            <div className="mt-7 space-y-3.5">
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 text-indigo-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <CalendarClock className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-800">固定账单不遗漏</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    房贷、车贷、车位、水电燃气按月追踪，一键入账
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 text-pink-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <Baby className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-800">育儿 & 装修专账核算</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    育儿花费与新家装修独立专栏，清晰掌握大项开支
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slate-800">多成员协同 & 截图记账</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    上传小票截图自动识别物品与金额，支持随时导出
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="hidden lg:block pt-8 text-[11px] text-slate-400">
            本地 SQLite 安全存储 · 家庭多成员实时共享
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-center">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              {mode === 'login'
                ? '登录钱来账本'
                : mode === 'register'
                ? '注册账号并创建家庭账本'
                : '使用邀请码加入家庭'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'login'
                ? '输入已注册的账号和密码登录'
                : mode === 'register'
                ? '创建你的专属家庭账本，注册后可生成邀请码分享给家人'
                : '输入家人分享的 6 位邀请码，加入同一个共享账本'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 bg-slate-100/90 p-1 rounded-xl mb-5 text-xs font-medium">
            {[
              { id: 'login', label: '账号登录' },
              { id: 'register', label: '注册账号' },
              { id: 'join', label: '邀请码加入' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id as Mode);
                  setError('');
                }}
                className={`py-2 rounded-lg transition cursor-pointer ${
                  mode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'join' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">家庭邀请码</label>
                <input
                  type="text"
                  required
                  placeholder="请输入 6 位家庭邀请码"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm uppercase tracking-wider font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">账号</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="请输入账号（如手机号或用户名）"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
                />
              </div>
            </div>

            {mode !== 'login' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    成员昵称（选填）
                  </label>
                  <input
                    type="text"
                    placeholder="默认同账号（如：爸爸）"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
                  />
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      家庭名称（选填）
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="默认「我的家」"
                        value={familyName}
                        onChange={(e) => setFamilyName(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                密码（4位以上）
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={4}
                  placeholder="请输入密码（内置万能密码 0000）"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/15 focus:border-blue-500 transition"
                />
              </div>
            </div>

            {error && (
              <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-3.5 py-2.5">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-semibold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              {loading
                ? '处理中...'
                : mode === 'register'
                ? '注册并进入账本'
                : mode === 'join'
                ? '加入家庭账本'
                : '登录'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
