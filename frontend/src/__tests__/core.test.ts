import { describe, expect, it } from 'vitest';
import { formatVnd, parseVndAmount, shiftMonthKey } from '@shared/money';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES, type CategoryItem, type TransactionItem } from '@shared/api-contract';
import { parseQuickText } from '@/lib/quickTextParser';
import { buildTransactionsCsv } from '@/lib/csvExport';

const sampleCategories: CategoryItem[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
].map((c, idx) => ({
  ...c,
  id: `cat_${idx + 1}`,
  ledgerId: 'ldg_1',
}));

describe('shared/money - chuẩn hóa tiền tệ VNĐ', () => {
  it('đọc chính xác nhiều định dạng ngân hàng Việt Nam', () => {
    expect(parseVndAmount('150.000 đ')).toBe(150_000);
    expect(parseVndAmount('150,000 VND')).toBe(150_000);
    expect(parseVndAmount('150,000.00')).toBe(150_000);
    expect(parseVndAmount('150.000,00')).toBe(150_000);
    expect(parseVndAmount('-45.000đ')).toBe(45_000);
    expect(parseVndAmount('45k')).toBe(45_000);
    expect(parseVndAmount('1.5tr')).toBe(1_500_000);
    expect(parseVndAmount('1tr2')).toBe(1_200_000);
    expect(parseVndAmount('abc')).toBeNull();
  });

  it('định dạng hiển thị compact & đầy đủ', () => {
    expect(formatVnd(125_000, { withSign: 'expense' })).toBe('-125.000đ');
    expect(formatVnd(2_500_000, { compact: true })).toBe('2.5tr');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
  });
});

describe('quickTextParser - nhập nhanh tiếng Việt', () => {
  it('nhận diện chi tiêu cafe', () => {
    const res = parseQuickText('cafe highlands 55k', sampleCategories);
    expect(res).not.toBeNull();
    expect(res?.type).toBe('expense');
    expect(res?.amount).toBe(55_000);
    const cat = sampleCategories.find((c) => c.id === res?.categoryId);
    expect(cat?.name).toContain('Cafe');
  });

  it('nhận diện thu nhập lương không nhầm số tháng', () => {
    const res = parseQuickText('lương tháng 11 22tr', sampleCategories);
    expect(res).not.toBeNull();
    expect(res?.type).toBe('income');
    expect(res?.amount).toBe(22_000_000);
  });

  it('nhận diện chuyển khoản nội bộ', () => {
    const res = parseQuickText('nạp ví momo 500k', sampleCategories);
    expect(res).not.toBeNull();
    expect(res?.type).toBe('transfer');
    expect(res?.categoryId).toBeNull();
  });
});

describe('csvExport - xuất UTF-8 BOM', () => {
  it('tạo nội dung CSV hợp lệ có BOM và escape dấu phẩy', () => {
    const txs: TransactionItem[] = [
      {
        id: 't1',
        ledgerId: 'ldg_1',
        createdBy: 'u1',
        createdByName: 'Tùng Nguyễn',
        type: 'expense',
        amount: 65_000,
        categoryId: 'cat_2',
        counterparty: 'Highlands, Cầu Giấy',
        sourceApp: 'MoMo',
        referenceCode: 'MM123',
        note: 'Cafe sáng',
        transactionTime: '2026-11-28T08:30:00+07:00',
        imageHash: null,
        confidence: 0.95,
        createdAt: '2026-11-28T08:30:00Z',
      },
    ];
    const csv = buildTransactionsCsv(txs, sampleCategories);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Highlands, Cầu Giấy"');
    expect(csv).toContain('-65000');
  });
});
