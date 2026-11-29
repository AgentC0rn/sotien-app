import { useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import type { TransactionItem, TransactionType } from '@shared/api-contract';
import { formatVnd } from '@shared/money';
import { useLedger } from '@/store/LedgerContext';
import { TransactionRow } from '@/components/TransactionRow';
import { buildTransactionsCsv, downloadCsvFile } from '@/lib/csvExport';

interface HistoryPageProps {
  onSelectTransaction: (tx: TransactionItem) => void;
}

function formatDateGroupHeader(dateKey: string): string {
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${pad(yest.getMonth() + 1)}-${pad(yest.getDate())}`;

  if (dateKey === todayKey) return 'Hôm nay';
  if (dateKey === yestKey) return 'Hôm qua';
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function HistoryPage({ onSelectTransaction }: HistoryPageProps) {
  const { activeLedger, activeMonth, categories, transactions, members } = useLedger();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (memberFilter !== 'all' && tx.createdBy !== memberFilter) return false;
      if (q) {
        const catName = tx.categoryId ? catMap.get(tx.categoryId)?.name.toLowerCase() ?? '' : '';
        const haystack = `${tx.counterparty} ${tx.note} ${tx.sourceApp ?? ''} ${tx.createdByName} ${catName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, query, typeFilter, categoryFilter, memberFilter, catMap]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { items: TransactionItem[]; dayExpense: number }>();
    for (const tx of filtered) {
      const dateKey = tx.transactionTime.slice(0, 10);
      const entry = groups.get(dateKey) ?? { items: [], dayExpense: 0 };
      entry.items.push(tx);
      if (tx.type === 'expense') entry.dayExpense += tx.amount;
      groups.set(dateKey, entry);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(filtered, categories);
    const safeLedger = (activeLedger?.name ?? 'sotien').replace(/\s+/g, '_');
    downloadCsvFile(csv, `${safeLedger}_${activeMonth}.csv`);
  };

  return (
    <div className="space-y-3.5">
      {/* Thanh tìm kiếm + nút Xuất CSV */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center gap-2 rounded-2xl oled-card px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-emerald-500">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm cửa hàng, ghi chú, ngân hàng..."
            className="w-full bg-transparent text-xs outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-[var(--text-muted)]">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!filtered.length}
          title="Xuất Excel / CSV"
          className="flex shrink-0 items-center gap-1.5 rounded-2xl oled-card px-3.5 py-2.5 text-xs font-semibold text-emerald-400 disabled:opacity-40 active:scale-95"
        >
          <Download className="h-4 w-4" />
          CSV
        </button>
      </div>

      {/* Lọc loại giao dịch */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'Tất cả' },
            { id: 'expense', label: 'Chi tiêu' },
            { id: 'income', label: 'Thu nhập' },
            { id: 'transfer', label: 'Chuyển nội bộ' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
              typeFilter === tab.id
                ? 'bg-emerald-500 text-slate-950'
                : 'oled-elevated text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lọc thành viên (chỉ hiện khi là Sổ chung) */}
      {activeLedger?.type === 'shared' && members.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setMemberFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
              memberFilter === 'all'
                ? 'bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/50'
                : 'oled-elevated text-[var(--text-muted)]'
            }`}
          >
            Mọi người
          </button>
          {members.map((m) => (
            <button
              key={m.userId}
              type="button"
              onClick={() => setMemberFilter(m.userId)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                memberFilter === m.userId
                  ? 'bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/50'
                  : 'oled-elevated text-[var(--text-muted)]'
              }`}
            >
              {m.displayName}
            </button>
          ))}
        </div>
      )}

      {/* Lọc danh mục */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-medium ${
            categoryFilter === 'all'
              ? 'bg-white/15 text-[var(--text-primary)]'
              : 'oled-elevated text-[var(--text-muted)]'
          }`}
        >
          Mọi danh mục
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(categoryFilter === cat.id ? 'all' : cat.id)}
            className={`shrink-0 rounded-xl px-2.5 py-1 text-[11px] font-medium ${
              categoryFilter === cat.id
                ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/50'
                : 'oled-elevated text-[var(--text-secondary)]'
            }`}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {/* Danh sách gom nhóm theo ngày */}
      {groupedByDay.length === 0 ? (
        <div className="rounded-3xl oled-card py-12 text-center text-xs text-[var(--text-muted)]">
          Không tìm thấy giao dịch phù hợp bộ lọc.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDay.map(([dateKey, group]) => (
            <section key={dateKey} className="rounded-3xl oled-card p-3.5">
              <div className="mb-2 flex items-center justify-between px-1 text-xs">
                <span className="font-bold text-[var(--text-secondary)]">
                  {formatDateGroupHeader(dateKey)}
                </span>
                {group.dayExpense > 0 && (
                  <span className="tabular-nums font-semibold text-rose-400">
                    -{formatVnd(group.dayExpense)}
                  </span>
                )}
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {group.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    category={tx.categoryId ? catMap.get(tx.categoryId) : undefined}
                    showMemberBadge={activeLedger?.type === 'shared'}
                    onClick={() => onSelectTransaction(tx)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
