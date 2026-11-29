import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  CategoryItem,
  CreateLedgerRequest,
  CreateTransactionRequest,
  LedgerMemberInfo,
  LedgerSummary,
  MonthlySummaryResponse,
  TransactionItem,
  UpdateTransactionRequest,
} from '@shared/api-contract';
import { getCurrentMonthKey, shiftMonthKey } from '@shared/money';
import { api } from '@/services/api';
import { useAuth } from './AuthContext';

interface LedgerContextValue {
  ledgers: LedgerSummary[];
  activeLedger: LedgerSummary | null;
  activeMonth: string;
  categories: CategoryItem[];
  transactions: TransactionItem[];
  summary: MonthlySummaryResponse | null;
  members: LedgerMemberInfo[];
  loading: boolean;
  selectLedger: (ledgerId: string) => void;
  changeMonth: (delta: number) => void;
  setActiveMonth: (month: string) => void;
  refreshAll: () => Promise<void>;
  createLedger: (body: CreateLedgerRequest) => Promise<LedgerSummary>;
  addTransactions: (items: CreateTransactionRequest[]) => Promise<void>;
  editTransaction: (txId: string, body: UpdateTransactionRequest) => Promise<void>;
  removeTransaction: (txId: string) => Promise<void>;
}

const LAST_LEDGER_KEY = 'sotien_last_ledger_id';
const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [ledgers, setLedgers] = useState<LedgerSummary[]>([]);
  const [activeLedgerId, setActiveLedgerId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_LEDGER_KEY);
    } catch {
      return null;
    }
  });
  const [activeMonth, setActiveMonth] = useState<string>(() => getCurrentMonthKey());
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [summary, setSummary] = useState<MonthlySummaryResponse | null>(null);
  const [members, setMembers] = useState<LedgerMemberInfo[]>([]);
  const [loading, setLoading] = useState(false);

  const activeLedger = ledgers.find((l) => l.id === activeLedgerId) ?? ledgers[0] ?? null;

  const loadLedgerData = useCallback(async (ledgerId: string, month: string) => {
    setLoading(true);
    try {
      const [cats, txs, sum, mems] = await Promise.all([
        api.getCategories(ledgerId),
        api.getTransactions(ledgerId, month),
        api.getMonthlySummary(ledgerId, month),
        api.getLedgerMembers(ledgerId, month),
      ]);
      setCategories(cats);
      setTransactions(txs);
      setSummary(sum);
      setMembers(mems);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    const list = await api.getLedgers();
    setLedgers(list);
    const chosen = list.find((l) => l.id === activeLedgerId) ?? list[0] ?? null;
    if (chosen) {
      if (chosen.id !== activeLedgerId) {
        setActiveLedgerId(chosen.id);
      }
      await loadLedgerData(chosen.id, activeMonth);
    }
  }, [user, activeLedgerId, activeMonth, loadLedgerData]);

  useEffect(() => {
    if (!user) {
      setLedgers([]);
      setCategories([]);
      setTransactions([]);
      setSummary(null);
      setMembers([]);
      return;
    }
    refreshAll();
  }, [user, refreshAll]);

  const selectLedger = (ledgerId: string) => {
    setActiveLedgerId(ledgerId);
    try {
      localStorage.setItem(LAST_LEDGER_KEY, ledgerId);
    } catch {
      // ignore
    }
  };

  const changeMonth = (delta: number) => {
    setActiveMonth((prev) => shiftMonthKey(prev, delta));
  };

  const createLedger = async (body: CreateLedgerRequest) => {
    const created = await api.createLedger(body);
    setLedgers((prev) => [...prev, created]);
    selectLedger(created.id);
    return created;
  };

  const addTransactions = async (items: CreateTransactionRequest[]) => {
    if (!activeLedger) return;
    await api.createTransactions(activeLedger.id, items);
    await loadLedgerData(activeLedger.id, activeMonth);
  };

  const editTransaction = async (txId: string, body: UpdateTransactionRequest) => {
    if (!activeLedger) return;
    await api.updateTransaction(activeLedger.id, txId, body);
    await loadLedgerData(activeLedger.id, activeMonth);
  };

  const removeTransaction = async (txId: string) => {
    if (!activeLedger) return;
    await api.deleteTransaction(activeLedger.id, txId);
    await loadLedgerData(activeLedger.id, activeMonth);
  };

  return (
    <LedgerContext.Provider
      value={{
        ledgers,
        activeLedger,
        activeMonth,
        categories,
        transactions,
        summary,
        members,
        loading,
        selectLedger,
        changeMonth,
        setActiveMonth,
        refreshAll,
        createLedger,
        addTransactions,
        editTransaction,
        removeTransaction,
      }}
    >
      {children}
    </LedgerContext.Provider>
  );
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error('useLedger must be used within LedgerProvider');
  return ctx;
}
