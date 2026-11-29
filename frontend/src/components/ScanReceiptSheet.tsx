import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  AlertTriangle,
  Camera as CameraIcon,
  Check,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { CreateTransactionRequest, ParsedReceiptDraft, TransactionType } from '@shared/api-contract';
import { formatVnd, parseVndAmount } from '@shared/money';
import { compressReceiptImage, formatBytes } from '@/lib/imageCompress';
import { parseQuickText } from '@/lib/quickTextParser';
import { triggerHaptic } from '@/lib/tokenStorage';
import { api, IS_MOCK_MODE } from '@/services/api';
import { useLedger } from '@/store/LedgerContext';
import { CategoryPicker } from './CategoryPicker';

interface ScanReceiptSheetProps {
  open: boolean;
  initialFiles?: File[];
  initialCaption?: string;
  onClose: () => void;
}

interface EditableDraft extends ParsedReceiptDraft {
  previewDataUrl?: string;
  compressionNote?: string;
  amountInput: string;
}

export function ScanReceiptSheet({
  open,
  initialFiles,
  initialCaption,
  onClose,
}: ScanReceiptSheetProps) {
  const { activeLedger, categories, addTransactions } = useLedger();
  const [mode, setMode] = useState<'scan' | 'quick'>('scan');
  const [caption, setCaption] = useState(initialCaption ?? '');
  const [processing, setProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('');
  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // State cho chế độ nhập nhanh bằng chữ
  const [quickInput, setQuickInput] = useState('');
  const [manualOverrideCat, setManualOverrideCat] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const quickParsed = parseQuickText(quickInput, categories);

  useEffect(() => {
    if (open && initialFiles && initialFiles.length > 0) {
      setMode('scan');
      processImageFiles(initialFiles, initialCaption);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFiles]);

  if (!open) return null;

  const resetAndClose = () => {
    setDrafts([]);
    setCaption('');
    setQuickInput('');
    setManualOverrideCat(null);
    setError(null);
    onClose();
  };

  const processImageFiles = async (files: File[], overrideCaption?: string) => {
    if (!activeLedger || !files.length) return;
    setProcessing(true);
    setError(null);

    const nextDrafts: EditableDraft[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProcessingStep(`Đang nén ảnh ${i + 1}/${files.length} trên máy...`);
        const compressed = await compressReceiptImage(file);

        setProcessingStep(`AI đang đọc biên lai ${i + 1}/${files.length}...`);
        const res = await api.parseReceipt({
          ledgerId: activeLedger.id,
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          imageHash: compressed.hash,
          caption: (overrideCaption ?? caption).trim() || undefined,
        });

        if (!res.isFinancialDocument || !res.drafts.length) {
          setError(
            res.rejectionReason ||
              `Ảnh "${file.name}" không giống biên lai giao dịch tài chính.`
          );
          continue;
        }

        const compNote = `${formatBytes(compressed.originalBytes)} → ${formatBytes(compressed.compressedBytes)}`;
        for (const d of res.drafts) {
          nextDrafts.push({
            ...d,
            previewDataUrl: compressed.dataUrl,
            compressionNote: compNote,
            amountInput: String(d.amount),
          });
        }
      }

      if (nextDrafts.length > 0) {
        setDrafts((prev) => [...prev, ...nextDrafts]);
        await triggerHaptic(nextDrafts.some((d) => d.duplicateWarning) ? 'warning' : 'success');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lỗi khi phân tích ảnh biên lai.');
    } finally {
      setProcessing(false);
      setProcessingStep('');
    }
  };

  const handleNativeCamera = async () => {
    if (!Capacitor.isNativePlatform()) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const photo = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.DataUrl,
        quality: 85,
      });
      if (photo.dataUrl) {
        const resp = await fetch(photo.dataUrl);
        const blob = await resp.blob();
        const file = new File([blob], `camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
        await processImageFiles([file]);
      }
    } catch {
      // Người dùng hủy camera
    }
  };

  const updateDraft = (tempId: string, patch: Partial<EditableDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d))
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const saveAllDrafts = async () => {
    if (!drafts.length) return;
    const payload: CreateTransactionRequest[] = [];
    for (const d of drafts) {
      const parsedAmount = parseVndAmount(d.amountInput);
      if (!parsedAmount || parsedAmount <= 0) {
        setError(`Số tiền ở giao dịch "${d.counterparty}" chưa hợp lệ.`);
        return;
      }
      payload.push({
        type: d.type,
        amount: parsedAmount,
        categoryId: d.type === 'transfer' ? null : d.categoryId,
        counterparty: d.counterparty.trim() || 'Giao dịch',
        sourceApp: d.sourceApp,
        referenceCode: d.referenceCode,
        note: d.note,
        transactionTime: d.transactionTime,
        imageHash: d.imageHash,
        confidence: d.confidence,
      });
    }

    setSaving(true);
    setError(null);
    try {
      await addTransactions(payload);
      await triggerHaptic('success');
      resetAndClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu giao dịch.');
    } finally {
      setSaving(false);
    }
  };

  const saveQuickText = async () => {
    if (!quickParsed) {
      setError('Hãy nhập nội dung kèm số tiền, ví dụ: "cafe highlands 55k" hoặc "đổ xăng 80k".');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addTransactions([
        {
          type: quickParsed.type,
          amount: quickParsed.amount,
          categoryId:
            quickParsed.type === 'transfer'
              ? null
              : manualOverrideCat ?? quickParsed.categoryId,
          counterparty: quickParsed.counterparty,
          sourceApp: 'Nhập tay',
          note: quickParsed.note,
          transactionTime: new Date().toISOString(),
        },
      ]);
      await triggerHaptic('success');
      resetAndClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể lưu giao dịch nhanh.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs">
      <div className="animate-sheet-up flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] safe-bottom">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <h2 className="text-base font-bold">Ghi giao dịch mới</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Vào sổ: <span className="font-semibold text-emerald-400">{activeLedger?.name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mx-5 mb-3 grid grid-cols-2 gap-1.5 rounded-2xl oled-elevated p-1">
          <button
            type="button"
            onClick={() => setMode('scan')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
              mode === 'scan'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Quét ảnh bill AI
          </button>
          <button
            type="button"
            onClick={() => setMode('quick')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
              mode === 'quick'
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            Nhập nhanh chữ
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4">
          {mode === 'scan' ? (
            <>
              {IS_MOCK_MODE && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
                  <strong>Chế độ Mock:</strong> Chọn bất kỳ ảnh nào để xem luồng nén ảnh thực tế trên máy + mô phỏng Gemini AI đọc bill & phát hiện gửi trùng.
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Ghi chú kèm theo (tùy chọn, VD: ăn trưa với team)"
                  className="w-full rounded-xl oled-elevated px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/[0.06] py-5 text-center transition-all active:scale-[0.98]"
                >
                  <ImagePlus className="h-6 w-6 text-emerald-400" />
                  <div>
                    <p className="text-xs font-bold text-[var(--text-primary)]">Chọn ảnh chụp màn hình</p>
                    <p className="text-[10px] text-[var(--text-muted)]">Hỗ trợ chọn nhiều bill</p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={processing}
                  onClick={handleNativeCamera}
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl oled-elevated py-5 text-center transition-all active:scale-[0.98]"
                >
                  <CameraIcon className="h-6 w-6 text-sky-400" />
                  <div>
                    <p className="text-xs font-bold text-[var(--text-primary)]">Chụp hóa đơn giấy</p>
                    <p className="text-[10px] text-[var(--text-muted)]">Mở camera trực tiếp</p>
                  </div>
                </button>
              </div>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const list = e.target.files ? Array.from(e.target.files) : [];
                  if (list.length) processImageFiles(list);
                  e.target.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const list = e.target.files ? Array.from(e.target.files) : [];
                  if (list.length) processImageFiles(list);
                  e.target.value = '';
                }}
              />

              {processing && (
                <div className="flex items-center gap-3 rounded-2xl oled-elevated p-4">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                  <div>
                    <p className="text-xs font-semibold">{processingStep || 'Đang xử lý...'}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Tự động thu gọn ảnh & tính mã băm chống trùng
                    </p>
                  </div>
                </div>
              )}

              {/* Danh sách bản nháp AI đọc được */}
              {drafts.map((draft) => (
                <div
                  key={draft.tempId}
                  className="space-y-3 rounded-2xl oled-elevated p-3.5 border border-[var(--border-strong)]"
                >
                  <div className="flex items-start gap-3">
                    {draft.previewDataUrl && (
                      <img
                        src={draft.previewDataUrl}
                        alt="Bill preview"
                        className="h-14 w-14 shrink-0 rounded-xl object-cover border border-white/10"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                          {draft.sourceApp || 'Biên lai'} · {Math.round(draft.confidence * 100)}% tin cậy
                        </span>
                        <button
                          type="button"
                          onClick={() => removeDraft(draft.tempId)}
                          className="text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {draft.compressionNote && (
                        <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                          Đã nén client: {draft.compressionNote}
                        </p>
                      )}
                    </div>
                  </div>

                  {draft.duplicateWarning && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <p className="font-bold">Cảnh báo có thể bị trùng!</p>
                        <p className="text-[11px] opacity-90">{draft.duplicateWarning.message}</p>
                      </div>
                    </div>
                  )}

                  {/* Loại Thu/Chi/Nội bộ */}
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1">
                    {(
                      [
                        { id: 'expense', label: 'Chi tiêu', cls: 'bg-rose-500 text-white' },
                        { id: 'income', label: 'Thu nhập', cls: 'bg-emerald-500 text-white' },
                        { id: 'transfer', label: 'Nội bộ', cls: 'bg-sky-500 text-white' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateDraft(draft.tempId, {
                            type: opt.id as TransactionType,
                            categoryId:
                              opt.id === 'transfer'
                                ? null
                                : categories.find((c) => c.type === opt.id)?.id ?? null,
                          })
                        }
                        className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                          draft.type === opt.id ? opt.cls : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Số tiền (VNĐ)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.amountInput}
                        onChange={(e) => updateDraft(draft.tempId, { amountInput: e.target.value })}
                        className="w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-sm font-bold tabular-nums outline-none ring-1 ring-[var(--border-subtle)] focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Đối tác / Cửa hàng</label>
                      <input
                        type="text"
                        value={draft.counterparty}
                        onChange={(e) => updateDraft(draft.tempId, { counterparty: e.target.value })}
                        className="w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-sm outline-none ring-1 ring-[var(--border-subtle)] focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={draft.note}
                    onChange={(e) => updateDraft(draft.tempId, { note: e.target.value })}
                    placeholder="Ghi chú..."
                    className="w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs outline-none ring-1 ring-[var(--border-subtle)] focus:ring-emerald-500"
                  />

                  <CategoryPicker
                    categories={categories}
                    type={draft.type}
                    selectedId={draft.categoryId}
                    onSelect={(id) => updateDraft(draft.tempId, { categoryId: id })}
                  />
                </div>
              ))}

              {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

              {drafts.length > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveAllDrafts}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98] disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  {saving ? 'Đang lưu...' : `Xác nhận & Lưu ${drafts.length} giao dịch`}
                </button>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Gõ tự nhiên (không cần gọi AI)
                </label>
                <input
                  type="text"
                  autoFocus
                  value={quickInput}
                  onChange={(e) => {
                    setQuickInput(e.target.value);
                    setManualOverrideCat(null);
                  }}
                  placeholder='VD: "cafe highlands 55k", "đổ xăng 80k", "lương 22tr"'
                  className="w-full rounded-2xl oled-elevated px-4 py-3.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['Cafe sáng 45k', 'Ăn trưa 65k', 'Đổ xăng 80k', 'Grab 38k', 'Hoàn tiền +150k'].map(
                    (sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setQuickInput(sample);
                          setManualOverrideCat(null);
                        }}
                        className="rounded-full oled-elevated px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-emerald-400"
                      >
                        {sample}
                      </button>
                    )
                  )}
                </div>
              </div>

              {quickParsed && (
                <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">
                        {quickParsed.type === 'income'
                          ? 'Thu nhập'
                          : quickParsed.type === 'transfer'
                            ? 'Chuyển nội bộ'
                            : 'Chi tiêu'}
                      </p>
                      <p className="text-sm font-bold">{quickParsed.counterparty}</p>
                    </div>
                    <p
                      className={`tabular-nums text-lg font-extrabold ${
                        quickParsed.type === 'income'
                          ? 'text-emerald-400'
                          : quickParsed.type === 'transfer'
                            ? 'text-sky-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {formatVnd(quickParsed.amount, { withSign: quickParsed.type })}
                    </p>
                  </div>

                  <CategoryPicker
                    categories={categories}
                    type={quickParsed.type}
                    selectedId={manualOverrideCat ?? quickParsed.categoryId}
                    onSelect={setManualOverrideCat}
                  />
                </div>
              )}

              {error && <p className="text-xs font-medium text-rose-400">{error}</p>}

              <button
                type="button"
                disabled={saving || !quickParsed}
                onClick={saveQuickText}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-[0.98] disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
                {saving ? 'Đang lưu...' : 'Lưu giao dịch nhanh'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
