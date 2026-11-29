import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  QrCode,
  RotateCcw,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  UserX,
  UserCheck,
  X,
} from 'lucide-react';
import type { InviteItem, UserProfile } from '@shared/api-contract';
import { api, API_BASE_URL, IS_MOCK_MODE } from '@/services/api';
import { resetMockDb } from '@/services/mockApi';
import { useAuth } from '@/store/AuthContext';
import { useLedger } from '@/store/LedgerContext';
import { useTheme } from '@/store/ThemeContext';
import { QrCodeSvg } from '@/components/QrCodeSvg';

export function SettingsPage() {
  const { user, updateProfile, logout } = useAuth();
  const { ledgers, refreshAll } = useLedger();
  const { theme, toggleTheme } = useTheme();

  const [hintsInput, setHintsInput] = useState((user?.ownAccountHints ?? []).join(', '));
  const [savedHints, setSavedHints] = useState(false);

  // Admin state
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [targetLedgerId, setTargetLedgerId] = useState<string>('');
  const [maxUses, setMaxUses] = useState(1);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrInvite, setQrInvite] = useState<InviteItem | null>(null);

  const sharedLedgers = ledgers.filter((l) => l.type === 'shared');

  const loadAdminData = async () => {
    if (user?.role !== 'admin') return;
    const [invList, userList] = await Promise.all([api.getInvites(), api.getAdminUsers()]);
    setInvites(invList);
    setUsers(userList);
  };

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const handleSaveHints = async () => {
    const hints = hintsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await updateProfile({ ownAccountHints: hints });
    setSavedHints(true);
    setTimeout(() => setSavedHints(false), 1800);
  };

  const handleCreateInvite = async () => {
    setCreatingInvite(true);
    try {
      await api.createInvite({
        targetLedgerId: targetLedgerId || null,
        maxUses,
        expiresInHours: 72,
      });
      await loadAdminData();
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async (code: string) => {
    const url = `${window.location.origin}/?invite=${code}`;
    try {
      await navigator.clipboard.writeText(`${code} (${url})`);
    } catch {
      // fallback
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleDeleteInvite = async (code: string) => {
    await api.deleteInvite(code);
    await loadAdminData();
  };

  const handleToggleUserStatus = async (target: UserProfile) => {
    const nextStatus = target.status === 'active' ? 'revoked' : 'active';
    await api.updateUserStatus(target.id, nextStatus);
    await loadAdminData();
  };

  const handleResetDemo = async () => {
    resetMockDb();
    await refreshAll();
    await loadAdminData();
  };

  return (
    <div className="space-y-4">
      {/* Hồ sơ & Theme OLED */}
      <section className="rounded-3xl oled-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-base font-extrabold">{user?.displayName}</p>
            <p className="text-xs text-[var(--text-muted)]">
              @{user?.username} · {user?.role === 'admin' ? '👑 Quản trị viên' : '👤 Thành viên'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 rounded-2xl oled-elevated px-3.5 py-2 text-xs font-semibold"
          >
            {theme === 'dark' ? (
              <>
                <Moon className="h-4 w-4 text-emerald-400" />
                Dark OLED
              </>
            ) : (
              <>
                <Sun className="h-4 w-4 text-amber-500" />
                Sáng
              </>
            )}
          </button>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-3">
          <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
            Tên / STK bản thân (để AI lọc chuyển khoản nội bộ)
          </label>
          <p className="mb-2 text-[11px] text-[var(--text-muted)]">
            Cách nhau bằng dấu phẩy. Khi bạn tự chuyển giữa các ngân hàng của chính mình, AI sẽ đánh dấu Nội bộ.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={hintsInput}
              onChange={(e) => setHintsInput(e.target.value)}
              placeholder="VD: NGUYEN VAN TUNG, TCB 1903..."
              className="flex-1 rounded-xl oled-elevated px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={handleSaveHints}
              className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950"
            >
              {savedHints ? <Check className="h-4 w-4" /> : 'Lưu'}
            </button>
          </div>
        </div>
      </section>

      {/* Hướng dẫn Share ảnh trên Android */}
      <section className="rounded-3xl oled-card p-4 space-y-2">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold">Mẹo dùng nhanh trên Android</h2>
        </div>
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Sau khi đóng gói file <strong>.apk</strong> bằng Capacitor, bạn chỉ cần chụp màn hình chuyển khoản ở app ngân hàng → bấm <strong>Chia sẻ (Share)</strong> → chọn <strong>Sổ Tiền</strong> để ảnh mở thẳng vào màn hình đọc AI.
        </p>
        <div className="rounded-xl oled-elevated px-3 py-2 text-[11px] text-[var(--text-muted)]">
          Chế độ kết nối:{' '}
          <strong className={IS_MOCK_MODE ? 'text-amber-400' : 'text-emerald-400'}>
            {IS_MOCK_MODE ? 'Mock Local (chờ ghép Backend Codex)' : API_BASE_URL}
          </strong>
        </div>
      </section>

      {/* Khu vực Quản trị Admin (Mã mời & Thành viên) */}
      {user?.role === 'admin' && (
        <section className="rounded-3xl oled-card p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-bold">Quản trị nội bộ (Admin)</h2>
          </div>

          {/* Tạo mã mời mới */}
          <div className="space-y-2.5 rounded-2xl oled-elevated p-3.5">
            <p className="text-xs font-bold">Tạo mã / link mời thành viên mới</p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={targetLedgerId}
                onChange={(e) => setTargetLedgerId(e.target.value)}
                className="rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 text-xs outline-none ring-1 ring-[var(--border-subtle)]"
              >
                <option value="">Chỉ tạo sổ cá nhân</option>
                {sharedLedgers.map((l) => (
                  <option key={l.id} value={l.id}>
                    Vào sổ: {l.name}
                  </option>
                ))}
              </select>
              <select
                value={maxUses}
                onChange={(e) => setMaxUses(Number(e.target.value))}
                className="rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 text-xs outline-none ring-1 ring-[var(--border-subtle)]"
              >
                <option value={1}>Tối đa 1 người</option>
                <option value={3}>Tối đa 3 người</option>
                <option value={5}>Tối đa 5 người</option>
              </select>
            </div>
            <button
              type="button"
              disabled={creatingInvite}
              onClick={handleCreateInvite}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950"
            >
              <Plus className="h-4 w-4" />
              {creatingInvite ? 'Đang tạo mã...' : 'Tạo mã mời (hạn 72 giờ)'}
            </button>
          </div>

          {/* Danh sách mã mời đang hoạt động */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Mã mời đang có ({invites.length})
            </p>
            {invites.map((inv) => (
              <div
                key={inv.code}
                className="flex items-center justify-between gap-2 rounded-2xl oled-elevated px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="font-mono text-xs font-bold tracking-wider">{inv.code}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                    Đã dùng {inv.usedCount}/{inv.maxUses} ·{' '}
                    {inv.targetLedgerName ? `Vào ${inv.targetLedgerName}` : 'Sổ riêng'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setQrInvite(inv)}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-white/10"
                    title="Hiện mã QR"
                  >
                    <QrCode className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(inv.code)}
                    className="rounded-lg p-1.5 text-emerald-400 hover:bg-white/10"
                    title="Sao chép mã & link"
                  >
                    {copiedCode === inv.code ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteInvite(inv.code)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-white/10"
                    title="Hủy mã mời"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Danh sách thành viên */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Thành viên đã cấp quyền ({users.length})
            </p>
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-2xl oled-elevated px-3 py-2.5"
              >
                <div>
                  <p className="text-xs font-bold">
                    {u.displayName}{' '}
                    <span className="font-normal text-[var(--text-muted)]">(@{u.username})</span>
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {u.role === 'admin' ? 'Admin' : 'Thành viên'} ·{' '}
                    <span className={u.status === 'active' ? 'text-emerald-400' : 'text-rose-400'}>
                      {u.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}
                    </span>
                  </p>
                </div>
                {u.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => handleToggleUserStatus(u)}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${
                      u.status === 'active'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {u.status === 'active' ? (
                      <>
                        <UserX className="h-3.5 w-3.5" /> Khóa
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" /> Mở lại
                      </>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tác vụ hệ thống */}
      <div className="space-y-2.5">
        {IS_MOCK_MODE && (
          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full flex items-center justify-center gap-2 rounded-2xl oled-card py-3 text-xs font-semibold text-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            Khôi phục dữ liệu Demo ban đầu
          </button>
        )}

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3.5 text-sm font-bold text-rose-400 active:scale-[0.98]"
        >
          <LogOut className="h-4 w-4" />
          Đăng xuất
        </button>
      </div>

      {/* Modal QR mã mời */}
      {qrInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 text-center">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">Mã QR mời thành viên</h3>
              <button
                type="button"
                onClick={() => setQrInvite(null)}
                className="rounded-full p-1 text-[var(--text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="my-3 flex justify-center">
              <QrCodeSvg value={`${window.location.origin}/?invite=${qrInvite.code}`} size={180} />
            </div>
            <p className="font-mono text-base font-extrabold tracking-widest text-emerald-400">
              {qrInvite.code}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {qrInvite.targetLedgerName
                ? `Mời trực tiếp vào: ${qrInvite.targetLedgerName}`
                : 'Cấp quyền dùng Sổ Tiền độc lập'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
