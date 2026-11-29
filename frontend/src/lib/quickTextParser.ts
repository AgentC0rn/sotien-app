import type { CategoryItem, TransactionType } from '@shared/api-contract';
import { parseVndAmount } from '@shared/money';

export interface QuickTextParseResult {
  type: TransactionType;
  amount: number;
  counterparty: string;
  note: string;
  categoryId: string | null;
}

const INCOME_KEYWORDS = ['lương', 'luong', 'thưởng', 'thuong', 'nhận', 'nhan', 'thu ', 'hoàn tiền', 'hoan tien', 'freelance', 'cổ tức', 'bán '];
const TRANSFER_KEYWORDS = ['chuyển nội bộ', 'chuyen noi bo', 'nạp ví', 'nap vi', 'rút ví', 'rut vi', 'chuyển sang momo', 'chuyển sang vcb', 'tự chuyển'];

const CATEGORY_KEYWORD_MAP: Array<{ keywords: string[]; categoryHints: string[] }> = [
  { keywords: ['cafe', 'cà phê', 'ca phe', 'highlands', 'phúc long', 'phuc long', 'starbucks', 'trà sữa', 'tra sua', 'katinat', 'matcha'], categoryHints: ['cafe', 'trà'] },
  { keywords: ['ăn', 'an ', 'phở', 'pho', 'bún', 'bun', 'cơm', 'com ', 'bánh', 'banh', 'nhậu', 'nhau', 'lẩu', 'lau', 'nướng', 'nuong', 'trưa', 'tối', 'sáng', 'shopeefood', 'grabfood'], categoryHints: ['ăn uống'] },
  { keywords: ['xăng', 'xang', 'grab', 'xanh sm', 'be ', 'taxi', 'gửi xe', 'gui xe', 'rửa xe', 'vé xe', 'cầu đường'], categoryHints: ['di chuyển'] },
  { keywords: ['siêu thị', 'sieu thi', 'winmart', 'coopmart', 'bach hoa', 'bách hóa', 'tạp hóa', 'tap hoa', 'đi chợ', 'di cho', 'rau', 'thịt'], categoryHints: ['siêu thị'] },
  { keywords: ['điện', 'dien', 'nước', 'nuoc', 'internet', 'wifi', 'thuê nhà', 'thue nha', 'tiền nhà', 'chung cư', 'evn', 'fpt'], categoryHints: ['nhà cửa', 'hóa đơn'] },
  { keywords: ['shopee', 'lazada', 'tiki', 'tiktok shop', 'quần', 'áo', 'giày', 'mua sắm', 'uniqlo'], categoryHints: ['mua sắm'] },
  { keywords: ['thuốc', 'thuoc', 'khám', 'kham', 'nha khoa', 'bệnh viện', 'long châu', 'pharmacity'], categoryHints: ['sức khỏe'] },
  { keywords: ['phim', 'cgv', 'netflix', 'spotify', 'game', 'karaoke', 'bi-a', 'bida'], categoryHints: ['giải trí'] },
  { keywords: ['đám cưới', 'mừng', 'quà', 'biếu', 'tặng', 'lì xì'], categoryHints: ['hiếu hỉ', 'quà'] },
  { keywords: ['lương', 'luong'], categoryHints: ['lương'] },
  { keywords: ['thưởng', 'thuong', 'freelance', 'dự án'], categoryHints: ['thưởng', 'freelance'] },
  { keywords: ['hoàn', 'hoan', 'thu nợ', 'trả nợ'], categoryHints: ['hoàn tiền', 'thu nợ'] },
];

/**
 * Parse câu nhập nhanh tiếng Việt không cần gọi AI:
 * VD: "cafe highlands 55k", "đổ xăng 80k", "lương tháng 11 22tr", "+350k hoàn tiền shopee"
 */
export function parseQuickText(input: string, categories: CategoryItem[]): QuickTextParseResult | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(/\s+/);
  let amount: number | null = null;
  let amountTokenIndex = -1;
  let explicitSign: '+' | '-' | null = null;

  for (let i = tokens.length - 1; i >= 0; i--) {
    const tok = tokens[i];
    if (!/\d/.test(tok)) continue;
    // Bỏ qua số đi sau chữ "tháng" (VD: "tháng 11")
    const prev = i > 0 ? tokens[i - 1].toLowerCase() : '';
    if ((prev === 'tháng' || prev === 'thang' || prev === 'ngày' || prev === 'ngay') && /^\d{1,2}$/.test(tok)) {
      continue;
    }
    const parsed = parseVndAmount(tok);
    if (parsed !== null && parsed >= 1000) {
      amount = parsed;
      amountTokenIndex = i;
      if (tok.startsWith('+')) explicitSign = '+';
      if (tok.startsWith('-')) explicitSign = '-';
      break;
    }
  }

  if (amount === null) return null;

  const remainingTokens = tokens.filter((_, idx) => idx !== amountTokenIndex);
  const description = remainingTokens.join(' ').trim() || 'Giao dịch nhanh';
  const lower = trimmed.toLowerCase();

  let type: TransactionType = 'expense';
  if (explicitSign === '+') {
    type = 'income';
  } else if (TRANSFER_KEYWORDS.some((kw) => lower.includes(kw))) {
    type = 'transfer';
  } else if (explicitSign !== '-' && INCOME_KEYWORDS.some((kw) => lower.includes(kw))) {
    type = 'income';
  }

  let matchedCategoryId: string | null = null;
  if (type !== 'transfer') {
    const eligible = categories.filter((c) => c.type === type);
    for (const rule of CATEGORY_KEYWORD_MAP) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        const found = eligible.find((c) =>
          rule.categoryHints.some((hint) => c.name.toLowerCase().includes(hint))
        );
        if (found) {
          matchedCategoryId = found.id;
          break;
        }
      }
    }
    if (!matchedCategoryId) {
      const fallback = eligible.find((c) => c.name.toLowerCase().includes('khác')) ?? eligible[0];
      matchedCategoryId = fallback?.id ?? null;
    }
  }

  const counterparty =
    description.charAt(0).toUpperCase() + description.slice(1);

  return {
    type,
    amount,
    counterparty,
    note: description,
    categoryId: matchedCategoryId,
  };
}
