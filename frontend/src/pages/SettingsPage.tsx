import { useEffect, useRef, useState } from 'react';
import { Check, Download, Moon, RefreshCw, Smartphone, Sun, Trash2, Upload } from 'lucide-react';
import { api, API_BASE_URL } from '@/services/api';
import { useLedger } from '@/store/LedgerContext';
import { useTheme } from '@/store/ThemeContext';
import { APP_VERSION, checkForAppUpdate, type UpdateCheckResult } from '@/lib/appUpdater';
import { UpdateModal } from '@/components/UpdateModal';

export function SettingsPage() {
  const { refreshAll } = useLedger();
  const { theme, toggleTheme } = useTheme();

  const [hintsInput, setHintsInput] = useState('');
  const [savedHints, setSavedHints] = useState(false);
  const [dataMsg, setDataMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(0);
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [showUpdate, setShowUpdate] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getSettings().then((s) => setHintsInput(s.ownAccountHints.join(', ')));
  }, []);

  const handleSaveHints = async () => {
    const hints = hintsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await api.updateSettings({ ownAccountHints: hints });
    setSavedHints(true);
    setTimeout(() => setSavedHints(false), 1800);
  };

  const handleExport = async () => {
    const payload = await api.exportBackupJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `sotien-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setDataMsg({
      ok: true,
      text: `Đã xuất ${payload.ledgers.length} sổ, ${payload.transactions.length} giao dịch.`,
    });
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!window.confirm('Khôi phục sẽ GHI ĐÈ toàn bộ dữ liệu hiện tại trên máy. Tiếp tục?')) return;
      const res = await api.importBackupJson(raw);
      await refreshAll();
      const s = await api.getSettings();
      setHintsInput(s.ownAccountHints.join(', '));
      setDataMsg({ ok: true, text: `Đã khôi phục ${res.ledgerCount} sổ, ${res.transactionCount} giao dịch.` });
    } catch (e) {
      setDataMsg({ ok: false, text: e instanceof Error ? e.message : 'File sao lưu không hợp lệ.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleWipe = async () => {
    if (confirmWipe < 1) {
      setConfirmWipe(1);
      return;
    }
    await api.wipeAllLocalData();
    setConfirmWipe(0);
    setHintsInput('');
    await refreshAll();
    setDataMsg({ ok: true, text: 'Đã xoá toàn bộ dữ liệu. Sổ Cá Nhân mới đã được tạo.' });
  };

  const handleCheckUpdate = async () => {
    setChecking(true);
    setUpdateMsg(null);
    const res = await checkForAppUpdate({ timeoutMs: 8000 });
    setChecking(false);
    setUpdateInfo(res);
    if (res.hasUpdate) setShowUpdate(true);
    else setUpdateMsg(res.error ?? 'Bạn đang dùng phiên bản mới nhất.');
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl oled-card p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-base font-extrabold">Sổ Tiền</p>
            <p className="text-xs text-[var(--text-muted)]">Dùng offline · không cần tài khoản</p>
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

      <section className="rounded-3xl oled-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold">Dữ liệu trên thiết bị &amp; Sao lưu</h2>
        </div>
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-300">
          Dữ liệu chỉ lưu trên điện thoại này. Nếu gỡ cài đặt app, toàn bộ dữ liệu sẽ bị xoá. Hãy xuất file sao lưu
          trước khi đổi máy hoặc gỡ app.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center justify-center gap-1.5 rounded-xl oled-elevated py-2.5 text-xs font-semibold text-emerald-400"
          >
            <Download className="h-4 w-4" />
            Xuất sao lưu (.json)
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl oled-elevated py-2.5 text-xs font-semibold text-sky-400"
          >
            <Upload className="h-4 w-4" />
            Khôi phục từ file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => handleImportFile(e.target.files?.[0])}
          />
        </div>
        <button
          type="button"
          onClick={handleWipe}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2.5 text-xs font-bold text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
          {confirmWipe ? 'Bấm lần nữa để XOÁ TOÀN BỘ dữ liệu' : 'Xoá toàn bộ dữ liệu'}
        </button>
        {confirmWipe > 0 && (
          <button
            type="button"
            onClick={() => setConfirmWipe(0)}
            className="w-full text-center text-[11px] text-[var(--text-muted)]"
          >
            Huỷ
          </button>
        )}
        {dataMsg && (
          <p className={`text-xs ${dataMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{dataMsg.text}</p>
        )}
      </section>

      <section className="rounded-3xl oled-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Cập nhật ứng dụng</h2>
            <p className="text-[11px] text-[var(--text-muted)]">Phiên bản hiện tại: v{APP_VERSION}</p>
          </div>
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checking}
            className="flex items-center gap-1.5 rounded-xl oled-elevated px-3 py-2 text-xs font-semibold text-emerald-400 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            Kiểm tra cập nhật
          </button>
        </div>
        {updateMsg && <p className="text-xs text-[var(--text-secondary)]">{updateMsg}</p>}
        <p className="rounded-xl oled-elevated px-3 py-2 text-[11px] text-[var(--text-muted)]">
          Quét ảnh AI qua: <strong className="text-emerald-400">{API_BASE_URL}</strong>
        </p>
      </section>

      {showUpdate && updateInfo && <UpdateModal info={updateInfo} onClose={() => setShowUpdate(false)} />}
    </div>
  );
}
