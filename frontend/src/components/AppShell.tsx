import React from 'react';
import { Home, ListOrdered, PieChart, ScanLine, Settings } from 'lucide-react';
import { triggerHaptic } from '@/lib/tokenStorage';

export type MainTab = 'home' | 'history' | 'budgets' | 'settings';

interface AppShellProps {
  activeTab: MainTab;
  onChangeTab: (tab: MainTab) => void;
  onOpenScan: () => void;
  header?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  activeTab,
  onChangeTab,
  onOpenScan,
  header,
  children,
}: AppShellProps) {
  const switchTab = (tab: MainTab) => {
    triggerHaptic('light');
    onChangeTab(tab);
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[var(--bg-base)] shadow-2xl shadow-black/40">
      {header}

      <main className="flex-1 px-4 pt-3 pb-28">{children}</main>

      {/* Bottom Navigation tối ưu thao tác 1 tay trên điện thoại Android */}
      <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-md -translate-x-1/2 border-t border-[var(--border-subtle)] bg-[var(--bg-nav)] backdrop-blur-lg safe-bottom">
        <div className="grid grid-cols-5 items-end px-2 pt-2 pb-1">
          <NavButton
            icon={<Home className="h-5 w-5" />}
            label="Tổng quan"
            active={activeTab === 'home'}
            onClick={() => switchTab('home')}
          />
          <NavButton
            icon={<ListOrdered className="h-5 w-5" />}
            label="Lịch sử"
            active={activeTab === 'history'}
            onClick={() => switchTab('history')}
          />

          {/* Nút trung tâm nổi bật Quét Bill / Thêm nhanh */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              aria-label="Quét ảnh bill hoặc thêm giao dịch"
              onClick={() => {
                triggerHaptic('medium');
                onOpenScan();
              }}
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/35 ring-4 ring-[var(--bg-base)] transition-transform active:scale-95"
            >
              <ScanLine className="h-6 w-6 stroke-[2.5]" />
            </button>
            <span className="mt-1 text-[10px] font-semibold text-emerald-400">Quét bill</span>
          </div>

          <NavButton
            icon={<PieChart className="h-5 w-5" />}
            label="Ngân sách"
            active={activeTab === 'budgets'}
            onClick={() => switchTab('budgets')}
          />
          <NavButton
            icon={<Settings className="h-5 w-5" />}
            label="Cài đặt"
            active={activeTab === 'settings'}
            onClick={() => switchTab('settings')}
          />
        </div>
      </nav>
    </div>
  );
}

function NavButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 py-1 transition-colors ${
        active ? 'text-emerald-400' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
      }`}
    >
      {icon}
      <span className="text-[10px] font-semibold">{label}</span>
    </button>
  );
}
