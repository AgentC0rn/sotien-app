import {
  API_ROUTES,
  type ApiErrorPayload,
  type AuthResponse,
  type CategoryItem,
  type CreateCategoryRequest,
  type CreateInviteRequest,
  type CreateLedgerRequest,
  type CreateTransactionRequest,
  type InviteItem,
  type LedgerMemberInfo,
  type LedgerSummary,
  type LoginRequest,
  type MonthlySummaryResponse,
  type ParseReceiptRequest,
  type ParseReceiptResponse,
  type RegisterInviteRequest,
  type TransactionItem,
  type UpdateCategoryRequest,
  type UpdateLedgerRequest,
  type UpdateProfileRequest,
  type UpdateTransactionRequest,
  type UserProfile,
  type UserStatus,
} from '@shared/api-contract';
import { getAuthToken } from '@/lib/tokenStorage';
import type { ApiService } from './api';

const BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://127.0.0.1:8787').replace(
  /\/$/,
  ''
);

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}, withAuth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (withAuth) {
    const token = await getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const errPayload = payload as ApiErrorPayload | null;
    if (res.status === 401) {
      window.dispatchEvent(new Event('sotien:unauthorized'));
    }
    throw new ApiRequestError(
      res.status,
      errPayload?.error?.code ?? 'INTERNAL_ERROR',
      errPayload?.error?.message ?? `Lỗi máy chủ (${res.status})`
    );
  }

  return payload as T;
}

export const httpApi: ApiService = {
  login: (body: LoginRequest) =>
    requestJson<AuthResponse>(API_ROUTES.login, { method: 'POST', body: JSON.stringify(body) }, false),

  registerInvite: (body: RegisterInviteRequest) =>
    requestJson<AuthResponse>(API_ROUTES.registerInvite, { method: 'POST', body: JSON.stringify(body) }, false),

  getMe: () => requestJson<UserProfile>(API_ROUTES.me),

  updateMe: (body: UpdateProfileRequest) =>
    requestJson<UserProfile>(API_ROUTES.me, { method: 'PATCH', body: JSON.stringify(body) }),

  getLedgers: () => requestJson<LedgerSummary[]>(API_ROUTES.ledgers),

  createLedger: (body: CreateLedgerRequest) =>
    requestJson<LedgerSummary>(API_ROUTES.ledgers, { method: 'POST', body: JSON.stringify(body) }),

  updateLedger: (ledgerId: string, body: UpdateLedgerRequest) =>
    requestJson<LedgerSummary>(API_ROUTES.ledgerById(ledgerId), { method: 'PATCH', body: JSON.stringify(body) }),

  getLedgerMembers: (ledgerId: string, month: string) =>
    requestJson<LedgerMemberInfo[]>(`${API_ROUTES.ledgerMembers(ledgerId)}?month=${encodeURIComponent(month)}`),

  getCategories: (ledgerId: string) => requestJson<CategoryItem[]>(API_ROUTES.categories(ledgerId)),

  createCategory: (ledgerId: string, body: CreateCategoryRequest) =>
    requestJson<CategoryItem>(API_ROUTES.categories(ledgerId), { method: 'POST', body: JSON.stringify(body) }),

  updateCategory: (ledgerId: string, categoryId: string, body: UpdateCategoryRequest) =>
    requestJson<CategoryItem>(API_ROUTES.categoryById(ledgerId, categoryId), {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteCategory: (ledgerId: string, categoryId: string) =>
    requestJson<void>(API_ROUTES.categoryById(ledgerId, categoryId), { method: 'DELETE' }),

  getTransactions: (ledgerId: string, month: string) =>
    requestJson<TransactionItem[]>(
      `${API_ROUTES.transactions(ledgerId)}?month=${encodeURIComponent(month)}`
    ),

  createTransactions: (ledgerId: string, items: CreateTransactionRequest[]) =>
    requestJson<TransactionItem[]>(API_ROUTES.transactions(ledgerId), {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  updateTransaction: (ledgerId: string, txId: string, body: UpdateTransactionRequest) =>
    requestJson<TransactionItem>(API_ROUTES.transactionById(ledgerId, txId), {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteTransaction: (ledgerId: string, txId: string) =>
    requestJson<void>(API_ROUTES.transactionById(ledgerId, txId), { method: 'DELETE' }),

  getMonthlySummary: (ledgerId: string, month: string) =>
    requestJson<MonthlySummaryResponse>(API_ROUTES.summary(ledgerId, month)),

  parseReceipt: (body: ParseReceiptRequest) =>
    requestJson<ParseReceiptResponse>(API_ROUTES.parseReceipt, { method: 'POST', body: JSON.stringify(body) }),

  getInvites: () => requestJson<InviteItem[]>(API_ROUTES.adminInvites),

  createInvite: (body: CreateInviteRequest) =>
    requestJson<InviteItem>(API_ROUTES.adminInvites, { method: 'POST', body: JSON.stringify(body) }),

  deleteInvite: (code: string) =>
    requestJson<void>(API_ROUTES.adminInviteByCode(code), { method: 'DELETE' }),

  getAdminUsers: () => requestJson<UserProfile[]>(API_ROUTES.adminUsers),

  updateUserStatus: (userId: string, status: UserStatus) =>
    requestJson<UserProfile>(API_ROUTES.adminUserStatus(userId), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};
