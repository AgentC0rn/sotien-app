import {
  API_ROUTES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type CategoryBreakdownItem,
  type CategoryItem,
  type CreateCategoryRequest,
  type CreateLedgerRequest,
  type CreateTransactionRequest,
  type DailySpendingPoint,
  type DuplicateWarning,
  type LedgerSummary,
  type LocalBackupPayload,
  type MonthlySummaryResponse,
  type ParsedReceiptDraft,
  type ParseReceiptRequest,
  type ParseReceiptResponse,
  type PublicParseReceiptRequest,
  type TransactionItem,
  type UpdateCategoryRequest,
  type UpdateLedgerRequest,
  type UpdateTransactionRequest,
} from '@shared/api-contract';

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'https://sotien-api.sotien-backend.workers.dev'
).replace(/\/$/, '');

const DB_NAME = 'sotien_local_v2';
const STORE = 'kv';
const STATE_KEY = 'state';
const DUPLICATE_WINDOW_MS = 120_000;
const LOCAL_USER = 'local';
const LOCAL_USER_NAME = 'Tôi';

export interface LocalSettings {
  ownAccountHints: string[];
}

interface LocalState {
  ledgers: LedgerSummary[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
  settings: LocalSettings;
}

let state: LocalState | null = null;
let loading: Promise<LocalState> | null = null;
let memoryStore: LocalState | null = null;

function uid(prefix: string): string {
  const rnd =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rnd}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB'));
  });
}

async function readPersisted(): Promise<LocalState | null> {
  if (!hasIndexedDb()) return memoryStore ? (JSON.parse(JSON.stringify(memoryStore)) as LocalState) : null;
  const db = await openDb();
  try {
    return await new Promise<LocalState | null>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as LocalState | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function writePersisted(next: LocalState): Promise<void> {
  if (!hasIndexedDb()) {
    memoryStore = JSON.parse(JSON.stringify(next)) as LocalState;
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(JSON.parse(JSON.stringify(next)), STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function seedCategories(ledgerId: string): CategoryItem[] {
  return [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((cat, idx) => ({
    ...cat,
    id: `${ledgerId}_cat_${idx + 1}`,
    ledgerId,
  }));
}

function newLedger(name: string, monthlyBudget: number | null): LedgerSummary {
  return {
    id: uid('ldg'),
    name,
    type: 'personal',
    ownerId: LOCAL_USER,
    monthlyBudget,
    memberCount: 1,
    myRole: 'owner',
    createdAt: new Date().toISOString(),
  };
}

function freshState(): LocalState {
  const ledger = newLedger('Sổ Cá Nhân', null);
  return {
    ledgers: [ledger],
    categories: seedCategories(ledger.id),
    transactions: [],
    settings: { ownAccountHints: [] },
  };
}

async function getState(): Promise<LocalState> {
  if (state) return state;
  if (!loading) {
    loading = (async () => {
      const persisted = await readPersisted();
      if (persisted && persisted.ledgers?.length) {
        state = persisted;
      } else {
        state = freshState();
        await writePersisted(state);
      }
      return state;
    })().finally(() => {
      loading = null;
    });
  }
  return loading;
}

async function commit(): Promise<void> {
  if (state) await writePersisted(state);
}

/** Chỉ dùng cho test: xoá bộ nhớ đệm & kho lưu trữ giả lập. */
export function resetLocalDbForTests(): void {
  state = null;
  loading = null;
  memoryStore = null;
}

// ---------------- Sổ ----------------

export async function getLedgers(): Promise<LedgerSummary[]> {
  return [...(await getState()).ledgers];
}

export async function createLedger(body: CreateLedgerRequest): Promise<LedgerSummary> {
  const s = await getState();
  const ledger = newLedger(body.name.trim() || 'Sổ mới', body.monthlyBudget ?? null);
  s.ledgers.push(ledger);
  s.categories.push(...seedCategories(ledger.id));
  await commit();
  return ledger;
}

export async function updateLedger(ledgerId: string, body: UpdateLedgerRequest): Promise<LedgerSummary> {
  const s = await getState();
  const ledger = s.ledgers.find((l) => l.id === ledgerId);
  if (!ledger) throw new Error('Không tìm thấy sổ.');
  if (body.name !== undefined) ledger.name = body.name.trim() || ledger.name;
  if (body.monthlyBudget !== undefined) ledger.monthlyBudget = body.monthlyBudget;
  await commit();
  return { ...ledger };
}

export async function deleteLedger(ledgerId: string): Promise<void> {
  const s = await getState();
  if (s.ledgers.length <= 1) throw new Error('Không thể xoá sổ cuối cùng.');
  s.ledgers = s.ledgers.filter((l) => l.id !== ledgerId);
  s.categories = s.categories.filter((c) => c.ledgerId !== ledgerId);
  s.transactions = s.transactions.filter((t) => t.ledgerId !== ledgerId);
  await commit();
}

// ---------------- Danh mục ----------------

export async function getCategories(ledgerId: string): Promise<CategoryItem[]> {
  return (await getState()).categories
    .filter((c) => c.ledgerId === ledgerId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createCategory(ledgerId: string, body: CreateCategoryRequest): Promise<CategoryItem> {
  const s = await getState();
  const maxOrder = Math.max(0, ...s.categories.filter((c) => c.ledgerId === ledgerId).map((c) => c.sortOrder));
  const cat: CategoryItem = {
    id: uid('cat'),
    ledgerId,
    name: body.name.trim(),
    icon: body.icon,
    color: body.color,
    type: body.type,
    monthlyBudget: body.monthlyBudget ?? null,
    sortOrder: maxOrder + 1,
  };
  s.categories.push(cat);
  await commit();
  return cat;
}

export async function updateCategory(
  ledgerId: string,
  categoryId: string,
  body: UpdateCategoryRequest
): Promise<CategoryItem> {
  const s = await getState();
  const cat = s.categories.find((c) => c.id === categoryId && c.ledgerId === ledgerId);
  if (!cat) throw new Error('Không tìm thấy danh mục.');
  if (body.name !== undefined) cat.name = body.name.trim() || cat.name;
  if (body.icon !== undefined) cat.icon = body.icon;
  if (body.color !== undefined) cat.color = body.color;
  if (body.monthlyBudget !== undefined) cat.monthlyBudget = body.monthlyBudget;
  if (body.sortOrder !== undefined) cat.sortOrder = body.sortOrder;
  await commit();
  return { ...cat };
}

export async function deleteCategory(ledgerId: string, categoryId: string): Promise<void> {
  const s = await getState();
  s.categories = s.categories.filter((c) => !(c.id === categoryId && c.ledgerId === ledgerId));
  for (const tx of s.transactions) {
    if (tx.ledgerId === ledgerId && tx.categoryId === categoryId) tx.categoryId = null;
  }
  await commit();
}

// ---------------- Giao dịch ----------------

export async function getTransactions(ledgerId: string, month: string): Promise<TransactionItem[]> {
  return (await getState()).transactions
    .filter((t) => t.ledgerId === ledgerId && t.transactionTime.slice(0, 7) === month)
    .sort((a, b) => b.transactionTime.localeCompare(a.transactionTime));
}

export async function createTransactions(
  ledgerId: string,
  items: CreateTransactionRequest[]
): Promise<TransactionItem[]> {
  const s = await getState();
  if (!s.ledgers.some((l) => l.id === ledgerId)) throw new Error('Không tìm thấy sổ.');
  const now = new Date().toISOString();
  const created: TransactionItem[] = items.map((it) => ({
    id: uid('tx'),
    ledgerId,
    createdBy: LOCAL_USER,
    createdByName: LOCAL_USER_NAME,
    type: it.type,
    amount: Math.round(it.amount),
    categoryId: it.categoryId,
    counterparty: it.counterparty,
    sourceApp: it.sourceApp ?? null,
    referenceCode: it.referenceCode ?? null,
    note: it.note ?? '',
    transactionTime: it.transactionTime,
    imageHash: it.imageHash ?? null,
    confidence: it.confidence ?? null,
    createdAt: now,
  }));
  s.transactions.push(...created);
  await commit();
  return created;
}

export async function updateTransaction(
  ledgerId: string,
  txId: string,
  body: UpdateTransactionRequest
): Promise<TransactionItem> {
  const s = await getState();
  const tx = s.transactions.find((t) => t.id === txId && t.ledgerId === ledgerId);
  if (!tx) throw new Error('Không tìm thấy giao dịch.');
  if (body.type !== undefined) tx.type = body.type;
  if (body.amount !== undefined) tx.amount = Math.round(body.amount);
  if (body.categoryId !== undefined) tx.categoryId = body.categoryId;
  if (body.counterparty !== undefined) tx.counterparty = body.counterparty;
  if (body.sourceApp !== undefined) tx.sourceApp = body.sourceApp;
  if (body.note !== undefined) tx.note = body.note;
  if (body.transactionTime !== undefined) tx.transactionTime = body.transactionTime;
  await commit();
  return { ...tx };
}

export async function deleteTransaction(ledgerId: string, txId: string): Promise<void> {
  const s = await getState();
  s.transactions = s.transactions.filter((t) => !(t.id === txId && t.ledgerId === ledgerId));
  await commit();
}

// ---------------- Thống kê ----------------

function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export async function getMonthlySummary(ledgerId: string, month: string): Promise<MonthlySummaryResponse> {
  const s = await getState();
  const ledger = s.ledgers.find((l) => l.id === ledgerId);
  const txs = s.transactions.filter((t) => t.ledgerId === ledgerId && t.transactionTime.slice(0, 7) === month);
  const cats = new Map(s.categories.filter((c) => c.ledgerId === ledgerId).map((c) => [c.id, c]));

  let totalExpense = 0;
  let totalIncome = 0;
  let totalTransfer = 0;
  const byCat = new Map<string | null, CategoryBreakdownItem>();
  const total = daysInMonth(month);
  const byDay: DailySpendingPoint[] = Array.from({ length: total }, (_, i) => ({
    date: `${month}-${String(i + 1).padStart(2, '0')}`,
    day: i + 1,
    expense: 0,
    income: 0,
  }));

  for (const tx of txs) {
    const dayIdx = Number(tx.transactionTime.slice(8, 10)) - 1;
    if (tx.type === 'expense') {
      totalExpense += tx.amount;
      if (byDay[dayIdx]) byDay[dayIdx].expense += tx.amount;
      const cat = tx.categoryId ? cats.get(tx.categoryId) : undefined;
      const key = cat ? cat.id : null;
      const entry = byCat.get(key) ?? {
        categoryId: key,
        name: cat?.name ?? 'Chưa phân loại',
        icon: cat?.icon ?? '📦',
        color: cat?.color ?? '#64748B',
        total: 0,
        budget: cat?.monthlyBudget ?? null,
        percentage: 0,
        count: 0,
      };
      entry.total += tx.amount;
      entry.count += 1;
      byCat.set(key, entry);
    } else if (tx.type === 'income') {
      totalIncome += tx.amount;
      if (byDay[dayIdx]) byDay[dayIdx].income += tx.amount;
    } else {
      totalTransfer += tx.amount;
    }
  }

  const byCategory = [...byCat.values()]
    .map((c) => ({ ...c, percentage: totalExpense ? Math.round((c.total / totalExpense) * 100) : 0 }))
    .sort((a, b) => b.total - a.total);

  return {
    ledgerId,
    month,
    totalExpense,
    totalIncome,
    totalTransfer,
    netBalance: totalIncome - totalExpense,
    monthlyBudget: ledger?.monthlyBudget ?? null,
    byCategory,
    byDay,
    byMember: [],
  };
}

// ---------------- Cài đặt ----------------

export async function getSettings(): Promise<LocalSettings> {
  return { ...(await getState()).settings };
}

export async function updateSettings(patch: Partial<LocalSettings>): Promise<LocalSettings> {
  const s = await getState();
  s.settings = { ...s.settings, ...patch };
  await commit();
  return { ...s.settings };
}

// ---------------- Trùng lặp 3 tầng (trên máy) ----------------

const duplicateMessages: Record<DuplicateWarning['reason'], string> = {
  image_hash: 'Ảnh này đã được lưu trong sổ.',
  reference_code: 'Mã tham chiếu đã xuất hiện trong một giao dịch của sổ.',
  fuzzy_time_amount: 'Sổ đã có giao dịch cùng số tiền trong khoảng hai phút.',
};

function warn(reason: DuplicateWarning['reason'], id: string): DuplicateWarning {
  return { reason, existingTransactionId: id, message: duplicateMessages[reason] };
}

export async function attachLocalDuplicateWarnings(
  ledgerId: string,
  drafts: ParsedReceiptDraft[]
): Promise<void> {
  const s = await getState();
  const existing = s.transactions.filter((t) => t.ledgerId === ledgerId);
  for (const draft of drafts) {
    const sameImage = existing.find((t) => t.imageHash && t.imageHash === draft.imageHash);
    if (sameImage) {
      draft.duplicateWarning = warn('image_hash', sameImage.id);
      continue;
    }
    const sameRef = draft.referenceCode
      ? existing.find((t) => t.referenceCode && t.referenceCode === draft.referenceCode)
      : undefined;
    if (sameRef) {
      draft.duplicateWarning = warn('reference_code', sameRef.id);
      continue;
    }
    const time = new Date(draft.transactionTime).getTime();
    const fuzzy = existing.find(
      (t) =>
        t.amount === draft.amount &&
        Math.abs(new Date(t.transactionTime).getTime() - time) <= DUPLICATE_WINDOW_MS
    );
    draft.duplicateWarning = fuzzy ? warn('fuzzy_time_amount', fuzzy.id) : null;
  }
}

// ---------------- Quét ảnh bill (cần mạng) ----------------

export async function parseReceipt(body: ParseReceiptRequest): Promise<ParseReceiptResponse> {
  const s = await getState();
  const payload: PublicParseReceiptRequest = {
    mimeType: body.mimeType,
    imageBase64: body.imageBase64,
    imageHash: body.imageHash,
    ...(body.caption ? { caption: body.caption } : {}),
    categories: s.categories
      .filter((c) => c.ledgerId === body.ledgerId)
      .map(({ name, type }) => ({ name, type })),
    ownAccountHints: s.settings.ownAccountHints,
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${API_ROUTES.publicParseReceipt}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Không có kết nối mạng để quét ảnh AI. Bạn vẫn có thể dùng Nhập nhanh chữ hoặc Nhập tay offline.'
    );
  }

  if (!res.ok) {
    let message = `Dịch vụ quét ảnh lỗi (${res.status}).`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      if (err?.error?.message) message = err.error.message;
    } catch {
      // giữ message mặc định
    }
    throw new Error(message);
  }

  const result = (await res.json()) as ParseReceiptResponse;
  const cats = s.categories.filter((c) => c.ledgerId === body.ledgerId);
  for (const draft of result.drafts) {
    const name = draft.suggestedCategoryName.trim().toLowerCase();
    const match =
      draft.type === 'transfer'
        ? undefined
        : cats.find((c) => c.type === draft.type && c.name.trim().toLowerCase() === name);
    draft.categoryId = match?.id ?? null;
  }
  await attachLocalDuplicateWarnings(body.ledgerId, result.drafts);
  return result;
}

// ---------------- Sao lưu / Khôi phục ----------------

export async function exportBackupJson(): Promise<LocalBackupPayload> {
  const s = await getState();
  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    settings: { ownAccountHints: [...s.settings.ownAccountHints] },
    ledgers: JSON.parse(JSON.stringify(s.ledgers)) as LedgerSummary[],
    categories: JSON.parse(JSON.stringify(s.categories)) as CategoryItem[],
    transactions: JSON.parse(JSON.stringify(s.transactions)) as TransactionItem[],
  };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export async function importBackupJson(
  raw: unknown
): Promise<{ ledgerCount: number; transactionCount: number }> {
  if (!isObj(raw) || raw.schemaVersion !== 2) throw new Error('File sao lưu không hợp lệ hoặc sai phiên bản.');
  const { ledgers, categories, transactions, settings } = raw;
  if (!Array.isArray(ledgers) || !ledgers.length || !Array.isArray(categories) || !Array.isArray(transactions)) {
    throw new Error('File sao lưu thiếu dữ liệu sổ / danh mục / giao dịch.');
  }
  const ledgerIds = new Set<string>();
  for (const l of ledgers) {
    if (!isObj(l) || typeof l.id !== 'string' || typeof l.name !== 'string') {
      throw new Error('File sao lưu có sổ không hợp lệ.');
    }
    ledgerIds.add(l.id);
  }
  for (const c of categories) {
    if (!isObj(c) || typeof c.id !== 'string' || typeof c.ledgerId !== 'string' || !ledgerIds.has(c.ledgerId)) {
      throw new Error('File sao lưu có danh mục không hợp lệ.');
    }
  }
  for (const t of transactions) {
    if (
      !isObj(t) ||
      typeof t.id !== 'string' ||
      typeof t.ledgerId !== 'string' ||
      !ledgerIds.has(t.ledgerId) ||
      typeof t.amount !== 'number' ||
      !Number.isFinite(t.amount) ||
      typeof t.transactionTime !== 'string' ||
      !['expense', 'income', 'transfer'].includes(t.type as string)
    ) {
      throw new Error('File sao lưu có giao dịch không hợp lệ.');
    }
  }
  const hints =
    isObj(settings) && Array.isArray(settings.ownAccountHints)
      ? settings.ownAccountHints.filter((h): h is string => typeof h === 'string')
      : [];

  state = {
    ledgers: ledgers as LedgerSummary[],
    categories: categories as CategoryItem[],
    transactions: transactions as TransactionItem[],
    settings: { ownAccountHints: hints },
  };
  await commit();
  return { ledgerCount: state.ledgers.length, transactionCount: state.transactions.length };
}

export async function wipeAllLocalData(): Promise<void> {
  state = freshState();
  await commit();
}

export const localApi = {
  getLedgers,
  createLedger,
  updateLedger,
  deleteLedger,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getTransactions,
  createTransactions,
  updateTransaction,
  deleteTransaction,
  getMonthlySummary,
  parseReceipt,
  getSettings,
  updateSettings,
  exportBackupJson,
  importBackupJson,
  wipeAllLocalData,
};
