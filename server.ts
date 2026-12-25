import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServerlessRateLimiter } from './middleware/rateLimit';
import { tokenManager, getTokenManagerConfig } from './src/services/tokenManager';
import {
  ADMIN_SECRET,
  isValidAdminSecretHeader,
  isAllowedCorsOrigin,
  getOrCreateStoredProfile,
} from './src/server/authMiddleware';
import { PRIMARY_MODELS, generateGroqContent } from './src/server/aiProviders';
import { createTutorRouter, getCachedDailyTipDate } from './src/server/routes/tutorRouter';
import { createUserRouter } from './src/server/routes/userRouter';
import { createSubscriptionRouter } from './src/server/routes/subscriptionRouter';
import { createQuestionBankRouter } from './src/server/routes/questionBankRouter';
import { getPersistenceStatus } from './src/services/localPersistence';

export { generateGroqContent };

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// HTTP security headers (preserves iframe embedding for preview environments)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), usb=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// CORS middleware restricted to verified app/preview/Capacitor origins
app.use((req, res, next) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (origin && isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Secret');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});

// Serverless-ready rate limiting on /api routes
app.use(
  '/api',
  createServerlessRateLimiter({
    windowSeconds: 60,
    maxRequests: 60,
    keyPrefix: 'ostad_api',
  })
);

const PORT = 3000;

// System health & diagnostics
app.get('/api/health', async (req, res) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const kavenegarKey = process.env.KAVENEGAR_API_KEY;
  const geminiConfigured = Boolean(geminiKey && geminiKey.trim().length > 0);
  const deepseekConfigured = Boolean(deepseekKey && deepseekKey.trim().length > 0);
  const groqConfigured = Boolean(groqKey && groqKey.trim().length > 0);
  const kavenegarConfigured = Boolean(kavenegarKey && kavenegarKey.trim().length > 10);
  const globalStats = await tokenManager.getGlobalStats();
  const persistence = getPersistenceStatus();

  res.json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    geminiConfigured,
    deepseekConfigured,
    groqConfigured,
    groqModel: groqConfigured ? process.env.GROQ_MODEL || 'qwen/qwen3.8-27b' : null,
    kavenegarConfigured,
    persistence: {
      mode: persistence.mode,
      durable: persistence.durableInProduction,
      warning: persistence.warning,
    },
    models: PRIMARY_MODELS,
    cachedDailyTipDate: getCachedDailyTipDate(),
    tokenManager: {
      date: globalStats.date,
      requestsToday: globalStats.requests,
      blockedRequestsToday: globalStats.blockedRequests,
      cacheHitsSavedToday: globalStats.cacheHitsSaved,
      totalTokensToday: globalStats.totalTokens,
    },
    message: geminiConfigured
      ? 'سرویس هوش مصنوعی آموزگار با موفقیت فعال و آماده پاسخگویی است.'
      : 'کلید GEMINI_API_KEY یافت نشد. سیستم در حالت محلی و فال‌بک کار می‌کند.',
  });
});

app.get('/api/token-manager/status', async (req, res) => {
  try {
    const identity = tokenManager.resolveIdentity(req);
    const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
    const status = await tokenManager.getQuotaStatus(identity, storedProfile);
    res.json({ success: true, ...status });
  } catch {
    res.status(500).json({ error: 'خطا در بررسی وضعیت سهمیه روزانه' });
  }
});

app.get('/api/admin/token-stats', async (req, res) => {
  if (!ADMIN_SECRET) {
    return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
  }
  if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
    return res.status(401).json({ error: 'دسترسی غیرمجاز. کلید ادمین معتبر نیست.' });
  }
  const stats = await tokenManager.getGlobalStats();
  res.json({
    success: true,
    config: getTokenManagerConfig(),
    stats,
  });
});

// Mount modular domain routers
app.use(createTutorRouter());
app.use(createUserRouter());
app.use(createSubscriptionRouter());
app.use(createQuestionBankRouter());

// Vite & Static file handling
async function startServer() {
  const persistence = getPersistenceStatus();
  if (persistence.warning) {
    if (process.env.REQUIRE_DURABLE_PERSISTENCE === 'true') {
      console.error(`[Persistence] FATAL: ${persistence.warning}`);
      process.exit(1);
    }
    console.warn(`[Persistence] WARNING: ${persistence.warning}`);
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

export default app;

if (
  process.env.NODE_ENV !== 'test' &&
  !process.env.VITEST &&
  !process.env.VERCEL &&
  !process.env.SERVERLESS
) {
  startServer();
}
