import { useEffect, useState } from 'react';
import type { TransactionItem } from '@shared/api-contract';
import { LedgerProvider, useLedger } from '@/store/LedgerContext';
import { ThemeProvider } from '@/store/ThemeContext';
import { checkForAppUpdate, type UpdateCheckResult } from '@/lib/appUpdater';
import { UpdateModal } from '@/components/UpdateModal';
import { subscribeNativeIntents } from '@/lib/shareIntent';
import { AppShell, type MainTab } from '@/components/AppShell';
import { LedgerMonthHeader } from '@/components/LedgerMonthHeader';
import { ScanReceiptSheet } from '@/components/ScanReceiptSheet';
import { TransactionEditSheet } from '@/components/TransactionEditSheet';
import { HomePage } from '@/pages/HomePage';
import { HistoryPage } from '@/pages/HistoryPage';
import { BudgetsPage } from '@/pages/BudgetsPage';
import { SettingsPage } from '@/pages/SettingsPage';

function MainApp({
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
            <h1 className="mb-3 text-lg font-extrabold">Cài đặt</h1>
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
  const [sharedFiles, setSharedFiles] = useState<File[]>([]);
  const [sharedCaption, setSharedCaption] = useState<string | undefined>(undefined);
  const [update, setUpdate] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    return subscribeNativeIntents({
      onSharedFiles: ({ files, caption }) => {
        setSharedFiles(files);
        setSharedCaption(caption);
      },
    });
  }, []);

  useEffect(() => {
    let active = true;
    checkForAppUpdate().then((res) => {
      if (active && res.hasUpdate) setUpdate(res);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <LedgerProvider>
      <MainApp
        pendingSharedFiles={sharedFiles}
        pendingSharedCaption={sharedCaption}
        onClearShared={() => {
          setSharedFiles([]);
          setSharedCaption(undefined);
        }}
      />
      {update && <UpdateModal info={update} onClose={() => setUpdate(null)} />}
    </LedgerProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <RootRouter />
    </ThemeProvider>
  );
}
