// Single Source of Truth giữa Frontend (Antigravity) và Backend (Codex)

export type TransactionType = 'expense' | 'income' | 'transfer';
export type UserRole = 'admin' | 'member';
export type UserStatus = 'active' | 'revoked';
export type LedgerType = 'personal' | 'shared';
export type LedgerMemberRole = 'owner' | 'member';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  ownAccountHints: string[]; // Tên / số tài khoản của bản thân giúp AI nhận diện chuyển nội bộ
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterInviteRequest {
  inviteCode: string;
  username: string;
  displayName: string;
  password: string;
}

export interface UpdateProfileRequest {
  displayName?: string;
  ownAccountHints?: string[];
}

export interface LedgerSummary {
  id: string;
  name: string;
  type: LedgerType;
  ownerId: string;
  monthlyBudget: number | null;
  memberCount: number;
  myRole: LedgerMemberRole;
  createdAt: string;
}

export interface CreateLedgerRequest {
  name: string;
  type: LedgerType;
  monthlyBudget?: number | null;
}

export interface UpdateLedgerRequest {
  name?: string;
  monthlyBudget?: number | null;
}

export interface LedgerMemberInfo {
  userId: string;
  username: string;
  displayName: string;
  role: LedgerMemberRole;
  monthExpenseTotal: number;
  monthIncomeTotal: number;
  transactionCount: number;
}

export interface CategoryItem {
  id: string;
  ledgerId: string;
  name: string;
  icon: string; // Emoji hoặc mã icon ngắn
  color: string; // Hex color VD: #10B981
  type: 'expense' | 'income';
  monthlyBudget: number | null;
  sortOrder: number;
}

export interface CreateCategoryRequest {
  name: string;
  icon: string;
  color: string;
  type: 'expense' | 'income';
  monthlyBudget?: number | null;
}

export interface UpdateCategoryRequest {
  name?: string;
  icon?: string;
  color?: string;
  monthlyBudget?: number | null;
  sortOrder?: number;
}

export interface TransactionItem {
  id: string;
  ledgerId: string;
  createdBy: string;
  createdByName: string;
  type: TransactionType;
  amount: number; // Số nguyên VNĐ dương, VD: 125000
  categoryId: string | null;
  counterparty: string;
  sourceApp: string | null; // VD: Techcombank, VCB, MoMo, Tiền mặt
  referenceCode: string | null;
  note: string;
  transactionTime: string; // ISO 8601 theo GMT+7 (+07:00)
  imageHash: string | null;
  confidence: number | null;
  createdAt: string;
}

export interface CreateTransactionRequest {
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  counterparty: string;
  sourceApp?: string | null;
  referenceCode?: string | null;
  note?: string;
  transactionTime: string;
  imageHash?: string | null;
  confidence?: number | null;
}

export interface UpdateTransactionRequest {
  type?: TransactionType;
  amount?: number;
  categoryId?: string | null;
  counterparty?: string;
  sourceApp?: string | null;
  note?: string;
  transactionTime?: string;
}

export interface DuplicateWarning {
  reason: 'image_hash' | 'reference_code' | 'fuzzy_time_amount';
  existingTransactionId: string;
  message: string;
}

export interface ParsedReceiptDraft {
  tempId: string;
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  suggestedCategoryName: string;
  counterparty: string;
  sourceApp: string | null;
  referenceCode: string | null;
  note: string;
  transactionTime: string;
  confidence: number; // 0.0 -> 1.0
  imageHash: string;
  duplicateWarning: DuplicateWarning | null;
}

export interface ParseReceiptRequest {
  ledgerId: string;
  imageBase64: string; // Không kèm tiền tố data:image/...;base64,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  imageHash: string; // SHA-256 hex của ảnh gốc/nén
  caption?: string;
}

export interface ParseReceiptResponse {
  isFinancialDocument: boolean;
  rejectionReason?: string;
  drafts: ParsedReceiptDraft[];
}

export interface PublicParseReceiptRequest {
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  imageBase64: string;
  imageHash: string;
  caption?: string;
  categories?: Array<{ name: string; type: 'expense' | 'income' }>;
  ownAccountHints?: string[];
}

export interface LocalBackupPayload {
  schemaVersion: 2;
  exportedAt: string;
  settings: {
    ownAccountHints: string[];
    theme?: 'dark' | 'light';
  };
  ledgers: LedgerSummary[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  icon: string;
  color: string;
  total: number;
  budget: number | null;
  percentage: number;
  count: number;
}

export interface DailySpendingPoint {
  date: string; // YYYY-MM-DD
  day: number; // 1..31
  expense: number;
  income: number;
}

export interface MemberContributionItem {
  userId: string;
  displayName: string;
  expenseTotal: number;
  incomeTotal: number;
  percentage: number;
  count: number;
}

export interface MonthlySummaryResponse {
  ledgerId: string;
  month: string; // YYYY-MM
  totalExpense: number;
  totalIncome: number;
  totalTransfer: number;
  netBalance: number;
  monthlyBudget: number | null;
  byCategory: CategoryBreakdownItem[];
  byDay: DailySpendingPoint[];
  byMember: MemberContributionItem[];
}

export interface InviteItem {
  code: string;
  createdBy: string;
  targetLedgerId: string | null;
  targetLedgerName: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  createdAt: string;
}

export interface CreateInviteRequest {
  targetLedgerId?: string | null;
  maxUses: number;
  expiresInHours: number;
}

export interface ApiErrorPayload {
  error: {
    code:
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'VALIDATION_ERROR'
      | 'INVITE_INVALID'
      | 'RATE_LIMITED'
      | 'AI_PARSE_FAILED'
      | 'INTERNAL_ERROR';
    message: string;
  };
}

export const API_ROUTES = {
  login: '/api/auth/login',
  registerInvite: '/api/auth/register-invite',
  me: '/api/auth/me',
  ledgers: '/api/ledgers',
  ledgerById: (id: string) => `/api/ledgers/${id}`,
  ledgerMembers: (id: string) => `/api/ledgers/${id}/members`,
  categories: (ledgerId: string) => `/api/ledgers/${ledgerId}/categories`,
  categoryById: (ledgerId: string, categoryId: string) =>
    `/api/ledgers/${ledgerId}/categories/${categoryId}`,
  transactions: (ledgerId: string) => `/api/ledgers/${ledgerId}/transactions`,
  transactionById: (ledgerId: string, txId: string) =>
    `/api/ledgers/${ledgerId}/transactions/${txId}`,
  summary: (ledgerId: string, month: string) =>
    `/api/ledgers/${ledgerId}/summary?month=${encodeURIComponent(month)}`,
  parseReceipt: '/api/receipts/parse',
  publicParseReceipt: '/api/public/receipts/parse',
  adminInvites: '/api/admin/invites',
  adminInviteByCode: (code: string) => `/api/admin/invites/${encodeURIComponent(code)}`,
  adminUsers: '/api/admin/users',
  adminUserStatus: (userId: string) => `/api/admin/users/${userId}/status`,
} as const;

export const DEFAULT_EXPENSE_CATEGORIES: Array<Omit<CategoryItem, 'id' | 'ledgerId'>> = [
  { name: 'Ăn uống', icon: '🍜', color: '#F97316', type: 'expense', monthlyBudget: 4500000, sortOrder: 1 },
  { name: 'Cafe & Trà', icon: '☕', color: '#D97706', type: 'expense', monthlyBudget: 1200000, sortOrder: 2 },
  { name: 'Di chuyển', icon: '🚗', color: '#38BDF8', type: 'expense', monthlyBudget: 1500000, sortOrder: 3 },
  { name: 'Siêu thị', icon: '🛒', color: '#22C55E', type: 'expense', monthlyBudget: 3000000, sortOrder: 4 },
  { name: 'Nhà cửa & Hóa đơn', icon: '🏠', color: '#A855F7', type: 'expense', monthlyBudget: 4000000, sortOrder: 5 },
  { name: 'Mua sắm', icon: '🛍️', color: '#EC4899', type: 'expense', monthlyBudget: 2000000, sortOrder: 6 },
  { name: 'Sức khỏe', icon: '💊', color: '#EF4444', type: 'expense', monthlyBudget: null, sortOrder: 7 },
  { name: 'Giải trí', icon: '🎬', color: '#6366F1', type: 'expense', monthlyBudget: null, sortOrder: 8 },
  { name: 'Hiếu hỉ & Quà', icon: '🎁', color: '#14B8A6', type: 'expense', monthlyBudget: null, sortOrder: 9 },
  { name: 'Khác', icon: '📦', color: '#64748B', type: 'expense', monthlyBudget: null, sortOrder: 10 },
];

export const DEFAULT_INCOME_CATEGORIES: Array<Omit<CategoryItem, 'id' | 'ledgerId'>> = [
  { name: 'Lương', icon: '💼', color: '#10B981', type: 'income', monthlyBudget: null, sortOrder: 11 },
  { name: 'Thưởng / Freelance', icon: '💰', color: '#34D399', type: 'income', monthlyBudget: null, sortOrder: 12 },
  { name: 'Hoàn tiền / Thu nợ', icon: '💵', color: '#06B6D4', type: 'income', monthlyBudget: null, sortOrder: 13 },
  { name: 'Thu khác', icon: '📥', color: '#84CC16', type: 'income', monthlyBudget: null, sortOrder: 14 },
];
