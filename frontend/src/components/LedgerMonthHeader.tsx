import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Users, User, X } from 'lucide-react';
import { formatMonthLabel, parseVndAmount } from '@shared/money';
import { useLedger } from '@/store/LedgerContext';

export function LedgerMonthHeader() {
  const { ledgers, activeLedger, activeMonth, selectLedger, changeMonth, createLedger } = useLedger();
  const [openPicker, setOpenPicker] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'shared' | 'personal'>('shared');
  const [newBudget, setNewBudget] = useState('15000000');
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await createLedger({
        name: newName.trim(),
        type: newType,
        monthlyBudget: parseVndAmount(newBudget),
      });
      setNewName('');
      setShowCreate(false);
      setOpenPicker(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-md safe-top px-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenPicker(true)}
            className="flex items-center gap-2 rounded-2xl oled-elevated px-3 py-2 text-left transition-colors active:scale-[0.98]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              {activeLedger?.type === 'shared' ? (
                <Users className="h-3.5 w-3.5" />
              ) : (
                <User className="h-3.5 w-3.5" />
              )}
            </span>
            <div>
              <div className="flex items-center gap-1">
                <span className="max-w-[125px] truncate text-sm font-bold text-[var(--text-primary)]">
                  {activeLedger?.name ?? 'Chọn sổ'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1 rounded-2xl oled-elevated px-1.5 py-1">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => changeMonth(-1)}
              className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[92px] text-center text-xs font-semibold tabular-nums">
              {formatMonthLabel(activeMonth)}
            </span>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => changeMonth(1)}
              className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-white/10"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {openPicker && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs">
          <div className="animate-sheet-up w-full max-w-md rounded-t-3xl bg-[var(--bg-surface)] border-t border-[var(--border-strong)] p-5 safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                {showCreate ? 'Tạo sổ chi tiêu mới' : 'Chọn sổ chi tiêu'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setOpenPicker(false);
                  setShowCreate(false);
                }}
                className="rounded-full p-2 text-[var(--text-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!showCreate ? (
              <div className="space-y-2.5">
                {ledgers.map((ldg) => {
                  const isSelected = ldg.id === activeLedger?.id;
                  return (
                    <button
                      key={ldg.id}
                      type="button"
                      onClick={() => {
                        selectLedger(ldg.id);
                        setOpenPicker(false);
                      }}
                      className={`w-full flex items-center justify-between rounded-2xl px-4 py-3.5 text-left transition-all ${
                        isSelected
                          ? 'bg-emerald-500/15 ring-1 ring-emerald-500'
                          : 'oled-elevated'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                          {ldg.type === 'shared' ? (
                            <Users className="h-5 w-5" />
                          ) : (
                            <User className="h-5 w-5" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm font-bold">{ldg.name}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {ldg.type === 'shared'
                              ? `Sổ chung · ${ldg.memberCount} thành viên`
                              : 'Sổ cá nhân riêng tư'}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold text-slate-950">
                          Đang chọn
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="mt-2 w-full flex items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-500/40 py-3 text-sm font-semibold text-emerald-400 hover:bg-emerald-500/10"
                >
                  <Plus className="h-4 w-4" />
                  Tạo sổ mới (Gia đình / Du lịch / Cá nhân)
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Tên sổ
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="VD: Quỹ Du Lịch Đà Lạt"
                    className="w-full rounded-xl oled-elevated px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewType('shared')}
                    className={`rounded-xl py-2.5 text-xs font-semibold ${
                      newType === 'shared'
                        ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500'
                        : 'oled-elevated text-[var(--text-secondary)]'
                    }`}
                  >
                    👥 Sổ chung (mời được)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewType('personal')}
                    className={`rounded-xl py-2.5 text-xs font-semibold ${
                      newType === 'personal'
                        ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500'
                        : 'oled-elevated text-[var(--text-secondary)]'
                    }`}
                  >
                    👤 Sổ cá nhân
                  </button>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Ngân sách tháng (VNĐ — có thể để trống)
                  </label>
                  <input
                    type="text"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    placeholder="15000000 hoặc 15tr"
                    className="w-full rounded-xl oled-elevated px-3.5 py-2.5 text-sm tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-xl oled-elevated px-4 py-3 text-sm font-semibold text-[var(--text-secondary)]"
                  >
                    Quay lại
                  </button>
                  <button
                    type="button"
                    disabled={creating || !newName.trim()}
                    onClick={handleCreate}
                    className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 disabled:opacity-50"
                  >
                    {creating ? 'Đang tạo...' : 'Tạo sổ ngay'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
