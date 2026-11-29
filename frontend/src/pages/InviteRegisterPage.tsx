import { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, User, UserCheck } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { IS_MOCK_MODE } from '@/services/api';

interface InviteRegisterPageProps {
  initialInviteCode?: string;
  onBackLogin: () => void;
}

export function InviteRegisterPage({ initialInviteCode = '', onBackLogin }: InviteRegisterPageProps) {
  const { registerInvite } = useAuth();
  const [inviteCode, setInviteCode] = useState(
    initialInviteCode || (IS_MOCK_MODE ? 'ST-GIADINH26' : '')
  );
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || !username.trim() || password.length < 4) {
      setError('Vui lòng nhập đầy đủ mã mời, tên đăng nhập và mật khẩu tối thiểu 4 ký tự.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await registerInvite({
        inviteCode: inviteCode.trim().toUpperCase(),
        displayName: displayName.trim() || username.trim(),
        username: username.trim().toLowerCase(),
        password,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đăng ký tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center bg-[var(--bg-base)] px-6 py-8 safe-top safe-bottom">
      <button
        type="button"
        onClick={onBackLogin}
        className="mb-5 flex w-fit items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-400"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại đăng nhập
      </button>

      <h1 className="text-xl font-extrabold">Tham gia bằng mã mời</h1>
      <p className="mt-1 mb-5 text-xs text-[var(--text-secondary)]">
        Ứng dụng nội bộ chỉ mở đăng ký cho người có mã mời do Admin cấp.
      </p>

      <form onSubmit={handleSubmit} className="space-y-3.5 rounded-3xl oled-card p-5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Mã mời nội bộ
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <KeyRound className="h-4 w-4 text-emerald-400" />
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="VD: ST-GIADINH26"
              className="w-full bg-transparent text-sm font-bold tracking-wider uppercase outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Tên hiển thị
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <UserCheck className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="VD: Minh Anh"
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Tên đăng nhập
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <User className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="VD: minhanh"
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Mật khẩu / Mã PIN
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <Lock className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 4 ký tự"
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98] disabled:opacity-50"
        >
          {submitting ? 'Đang kích hoạt...' : 'Tạo tài khoản & Vào app'}
        </button>
      </form>
    </div>
  );
}
