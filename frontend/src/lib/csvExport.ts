import type { CategoryItem, TransactionItem } from '@shared/api-contract';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const TYPE_LABELS: Record<TransactionItem['type'], string> = {
  expense: 'Chi tiêu',
  income: 'Thu nhập',
  transfer: 'Chuyển nội bộ',
};

export function buildTransactionsCsv(
  transactions: TransactionItem[],
  categories: CategoryItem[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const header = [
    'Ngày giờ',
    'Loại',
    'Số tiền (VNĐ)',
    'Danh mục',
    'Đối tác / Cửa hàng',
    'Nguồn',
    'Người ghi',
    'Ghi chú',
    'Mã giao dịch',
  ];

  const rows = transactions.map((tx) => {
    const signedAmount = tx.type === 'expense' ? -tx.amount : tx.amount;
    const dateText = new Date(tx.transactionTime).toLocaleString('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    return [
      dateText,
      TYPE_LABELS[tx.type],
      signedAmount,
      tx.categoryId ? catMap.get(tx.categoryId) ?? 'Khác' : tx.type === 'transfer' ? 'Nội bộ' : 'Khác',
      tx.counterparty,
      tx.sourceApp ?? '',
      tx.createdByName,
      tx.note,
      tx.referenceCode ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Thêm UTF-8 BOM (\uFEFF) để Excel trên Windows mở tiếng Việt không bị lỗi font
  return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function downloadCsvFile(csvContent: string, fileName: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
