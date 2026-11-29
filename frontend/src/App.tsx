import { useEffect, useState } from 'react';
import type { TransactionItem } from '@shared/api-contract';
import { AuthProvider, useAuth } from '@/store/AuthContext';
import { LedgerProvider, useLedger } from '@/store/LedgerContext';
import { ThemeProvider } from '@/store/ThemeContext';
import { subscribeNativeIntents } from '@/lib/shareIntent';
import { AppShell, type MainTab } from '@/components/AppShell';
import { LedgerMonthHeader } from '@/components/LedgerMonthHeader';
import { ScanReceiptSheet } from '@/components/ScanReceiptSheet';
import { TransactionEditSheet } from '@/components/TransactionEditSheet';
import { LoginPage } from '@/pages/LoginPage';
import { InviteRegisterPage } from '@/pages/InviteRegisterPage';
import { HomePage } from '@/pages/HomePage';
import { HistoryPage } from '@/pages/HistoryPage';
import { BudgetsPage } from '@/pages/BudgetsPage';
import { SettingsPage } from '@/pages/SettingsPage';

function getInitialInviteFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('invite');
  if (fromQuery) return fromQuery;
  const match = window.location.pathname.match(/\/invite\/([A-Za-z0-9_-]+)/);
  return match?.[1] ?? '';
}

function AuthenticatedApp({
  pendingSharedFiles,
  pendingSharedCaption,
  onClearShared,
}: {
  pendingSharedFiles: File[];
  pendingSharedCaption?: string;
  onClearShared: () => void;
}) {
  const { categories, editTransaction, removeTransaction } = useLedger();
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [scanOpen, setScanOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);

  useEffect(() => {
    if (pendingSharedFiles.length > 0) {
      setScanOpen(true);
    }
  }, [pendingSharedFiles]);

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onOpenScan={() => setScanOpen(true)}
        header={activeTab !== 'settings' ? <LedgerMonthHeader /> : undefined}
      >
        {activeTab === 'home' && (
          <HomePage
            onOpenScan={() => setScanOpen(true)}
            onGoHistory={() => setActiveTab('history')}
            onSelectTransaction={setEditingTx}
          />
        )}
        {activeTab === 'history' && <HistoryPage onSelectTransaction={setEditingTx} />}
        {activeTab === 'budgets' && <BudgetsPage />}
        {activeTab === 'settings' && (
          <div className="safe-top">
            <h1 className="mb-3 text-lg font-extrabold">Cài đặt & Quản trị</h1>
            <SettingsPage />
          </div>
        )}
      </AppShell>

      <ScanReceiptSheet
        open={scanOpen}
        initialFiles={pendingSharedFiles.length > 0 ? pendingSharedFiles : undefined}
        initialCaption={pendingSharedCaption}
        onClose={() => {
          setScanOpen(false);
          onClearShared();
        }}
      />

      {editingTx && (
        <TransactionEditSheet
          tx={editingTx}
          categories={categories}
          onClose={() => setEditingTx(null)}
          onSave={editTransaction}
          onDelete={removeTransaction}
        />
      )}
    </>
  );
}

function RootRouter() {
  const { user, loading } = useAuth();
  const [authScreen, setAuthScreen] = useState<'login' | 'register'>(() =>
    getInitialInviteFromUrl() ? 'register' : 'login'
  );
  const [inviteCode, setInviteCode] = useState<string>(() => getInitialInviteFromUrl());
  const [sharedFiles, setSharedFiles] = useState<File[]>([]);
  const [sharedCaption, setSharedCaption] = useState<string | undefined>(undefined);

  useEffect(() => {
    return subscribeNativeIntents({
      onInviteCode: (code) => {
        setInviteCode(code);
        setAuthScreen('register');
      },
      onSharedFiles: ({ files, caption }) => {
        setSharedFiles(files);
        setSharedCaption(caption);
      },
    });
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-base)] text-xs text-[var(--text-muted)]">
        Đang khởi động Sổ Tiền...
      </div>
    );
  }

  if (!user) {
    if (authScreen === 'register') {
      return (
        <InviteRegisterPage
          initialInviteCode={inviteCode}
          onBackLogin={() => setAuthScreen('login')}
        />
      );
    }
    return <LoginPage onGoRegister={() => setAuthScreen('register')} />;
  }

  return (
    <LedgerProvider>
      <AuthenticatedApp
        pendingSharedFiles={sharedFiles}
        pendingSharedCaption={sharedCaption}
        onClearShared={() => {
          setSharedFiles([]);
          setSharedCaption(undefined);
        }}
      />
    </LedgerProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
