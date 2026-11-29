import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type AuthResponse,
  type CategoryBreakdownItem,
  type CategoryItem,
  type CreateCategoryRequest,
  type CreateInviteRequest,
  type CreateLedgerRequest,
  type CreateTransactionRequest,
  type DailySpendingPoint,
  type DuplicateWarning,
  type InviteItem,
  type LedgerMemberInfo,
  type LedgerSummary,
  type LoginRequest,
  type MemberContributionItem,
  type MonthlySummaryResponse,
  type ParsedReceiptDraft,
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
import { getCurrentMonthKey } from '@shared/money';
import { getAuthToken } from '@/lib/tokenStorage';
import type { ApiService } from './api';

const STORAGE_KEY = 'sotien_mock_db_v1';

interface MockUserRecord extends UserProfile {
  password: string;
}

interface MockLedgerRecord {
  id: string;
  name: string;
  type: 'personal' | 'shared';
  ownerId: string;
  monthlyBudget: number | null;
  createdAt: string;
}

interface MockMemberRecord {
  ledgerId: string;
  userId: string;
  role: 'owner' | 'member';
}

interface MockInviteRecord {
  code: string;
  createdBy: string;
  targetLedgerId: string | null;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  createdAt: string;
}

interface MockDb {
  users: MockUserRecord[];
  ledgers: MockLedgerRecord[];
  members: MockMemberRecord[];
  categories: CategoryItem[];
  transactions: TransactionItem[];
  invites: MockInviteRecord[];
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function daysAgoIso(daysAgo: number, hour = 12, minute = 15): string {
  const d = new Date();
  d.setDate(Math.max(1, d.getDate() - daysAgo));
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00+07:00`;
}

function createCategoriesForLedger(ledgerId: string): CategoryItem[] {
  return [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].map((cat, idx) => ({
    ...cat,
    id: `${ledgerId}_cat_${idx + 1}`,
    ledgerId,
  }));
}

function buildInitialDb(): MockDb {
  const now = new Date().toISOString();
  const users: MockUserRecord[] = [
    {
      id: 'usr_admin',
      username: 'tung',
      displayName: 'Tùng Nguyễn',
      password: '123456',
      role: 'admin',
      status: 'active',
      ownAccountHints: ['NGUYEN VAN TUNG', 'TCB 1903888', 'VCB 001100'],
      createdAt: now,
    },
    {
      id: 'usr_member',
      username: 'linh',
      displayName: 'Linh Trần',
      password: '123456',
      role: 'member',
      status: 'active',
      ownAccountHints: ['TRAN THI LINH'],
      createdAt: now,
    },
  ];

  const ledgers: MockLedgerRecord[] = [
    {
      id: 'ldg_personal',
      name: 'Sổ Cá Nhân',
      type: 'personal',
      ownerId: 'usr_admin',
      monthlyBudget: 12_000_000,
      createdAt: now,
    },
    {
      id: 'ldg_family',
      name: 'Sổ Gia Đình',
      type: 'shared',
      ownerId: 'usr_admin',
      monthlyBudget: 20_000_000,
      createdAt: now,
    },
    {
      id: 'ldg_linh_personal',
      name: 'Sổ Cá Nhân',
      type: 'personal',
      ownerId: 'usr_member',
      monthlyBudget: 8_000_000,
      createdAt: now,
    },
  ];

  const members: MockMemberRecord[] = [
    { ledgerId: 'ldg_personal', userId: 'usr_admin', role: 'owner' },
    { ledgerId: 'ldg_family', userId: 'usr_admin', role: 'owner' },
    { ledgerId: 'ldg_family', userId: 'usr_member', role: 'member' },
    { ledgerId: 'ldg_linh_personal', userId: 'usr_member', role: 'owner' },
  ];

  const categories = [
    ...createCategoriesForLedger('ldg_personal'),
    ...createCategoriesForLedger('ldg_family'),
    ...createCategoriesForLedger('ldg_linh_personal'),
  ];

  const transactions: TransactionItem[] = [
    {
      id: 'tx_1',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'income',
      amount: 24_500_000,
      categoryId: 'ldg_personal_cat_11',
      counterparty: 'Công ty TechVN',
      sourceApp: 'Techcombank',
      referenceCode: 'FT26110019283',
      note: 'Lương tháng này',
      transactionTime: daysAgoIso(12, 9, 5),
      imageHash: null,
      confidence: 0.99,
      createdAt: now,
    },
    {
      id: 'tx_2',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 65_000,
      categoryId: 'ldg_personal_cat_2',
      counterparty: 'Highlands Coffee',
      sourceApp: 'MoMo',
      referenceCode: 'MM88271625',
      note: 'Phin sữa đá + bánh mì sáng',
      transactionTime: daysAgoIso(0, 8, 42),
      imageHash: null,
      confidence: 0.96,
      createdAt: now,
    },
    {
      id: 'tx_3',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 145_000,
      categoryId: 'ldg_personal_cat_1',
      counterparty: 'Phở Thìn 13 Lò Đúc',
      sourceApp: 'Vietcombank',
      referenceCode: 'VCB99182736',
      note: 'Ăn trưa với đồng nghiệp',
      transactionTime: daysAgoIso(0, 12, 18),
      imageHash: null,
      confidence: 0.95,
      createdAt: now,
    },
    {
      id: 'tx_4',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 85_000,
      categoryId: 'ldg_personal_cat_3',
      counterparty: 'Petrolimex Cầu Giấy',
      sourceApp: 'Techcombank',
      referenceCode: 'FT261188271',
      note: 'Đổ đầy bình xăng RON95',
      transactionTime: daysAgoIso(1, 18, 10),
      imageHash: null,
      confidence: 0.94,
      createdAt: now,
    },
    {
      id: 'tx_5',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 420_000,
      categoryId: 'ldg_personal_cat_6',
      counterparty: 'Shopee VN',
      sourceApp: 'ShopeePay',
      referenceCode: 'SP26114412',
      note: 'Cáp sạc USB-C & ốp lưng Pixel 7 Pro',
      transactionTime: daysAgoIso(2, 21, 30),
      imageHash: null,
      confidence: 0.97,
      createdAt: now,
    },
    {
      id: 'tx_6',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'transfer',
      amount: 2_000_000,
      categoryId: null,
      counterparty: 'Ví MoMo (Tùng Nguyễn)',
      sourceApp: 'Techcombank',
      referenceCode: 'FT261155019',
      note: 'Nạp tiền ví MoMo nội bộ',
      transactionTime: daysAgoIso(3, 10, 0),
      imageHash: null,
      confidence: 0.98,
      createdAt: now,
    },
    {
      id: 'tx_7',
      ledgerId: 'ldg_personal',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 680_000,
      categoryId: 'ldg_personal_cat_1',
      counterparty: 'Gogi House',
      sourceApp: 'MB Bank',
      referenceCode: 'MB77281991',
      note: 'Liên hoan cuối tuần',
      transactionTime: daysAgoIso(4, 20, 15),
      imageHash: null,
      confidence: 0.93,
      createdAt: now,
    },
    // Dữ liệu Sổ Gia Đình (Shared Ledger)
    {
      id: 'tx_fam_1',
      ledgerId: 'ldg_family',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 1_850_000,
      categoryId: 'ldg_family_cat_5',
      counterparty: 'EVN Hà Nội',
      sourceApp: 'Techcombank',
      referenceCode: 'EVN2611991',
      note: 'Tiền điện tháng này',
      transactionTime: daysAgoIso(2, 14, 22),
      imageHash: null,
      confidence: 0.99,
      createdAt: now,
    },
    {
      id: 'tx_fam_2',
      ledgerId: 'ldg_family',
      createdBy: 'usr_member',
      createdByName: 'Linh Trần',
      type: 'expense',
      amount: 1_120_000,
      categoryId: 'ldg_family_cat_4',
      counterparty: 'WinMart+',
      sourceApp: 'Vietcombank',
      referenceCode: 'VCB5541223',
      note: 'Đi siêu thị thực phẩm cả tuần',
      transactionTime: daysAgoIso(1, 17, 45),
      imageHash: null,
      confidence: 0.95,
      createdAt: now,
    },
    {
      id: 'tx_fam_3',
      ledgerId: 'ldg_family',
      createdBy: 'usr_member',
      createdByName: 'Linh Trần',
      type: 'expense',
      amount: 490_000,
      categoryId: 'ldg_family_cat_1',
      counterparty: 'Bún Chả Hàng Mành',
      sourceApp: 'MoMo',
      referenceCode: 'MM3391882',
      note: 'Bữa tối cả nhà',
      transactionTime: daysAgoIso(0, 19, 15),
      imageHash: null,
      confidence: 0.94,
      createdAt: now,
    },
    {
      id: 'tx_fam_4',
      ledgerId: 'ldg_family',
      createdBy: 'usr_admin',
      createdByName: 'Tùng Nguyễn',
      type: 'expense',
      amount: 320_000,
      categoryId: 'ldg_family_cat_5',
      counterparty: 'FPT Telecom',
      sourceApp: 'Techcombank',
      referenceCode: 'FPT261108',
      note: 'Cước Internet cáp quang',
      transactionTime: daysAgoIso(5, 9, 40),
      imageHash: null,
      confidence: 0.98,
      createdAt: now,
    },
  ];

  const nextWeek = new Date(Date.now() + 7 * 86400_000).toISOString();
  const invites: MockInviteRecord[] = [
    {
      code: 'ST-GIADINH26',
      createdBy: 'usr_admin',
      targetLedgerId: 'ldg_family',
      maxUses: 5,
      usedCount: 1,
      expiresAt: nextWeek,
      createdAt: now,
    },
  ];

  return { users, ledgers, members, categories, transactions, invites };
}

function loadDb(): MockDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as MockDb;
    }
  } catch {
    // Fallback tạo mới
  }
  const initial = buildInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: MockDb): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Bỏ qua nếu đầy quota
  }
}

export function resetMockDb(): void {
  localStorage.removeItem(STORAGE_KEY);
  loadDb();
}

function sanitizeUser(u: MockUserRecord): UserProfile {
  const { password: _, ...profile } = u;
  return profile;
}

async function delay(ms = 180): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

async function requireCurrentUser(db: MockDb): Promise<MockUserRecord> {
  const token = await getAuthToken();
  if (!token || !token.startsWith('mock_jwt_')) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
  const userId = token.replace('mock_jwt_', '');
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    throw new Error('Không tìm thấy tài khoản.');
  }
  if (user.status !== 'active') {
    throw new Error('Tài khoản của bạn đã bị Admin tạm khóa.');
  }
  return user;
}

function checkDuplicate(
  db: MockDb,
  ledgerId: string,
  imageHash: string,
  referenceCode: string | null,
  amount: number,
  transactionTime: string
): DuplicateWarning | null {
  const ledgerTxs = db.transactions.filter((t) => t.ledgerId === ledgerId);
  const byHash = ledgerTxs.find((t) => t.imageHash && t.imageHash === imageHash);
  if (byHash) {
    return {
      reason: 'image_hash',
      existingTransactionId: byHash.id,
      message: `Ảnh này đã được lưu trước đó (${byHash.counterparty} - ${byHash.amount.toLocaleString('vi-VN')}đ).`,
    };
  }
  if (referenceCode) {
    const byRef = ledgerTxs.find((t) => t.referenceCode && t.referenceCode === referenceCode);
    if (byRef) {
      return {
        reason: 'reference_code',
        existingTransactionId: byRef.id,
        message: `Trùng mã giao dịch ${referenceCode} đã ghi trước đó.`,
      };
    }
  }
  const targetTs = new Date(transactionTime).getTime();
  const byFuzzy = ledgerTxs.find(
    (t) =>
      t.amount === amount &&
      Math.abs(new Date(t.transactionTime).getTime() - targetTs) <= 120_000
  );
  if (byFuzzy) {
    return {
      reason: 'fuzzy_time_amount',
      existingTransactionId: byFuzzy.id,
      message: `Phát hiện giao dịch cùng số tiền trong vòng 2 phút (${byFuzzy.counterparty}).`,
    };
  }
  return null;
}

const SAMPLE_AI_RECEIPTS = [
  {
    sourceApp: 'Techcombank',
    counterparty: 'Katinat Saigon Kafe',
    amount: 79_000,
    categoryHint: 'cafe',
    note: 'Thanh toán VietQR trà sữa ô long',
  },
  {
    sourceApp: 'Vietcombank',
    counterparty: 'Bún Bò Huế O Xuân',
    amount: 115_000,
    categoryHint: 'ăn uống',
    note: 'Chuyển khoản bữa trưa',
  },
  {
    sourceApp: 'MoMo',
    counterparty: 'Grab Transport',
    amount: 54_000,
    categoryHint: 'di chuyển',
    note: 'Thanh toán chuyến xe GrabCar',
  },
  {
    sourceApp: 'MB Bank',
    counterparty: 'Circle K Vietnam',
    amount: 92_000,
    categoryHint: 'siêu thị',
    note: 'Mua đồ tiện lợi',
  },
];

export const mockApi: ApiService = {
  async login(body: LoginRequest): Promise<AuthResponse> {
    await delay(220);
    const db = loadDb();
    const user = db.users.find(
      (u) => u.username.toLowerCase() === body.username.trim().toLowerCase() && u.password === body.password
    );
    if (!user) {
      throw new Error('Sai tên đăng nhập hoặc mật khẩu.');
    }
    if (user.status !== 'active') {
      throw new Error('Tài khoản này đã bị thu hồi quyền truy cập.');
    }
    return {
      token: `mock_jwt_${user.id}`,
      user: sanitizeUser(user),
    };
  },

  async registerInvite(body: RegisterInviteRequest): Promise<AuthResponse> {
    await delay(260);
    const db = loadDb();
    const code = body.inviteCode.trim().toUpperCase();
    const invite = db.invites.find((i) => i.code.toUpperCase() === code);
    if (!invite) {
      throw new Error('Mã mời không tồn tại.');
    }
    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      throw new Error('Mã mời đã hết hạn.');
    }
    if (invite.usedCount >= invite.maxUses) {
      throw new Error('Mã mời đã hết lượt sử dụng.');
    }
    const username = body.username.trim().toLowerCase();
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      throw new Error('Tên đăng nhập này đã được sử dụng.');
    }

    const now = new Date().toISOString();
    const newUser: MockUserRecord = {
      id: uid('usr'),
      username,
      displayName: body.displayName.trim() || username,
      password: body.password,
      role: 'member',
      status: 'active',
      ownAccountHints: [],
      createdAt: now,
    };
    db.users.push(newUser);

    const personalLedgerId = uid('ldg');
    db.ledgers.push({
      id: personalLedgerId,
      name: 'Sổ Cá Nhân',
      type: 'personal',
      ownerId: newUser.id,
      monthlyBudget: 10_000_000,
      createdAt: now,
    });
    db.members.push({ ledgerId: personalLedgerId, userId: newUser.id, role: 'owner' });
    db.categories.push(...createCategoriesForLedger(personalLedgerId));

    if (invite.targetLedgerId && db.ledgers.some((l) => l.id === invite.targetLedgerId)) {
      db.members.push({ ledgerId: invite.targetLedgerId, userId: newUser.id, role: 'member' });
    }

    invite.usedCount += 1;
    saveDb(db);

    return {
      token: `mock_jwt_${newUser.id}`,
      user: sanitizeUser(newUser),
    };
  },

  async getMe(): Promise<UserProfile> {
    await delay(100);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    return sanitizeUser(user);
  },

  async updateMe(body: UpdateProfileRequest): Promise<UserProfile> {
    await delay(160);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    if (body.displayName !== undefined) user.displayName = body.displayName.trim() || user.displayName;
    if (body.ownAccountHints !== undefined) user.ownAccountHints = body.ownAccountHints;
    saveDb(db);
    return sanitizeUser(user);
  },

  async getLedgers(): Promise<LedgerSummary[]> {
    await delay(120);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    const myMemberships = db.members.filter((m) => m.userId === user.id);

    return myMemberships
      .map((m) => {
        const ledger = db.ledgers.find((l) => l.id === m.ledgerId);
        if (!ledger) return null;
        const memberCount = db.members.filter((x) => x.ledgerId === ledger.id).length;
        return {
          ...ledger,
          memberCount,
          myRole: m.role,
        } satisfies LedgerSummary;
      })
      .filter((x): x is LedgerSummary => x !== null);
  },

  async createLedger(body: CreateLedgerRequest): Promise<LedgerSummary> {
    await delay(180);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    const now = new Date().toISOString();
    const id = uid('ldg');
    const newLedger: MockLedgerRecord = {
      id,
      name: body.name.trim(),
      type: body.type,
      ownerId: user.id,
      monthlyBudget: body.monthlyBudget ?? null,
      createdAt: now,
    };
    db.ledgers.push(newLedger);
    db.members.push({ ledgerId: id, userId: user.id, role: 'owner' });
    db.categories.push(...createCategoriesForLedger(id));
    saveDb(db);
    return { ...newLedger, memberCount: 1, myRole: 'owner' };
  },

  async updateLedger(ledgerId: string, body: UpdateLedgerRequest): Promise<LedgerSummary> {
    await delay(150);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    const ledger = db.ledgers.find((l) => l.id === ledgerId);
    if (!ledger) throw new Error('Không tìm thấy sổ.');
    if (body.name !== undefined) ledger.name = body.name.trim() || ledger.name;
    if (body.monthlyBudget !== undefined) ledger.monthlyBudget = body.monthlyBudget;
    saveDb(db);
    const membership = db.members.find((m) => m.ledgerId === ledgerId && m.userId === user.id);
    return {
      ...ledger,
      memberCount: db.members.filter((m) => m.ledgerId === ledgerId).length,
      myRole: membership?.role ?? 'member',
    };
  },

  async getLedgerMembers(ledgerId: string, month: string): Promise<LedgerMemberInfo[]> {
    await delay(120);
    const db = loadDb();
    await requireCurrentUser(db);
    const members = db.members.filter((m) => m.ledgerId === ledgerId);
    const monthTxs = db.transactions.filter(
      (t) => t.ledgerId === ledgerId && t.transactionTime.startsWith(month)
    );

    return members.map((m) => {
      const u = db.users.find((x) => x.id === m.userId);
      const userTxs = monthTxs.filter((t) => t.createdBy === m.userId);
      const monthExpenseTotal = userTxs
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);
      const monthIncomeTotal = userTxs
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0);
      return {
        userId: m.userId,
        username: u?.username ?? 'unknown',
        displayName: u?.displayName ?? 'Thành viên',
        role: m.role,
        monthExpenseTotal,
        monthIncomeTotal,
        transactionCount: userTxs.length,
      };
    });
  },

  async getCategories(ledgerId: string): Promise<CategoryItem[]> {
    await delay(80);
    const db = loadDb();
    await requireCurrentUser(db);
    return db.categories
      .filter((c) => c.ledgerId === ledgerId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async createCategory(ledgerId: string, body: CreateCategoryRequest): Promise<CategoryItem> {
    await delay(150);
    const db = loadDb();
    await requireCurrentUser(db);
    const existing = db.categories.filter((c) => c.ledgerId === ledgerId);
    const cat: CategoryItem = {
      id: uid(`${ledgerId}_cat`),
      ledgerId,
      name: body.name.trim(),
      icon: body.icon || '🏷️',
      color: body.color || '#10B981',
      type: body.type,
      monthlyBudget: body.monthlyBudget ?? null,
      sortOrder: existing.length + 1,
    };
    db.categories.push(cat);
    saveDb(db);
    return cat;
  },

  async updateCategory(ledgerId: string, categoryId: string, body: UpdateCategoryRequest): Promise<CategoryItem> {
    await delay(140);
    const db = loadDb();
    await requireCurrentUser(db);
    const cat = db.categories.find((c) => c.ledgerId === ledgerId && c.id === categoryId);
    if (!cat) throw new Error('Không tìm thấy danh mục.');
    if (body.name !== undefined) cat.name = body.name.trim() || cat.name;
    if (body.icon !== undefined) cat.icon = body.icon;
    if (body.color !== undefined) cat.color = body.color;
    if (body.monthlyBudget !== undefined) cat.monthlyBudget = body.monthlyBudget;
    if (body.sortOrder !== undefined) cat.sortOrder = body.sortOrder;
    saveDb(db);
    return cat;
  },

  async deleteCategory(ledgerId: string, categoryId: string): Promise<void> {
    await delay(120);
    const db = loadDb();
    await requireCurrentUser(db);
    db.categories = db.categories.filter((c) => !(c.ledgerId === ledgerId && c.id === categoryId));
    db.transactions.forEach((t) => {
      if (t.ledgerId === ledgerId && t.categoryId === categoryId) {
        t.categoryId = null;
      }
    });
    saveDb(db);
  },

  async getTransactions(ledgerId: string, month: string): Promise<TransactionItem[]> {
    await delay(110);
    const db = loadDb();
    await requireCurrentUser(db);
    return db.transactions
      .filter((t) => t.ledgerId === ledgerId && t.transactionTime.startsWith(month))
      .sort((a, b) => new Date(b.transactionTime).getTime() - new Date(a.transactionTime).getTime());
  },

  async createTransactions(ledgerId: string, items: CreateTransactionRequest[]): Promise<TransactionItem[]> {
    await delay(180);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    const now = new Date().toISOString();

    const created: TransactionItem[] = items.map((item) => ({
      id: uid('tx'),
      ledgerId,
      createdBy: user.id,
      createdByName: user.displayName,
      type: item.type,
      amount: Math.round(Math.abs(item.amount)),
      categoryId: item.categoryId,
      counterparty: item.counterparty.trim() || 'Giao dịch',
      sourceApp: item.sourceApp ?? null,
      referenceCode: item.referenceCode ?? null,
      note: item.note?.trim() ?? '',
      transactionTime: item.transactionTime || now,
      imageHash: item.imageHash ?? null,
      confidence: item.confidence ?? null,
      createdAt: now,
    }));

    db.transactions.unshift(...created);
    saveDb(db);
    return created;
  },

  async updateTransaction(ledgerId: string, txId: string, body: UpdateTransactionRequest): Promise<TransactionItem> {
    await delay(140);
    const db = loadDb();
    await requireCurrentUser(db);
    const tx = db.transactions.find((t) => t.ledgerId === ledgerId && t.id === txId);
    if (!tx) throw new Error('Không tìm thấy giao dịch.');
    if (body.type !== undefined) tx.type = body.type;
    if (body.amount !== undefined) tx.amount = Math.round(Math.abs(body.amount));
    if (body.categoryId !== undefined) tx.categoryId = body.categoryId;
    if (body.counterparty !== undefined) tx.counterparty = body.counterparty.trim();
    if (body.sourceApp !== undefined) tx.sourceApp = body.sourceApp;
    if (body.note !== undefined) tx.note = body.note;
    if (body.transactionTime !== undefined) tx.transactionTime = body.transactionTime;
    saveDb(db);
    return tx;
  },

  async deleteTransaction(ledgerId: string, txId: string): Promise<void> {
    await delay(120);
    const db = loadDb();
    await requireCurrentUser(db);
    db.transactions = db.transactions.filter((t) => !(t.ledgerId === ledgerId && t.id === txId));
    saveDb(db);
  },

  async getMonthlySummary(ledgerId: string, month: string): Promise<MonthlySummaryResponse> {
    await delay(110);
    const db = loadDb();
    await requireCurrentUser(db);
    const ledger = db.ledgers.find((l) => l.id === ledgerId);
    const cats = db.categories.filter((c) => c.ledgerId === ledgerId);
    const catMap = new Map(cats.map((c) => [c.id, c]));

    const monthTxs = db.transactions.filter(
      (t) => t.ledgerId === ledgerId && t.transactionTime.startsWith(month)
    );

    const totalExpense = monthTxs
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalIncome = monthTxs
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalTransfer = monthTxs
      .filter((t) => t.type === 'transfer')
      .reduce((sum, t) => sum + t.amount, 0);

    // Breakdown theo danh mục chi tiêu
    const catBucket = new Map<string, { cat: CategoryItem | null; total: number; count: number }>();
    for (const tx of monthTxs) {
      if (tx.type !== 'expense') continue;
      const key = tx.categoryId ?? 'uncategorized';
      const existing = catBucket.get(key) ?? {
        cat: tx.categoryId ? catMap.get(tx.categoryId) ?? null : null,
        total: 0,
        count: 0,
      };
      existing.total += tx.amount;
      existing.count += 1;
      catBucket.set(key, existing);
    }

    const byCategory: CategoryBreakdownItem[] = Array.from(catBucket.values())
      .map((entry) => ({
        categoryId: entry.cat?.id ?? null,
        name: entry.cat?.name ?? 'Khác',
        icon: entry.cat?.icon ?? '📦',
        color: entry.cat?.color ?? '#64748B',
        total: entry.total,
        budget: entry.cat?.monthlyBudget ?? null,
        percentage: totalExpense > 0 ? Math.round((entry.total / totalExpense) * 1000) / 10 : 0,
        count: entry.count,
      }))
      .sort((a, b) => b.total - a.total);

    // Breakdown theo ngày trong tháng
    const [y, m] = month.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const isCurrentMonth = month === getCurrentMonthKey();
    const maxDay = isCurrentMonth ? Math.min(daysInMonth, new Date().getDate()) : daysInMonth;
    const byDay: DailySpendingPoint[] = [];

    for (let d = 1; d <= maxDay; d++) {
      const dateStr = `${month}-${String(d).padStart(2, '0')}`;
      const dayTxs = monthTxs.filter((t) => t.transactionTime.startsWith(dateStr));
      byDay.push({
        date: dateStr,
        day: d,
        expense: dayTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        income: dayTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      });
    }

    // Breakdown theo thành viên (dành cho Sổ chung)
    const memberBucket = new Map<string, { displayName: string; expenseTotal: number; incomeTotal: number; count: number }>();
    for (const tx of monthTxs) {
      const cur = memberBucket.get(tx.createdBy) ?? {
        displayName: tx.createdByName,
        expenseTotal: 0,
        incomeTotal: 0,
        count: 0,
      };
      if (tx.type === 'expense') cur.expenseTotal += tx.amount;
      if (tx.type === 'income') cur.incomeTotal += tx.amount;
      cur.count += 1;
      memberBucket.set(tx.createdBy, cur);
    }

    const byMember: MemberContributionItem[] = Array.from(memberBucket.entries())
      .map(([userId, v]) => ({
        userId,
        displayName: v.displayName,
        expenseTotal: v.expenseTotal,
        incomeTotal: v.incomeTotal,
        percentage: totalExpense > 0 ? Math.round((v.expenseTotal / totalExpense) * 1000) / 10 : 0,
        count: v.count,
      }))
      .sort((a, b) => b.expenseTotal - a.expenseTotal);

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
      byMember,
    };
  },

  async parseReceipt(body: ParseReceiptRequest): Promise<ParseReceiptResponse> {
    // Giả lập độ trễ thực tế của Gemini Flash Vision API (~900ms)
    await delay(900);
    const db = loadDb();
    await requireCurrentUser(db);

    const cats = db.categories.filter((c) => c.ledgerId === body.ledgerId && c.type === 'expense');
    // Chọn mẫu biên lai nhất quán dựa trên imageHash để test dễ đoán
    let seed = 0;
    for (let i = 0; i < Math.min(12, body.imageHash.length); i++) {
      seed += body.imageHash.charCodeAt(i);
    }
    const sample = SAMPLE_AI_RECEIPTS[seed % SAMPLE_AI_RECEIPTS.length];
    const matchedCat =
      cats.find((c) => c.name.toLowerCase().includes(sample.categoryHint)) ?? cats[0] ?? null;

    const nowIso = daysAgoIso(0, new Date().getHours(), new Date().getMinutes());
    const refCode = `FT${String(100000 + (seed * 7919) % 899999)}`;
    const dupWarning = checkDuplicate(db, body.ledgerId, body.imageHash, refCode, sample.amount, nowIso);

    const draft: ParsedReceiptDraft = {
      tempId: uid('draft'),
      type: 'expense',
      amount: sample.amount,
      categoryId: matchedCat?.id ?? null,
      suggestedCategoryName: matchedCat?.name ?? 'Khác',
      counterparty: sample.counterparty,
      sourceApp: sample.sourceApp,
      referenceCode: refCode,
      note: body.caption?.trim() ? `${sample.note} (${body.caption.trim()})` : sample.note,
      transactionTime: nowIso,
      confidence: 0.94,
      imageHash: body.imageHash,
      duplicateWarning: dupWarning,
    };

    return {
      isFinancialDocument: true,
      drafts: [draft],
    };
  },

  async getInvites(): Promise<InviteItem[]> {
    await delay(100);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    if (user.role !== 'admin') throw new Error('Chỉ Admin mới có quyền quản lý mã mời.');
    return db.invites.map((inv) => ({
      ...inv,
      targetLedgerName: inv.targetLedgerId
        ? db.ledgers.find((l) => l.id === inv.targetLedgerId)?.name ?? null
        : null,
    }));
  },

  async createInvite(body: CreateInviteRequest): Promise<InviteItem> {
    await delay(160);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    if (user.role !== 'admin') throw new Error('Chỉ Admin mới có quyền tạo mã mời.');

    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let randomPart = '';
    for (let i = 0; i < 6; i++) {
      randomPart += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const now = new Date();
    const expiresAt = new Date(now.getTime() + body.expiresInHours * 3600_000).toISOString();
    const rec: MockInviteRecord = {
      code: `ST-${randomPart}`,
      createdBy: user.id,
      targetLedgerId: body.targetLedgerId ?? null,
      maxUses: Math.max(1, body.maxUses),
      usedCount: 0,
      expiresAt,
      createdAt: now.toISOString(),
    };
    db.invites.unshift(rec);
    saveDb(db);

    return {
      ...rec,
      targetLedgerName: rec.targetLedgerId
        ? db.ledgers.find((l) => l.id === rec.targetLedgerId)?.name ?? null
        : null,
    };
  },

  async deleteInvite(code: string): Promise<void> {
    await delay(110);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    if (user.role !== 'admin') throw new Error('Chỉ Admin mới có quyền hủy mã mời.');
    db.invites = db.invites.filter((i) => i.code !== code);
    saveDb(db);
  },

  async getAdminUsers(): Promise<UserProfile[]> {
    await delay(110);
    const db = loadDb();
    const user = await requireCurrentUser(db);
    if (user.role !== 'admin') throw new Error('Chỉ Admin mới xem được danh sách thành viên.');
    return db.users.map(sanitizeUser);
  },

  async updateUserStatus(userId: string, status: UserStatus): Promise<UserProfile> {
    await delay(150);
    const db = loadDb();
    const me = await requireCurrentUser(db);
    if (me.role !== 'admin') throw new Error('Chỉ Admin mới có quyền cập nhật trạng thái.');
    if (me.id === userId) throw new Error('Không thể tự khóa tài khoản Admin đang dùng.');
    const target = db.users.find((u) => u.id === userId);
    if (!target) throw new Error('Không tìm thấy thành viên.');
    target.status = status;
    saveDb(db);
    return sanitizeUser(target);
  },
};
