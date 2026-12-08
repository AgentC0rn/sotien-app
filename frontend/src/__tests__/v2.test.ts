import { beforeEach, describe, expect, it } from 'vitest';
import type { ParsedReceiptDraft } from '@shared/api-contract';
import { compareSemver } from '@/lib/appUpdater';
import {
  attachLocalDuplicateWarnings,
  createLedger,
  createTransactions,
  deleteLedger,
  exportBackupJson,
  getCategories,
  getLedgers,
  getMonthlySummary,
  getTransactions,
  importBackupJson,
  resetLocalDbForTests,
  updateSettings,
  wipeAllLocalData,
} from '@/services/localDb';

const MONTH = '2026-11';
const TIME = '2026-11-12T09:30:00+07:00';

function draft(over: Partial<ParsedReceiptDraft> = {}): ParsedReceiptDraft {
  return {
    tempId: 't',
    type: 'expense',
    amount: 45000,
    categoryId: null,
    suggestedCategoryName: 'Ăn uống',
    counterparty: 'Quán',
    sourceApp: null,
    referenceCode: null,
    note: '',
    transactionTime: TIME,
    confidence: 0.9,
    imageHash: 'h_new',
    duplicateWarning: null,
    ...over,
  };
}

beforeEach(() => resetLocalDbForTests());

describe('compareSemver', () => {
  it('so sánh số nguyên, không so sánh chuỗi', () => {
    expect(compareSemver('2.0.10', '2.0.9')).toBe(1);
    expect(compareSemver('v2.1.0', '2.0.0')).toBe(1);
    expect(compareSemver('2.0.0', 'v2.0.0')).toBe(0);
    expect(compareSemver('1.9.9', '2.0.0')).toBe(-1);
  });
});

describe('localDb', () => {
  it('khởi tạo Sổ Cá Nhân trống với 14 danh mục mặc định', async () => {
    const ledgers = await getLedgers();
    expect(ledgers).toHaveLength(1);
    expect(ledgers[0].name).toBe('Sổ Cá Nhân');
    expect(await getCategories(ledgers[0].id)).toHaveLength(14);
    const sum = await getMonthlySummary(ledgers[0].id, MONTH);
    expect(sum.totalExpense).toBe(0);
    expect(sum.byDay).toHaveLength(30);
  });

  it('CRUD giao dịch & thống kê tháng', async () => {
    const [ledger] = await getLedgers();
    await createTransactions(ledger.id, [
      { type: 'expense', amount: 45000, categoryId: null, counterparty: 'A', transactionTime: TIME },
      { type: 'income', amount: 100000, categoryId: null, counterparty: 'B', transactionTime: TIME },
      { type: 'expense', amount: 1, categoryId: null, counterparty: 'C', transactionTime: '2026-10-01T00:00:00+07:00' },
    ]);
    expect(await getTransactions(ledger.id, MONTH)).toHaveLength(2);
    const sum = await getMonthlySummary(ledger.id, MONTH);
    expect([sum.totalExpense, sum.totalIncome, sum.netBalance]).toEqual([45000, 100000, 55000]);
  });

  it('không xoá được sổ cuối cùng, xoá được sổ phụ', async () => {
    const [first] = await getLedgers();
    await expect(deleteLedger(first.id)).rejects.toThrow();
    const second = await createLedger({ name: 'Du lịch', type: 'personal' });
    await deleteLedger(second.id);
    expect(await getLedgers()).toHaveLength(1);
  });

  it('phát hiện trùng 3 tầng', async () => {
    const [ledger] = await getLedgers();
    await createTransactions(ledger.id, [
      {
        type: 'expense', amount: 45000, categoryId: null, counterparty: 'A', transactionTime: TIME,
        imageHash: 'h_old', referenceCode: 'REF1',
      },
    ]);
    const drafts = [
      draft({ imageHash: 'h_old' }),
      draft({ referenceCode: 'REF1' }),
      draft({ transactionTime: '2026-11-12T09:31:30+07:00' }),
      draft({ transactionTime: '2026-11-12T09:33:00+07:00' }),
    ];
    await attachLocalDuplicateWarnings(ledger.id, drafts);
    expect(drafts.map((d) => d.duplicateWarning?.reason ?? null)).toEqual([
      'image_hash', 'reference_code', 'fuzzy_time_amount', null,
    ]);
  });

  it('sao lưu / khôi phục JSON và xoá sạch', async () => {
    const [ledger] = await getLedgers();
    await updateSettings({ ownAccountHints: ['NGUYEN VAN A'] });
    await createTransactions(ledger.id, [
      { type: 'expense', amount: 45000, categoryId: null, counterparty: 'A', transactionTime: TIME },
    ]);
    const backup = await exportBackupJson();
    expect(backup.schemaVersion).toBe(2);

    await wipeAllLocalData();
    const [fresh] = await getLedgers();
    expect(fresh.id).not.toBe(ledger.id);
    expect(await getTransactions(fresh.id, MONTH)).toHaveLength(0);

    const res = await importBackupJson(JSON.parse(JSON.stringify(backup)));
    expect(res).toEqual({ ledgerCount: 1, transactionCount: 1 });
    expect(await getTransactions(ledger.id, MONTH)).toHaveLength(1);
    await expect(importBackupJson({ schemaVersion: 1 })).rejects.toThrow();
  });
});
