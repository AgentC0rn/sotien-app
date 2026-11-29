import type { Context } from 'hono';
import type { ApiErrorPayload, UserProfile } from '../../shared/api-contract';

export interface Env {
  DB: D1Database;
  JWT_SECRET?: string;
  PASSWORD_PEPPER?: string;
  BOOTSTRAP_ADMIN_USERNAME?: string;
  BOOTSTRAP_ADMIN_PASSWORD?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  AUTH_RATE_LIMITER?: RateLimit;
  RECEIPT_RATE_LIMITER?: RateLimit;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { user: UserProfile };
};

type Status = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 502 | 503 | 504;

export class HttpError extends Error {
  constructor(
    readonly status: Status,
    readonly code: ApiErrorPayload['error']['code'],
    message: string,
  ) {
    super(message);
  }
}

export async function readBody(c: Context<AppEnv>, maxBytes = 64 * 1024): Promise<Record<string, unknown>> {
  const tooLarge = () => new HttpError(413, 'VALIDATION_ERROR', 'Dữ liệu gửi lên quá lớn.');
  const raw = c.req.raw;
  if (Number(raw.headers.get('Content-Length')) > maxBytes) throw tooLarge();
  if (!raw.body) throw new HttpError(400, 'VALIDATION_ERROR', 'Thiếu nội dung JSON.');

  const reader = raw.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });
  let length = 0;
  let json = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      json += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(json + decoder.decode());
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
  } finally {
    reader.releaseLock();
  }
  throw new HttpError(400, 'VALIDATION_ERROR', 'Nội dung JSON phải là một đối tượng hợp lệ.');
}

export function textField(value: unknown, field: string, max: number, min = 1): string {
  if (typeof value === 'string') {
    const normalized = value.trim();
    if (normalized.length >= min && normalized.length <= max) return normalized;
  }
  throw new HttpError(400, 'VALIDATION_ERROR', `Trường ${field} phải có từ ${min} đến ${max} ký tự.`);
}

export function integerField(value: unknown, field: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max) return value;
  throw new HttpError(400, 'VALIDATION_ERROR', `Trường ${field} phải là số nguyên từ ${min} đến ${max}.`);
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

export function vietnamTimestamp(date: Date): string {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS).toISOString().replace('Z', '+07:00');
}

export function currentMonth(): string {
  return vietnamTimestamp(new Date()).slice(0, 7);
}

export function monthRange(month: string): { start: string; end: string } {
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) || month.startsWith('0000')) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Tháng phải có định dạng YYYY-MM.');
  }
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  const next = number === 12 && year < 9999
    ? `${String(year + 1).padStart(4, '0')}-01`
    : `${month.slice(0, 4)}-${String(number + 1).padStart(2, '0')}`;
  return { start: `${month}-01`, end: `${next}-01` };
}

export function transactionTimestamp(value: unknown): string {
  if (typeof value === 'string') {
    const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
    if (match) {
      const [year, month, day] = match.slice(1, 4).map(Number);
      const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const days = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      const date = new Date(value);
      if (year > 0 && day <= days[month - 1] && Number.isFinite(date.getTime())) {
        const local = vietnamTimestamp(date);
        if (/^\d{4}-/.test(local) && !local.startsWith('0000')) return local;
      }
    }
  }
  throw new HttpError(400, 'VALIDATION_ERROR', 'Thời gian giao dịch phải là ISO 8601 có múi giờ.');
}
