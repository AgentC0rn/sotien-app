import type { CategoryItem, TransactionType } from '@shared/api-contract';

interface CategoryPickerProps {
  categories: CategoryItem[];
  type: TransactionType;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function CategoryPicker({ categories, type, selectedId, onSelect }: CategoryPickerProps) {
  if (type === 'transfer') {
    return (
      <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2.5 text-xs text-sky-400">
        Giao dịch <strong>Chuyển nội bộ</strong> sẽ không cộng vào tổng chi tiêu hay thu nhập.
      </div>
    );
  }

  const filtered = categories.filter((c) => c.type === type);

  return (
    <div className="grid grid-cols-3 gap-2">
      {filtered.map((cat) => {
        const active = selectedId === cat.id;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect(cat.id)}
            className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-all ${
              active
                ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500'
                : 'oled-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="text-base leading-none">{cat.icon}</span>
            <span className="truncate">{cat.name}</span>
          </button>
        );
      })}
    </div>
  );
}
