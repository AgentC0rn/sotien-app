import { useState } from 'react';
import type { CategoryItem, TransactionItem, TransactionType, UpdateTransactionRequest } from '@shared/api-contract';
import { parseVndAmount } from '@shared/money';
import { Trash2, X, Check } from 'lucide-react';
import { CategoryPicker } from './CategoryPicker';
import { triggerHaptic } from '@/lib/tokenStorage';

interface TransactionEditSheetProps {
  tx: TransactionItem;
  categories: CategoryItem[];
  onClose: () => void;
  onSave: (txId: string, body: UpdateTransactionRequest) => Promise<void>;
  onDelete: (txId: string) => Promise<void>;
}

export function TransactionEditSheet({
  tx,
  categories,
  onClose,
  onSave,
  onDelete,
}: TransactionEditSheetProps) {
  const [type, setType] = useState<TransactionType>(tx.type);
  const [amountText, setAmountText] = useState(String(tx.amount));
  const [counterparty, setCounterparty] = useState(tx.counterparty);
  const [note, setNote] = useState(tx.note);
  const [sourceApp, setSourceApp] = useState(tx.sourceApp ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(tx.categoryId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === 'transfer') {
      setCategoryId(null);
    } else {
      const stillValid = categories.some((c) => c.id === categoryId && c.type === nextType);
      if (!stillValid) {
        const first = categories.find((c) => c.type === nextType);
        setCategoryId(first?.id ?? null);
      }
    }
  };

  const handleSubmit = async () => {
    const parsed = parseVndAmount(amountText);
    if (!parsed || parsed <= 0) {
      setError('Vui lòng nhập số tiền hợp lệ (VD: 125000 hoặc 125k).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(tx.id, {
        type,
        amount: parsed,
        categoryId: type === 'transfer' ? null : categoryId,
        counterparty: counterparty.trim() || 'Giao dịch',
        sourceApp: sourceApp.trim() || null,
        note: note.trim(),
      });
      await triggerHaptic('success');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu thay đổi.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      await onDelete(tx.id);
      await triggerHaptic('warning');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể xóa giao dịch.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs">
      <div className="animate-sheet-up w-full max-w-md rounded-t-3xl bg-[var(--bg-surface)] border-t border-[var(--border-strong)] p-5 safe-bottom max-h-[90dvh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Chỉnh sửa giao dịch</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Ghi bởi {tx.createdByName} ·{' '}
              {new Date(tx.transactionTime).toLocaleString('vi-VN', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Chọn loại giao dịch */}
        <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl oled-elevated p-1">
          {(
            [
              { id: 'expense', label: 'Chi tiêu', activeCls: 'bg-rose-500 text-white' },
              { id: 'income', label: 'Thu nhập', activeCls: 'bg-emerald-500 text-white' },
              { id: 'transfer', label: 'Nội bộ', activeCls: 'bg-sky-500 text-white' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTypeChange(item.id)}
              className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                type === item.id ? item.activeCls : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Số tiền (VNĐ)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className="w-full rounded-xl oled-elevated px-3.5 py-3 text-lg font-bold tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="VD: 125000 hoặc 125k"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Đối tác / Cửa hàng
              </label>
              <input
                type="text"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                className="w-full rounded-xl oled-elevated px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Nguồn (App / NH)
              </label>
              <input
                type="text"
                value={sourceApp}
                onChange={(e) => setSourceApp(e.target.value)}
                placeholder="Techcombank, MoMo..."
                className="w-full rounded-xl oled-elevated px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Ghi chú
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nội dung chuyển khoản / ghi chú..."
              className="w-full rounded-xl oled-elevated px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Danh mục
            </label>
            <CategoryPicker
              categories={categories}
              type={type}
              selectedId={categoryId}
              onSelect={setCategoryId}
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleRemove}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-400 active:scale-[0.98]"
            >
              <Trash2 className="h-4 w-4" />
              Xóa
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
