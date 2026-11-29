import type { Hono } from 'hono';
import {
  API_ROUTES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type CategoryItem,
  type LedgerMemberInfo,
  type LedgerSummary,
} from '../../shared/api-contract';
import { currentMonth, HttpError, integerField, monthRange, readBody, textField, type AppEnv } from './core';

type NewLedger = Pick<LedgerSummary, 'id' | 'name' | 'type' | 'ownerId' | 'monthlyBudget' | 'createdAt'>;

const ledgerColumns = `
  l.id, l.name, l.type, l.owner_id AS ownerId, l.monthly_budget AS monthlyBudget,
  (SELECT COUNT(*) FROM ledger_members WHERE ledger_id = l.id) AS memberCount,
  m.role AS myRole, l.created_at AS createdAt`;

const categoryColumns = `
  id, ledger_id AS ledgerId, name, icon, color, type, monthly_budget AS monthlyBudget, sort_order AS sortOrder`;

const defaultCategories = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];

export function newLedgerStatements(db: D1Database, ledger: NewLedger, requireOwnerExists = false): D1PreparedStatement[] {
  const { id, name, type, ownerId, monthlyBudget, createdAt } = ledger;
  const insertLedger = `INSERT INTO ledgers (id, name, type, owner_id, monthly_budget, created_at)
    SELECT ?, ?, ?, ?, ?, ?`;
  const categoryValues = defaultCategories.flatMap((category) => [
    crypto.randomUUID(), category.name, category.icon, category.color, category.type, category.monthlyBudget,
    category.sortOrder,
  ]);
  return [
    requireOwnerExists
      ? db.prepare(`${insertLedger} WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)`)
        .bind(id, name, type, ownerId, monthlyBudget, createdAt, ownerId)
      : db.prepare(insertLedger).bind(id, name, type, ownerId, monthlyBudget, createdAt),
    db.prepare(`INSERT INTO ledger_members (ledger_id, user_id, role, joined_at)
      SELECT id, owner_id, 'owner', created_at FROM ledgers WHERE id = ?`).bind(id),
    db.prepare(`WITH defaults(id, name, icon, color, type, monthly_budget, sort_order) AS (
      VALUES ${defaultCategories.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}
    )
    INSERT INTO categories (id, ledger_id, name, icon, color, type, monthly_budget, sort_order)
    SELECT d.id, l.id, d.name, d.icon, d.color, d.type, d.monthly_budget, d.sort_order
    FROM ledgers l CROSS JOIN defaults d WHERE l.id = ?`).bind(...categoryValues, id),
  ];
}

export async function requireLedger(
  db: D1Database, ledgerId: string, userId: string, owner = false,
): Promise<LedgerSummary> {
  const ledger = await db.prepare(`SELECT ${ledgerColumns}
    FROM ledger_members m JOIN ledgers l ON l.id = m.ledger_id
    WHERE m.ledger_id = ? AND m.user_id = ?`).bind(ledgerId, userId).first<LedgerSummary>();
  if (!ledger) throw new HttpError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập sổ này.');
  if (owner && ledger.myRole !== 'owner') {
    throw new HttpError(403, 'FORBIDDEN', 'Chỉ chủ sổ mới có quyền cập nhật sổ.');
  }
  return ledger;
}

export async function listCategories(db: D1Database, ledgerId: string): Promise<CategoryItem[]> {
  const { results } = await db.prepare(`SELECT ${categoryColumns} FROM categories
    WHERE ledger_id = ? ORDER BY sort_order, id`).bind(ledgerId).all<CategoryItem>();
  return results;
}

function budgetField(value: unknown): number | null {
  return value === null ? null : integerField(value, 'monthlyBudget', 0);
}

function colorField(value: unknown): string {
  const color = textField(value, 'color', 7, 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new HttpError(400, 'VALIDATION_ERROR', 'Màu phải có dạng #RRGGBB.');
  return color;
}

export function registerLedgers(app: Hono<AppEnv>): void {
  app.get(API_ROUTES.ledgers, async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT ${ledgerColumns}
      FROM ledger_members m JOIN ledgers l ON l.id = m.ledger_id
      WHERE m.user_id = ? ORDER BY l.created_at, l.id`).bind(c.get('user').id).all<LedgerSummary>();
    return c.json(results);
  });

  app.post(API_ROUTES.ledgers, async (c) => {
    const body = await readBody(c);
    const name = textField(body.name, 'name', 120);
    const { type } = body;
    if (type !== 'personal' && type !== 'shared') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Loại sổ không hợp lệ.');
    }
    const ledger: NewLedger = {
      id: crypto.randomUUID(),
      name,
      type,
      ownerId: c.get('user').id,
      monthlyBudget: body.monthlyBudget === undefined ? null : budgetField(body.monthlyBudget),
      createdAt: new Date().toISOString(),
    };
    await c.env.DB.batch(newLedgerStatements(c.env.DB, ledger));
    return c.json({ ...ledger, memberCount: 1, myRole: 'owner' } satisfies LedgerSummary, 201);
  });

  app.patch(API_ROUTES.ledgerById(':id'), async (c) => {
    const db = c.env.DB;
    const id = c.req.param('id')!;
    const userId = c.get('user').id;
    const ledger = await requireLedger(db, id, userId, true);
    const body = await readBody(c);
    if (body.name === undefined && body.monthlyBudget === undefined) return c.json(ledger);
    const name = body.name === undefined ? null : textField(body.name, 'name', 120);
    const budget = body.monthlyBudget === undefined ? null : budgetField(body.monthlyBudget);
    const updated = await db.prepare(`UPDATE ledgers SET name = COALESCE(?, name),
      monthly_budget = CASE WHEN ? THEN ? ELSE monthly_budget END WHERE id = ?
      RETURNING name, monthly_budget AS monthlyBudget`)
      .bind(name, Number(body.monthlyBudget !== undefined), budget, id)
      .first<Pick<LedgerSummary, 'name' | 'monthlyBudget'>>();
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy sổ.');
    return c.json({ ...ledger, ...updated });
  });

  app.get(API_ROUTES.ledgerMembers(':id'), async (c) => {
    const db = c.env.DB;
    const id = c.req.param('id')!;
    await requireLedger(db, id, c.get('user').id);
    const { start, end } = monthRange(c.req.query('month') ?? currentMonth());
    const { results } = await db.prepare(`WITH totals AS (
      SELECT created_by,
        SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS expense,
        SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) AS income,
        COUNT(*) AS tx_count
      FROM transactions WHERE ledger_id = ? AND transaction_time >= ? AND transaction_time < ?
      GROUP BY created_by
    )
    SELECT u.id AS userId, u.username, u.display_name AS displayName, m.role,
      COALESCE(t.expense, 0) AS monthExpenseTotal, COALESCE(t.income, 0) AS monthIncomeTotal,
      COALESCE(t.tx_count, 0) AS transactionCount
    FROM ledger_members m JOIN users u ON u.id = m.user_id LEFT JOIN totals t ON t.created_by = u.id
    WHERE m.ledger_id = ? ORDER BY (m.role = 'owner') DESC, m.joined_at, u.id`)
      .bind(id, start, end, id).all<LedgerMemberInfo>();
    return c.json(results);
  });
}

export function registerCategories(app: Hono<AppEnv>): void {
  app.get(API_ROUTES.categories(':id'), async (c) => {
    const id = c.req.param('id')!;
    await requireLedger(c.env.DB, id, c.get('user').id);
    return c.json(await listCategories(c.env.DB, id));
  });

  app.post(API_ROUTES.categories(':id'), async (c) => {
    const db = c.env.DB;
    const id = c.req.param('id')!;
    await requireLedger(db, id, c.get('user').id);
    const body = await readBody(c);
    const name = textField(body.name, 'name', 100);
    const icon = textField(body.icon, 'icon', 32);
    const color = colorField(body.color);
    const { type } = body;
    if (type !== 'expense' && type !== 'income') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Loại danh mục không hợp lệ.');
    }
    const budget = body.monthlyBudget === undefined ? null : budgetField(body.monthlyBudget);
    const category = await db.prepare(`INSERT INTO categories
      (id, ledger_id, name, icon, color, type, monthly_budget, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories WHERE ledger_id = ?))
      RETURNING ${categoryColumns}`)
      .bind(crypto.randomUUID(), id, name, icon, color, type, budget, id).first<CategoryItem>();
    if (!category) throw new HttpError(500, 'INTERNAL_ERROR', 'Không thể tạo danh mục.');
    return c.json(category, 201);
  });

  app.patch(API_ROUTES.categoryById(':id', ':categoryId'), async (c) => {
    const db = c.env.DB;
    const id = c.req.param('id')!;
    const categoryId = c.req.param('categoryId')!;
    await requireLedger(db, id, c.get('user').id);
    const body = await readBody(c);
    const name = body.name === undefined ? null : textField(body.name, 'name', 100);
    const icon = body.icon === undefined ? null : textField(body.icon, 'icon', 32);
    const color = body.color === undefined ? null : colorField(body.color);
    const budget = body.monthlyBudget === undefined ? null : budgetField(body.monthlyBudget);
    const sortOrder = body.sortOrder === undefined ? null : integerField(body.sortOrder, 'sortOrder', 0, 1_000_000);
    const category = await db.prepare(`UPDATE categories
      SET name = COALESCE(?, name), icon = COALESCE(?, icon), color = COALESCE(?, color),
        monthly_budget = CASE WHEN ? THEN ? ELSE monthly_budget END, sort_order = COALESCE(?, sort_order)
      WHERE ledger_id = ? AND id = ? RETURNING ${categoryColumns}`)
      .bind(name, icon, color, Number(body.monthlyBudget !== undefined), budget, sortOrder, id, categoryId)
      .first<CategoryItem>();
    if (!category) throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy danh mục.');
    return c.json(category);
  });

  app.delete(API_ROUTES.categoryById(':id', ':categoryId'), async (c) => {
    const id = c.req.param('id')!;
    const categoryId = c.req.param('categoryId')!;
    const db = c.env.DB;
    await requireLedger(db, id, c.get('user').id);
    const result = await db.prepare('DELETE FROM categories WHERE ledger_id = ? AND id = ?')
      .bind(id, categoryId).run();
    if (result.meta.changes === 0) throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy danh mục.');
    return c.body(null, 204);
  });
}
