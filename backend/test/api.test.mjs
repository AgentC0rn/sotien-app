import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { Miniflare, Response } from 'miniflare';

const adminUsername = 'admin-test';
const adminPassword = 'local-admin-test-password';
const month = '2026-11';
const date = '2026-11-12T09:30:00+07:00';
const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII=';
const mockRow = {
  type: 'expense',
  amount: '45.000 VNĐ',
  suggestedCategoryName: 'Ăn uống',
  counterparty: 'Quán Bún',
  sourceApp: 'VCB',
  referenceCode: 'VCB-47829',
  note: 'Bữa sáng',
  transactionTime: date,
  confidence: 0.96,
};

let worker;
let db;
let generated;
const upstreamCalls = [];
let upstreamStatus = 200;

before(async () => {
  worker = new Miniflare({
    modules: true,
    scriptPath: '.wrangler/bundle/index.js',
    compatibilityDate: '2026-03-01',
    d1Databases: ['DB'],
    bindings: {
      JWT_SECRET: '1'.repeat(64),
      PASSWORD_PEPPER: '2'.repeat(64),
      BOOTSTRAP_ADMIN_USERNAME: adminUsername,
      BOOTSTRAP_ADMIN_PASSWORD: adminPassword,
      GEMINI_API_KEY: 'test-google-key',
      ALLOWED_ORIGINS: 'https://sotien.example.com',
    },
    ratelimits: {
      AUTH_RATE_LIMITER: { namespace_id: '701001', simple: { limit: 12, period: 60 } },
      RECEIPT_RATE_LIMITER: { namespace_id: '701002', simple: { limit: 10, period: 60 } },
    },
    outboundService: async (request) => {
      const parsed = await request.json();
      upstreamCalls.push({ url: request.url, apiKey: request.headers.get('x-goog-api-key'), body: parsed });
      if (upstreamStatus === 302) return Response.redirect('https://unexpected.example.com/');
      if (upstreamStatus !== 200) return new Response(null, { status: upstreamStatus });
      return Response.json({ candidates: [{
        finishReason: 'STOP',
        content: { parts: [{ text: JSON.stringify(generated) }] },
      }] });
    },
  });
  db = await worker.getD1Database('DB');
  const migration = await readFile(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
  const statements = migration.replace(/--.*$/gm, '').split(';').map((sql) => sql.trim()).filter(Boolean);
  await db.batch(statements.map((sql) => db.prepare(sql)));
});

after(async () => worker?.dispose());

async function request(path, { method = 'GET', body, token, headers } = {}) {
  const requestHeaders = new Headers(headers);
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  const response = await worker.dispatchFetch(`http://localhost${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : undefined, headers: response.headers };
}

function expect(result, status, code) {
  assert.equal(result.status, status, JSON.stringify(result.data));
  if (code) assert.equal(result.data.error.code, code);
  return result.data;
}

test('Worker and D1 implement the frontend contract', async (t) => {
  let admin;
  let member;
  let shared;
  let personal;
  let expenseCategory;
  let customCategory;
  let created;

  await t.test('CORS and auth enforce browser origins and bearer tokens', async () => {
    for (const origin of ['http://localhost:5173', 'https://localhost', 'capacitor://localhost', 'https://sotien.example.com']) {
      const preflight = await request('/api/ledgers', {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'Authorization' },
      });
      expect(preflight, 204);
      assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
      assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/i);
    }
    const forbiddenOrigin = await request('/api/ledgers', { headers: { Origin: 'https://other.example.com' } });
    expect(forbiddenOrigin, 401, 'UNAUTHORIZED');
    assert.equal(forbiddenOrigin.headers.get('access-control-allow-origin'), null);
    const missingToken = await request('/api/auth/me', { headers: { Origin: 'https://localhost' } });
    assert.equal(missingToken.headers.get('access-control-allow-origin'), 'https://localhost');
    assert.equal(missingToken.headers.get('cache-control'), 'no-store');
    expect(missingToken, 401, 'UNAUTHORIZED');
  });

  await t.test('concurrent bootstrap creates exactly one admin and seeds their sổ cá nhân', async () => {
    const login = (password) => request('/api/auth/login', {
      method: 'POST', body: { username: adminUsername, password },
    });
    expect(await login('incorrect password'), 401, 'UNAUTHORIZED');
    assert.equal(await db.prepare('SELECT COUNT(*) AS total FROM users').first('total'), 0);
    const [first, second] = await Promise.all([login(adminPassword), login(adminPassword)]);
    admin = expect(first, 200);
    assert.equal(admin.user.role, 'admin');
    assert.equal(expect(second, 200).user.id, admin.user.id);
    assert.equal(await db.prepare('SELECT COUNT(*) AS total FROM users').first('total'), 1);
    assert.equal('passwordHash' in admin.user, false);
    const ledgers = expect(await request('/api/ledgers', { token: admin.token }), 200);
    assert.equal(ledgers.length, 1);
    personal = ledgers[0];
    assert.equal(personal.name, 'Sổ Cá Nhân');
    const categories = expect(await request(`/api/ledgers/${personal.id}/categories`, { token: admin.token }), 200);
    assert.equal(categories.length, 14);
    expect(await request('/api/auth/me', { token: admin.token + 'Tampered' }), 401, 'UNAUTHORIZED');
    assert.equal(expect(await request('/api/auth/me', { token: admin.token }), 200).id, admin.user.id);
  });

  await t.test('invites expire, are atomic under concurrent redemption, and respect access control', async () => {
    shared = expect(await request('/api/ledgers', {
      method: 'POST', token: admin.token, body: { type: 'shared', name: 'Sổ Gia Đình', monthlyBudget: 900000 },
    }), 201);
    const createInvite = (body) => request('/api/admin/invites', { method: 'POST', token: admin.token, body });
    expect(await createInvite({ targetLedgerId: personal.id, maxUses: 1, expiresInHours: 2 }), 400, 'VALIDATION_ERROR');
    const invite = expect(await createInvite({ targetLedgerId: shared.id, maxUses: 1, expiresInHours: 2 }), 201);
    assert.equal(invite.targetLedgerName, shared.name);
    const register = (username, code = invite.code) => request('/api/auth/register-invite', {
      method: 'POST', body: { inviteCode: code, username, password: 'test-pin', displayName: 'Thành viên' },
    });
    const both = await Promise.all([register('thanh-vien-1'), register('thanh-vien-2')]);
    member = expect(both.find((result) => result.status === 201), 201);
    expect(both.find((result) => result.status === 400), 400, 'INVITE_INVALID');
    const inviteList = expect(await request('/api/admin/invites', { token: admin.token }), 200);
    assert.equal(inviteList.find(({ code }) => code === invite.code).usedCount, 1);
    const memberLedgers = expect(await request('/api/ledgers', { token: member.token }), 200);
    assert.equal(memberLedgers.length, 2);
    assert.equal(memberLedgers.find(({ id }) => id === shared.id).myRole, 'member');
    const memberPersonal = memberLedgers.find(({ type }) => type === 'personal');
    assert.equal((await request(`/api/ledgers/${memberPersonal.id}/categories`, { token: member.token })).data.length, 14);
    expect(await request(`/api/ledgers/${personal.id}/categories`, { token: member.token }), 403, 'FORBIDDEN');
    expect(await request('/api/admin/invites', { token: member.token }), 403, 'FORBIDDEN');
    const expired = expect(await createInvite({ maxUses: 1, expiresInHours: 1 }), 201);
    await db.prepare('UPDATE invites SET expires_at = ? WHERE code = ?').bind('2000-01-01T00:00:00.000Z', expired.code).run();
    expect(await register('expired-user', expired.code), 400, 'INVITE_INVALID');
    expect(await request(`/api/admin/invites/${expired.code}`, { method: 'DELETE', token: admin.token }), 204);
    expect(await register('deleted-invite-user', expired.code), 400, 'INVITE_INVALID');
    const newInvite = expect(await createInvite({ maxUses: 1, expiresInHours: 1 }), 201);
    expect(await register(member.user.username, newInvite.code), 409, 'VALIDATION_ERROR');
    assert.equal(await db.prepare('SELECT used_count FROM invites WHERE code = ?').bind(newInvite.code).first('used_count'), 0);
    assert.equal(await db.prepare('SELECT COUNT(*) AS total FROM users').first('total'), 2);
    const profile = expect(await request('/api/auth/me', {
      method: 'PATCH', token: member.token, body: { displayName: 'Nguyễn An', ownAccountHints: ['Tài khoản thử nghiệm'] },
    }), 200);
    assert.deepEqual(profile.ownAccountHints, ['Tài khoản thử nghiệm']);
  });

  await t.test('ledgers and categories preserve roles, sorting, and nullable budgets', async () => {
    const ledgerPath = `/api/ledgers/${shared.id}`;
    const categoryPath = `${ledgerPath}/categories`;
    const patch = (path, token, body) => request(path, { method: 'PATCH', token, body });
    expect(await patch(ledgerPath, member.token, { name: 'Sổ khác' }), 403, 'FORBIDDEN');
    const sorted = expect(await request(categoryPath, { token: member.token }), 200);
    expenseCategory = sorted[0];
    assert.equal(expenseCategory.name, 'Ăn uống');
    const ledger = expect(await patch(ledgerPath, admin.token, { monthlyBudget: null }), 200);
    assert.equal(ledger.monthlyBudget, null);
    assert.equal(ledger.memberCount, 2);
    customCategory = expect(await request(categoryPath, {
      method: 'POST', token: member.token, body: { name: 'Đi chợ', icon: '🍎', color: '#112233', type: 'expense' },
    }), 201);
    assert.equal(customCategory.sortOrder, 15);
    expect(await patch(`${categoryPath}/${customCategory.id}`, member.token, { sortOrder: 0, monthlyBudget: 300000 }), 200);
    const updated = expect(await request(categoryPath, { token: admin.token }), 200);
    assert.equal(updated[0].id, customCategory.id);
    assert.equal(updated[0].monthlyBudget, 300000);
  });

  await t.test('batches are atomic, monthly totals use GMT+7, and transfers stay separate', async () => {
    const ledgerPath = `/api/ledgers/${shared.id}`;
    const txPath = `${ledgerPath}/transactions`;
    const expense = {
      type: 'expense', amount: 45000, categoryId: expenseCategory.id, counterparty: 'Quán Bún',
      imageHash: 'a'.repeat(64), referenceCode: 'VCB-47829', transactionTime: date,
    };
    const send = (items) => request(txPath, { method: 'POST', token: member.token, body: { items } });
    expect(await send([expense, { ...expense, categoryId: 'foreign-cat' }]), 400, 'VALIDATION_ERROR');
    assert.equal(await db.prepare('SELECT COUNT(*) AS total FROM transactions').first('total'), 0);
    created = expect(await send([
      expense,
      { type: 'income', amount: 130000, categoryId: null, counterparty: 'Lương', transactionTime: '2026-10-31T17:00:00Z' },
      { type: 'transfer', amount: 90000, categoryId: null, counterparty: 'Tài khoản tiết kiệm', transactionTime: date },
    ]), 201);
    assert.equal(created[1].transactionTime, '2026-11-01T00:00:00.000+07:00');
    const selected = expect(await request(`${txPath}?month=${month}&type=expense&categoryId=${expenseCategory.id}&q=QUÁN`, {
      token: member.token,
    }), 200);
    assert.deepEqual(selected.map(({ id }) => id), [created[0].id]);
    assert.equal(selected[0].createdByName, 'Nguyễn An');
    expect(await request(`${txPath}?month=2026-99`, { token: member.token }), 400, 'VALIDATION_ERROR');
    const summary = expect(await request(`${ledgerPath}/summary?month=${month}`, { token: admin.token }), 200);
    assert.deepEqual([summary.totalExpense, summary.totalIncome, summary.totalTransfer, summary.netBalance], [45000, 130000, 90000, 85000]);
    assert.equal(summary.byDay.length, 30);
    assert.equal(summary.byDay[0].income, 130000);
    assert.equal(summary.byCategory[0].categoryId, expenseCategory.id);
    assert.equal(summary.byMember[0].count, 3);
    const members = expect(await request(`${ledgerPath}/members?month=${month}`, { token: admin.token }), 200);
    const contribution = members.find(({ userId }) => userId === member.user.id);
    assert.deepEqual([contribution.monthExpenseTotal, contribution.monthIncomeTotal, contribution.transactionCount], [45000, 130000, 3]);
  });

  await t.test('Gemini structured response is normalized and all three warning levels use the ledger', async () => {
    const payload = { ledgerId: shared.id, imageBase64: image, mimeType: 'image/png', imageHash: 'a'.repeat(64), caption: 'Bữa sáng' };
    const scan = (options = {}) => request('/api/receipts/parse', {
      method: 'POST', token: member.token, body: { ...payload, ...options },
    });
    generated = { isFinancialDocument: true, transactions: [
      mockRow,
      { ...mockRow, type: 'transfer', referenceCode: null, amount: 55000, transactionTime: null },
    ] };
    expect(await scan({ ledgerId: personal.id }), 403, 'FORBIDDEN');
    expect(await scan({ imageHash: 'bad' }), 400, 'VALIDATION_ERROR');
    assert.equal(upstreamCalls.length, 0);
    const first = expect(await scan(), 200);
    assert.equal(first.drafts.length, 2);
    assert.equal(first.drafts[0].amount, 45000);
    assert.equal(first.drafts[0].categoryId, expenseCategory.id);
    assert.equal(first.drafts[1].categoryId, null);
    assert.match(first.drafts[1].note, /không rõ thời gian/);
    assert.equal(first.drafts[0].duplicateWarning.reason, 'image_hash');
    assert.equal(first.drafts[0].duplicateWarning.existingTransactionId, created[0].id);
    const outgoing = upstreamCalls[0];
    assert.equal(outgoing.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    assert.equal(outgoing.apiKey, 'test-google-key');
    assert.equal(outgoing.body.generationConfig.responseMimeType, 'application/json');
    const [context, inline] = outgoing.body.contents[0].parts;
    assert.deepEqual(JSON.parse(context.text).ownAccountHints, ['Tài khoản thử nghiệm']);
    assert.deepEqual(inline.inlineData, { mimeType: 'image/png', data: image });

    const second = expect(await scan({ imageHash: 'b'.repeat(64) }), 200);
    assert.equal(second.drafts[0].duplicateWarning.reason, 'reference_code');
    generated.transactions = [{ ...mockRow, referenceCode: null, transactionTime: '2026-11-12T09:32:00+07:00' }];
    const third = expect(await scan({ imageHash: 'c'.repeat(64) }), 200);
    assert.equal(third.drafts[0].duplicateWarning.reason, 'fuzzy_time_amount');
    generated.transactions[0].transactionTime = '2026-11-12T09:32:00.001+07:00';
    assert.equal(expect(await scan({ imageHash: 'd'.repeat(64) }), 200).drafts[0].duplicateWarning, null);
    generated = { isFinancialDocument: false, rejectionReason: 'Không có giao dịch.', transactions: [] };
    assert.deepEqual(expect(await scan(), 200), { isFinancialDocument: false, rejectionReason: 'Không có giao dịch.', drafts: [] });
    generated = { isFinancialDocument: true, transactions: [{ ...mockRow, amount: '-45.000' }] };
    expect(await scan(), 502, 'AI_PARSE_FAILED');
    upstreamStatus = 429;
    expect(await scan(), 429, 'RATE_LIMITED');
    const previousCalls = upstreamCalls.length;
    upstreamStatus = 302;
    expect(await scan(), 502, 'AI_PARSE_FAILED');
    assert.equal(upstreamCalls.length, previousCalls + 1);
    upstreamStatus = 200;
  });

  await t.test('edits, deletes, and account revocation apply to stored records and active tokens', async () => {
    const ledgerPath = `/api/ledgers/${shared.id}`;
    const txPath = `${ledgerPath}/transactions/${created[0].id}`;
    const patch = expect(await request(txPath, {
      method: 'PATCH', token: member.token, body: { amount: 46000, categoryId: customCategory.id },
    }), 200);
    assert.equal(patch.amount, 46000);
    expect(await request(`${ledgerPath}/categories/${customCategory.id}`, { method: 'DELETE', token: member.token }), 204);
    assert.equal(expect(await request(txPath, { method: 'PATCH', token: member.token, body: {} }), 200).categoryId, null);
    expect(await request(txPath, { method: 'DELETE', token: member.token }), 204);
    expect(await request(txPath, { method: 'PATCH', token: member.token, body: { amount: 1 } }), 404, 'NOT_FOUND');
    const status = (userId, value) => request(`/api/admin/users/${userId}/status`, {
      method: 'PATCH', token: admin.token, body: { status: value },
    });
    expect(await status(admin.user.id, 'revoked'), 403, 'FORBIDDEN');
    expect(await status(member.user.id, 'revoked'), 200);
    expect(await request('/api/ledgers', { token: member.token }), 403, 'FORBIDDEN');
    expect(await request('/api/auth/login', {
      method: 'POST', body: { username: member.user.username, password: 'test-pin' },
    }), 403, 'FORBIDDEN');
    expect(await status(member.user.id, 'active'), 200);
    assert.equal(expect(await request('/api/admin/users', { token: admin.token }), 200).length, 2);
  });
});

test('public stateless receipt scan works without authentication', async (t) => {
  const payload = { imageBase64: image, mimeType: 'image/png', imageHash: 'e'.repeat(64) };
  const scan = (body = payload) => request('/api/public/receipts/parse', { method: 'POST', body });

  await t.test('valid scan needs no Authorization header and uses client categories', async () => {
    generated = { isFinancialDocument: true, transactions: [mockRow] };
    const before = upstreamCalls.length;
    const result = expect(await scan({
      ...payload,
      categories: [{ name: 'Ăn uống', type: 'expense' }],
      ownAccountHints: ['NGUYEN VAN A'],
    }), 200);
    assert.equal(result.drafts.length, 1);
    assert.equal(result.drafts[0].amount, 45000);
    assert.equal(result.drafts[0].suggestedCategoryName, 'Ăn uống');
    assert.equal(result.drafts[0].duplicateWarning, null);
    const [context] = upstreamCalls[before].body.contents[0].parts;
    assert.deepEqual(JSON.parse(context.text).ownAccountHints, ['NGUYEN VAN A']);
  });

  await t.test('invalid image hash is rejected before calling Gemini', async () => {
    const before = upstreamCalls.length;
    expect(await scan({ ...payload, imageHash: 'bad' }), 400, 'VALIDATION_ERROR');
    assert.equal(upstreamCalls.length, before);
  });

  await t.test('non-financial image returns rejection', async () => {
    generated = { isFinancialDocument: false, rejectionReason: 'Không có giao dịch.', transactions: [] };
    assert.deepEqual(expect(await scan(), 200), {
      isFinancialDocument: false, rejectionReason: 'Không có giao dịch.', drafts: [],
    });
  });
});
