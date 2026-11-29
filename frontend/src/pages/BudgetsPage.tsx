import { useState } from 'react';
import { AlertCircle, Check, Pencil, Users } from 'lucide-react';
import { formatVnd, parseVndAmount } from '@shared/money';
import { api } from '@/services/api';
import { useLedger } from '@/store/LedgerContext';

export function BudgetsPage() {
  const { activeLedger, categories, summary, refreshAll } = useLedger();
  const [editingLedgerBudget, setEditingLedgerBudget] = useState(false);
  const [ledgerBudgetInput, setLedgerBudgetInput] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catBudgetInput, setCatBudgetInput] = useState('');

  const spentByCategory = new Map(
    (summary?.byCategory ?? []).map((item) => [item.categoryId, item.total])
  );
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const totalExpense = summary?.totalExpense ?? 0;
  const totalBudget = activeLedger?.monthlyBudget ?? null;
  const totalPct = totalBudget && totalBudget > 0 ? Math.round((totalExpense / totalBudget) * 100) : null;

  const saveLedgerBudget = async () => {
    if (!activeLedger) return;
    const parsed = ledgerBudgetInput.trim() ? parseVndAmount(ledgerBudgetInput) : null;
    await api.updateLedger(activeLedger.id, { monthlyBudget: parsed });
    setEditingLedgerBudget(false);
    await refreshAll();
  };

  const saveCategoryBudget = async (catId: string) => {
    if (!activeLedger) return;
    const parsed = catBudgetInput.trim() ? parseVndAmount(catBudgetInput) : null;
    await api.updateCategory(activeLedger.id, catId, { monthlyBudget: parsed });
    setEditingCatId(null);
    await refreshAll();
  };

  return (
    <div className="space-y-4">
      {/* Ngân sách tổng tháng của sổ */}
      <section className="rounded-3xl oled-card p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)]">Hạn mức tổng tháng</p>
            <p className="mt-0.5 tabular-nums text-xl font-extrabold">
              {totalBudget ? formatVnd(totalBudget) : 'Chưa đặt hạn mức'}
            </p>
          </div>
          {!editingLedgerBudget && (
            <button
              type="button"
              onClick={() => {
                setLedgerBudgetInput(totalBudget ? String(totalBudget) : '');
                setEditingLedgerBudget(true);
              }}
              className="flex items-center gap-1 rounded-xl oled-elevated px-3 py-2 text-xs font-semibold text-emerald-400"
            >
              <Pencil className="h-3.5 w-3.5" />
              Đặt mức
            </button>
          )}
        </div>

        {editingLedgerBudget && (
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={ledgerBudgetInput}
              onChange={(e) => setLedgerBudgetInput(e.target.value)}
              placeholder="VD: 15000000 hoặc 15tr"
              className="flex-1 rounded-xl oled-elevated px-3 py-2 text-sm tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              onClick={saveLedgerBudget}
              className="flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
            >
              <Check className="h-4 w-4" />
              Lưu
            </button>
          </div>
        )}

        {totalBudget && totalPct !== null && (
          <div className="mt-3.5">
            <div className="mb-1.5 flex justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Đã chi <strong className="tabular-nums">{formatVnd(totalExpense)}</strong>
              </span>
              <span
                className={`font-bold tabular-nums ${
                  totalPct >= 100
                    ? 'text-rose-400'
                    : totalPct >= 80
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {totalPct}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${
                  totalPct >= 100
                    ? 'bg-rose-500'
                    : totalPct >= 80
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, totalPct)}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Đối soát thành viên cho Sổ chung */}
      {activeLedger?.type === 'shared' && (
        <section className="rounded-3xl oled-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold">Đối soát thành viên tháng này</h2>
          </div>

          {!summary?.byMember.length ? (
            <p className="text-xs text-[var(--text-muted)]">Chưa có giao dịch chung nào.</p>
          ) : (
            <div className="space-y-3">
              {summary.byMember.map((m) => (
                <div key={m.userId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[var(--text-primary)]">{m.displayName}</span>
                      <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                        ({m.count} giao dịch)
                      </span>
                    </div>
                    <div className="tabular-nums text-right">
                      <span className="font-bold text-[var(--text-primary)]">
                        {formatVnd(m.expenseTotal)}
                      </span>
                      <span className="ml-1.5 text-[11px] text-sky-400">{m.percentage}%</span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{ width: `${Math.min(100, m.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Hạn mức theo từng danh mục */}
      <section className="rounded-3xl oled-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">Hạn mức theo danh mục</h2>
          <span className="text-[11px] text-[var(--text-muted)]">Chạm để chỉnh</span>
        </div>

        <div className="space-y-3">
          {expenseCategories.map((cat) => {
            const spent = spentByCategory.get(cat.id) ?? 0;
            const pct =
              cat.monthlyBudget && cat.monthlyBudget > 0
                ? Math.round((spent / cat.monthlyBudget) * 100)
                : null;
            const isOver = pct !== null && pct >= 100;
            const isWarn = pct !== null && pct >= 80 && pct < 100;

            return (
              <div key={cat.id} className="rounded-2xl oled-elevated p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg">{cat.icon}</span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{cat.name}</p>
                      <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                        Đã chi {formatVnd(spent)}
                        {cat.monthlyBudget ? ` / ${formatVnd(cat.monthlyBudget, { compact: true })}` : ''}
                      </p>
                    </div>
                  </div>

                  {editingCatId === cat.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={catBudgetInput}
                        onChange={(e) => setCatBudgetInput(e.target.value)}
                        placeholder="VD: 3tr"
                        className="w-24 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-xs tabular-nums outline-none ring-1 ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => saveCategoryBudget(cat.id)}
                        className="rounded-lg bg-emerald-500 p-1.5 text-slate-950"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setCatBudgetInput(cat.monthlyBudget ? String(cat.monthlyBudget) : '');
                      }}
                      className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-white/10"
                    >
                      {cat.monthlyBudget ? `${pct}%` : '+ Đặt mức'}
                    </button>
                  )}
                </div>

                {pct !== null && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          isOver ? 'bg-rose-500' : isWarn ? 'bg-amber-400' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    {isOver && (
                      <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-rose-400">
                        <AlertCircle className="h-3 w-3" />
                        Đã vượt hạn mức tháng này!
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
