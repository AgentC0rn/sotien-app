import type {
  AuthResponse,
  CategoryItem,
  CreateCategoryRequest,
  CreateInviteRequest,
  CreateLedgerRequest,
  CreateTransactionRequest,
  InviteItem,
  LedgerMemberInfo,
  LedgerSummary,
  LoginRequest,
  MonthlySummaryResponse,
  ParseReceiptRequest,
  ParseReceiptResponse,
  RegisterInviteRequest,
  TransactionItem,
  UpdateCategoryRequest,
  UpdateLedgerRequest,
  UpdateProfileRequest,
  UpdateTransactionRequest,
  UserProfile,
  UserStatus,
} from '@shared/api-contract';
import { httpApi } from './httpApi';
import { mockApi } from './mockApi';

export interface ApiService {
  login(body: LoginRequest): Promise<AuthResponse>;
  registerInvite(body: RegisterInviteRequest): Promise<AuthResponse>;
  getMe(): Promise<UserProfile>;
  updateMe(body: UpdateProfileRequest): Promise<UserProfile>;

  getLedgers(): Promise<LedgerSummary[]>;
  createLedger(body: CreateLedgerRequest): Promise<LedgerSummary>;
  updateLedger(ledgerId: string, body: UpdateLedgerRequest): Promise<LedgerSummary>;
  getLedgerMembers(ledgerId: string, month: string): Promise<LedgerMemberInfo[]>;

  getCategories(ledgerId: string): Promise<CategoryItem[]>;
  createCategory(ledgerId: string, body: CreateCategoryRequest): Promise<CategoryItem>;
  updateCategory(ledgerId: string, categoryId: string, body: UpdateCategoryRequest): Promise<CategoryItem>;
  deleteCategory(ledgerId: string, categoryId: string): Promise<void>;

  getTransactions(ledgerId: string, month: string): Promise<TransactionItem[]>;
  createTransactions(ledgerId: string, items: CreateTransactionRequest[]): Promise<TransactionItem[]>;
  updateTransaction(ledgerId: string, txId: string, body: UpdateTransactionRequest): Promise<TransactionItem>;
  deleteTransaction(ledgerId: string, txId: string): Promise<void>;

  getMonthlySummary(ledgerId: string, month: string): Promise<MonthlySummaryResponse>;
  parseReceipt(body: ParseReceiptRequest): Promise<ParseReceiptResponse>;

  getInvites(): Promise<InviteItem[]>;
  createInvite(body: CreateInviteRequest): Promise<InviteItem>;
  deleteInvite(code: string): Promise<void>;
  getAdminUsers(): Promise<UserProfile[]>;
  updateUserStatus(userId: string, status: UserStatus): Promise<UserProfile>;
}

export const IS_MOCK_MODE = import.meta.env.VITE_USE_MOCK !== 'false';
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8787';

export const api: ApiService = IS_MOCK_MODE ? mockApi : httpApi;
