import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import type { CategoryBreakdownItem, DailySpendingPoint } from '@shared/api-contract';
import { formatVnd } from '@shared/money';

export function CategoryDonutChart({ items }: { items: CategoryBreakdownItem[] }) {
  if (!items.length) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-[var(--text-muted)]">
        Chưa có khoản chi nào trong tháng này.
      </div>
    );
  }

  const topItems = items.slice(0, 6);

  return (
    <div className="flex items-center gap-4">
      <div className="h-36 w-36 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={topItems}
              dataKey="total"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={42}
              outerRadius={64}
              paddingAngle={3}
              stroke="none"
            >
              {topItems.map((entry, idx) => (
                <Cell key={entry.categoryId ?? idx} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number) => formatVnd(value)}
              contentStyle={{
                backgroundColor: '#111318',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 12,
                fontSize: 12,
                color: '#f8fafc',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {topItems.slice(0, 4).map((item, idx) => (
          <div key={item.categoryId ?? idx} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate text-[var(--text-secondary)]">
                {item.icon} {item.name}
              </span>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <span className="font-semibold text-[var(--text-primary)]">
                {formatVnd(item.total, { compact: true })}
              </span>
              <span className="ml-1 text-[10px] text-[var(--text-muted)]">{item.percentage}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DailySpendingBarChart({ points }: { points: DailySpendingPoint[] }) {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const upToToday = points.filter((p) => p.date <= todayStr);
  const source = upToToday.length > 0 ? upToToday : points;
  const recent = source.slice(-14);
  if (!recent.some((p) => p.expense > 0)) {
    return (
      <div className="flex h-36 items-center justify-center text-xs text-[var(--text-muted)]">
        Chưa có dữ liệu chi tiêu theo ngày.
      </div>
    );
  }

  return (
    <div className="h-36 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={recent} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: '#64748b' }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,0.04)' }}
            labelFormatter={(day) => `Ngày ${day}`}
            formatter={(value: number) => [formatVnd(value), 'Chi tiêu']}
            contentStyle={{
              backgroundColor: '#111318',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 12,
              fontSize: 12,
              color: '#f8fafc',
            }}
          />
          <Bar dataKey="expense" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
