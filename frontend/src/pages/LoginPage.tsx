import { useState } from 'react';
import { Lock, ShieldCheck, Sparkles, User, UserPlus } from 'lucide-react';
import { useAuth } from '@/store/AuthContext';
import { IS_MOCK_MODE } from '@/services/api';

interface LoginPageProps {
  onGoRegister: () => void;
}

export function LoginPage({ onGoRegister }: LoginPageProps) {
  const { login } = useAuth();
  const [username, setUsername] = useState(IS_MOCK_MODE ? 'tung' : '');
  const [password, setPassword] = useState(IS_MOCK_MODE ? '123456' : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setSubmitting(true);
    setError(null);
    try {
      await login({ username: username.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setSubmitting(true);
    setError(null);
    try {
      await login({ username: u, password: p });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center bg-[var(--bg-base)] px-6 py-10 safe-top safe-bottom">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-400/20 to-sky-500/20 ring-1 ring-emerald-500/40">
          <Sparkles className="h-8 w-8 text-emerald-400" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Sổ Tiền</h1>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
          Quản lý chi tiêu nội bộ qua ảnh chụp màn hình giao dịch
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl oled-card p-5">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Tên đăng nhập
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <User className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập username..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
            Mật khẩu / Mã PIN
          </label>
          <div className="flex items-center gap-2.5 rounded-2xl oled-elevated px-3.5 py-3 focus-within:ring-2 focus-within:ring-emerald-500">
            <Lock className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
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
          className="w-full rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition-transform active:scale-[0.98] disabled:opacity-50"
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        <button
          type="button"
          onClick={onGoRegister}
          className="w-full flex items-center justify-center gap-2 rounded-2xl oled-elevated py-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-emerald-400"
        >
          <UserPlus className="h-4 w-4" />
          Có mã mời nội bộ? Tạo tài khoản ngay
        </button>
      </form>

      {IS_MOCK_MODE && (
        <div className="mt-5 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            Chế độ Demo Frontend (Chưa cần Backend)
          </div>
          <p className="mb-3 text-[11px] text-[var(--text-secondary)]">
            Bấm nhanh để trải nghiệm đầy đủ giao diện, quét bill mô phỏng và phân quyền:
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('tung', '123456')}
              className="rounded-xl oled-elevated px-3 py-2.5 text-left text-xs transition-colors hover:ring-1 hover:ring-emerald-500"
            >
              <p className="font-bold text-[var(--text-primary)]">👑 Admin (Tùng)</p>
              <p className="text-[10px] text-[var(--text-muted)]">Đủ quyền mời & sổ chung</p>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => quickLogin('linh', '123456')}
              className="rounded-xl oled-elevated px-3 py-2.5 text-left text-xs transition-colors hover:ring-1 hover:ring-emerald-500"
            >
              <p className="font-bold text-[var(--text-primary)]">👤 Thành viên (Linh)</p>
              <p className="text-[10px] text-[var(--text-muted)]">Sổ riêng + Sổ Gia Đình</p>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
