import type { CategoryItem, TransactionItem } from '@shared/api-contract';
import { formatVnd } from '@shared/money';
import { ArrowLeftRight } from 'lucide-react';

interface TransactionRowProps {
  tx: TransactionItem;
  category?: CategoryItem;
  showMemberBadge?: boolean;
  onClick?: () => void;
}

export function TransactionRow({ tx, category, showMemberBadge, onClick }: TransactionRowProps) {
  const timeStr = new Date(tx.transactionTime).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const amountColor =
    tx.type === 'income'
      ? 'text-emerald-500 dark:text-emerald-400'
      : tx.type === 'transfer'
        ? 'text-sky-500 dark:text-sky-400'
        : 'text-[var(--text-primary)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors active:scale-[0.99] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
    >
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
        style={{
          backgroundColor:
            tx.type === 'transfer'
              ? 'rgba(56, 189, 248, 0.14)'
              : `${category?.color ?? '#64748B'}22`,
        }}
      >
        {tx.type === 'transfer' ? (
          <ArrowLeftRight className="h-4 w-4 text-sky-400" />
        ) : (
          <span>{category?.icon ?? '📦'}</span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {tx.counterparty || category?.name || 'Giao dịch'}
          </p>
          {tx.sourceApp && (
            <span className="shrink-0 rounded-md bg-black/[0.05] dark:bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {tx.sourceApp}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <span>{timeStr}</span>
          <span>·</span>
          <span className="truncate">
            {tx.note || (tx.type === 'transfer' ? 'Chuyển nội bộ' : category?.name ?? 'Khác')}
          </span>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className={`tabular-nums text-sm font-bold ${amountColor}`}>
          {formatVnd(tx.amount, { withSign: tx.type })}
        </p>
        {showMemberBadge && (
          <p className="mt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
            {tx.createdByName.split(' ')[0]}
          </p>
        )}
      </div>
    </button>
  );
}
