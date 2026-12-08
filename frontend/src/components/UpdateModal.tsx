import { useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { formatBytes } from '@/lib/imageCompress';
import { downloadAndInstallUpdate, type UpdateCheckResult } from '@/lib/appUpdater';

interface UpdateModalProps {
  info: UpdateCheckResult;
  onClose: () => void;
}

export function UpdateModal({ info, onClose }: UpdateModalProps) {
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const handleUpdate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const status = await downloadAndInstallUpdate(info, (p) => setPercent(p.percent));
      if (status === 'permission_required') {
        setMessage('Vui lòng bật "Cho phép cài ứng dụng từ nguồn này" rồi quay lại bấm Cập nhật ngay.');
      } else if (status === 'installing') {
        setMessage('Đã tải xong, đang mở trình cài đặt Android...');
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Tải bản cập nhật thất bại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-xs">
      <div className="animate-sheet-up w-full max-w-md rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 safe-bottom">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <h3 className="text-base font-extrabold">Có bản cập nhật mới</h3>
            <p className="text-xs text-[var(--text-muted)]">
              v{info.currentVersion} → <strong className="text-emerald-400">v{info.latestVersion}</strong>
              {info.apkSize ? ` · ${formatBytes(info.apkSize)}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-[var(--text-secondary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {info.releaseNotes && (
          <p className="mb-3 max-h-32 overflow-y-auto whitespace-pre-line rounded-xl oled-elevated p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {info.releaseNotes}
          </p>
        )}

        {busy && (
          <div className="mb-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-right text-[11px] tabular-nums text-[var(--text-muted)]">{percent}%</p>
          </div>
        )}
        {message && <p className="mb-3 text-xs text-amber-400">{message}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl oled-elevated px-4 py-3 text-sm font-semibold text-[var(--text-secondary)]"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={handleUpdate}
            disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Cập nhật ngay
          </button>
        </div>
      </div>
    </div>
  );
}
