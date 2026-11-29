import type { Context, Hono, MiddlewareHandler } from 'hono';
import { sign, verify } from 'hono/jwt';
import { API_ROUTES, type AuthResponse, type InviteItem, type UserProfile } from '../../shared/api-contract';
import { HttpError, integerField, readBody, textField, type AppEnv } from './core';
import { newLedgerStatements } from './ledgers';

type StoredProfile = Omit<UserProfile, 'ownAccountHints'> & { ownAccountHints: string };
type StoredLogin = StoredProfile & { passwordHash: string };

const PROFILE_COLUMNS = `id, username, display_name AS displayName, role, status,
  own_account_hints AS ownAccountHints, created_at AS createdAt`;
const USERNAME_LIMIT = 64;
const PASSWORD_LIMIT = 256;
const PASSWORD_ITERATIONS = 10_000;
const TOKEN_LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const encoder = new TextEncoder();

function toProfile(row: StoredProfile): UserProfile {
  let hints: unknown;
  try {
    hints = JSON.parse(row.ownAccountHints);
  } catch {
    hints = [];
  }
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role: row.role,
    status: row.status,
    ownAccountHints: Array.isArray(hints) ? hints.filter((hint): hint is string => typeof hint === 'string') : [],
    createdAt: row.createdAt,
  };
}

function jwtSecret(secret: string | undefined): string {
  if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) {
    throw new HttpError(503, 'INTERNAL_ERROR', 'Máy chủ chưa cấu hình phiên đăng nhập.');
  }
  return secret;
}

async function authResponse(user: UserProfile, secret: string): Promise<AuthResponse> {
  const iat = Math.floor(Date.now() / 1000);
  const token = await sign({ sub: user.id, iat, exp: iat + TOKEN_LIFETIME_SECONDS }, secret, 'HS256');
  return { user, token };
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function derivePassword(password: BufferSource, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
}

async function pepperedPassword(password: string, pepper: string | undefined): Promise<ArrayBuffer> {
  if (!pepper || !/^[0-9a-f]{64}$/i.test(pepper)) {
    throw new HttpError(503, 'INTERNAL_ERROR', 'Máy chủ chưa cấu hình bảo vệ mật khẩu.');
  }
  const key = await crypto.subtle.importKey('raw', fromHex(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, encoder.encode(password));
}

async function hashPassword(password: string, pepper: string | undefined): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const input = await pepperedPassword(password, pepper);
  const hash = new Uint8Array(await derivePassword(input, salt, PASSWORD_ITERATIONS));
  return `pbkdf2_sha256_peppered$${PASSWORD_ITERATIONS}$${toHex(salt)}$${toHex(hash)}`;
}

async function passwordMatches(password: string, stored: string, pepper: string | undefined): Promise<boolean> {
  const parts = /^pbkdf2_sha256(_peppered)?\$(\d{1,6})\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(stored);
  if (!parts) return false;
  const [, peppered, iterationText, salt, expected] = parts;
  const iterations = Number(iterationText);
  if (iterations < 1 || iterations > 100_000) return false;
  const input = peppered ? await pepperedPassword(password, pepper) : encoder.encode(password);
  const actual = await derivePassword(input, fromHex(salt), iterations);
  return crypto.subtle.timingSafeEqual(actual, fromHex(expected));
}

function readPassword(value: unknown, minimum: number): string {
  if (typeof value !== 'string' || value.length < minimum || value.length > PASSWORD_LIMIT) {
    throw new HttpError(400, 'VALIDATION_ERROR', `Mật khẩu phải từ ${minimum} đến ${PASSWORD_LIMIT} ký tự.`);
  }
  return value;
}

function unauthorized(): HttpError {
  return new HttpError(401, 'UNAUTHORIZED', 'Sai tên đăng nhập hoặc mật khẩu.');
}

function revoked(): HttpError {
  return new HttpError(403, 'FORBIDDEN', 'Tài khoản này đã bị thu hồi quyền truy cập.');
}

function invalidInvite(): HttpError {
  return new HttpError(400, 'INVITE_INVALID', 'Mã mời không hợp lệ, đã hết hạn hoặc đã hết lượt sử dụng.');
}

async function throttleAuth(c: Context<AppEnv>, action: 'login' | 'register', username?: string): Promise<void> {
  const limiter = c.env.AUTH_RATE_LIMITER;
  if (!limiter) return;
  const ip = c.req.header('CF-Connecting-IP') ?? 'local';
  const byIp = await limiter.limit({ key: `${action}-ip:${ip}` });
  const byUser = byIp.success && username ? await limiter.limit({ key: `login-user:${username}` }) : byIp;
  if (!byUser.success) {
    c.header('Retry-After', '60');
    throw new HttpError(429, 'RATE_LIMITED', 'Có quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.');
  }
}

function personalLedger(db: D1Database, user: UserProfile): D1PreparedStatement[] {
  return newLedgerStatements(db, {
    id: crypto.randomUUID(),
    name: 'Sổ Cá Nhân',
    type: 'personal',
    ownerId: user.id,
    monthlyBudget: 10_000_000,
    createdAt: user.createdAt,
  }, true);
}

function findLogin(db: D1Database, username: string): Promise<StoredLogin | null> {
  return db.prepare(`SELECT ${PROFILE_COLUMNS}, password_hash AS passwordHash FROM users WHERE username = ?`)
    .bind(username).first<StoredLogin>();
}

async function bootstrapAdmin(c: Context<AppEnv>, username: string, password: string): Promise<UserProfile | null> {
  const { DB: db, BOOTSTRAP_ADMIN_PASSWORD: configuredPassword, PASSWORD_PEPPER: pepper } = c.env;
  if (!configuredPassword) return null;
  const actual = encoder.encode(password);
  const expected = encoder.encode(configuredPassword);
  if (actual.byteLength !== expected.byteLength || !crypto.subtle.timingSafeEqual(actual, expected)) return null;
  if (await db.prepare('SELECT 1 FROM users LIMIT 1').first()) return null;

  const user: UserProfile = {
    id: crypto.randomUUID(), username, displayName: username, role: 'admin', status: 'active',
    ownAccountHints: [], createdAt: new Date().toISOString(),
  };
  const passwordHash = await hashPassword(password, pepper);
  const [created] = await db.batch([
    db.prepare(`INSERT INTO users (id, username, display_name, password_hash, role, created_at)
      SELECT ?, ?, ?, ?, 'admin', ? WHERE NOT EXISTS (SELECT 1 FROM users LIMIT 1)`)
      .bind(user.id, user.username, user.displayName, passwordHash, user.createdAt),
    ...personalLedger(db, user),
  ]);
  return created.meta.changes === 1 ? user : null;
}

export const authenticate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
  const unauthenticated = () => new HttpError(401, 'UNAUTHORIZED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  if (!token || token.length > 1024) throw unauthenticated();
  const secret = jwtSecret(c.env.JWT_SECRET);
  let userId: string;
  try {
    const payload = await verify(token, secret, 'HS256');
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') throw unauthenticated();
    userId = payload.sub;
  } catch {
    throw unauthenticated();
  }
  const row = await c.env.DB.prepare(`SELECT ${PROFILE_COLUMNS} FROM users WHERE id = ?`).bind(userId).first<StoredProfile>();
  if (!row) throw unauthenticated();
  if (row.status !== 'active') throw revoked();
  c.set('user', toProfile(row));
  await next();
};

export function registerAuth(app: Hono<AppEnv>): void {
  app.post(API_ROUTES.login, async (c) => {
    const body = await readBody(c);
    const username = textField(body.username, 'username', USERNAME_LIMIT).toLowerCase();
    const password = readPassword(body.password, 1);
    await throttleAuth(c, 'login', username);
    const secret = jwtSecret(c.env.JWT_SECRET);
    const db = c.env.DB;
    let user = await findLogin(db, username);
    if (!user && username === c.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase()) {
      const created = await bootstrapAdmin(c, username, password);
      if (created) return c.json(await authResponse(created, secret));
      // Another request can finish the first admin setup while this one is checking the table.
      user = await findLogin(db, username);
    }
    if (!user || !await passwordMatches(password, user.passwordHash, c.env.PASSWORD_PEPPER)) throw unauthorized();
    if (user.status !== 'active') throw revoked();
    return c.json(await authResponse(toProfile(user), secret));
  });

  app.post(API_ROUTES.registerInvite, async (c) => {
    const body = await readBody(c);
    const inviteCode = textField(body.inviteCode, 'inviteCode', 64).toUpperCase();
    const username = textField(body.username, 'username', USERNAME_LIMIT).toLowerCase();
    const displayName = textField(body.displayName, 'displayName', 100, 0) || username;
    const password = readPassword(body.password, 4);
    await throttleAuth(c, 'register');
    const secret = jwtSecret(c.env.JWT_SECRET);
    const db = c.env.DB;
    const availableInvite = `SELECT 1 FROM invites WHERE code = ?
      AND julianday(expires_at) > julianday(?) AND used_count < max_uses`;
    const available = await db.prepare(availableInvite).bind(inviteCode, new Date().toISOString()).first();
    if (!available) throw invalidInvite();

    const passwordHash = await hashPassword(password, c.env.PASSWORD_PEPPER);
    const user: UserProfile = {
      id: crypto.randomUUID(), username, displayName, role: 'member', status: 'active',
      ownAccountHints: [], createdAt: new Date().toISOString(),
    };
    const [created] = await db.batch([
      db.prepare(`INSERT INTO users (id, username, display_name, password_hash, role, created_at)
        SELECT ?, ?, ?, ?, 'member', ? WHERE EXISTS (${availableInvite})
        ON CONFLICT(username) DO NOTHING`)
        .bind(user.id, username, displayName, passwordHash, user.createdAt, inviteCode, user.createdAt),
      ...personalLedger(db, user),
      db.prepare(`INSERT INTO ledger_members (ledger_id, user_id, role, joined_at)
        SELECT target_ledger_id, ?, 'member', ? FROM invites
        WHERE code = ? AND target_ledger_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id = ?)`)
        .bind(user.id, user.createdAt, inviteCode, user.id),
      db.prepare(`UPDATE invites SET used_count = used_count + 1
        WHERE code = ? AND EXISTS (SELECT 1 FROM users WHERE id = ?)`)
        .bind(inviteCode, user.id),
    ]);
    if (created.meta.changes !== 1) {
      if (await db.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first()) {
        throw new HttpError(409, 'VALIDATION_ERROR', 'Tên đăng nhập này đã được sử dụng.');
      }
      throw invalidInvite();
    }
    return c.json(await authResponse(user, secret), 201);
  });

  app.get(API_ROUTES.me, authenticate, (c) => c.json(c.get('user')));
  app.patch(API_ROUTES.me, authenticate, async (c) => {
    const body = await readBody(c);
    const current = c.get('user');
    const displayName = body.displayName === undefined ? null : textField(body.displayName, 'displayName', 100);
    let hints: string[] | null = null;
    if (body.ownAccountHints !== undefined) {
      if (!Array.isArray(body.ownAccountHints) || body.ownAccountHints.length > 30) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Có thể lưu tối đa 30 gợi ý tài khoản.');
      }
      hints = body.ownAccountHints.map((hint) => textField(hint, 'ownAccountHints', 120));
    }
    if (displayName === null && hints === null) return c.json(current);
    const updated = await c.env.DB.prepare(`UPDATE users
      SET display_name = COALESCE(?, display_name), own_account_hints = COALESCE(?, own_account_hints)
      WHERE id = ? AND status = 'active' RETURNING ${PROFILE_COLUMNS}`)
      .bind(displayName, hints === null ? null : JSON.stringify(hints), current.id).first<StoredProfile>();
    if (!updated) throw revoked();
    return c.json(toProfile(updated));
  });
}

function newInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `ST-${Array.from(bytes, (byte) => INVITE_ALPHABET[byte & 31]).join('')}`;
}

export function registerAdmin(app: Hono<AppEnv>): void {
  app.use('/api/admin/*', async (c, next) => {
    if (c.get('user').role !== 'admin') {
      throw new HttpError(403, 'FORBIDDEN', 'Chỉ quản trị viên có quyền thực hiện thao tác này.');
    }
    await next();
  });

  app.get(API_ROUTES.adminInvites, async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT i.code, i.created_by AS createdBy,
      i.target_ledger_id AS targetLedgerId, l.name AS targetLedgerName, i.max_uses AS maxUses,
      i.used_count AS usedCount, i.expires_at AS expiresAt, i.created_at AS createdAt
      FROM invites i LEFT JOIN ledgers l ON l.id = i.target_ledger_id ORDER BY i.created_at DESC, i.code`).all<InviteItem>();
    return c.json(results);
  });

  app.post(API_ROUTES.adminInvites, async (c) => {
    const body = await readBody(c);
    const targetLedgerId = body.targetLedgerId == null ? null : textField(body.targetLedgerId, 'targetLedgerId', 100);
    const maxUses = integerField(body.maxUses, 'maxUses', 1);
    const now = Date.now();
    const { expiresInHours } = body;
    const expiry = typeof expiresInHours === 'number' ? now + expiresInHours * 3_600_000 : NaN;
    if (!(expiry >= now + 1 && expiry <= Date.UTC(9999, 11, 31, 23, 59, 59, 999))) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Thời hạn mã mời phải là số giờ dương hợp lệ.');
    }
    const db = c.env.DB;
    const createdBy = c.get('user').id;
    let targetLedgerName: string | null = null;
    if (targetLedgerId !== null) {
      const target = await db.prepare(`SELECT l.name, l.type FROM ledgers l
        JOIN ledger_members m ON m.ledger_id = l.id AND m.user_id = ? WHERE l.id = ?`)
        .bind(createdBy, targetLedgerId).first<{ name: string; type: string }>();
      if (!target) throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy sổ đích.');
      if (target.type !== 'shared') throw new HttpError(400, 'VALIDATION_ERROR', 'Chỉ có thể mời thành viên vào sổ chung.');
      targetLedgerName = target.name;
    }
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(expiry).toISOString();
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = newInviteCode();
      const result = await db.prepare(`INSERT INTO invites (code, created_by, target_ledger_id, max_uses, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO NOTHING`)
        .bind(code, createdBy, targetLedgerId, maxUses, expiresAt, createdAt).run();
      if (result.meta.changes === 1) {
        const invite: InviteItem = { code, createdBy, targetLedgerId, targetLedgerName, maxUses, usedCount: 0, expiresAt, createdAt };
        return c.json(invite, 201);
      }
    }
    throw new HttpError(503, 'INTERNAL_ERROR', 'Chưa thể tạo mã mời. Vui lòng thử lại.');
  });

  app.delete(`${API_ROUTES.adminInvites}/:code`, async (c) => {
    const code = textField(c.req.param('code'), 'code', 64).toUpperCase();
    await c.env.DB.prepare('DELETE FROM invites WHERE code = ?').bind(code).run();
    return c.body(null, 204);
  });

  app.get(API_ROUTES.adminUsers, async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT ${PROFILE_COLUMNS} FROM users ORDER BY created_at, id`).all<StoredProfile>();
    return c.json(results.map(toProfile));
  });

  app.patch(API_ROUTES.adminUserStatus(':id'), async (c) => {
    const id = c.req.param('id');
    const { status } = await readBody(c);
    if (status !== 'active' && status !== 'revoked') {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Trạng thái tài khoản không hợp lệ.');
    }
    if (id === c.get('user').id && status === 'revoked') {
      throw new HttpError(403, 'FORBIDDEN', 'Không thể tự khóa tài khoản quản trị viên đang dùng.');
    }
    const updated = await c.env.DB.prepare(`UPDATE users SET status = ? WHERE id = ? RETURNING ${PROFILE_COLUMNS}`)
      .bind(status, id).first<StoredProfile>();
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'Không tìm thấy thành viên.');
    return c.json(toProfile(updated));
  });
}
