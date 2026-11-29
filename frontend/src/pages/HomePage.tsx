import { ArrowDownLeft, ArrowUpRight, ChevronRight, ScanLine, Wallet } from 'lucide-react';
import type { TransactionItem } from '@shared/api-contract';
import { formatVnd } from '@shared/money';
import { useLedger } from '@/store/LedgerContext';
import { CategoryDonutChart, DailySpendingBarChart } from '@/components/Charts';
import { TransactionRow } from '@/components/TransactionRow';

interface HomePageProps {
  onOpenScan: () => void;
  onGoHistory: () => void;
  onSelectTransaction: (tx: TransactionItem) => void;
}

export function HomePage({ onOpenScan, onGoHistory, onSelectTransaction }: HomePageProps) {
  const { activeLedger, categories, transactions, summary, loading } = useLedger();
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalExpense = summary?.totalExpense ?? 0;
  const totalIncome = summary?.totalIncome ?? 0;
  const netBalance = summary?.netBalance ?? 0;
  const budget = summary?.monthlyBudget ?? null;
  const budgetPct = budget && budget > 0 ? Math.min(100, Math.round((totalExpense / budget) * 100)) : null;

  const budgetBarColor =
    budgetPct === null
      ? 'bg-emerald-500'
      : budgetPct >= 100
        ? 'bg-rose-500'
        : budgetPct >= 80
          ? 'bg-amber-400'
          : 'bg-emerald-500';

  const recentTxs = transactions.slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Hero Summary Card */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-[#11191a] via-[#101218] to-[#101218] p-5 dark:from-[#0c1a16] dark:via-[#101218] dark:to-[#0d1018] shadow-lg">
        <div className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-emerald-500/15 blur-2xl" />

        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-400">Tổng chi tiêu tháng</p>
            <p className="mt-1 tabular-nums text-3xl font-extrabold tracking-tight text-white">
              {formatVnd(totalExpense)}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenScan}
            className="flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-md shadow-emerald-500/25 active:scale-95"
          >
            <ScanLine className="h-3.5 w-3.5" />
            Quét bill
          </button>
        </div>

        {/* Thu / Chênh lệch */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/[0.05] px-3.5 py-2.5 border border-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-400" />
              Tổng thu
            </div>
            <p className="mt-0.5 tabular-nums text-sm font-bold text-emerald-400">
              +{formatVnd(totalIncome)}
            </p>
          </div>

          <div className="rounded-2xl bg-white/[0.05] px-3.5 py-2.5 border border-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Wallet className="h-3.5 w-3.5 text-sky-400" />
              Chênh lệch
            </div>
            <p
              className={`mt-0.5 tabular-nums text-sm font-bold ${
                netBalance >= 0 ? 'text-white' : 'text-rose-400'
              }`}
            >
              {netBalance >= 0 ? `+${formatVnd(netBalance)}` : formatVnd(netBalance)}
            </p>
          </div>
        </div>

        {/* Thanh tiến độ ngân sách tháng */}
        {budget && budget > 0 && budgetPct !== null && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                Ngân sách: <strong className="text-slate-200">{formatVnd(budget, { compact: true })}</strong>
              </span>
              <span
                className={`font-bold tabular-nums ${
                  budgetPct >= 100
                    ? 'text-rose-400'
                    : budgetPct >= 80
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              >
                {budgetPct}% đã dùng
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${budgetBarColor}`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Biểu đồ phân bổ theo danh mục */}
      <section className="rounded-3xl oled-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">Phân bổ chi tiêu</h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            {summary?.byCategory.length ?? 0} danh mục
          </span>
        </div>
        <CategoryDonutChart items={summary?.byCategory ?? []} />
      </section>

      {/* Biểu đồ xu hướng theo ngày */}
      <section className="rounded-3xl oled-card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold">Chi tiêu 14 ngày gần nhất</h2>
          <span className="flex items-center gap-1 text-[11px] text-emerald-400">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Theo ngày
          </span>
        </div>
        <DailySpendingBarChart points={summary?.byDay ?? []} />
      </section>

      {/* Giao dịch gần nhất */}
      <section className="rounded-3xl oled-card p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold">Giao dịch gần đây</h2>
          <button
            type="button"
            onClick={onGoHistory}
            className="flex items-center gap-0.5 text-xs font-semibold text-emerald-400"
          >
            Xem tất cả
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loading && !recentTxs.length ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">Đang tải...</div>
        ) : recentTxs.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-xs text-[var(--text-muted)]">Chưa có giao dịch nào trong tháng này.</p>
            <button
              type="button"
              onClick={onOpenScan}
              className="mt-3 rounded-xl bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400"
            >
              + Quét bill đầu tiên
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {recentTxs.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                showMemberBadge={activeLedger?.type === 'shared'}
                onClick={() => onSelectTransaction(tx)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
