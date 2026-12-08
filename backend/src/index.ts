import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { API_ROUTES, type ApiErrorPayload } from '../../shared/api-contract';
import { authenticate, registerAdmin, registerAuth } from './auth';
import { HttpError, type AppEnv } from './core';
import { registerCategories, registerLedgers } from './ledgers';
import { registerPublicReceipts, registerReceipts } from './receipts';
import { registerTransactions } from './transactions';

const app = new Hono<AppEnv>();
const localOrigins = ['http://localhost:5173', 'https://localhost', 'capacitor://localhost'];

app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  await next();
});

app.use('/api/*', cors({
  origin: (origin, c) => {
    const configured = c.env.ALLOWED_ORIGINS?.split(',').map((value: string) => value.trim()) ?? [];
    return localOrigins.includes(origin) || configured.includes(origin) ? origin : undefined;
  },
  allowHeaders: ['Authorization', 'Content-Type'],
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  exposeHeaders: ['Retry-After'],
  maxAge: 600,
}));

app.onError((error, c) => {
  if (error instanceof HttpError) {
    return c.json<ApiErrorPayload>({ error: { code: error.code, message: error.message } }, error.status);
  }
  console.error('Unhandled API error', { method: c.req.method, name: error.name });
  return c.json<ApiErrorPayload>({
    error: { code: 'INTERNAL_ERROR', message: 'Đã xảy ra lỗi máy chủ.' },
  }, 500);
});

app.notFound((c) => c.json<ApiErrorPayload>({
  error: { code: 'NOT_FOUND', message: 'Không tìm thấy đường dẫn API.' },
}, 404));

registerAuth(app);
app.use(API_ROUTES.publicParseReceipt, async (c, next) => {
  if (c.req.method === 'POST' && c.env.RECEIPT_RATE_LIMITER) {
    const key = `public:${c.req.header('CF-Connecting-IP') ?? 'anonymous'}`;
    const { success } = await c.env.RECEIPT_RATE_LIMITER.limit({ key });
    if (!success) {
      c.header('Retry-After', '60');
      throw new HttpError(429, 'RATE_LIMITED', 'Bạn đã quét quá nhiều ảnh. Vui lòng thử lại sau.');
    }
  }
  await next();
});
registerPublicReceipts(app);
app.use('/api/*', authenticate);
app.use(API_ROUTES.parseReceipt, async (c, next) => {
  if (c.req.method === 'POST' && c.env.RECEIPT_RATE_LIMITER) {
    const { success } = await c.env.RECEIPT_RATE_LIMITER.limit({ key: c.get('user').id });
    if (!success) {
      c.header('Retry-After', '60');
      throw new HttpError(429, 'RATE_LIMITED', 'Bạn đã quét quá nhiều ảnh. Vui lòng thử lại sau.');
    }
  }
  await next();
});

registerLedgers(app);
registerCategories(app);
registerTransactions(app);
registerReceipts(app);
registerAdmin(app);

export default app;
