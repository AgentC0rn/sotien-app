import type { Hono } from 'hono';
import {
  API_ROUTES,
  type CategoryBreakdownItem,
  type CreateTransactionRequest,
  type DailySpendingPoint,
  type MemberContributionItem,
  type MonthlySummaryResponse,
  type TransactionItem,
  type TransactionType,
} from '../../shared/api-contract';
import { parseVndAmount } from '../../shared/money';
import {
  type AppEnv,
  currentMonth,
  HttpError,
  monthRange,
  readBody,
  textField,
  transactionTimestamp,
} from './core';
import { requireLedger } from './ledgers';

const transactionCollection = API_ROUTES.transactions(':id');
const transactionResource = API_ROUTES.transactionById(':id', ':txId');
const summaryResource = API_ROUTES.summary(':id', '').replace(/\?.*$/, '');

const transactionColumns = `
  t.id, t.ledger_id AS ledgerId, t.created_by AS createdBy,
  u.display_name AS createdByName, t.type, t.amount, t.category_id AS categoryId,
  t.counterparty, t.source_app AS sourceApp, t.reference_code AS referenceCode, t.note,
  t.transaction_time AS transactionTime, t.image_hash AS imageHash, t.confidence,
  t.created_at AS createdAt`;

const transactionSelect = `
  SELECT ${transactionColumns}
  FROM transactions t JOIN users u ON u.id = t.created_by`;

const monthPredicate = 't.ledger_id = ? AND t.transaction_time >= ? AND t.transaction_time < ?';

function transactionType(value: unknown): TransactionType {
  if (value === 'expense' || value === 'income' || value === 'transfer') return value;
  throw new HttpError(400, 'VALIDATION_ERROR', 'Loại giao dịch không hợp lệ.');
}

function amountField(value: unknown): number {
  const amount = typeof value === 'number' && Number.isSafeInteger(value) ? parseVndAmount(value) : null;
  if (amount === null || amount === 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Số tiền phải là số nguyên VNĐ dương.');
  }
  return amount;
}

function optionalText(value: unknown, field: string, max: number): string | null {
  return value == null ? null : textField(value, field, max, 0) || null;
}

function categoryError() {
  return new HttpError(400, 'VALIDATION_ERROR', 'Danh mục không phù hợp với sổ hoặc loại giao dịch.');
}

function transactionNotFound() {
  return new HttpError(404, 'NOT_FOUND', 'Không tìm thấy giao dịch.');
}

function parseTransaction(raw: unknown): Required<CreateTransactionRequest> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Dữ liệu giao dịch không hợp lệ.');
  }
  const body = raw as Record<string, unknown>;
  const type = transactionType(body.type);
  const categoryId = body.categoryId === null ? null : textField(body.categoryId, 'categoryId', 128);
  if (type === 'transfer' && categoryId !== null) throw categoryError();

  const imageHash = optionalText(body.imageHash, 'imageHash', 64)?.toLowerCase() ?? null;
  if (imageHash !== null && !/^[a-f0-9]{64}$/.test(imageHash)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'imageHash phải là mã SHA-256 ở dạng hex.');
  }
  const confidence = body.confidence ?? null;
  if (confidence !== null && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'confidence phải nằm trong khoảng từ 0 đến 1.');
  }

  return {
    type,
    amount: amountField(body.amount),
    categoryId,
    counterparty: textField(body.counterparty, 'counterparty', 250, 0) || 'Giao dịch',
    sourceApp: optionalText(body.sourceApp, 'sourceApp', 120),
    referenceCode: optionalText(body.referenceCode, 'referenceCode', 160),
    note: body.note === undefined ? '' : textField(body.note, 'note', 2_000, 0),
    transactionTime: transactionTimestamp(body.transactionTime),
    imageHash,
    confidence,
  };
}

async function insertTransactions(db: D1Database, items: TransactionItem[]): Promise<void> {
  const first = items[0]!;
  // One statement validates every category against the ledger at the time of the write.
  const { meta } = await db.prepare(`
    WITH incoming AS (
      SELECT
        value ->> '$.id' AS id, value ->> '$.type' AS type, value ->> '$.amount' AS amount,
        value ->> '$.categoryId' AS category_id, value ->> '$.counterparty' AS counterparty,
        value ->> '$.sourceApp' AS source_app, value ->> '$.referenceCode' AS reference_code,
        value ->> '$.note' AS note, value ->> '$.transactionTime' AS transaction_time,
        value ->> '$.imageHash' AS image_hash, value ->> '$.confidence' AS confidence
      FROM json_each(?1)
    )
    INSERT INTO transactions (
      id, ledger_id, created_by, type, amount, category_id, counterparty, source_app,
      reference_code, note, transaction_time, image_hash, confidence, created_at
    )
    SELECT id, ?2, ?3, type, amount, category_id, counterparty, source_app,
      reference_code, note, transaction_time, image_hash, confidence, ?4
    FROM incoming
    WHERE NOT EXISTS (
      SELECT 1 FROM incoming item
      WHERE item.category_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM categories c
        WHERE c.id = item.category_id AND c.ledger_id = ?2 AND c.type = item.type
      )
    )
  `).bind(JSON.stringify(items), first.ledgerId, first.createdBy, first.createdAt).run();

  if (meta.changes !== items.length) throw categoryError();
}

async function patchTransaction(
  db: D1Database,
  ledgerId: string,
  txId: string,
  body: Record<string, unknown>,
): Promise<TransactionItem> {
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const set = (column: string, value: string | number | null) => {
    sets.push(`${column} = ?`);
    values.push(value);
  };

  const type = body.type === undefined ? undefined : transactionType(body.type);
  const categoryId = body.categoryId === undefined || body.categoryId === null
    ? body.categoryId
    : textField(body.categoryId, 'categoryId', 128);
  if (type === 'transfer' && typeof categoryId === 'string') throw categoryError();

  if (type !== undefined) set('type', type);
  if (categoryId !== undefined) {
    set('category_id', categoryId);
  } else if (type !== undefined) {
    // A partial type change clears the old category only when the type actually changes.
    sets.push('category_id = CASE WHEN type = ? THEN category_id ELSE NULL END');
    values.push(type);
  }
  if (body.amount !== undefined) set('amount', amountField(body.amount));
  if (body.counterparty !== undefined) set('counterparty', textField(body.counterparty, 'counterparty', 250, 0));
  if (body.sourceApp !== undefined) set('source_app', optionalText(body.sourceApp, 'sourceApp', 120));
  if (body.note !== undefined) set('note', textField(body.note, 'note', 2_000, 0));
  if (body.transactionTime !== undefined) set('transaction_time', transactionTimestamp(body.transactionTime));

  const current = db.prepare(`${transactionSelect} WHERE t.ledger_id = ? AND t.id = ?`).bind(ledgerId, txId);
  if (sets.length === 0) {
    const item = await current.first<TransactionItem>();
    if (!item) throw transactionNotFound();
    return item;
  }

  let guard = '';
  values.push(ledgerId, txId);
  if (typeof categoryId === 'string') {
    guard = `AND EXISTS (
      SELECT 1 FROM categories c
      WHERE c.id = ? AND c.ledger_id = transactions.ledger_id
        AND c.type = ${type === undefined ? 'transactions.type' : '?'}
    )`;
    values.push(categoryId);
    if (type !== undefined) values.push(type);
  }

  const [write, read] = await db.batch<TransactionItem>([
    db.prepare(`UPDATE transactions SET ${sets.join(', ')} WHERE ledger_id = ? AND id = ? ${guard}`).bind(...values),
    current,
  ]);
  const item = read.results[0];
  if (!item) throw transactionNotFound();
  if (write.meta.changes === 0) throw categoryError();
  return item;
}

type DayTotals = Omit<DailySpendingPoint, 'day'> & { transfer: number };
type MemberTotals = Omit<MemberContributionItem, 'percentage'>;
type CategoryTotals = Omit<CategoryBreakdownItem, 'percentage'>;

function percentage(amount: number, total: number): number {
  return total > 0 ? Math.round(amount / total * 1_000) / 10 : 0;
}

async function summarizeMonth(
  db: D1Database,
  ledgerId: string,
  month: string,
  monthlyBudget: number | null,
): Promise<MonthlySummaryResponse> {
  const { start, end } = monthRange(month);
  const params = [ledgerId, start, end];
  const [daily, categories, members] = await db.batch([
    db.prepare(`
      SELECT substr(t.transaction_time, 1, 10) AS date,
        SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END) AS expense,
        SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END) AS income,
        SUM(CASE WHEN t.type = 'transfer' THEN t.amount ELSE 0 END) AS transfer
      FROM transactions t WHERE ${monthPredicate}
      GROUP BY date
    `).bind(...params),
    db.prepare(`
      SELECT c.id AS categoryId, COALESCE(c.name, 'Khác') AS name,
        COALESCE(c.icon, '📦') AS icon, COALESCE(c.color, '#64748B') AS color,
        SUM(t.amount) AS total, c.monthly_budget AS budget, COUNT(*) AS count
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id AND c.ledger_id = t.ledger_id AND c.type = 'expense'
      WHERE ${monthPredicate} AND t.type = 'expense'
      GROUP BY c.id ORDER BY total DESC, categoryId
    `).bind(...params),
    db.prepare(`
      SELECT t.created_by AS userId, u.display_name AS displayName,
        SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END) AS expenseTotal,
        SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END) AS incomeTotal, COUNT(*) AS count
      FROM transactions t JOIN users u ON u.id = t.created_by
      WHERE ${monthPredicate}
      GROUP BY t.created_by ORDER BY expenseTotal DESC, userId
    `).bind(...params),
  ]);

  const days = daily.results as DayTotals[];
  const daysByDate = new Map(days.map((row) => [row.date, row]));
  const totalExpense = days.reduce((sum, row) => sum + row.expense, 0);
  const totalIncome = days.reduce((sum, row) => sum + row.income, 0);
  const totalTransfer = days.reduce((sum, row) => sum + row.transfer, 0);
  const lastDay = new Date(`${start}T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const dayCount = lastDay.getUTCDate();
  const byDay = Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const date = `${month}-${String(day).padStart(2, '0')}`;
    const totals = daysByDate.get(date);
    return { date, day, expense: totals?.expense ?? 0, income: totals?.income ?? 0 };
  });

  return {
    ledgerId,
    month,
    totalExpense,
    totalIncome,
    totalTransfer,
    netBalance: totalIncome - totalExpense,
    monthlyBudget,
    byDay,
    byCategory: (categories.results as CategoryTotals[]).map((row) => ({ ...row, percentage: percentage(row.total, totalExpense) })),
    byMember: (members.results as MemberTotals[]).map((row) => ({ ...row, percentage: percentage(row.expenseTotal, totalExpense) })),
  };
}

export function registerTransactions(app: Hono<AppEnv>): void {
  app.get(transactionCollection, async (c) => {
    const ledgerId = c.req.param('id')!;
    const db = c.env.DB;
    await requireLedger(db, ledgerId, c.get('user').id);

    const month = c.req.query('month') ?? currentMonth();
    const { start, end } = monthRange(month);
    const where = [monthPredicate];
    const params = [ledgerId, start, end];
    const type = c.req.query('type');
    if (type) {
      where.push('t.type = ?');
      params.push(transactionType(type));
    }
    const categoryId = c.req.query('categoryId');
    if (categoryId) {
      where.push('t.category_id = ?');
      params.push(textField(categoryId, 'categoryId', 128));
    }

    const query = textField(c.req.query('q') ?? '', 'q', 250, 0).normalize('NFC').toLowerCase();
    const columns = query ? `${transactionColumns}, cat.name AS categoryName` : transactionColumns;
    const categoryJoin = query ? 'LEFT JOIN categories cat ON cat.id = t.category_id AND cat.ledger_id = t.ledger_id' : '';
    const { results } = await db.prepare(`
      SELECT ${columns} FROM transactions t JOIN users u ON u.id = t.created_by
      ${categoryJoin} WHERE ${where.join(' AND ')} ORDER BY t.transaction_time DESC
    `).bind(...params).all<TransactionItem & { categoryName?: string | null }>();

    if (!query) return c.json<TransactionItem[]>(results);
    const matches: TransactionItem[] = [];
    for (const { categoryName, ...item } of results) {
      const haystack = [item.counterparty, item.note, item.sourceApp, item.createdByName, categoryName, item.referenceCode];
      if (haystack.join(' ').normalize('NFC').toLowerCase().includes(query)) matches.push(item);
    }
    return c.json(matches);
  });

  app.post(transactionCollection, async (c) => {
    const ledgerId = c.req.param('id')!;
    const user = c.get('user');
    await requireLedger(c.env.DB, ledgerId, user.id);
    const body = await readBody(c, 512 * 1024);
    const items = 'items' in body ? body.items : [body];
    if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Mỗi lần lưu phải có từ 1 đến 50 giao dịch.');
    }
    const createdAt = new Date().toISOString();
    const transactions: TransactionItem[] = items.map((item) => ({
      ...parseTransaction(item),
      id: crypto.randomUUID(),
      ledgerId,
      createdBy: user.id,
      createdByName: user.displayName,
      createdAt,
    }));

    await insertTransactions(c.env.DB, transactions);
    return c.json(transactions, 201);
  });

  app.patch(transactionResource, async (c) => {
    const ledgerId = c.req.param('id')!;
    const txId = c.req.param('txId')!;
    await requireLedger(c.env.DB, ledgerId, c.get('user').id);
    return c.json(await patchTransaction(c.env.DB, ledgerId, txId, await readBody(c)));
  });

  app.delete(transactionResource, async (c) => {
    const ledgerId = c.req.param('id')!;
    await requireLedger(c.env.DB, ledgerId, c.get('user').id);
    await c.env.DB.prepare('DELETE FROM transactions WHERE ledger_id = ? AND id = ?')
      .bind(ledgerId, c.req.param('txId')!).run();
    return c.body(null, 204);
  });

  app.get(summaryResource, async (c) => {
    const ledgerId = c.req.param('id')!;
    const db = c.env.DB;
    const ledger = await requireLedger(db, ledgerId, c.get('user').id);
    const month = c.req.query('month') ?? currentMonth();
    return c.json(await summarizeMonth(db, ledgerId, month, ledger.monthlyBudget));
  });
}
