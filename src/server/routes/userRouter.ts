import crypto from 'crypto';
import express from 'express';
import { saveMistake, getMistakes, resolveMistake, deleteMistakesForUser } from '../../utils/mistakeStore';
import { getSmsService } from '../../services/smsService';
import { userStore, maskPhoneNumber } from '../../services/userStore';
import { paymentStore } from '../../services/paymentStore';
import { reportStore } from '../../services/reportStore';
import { loadLocalStore, saveLocalStore } from '../../services/localPersistence';
import { getTehranWeekKey, getTehranMonthKey } from '../../utils/tehranDate';
import { checkRateLimit } from '../../../middleware/rateLimit';
import {
  IS_PRODUCTION,
  signSessionToken,
  requireStudentAuth,
  revokeSessionToken,
  revokeAllSessionsForUser,
  toPublicBoardId,
} from '../authMiddleware';

export interface LeaderboardEntry {
  id: string;
  name: string;
  avatar: string;
  phoneNumber?: string;
  stars: number;
  level: number;
  solvedCount: number;
  weeklyStars: number;
  monthlyStars: number;
  yearlyStars: number;
  weekKey?: string;
  monthKey?: string;
  unlockedBadges: string[];
  chapterMastery: Record<string, number>;
  lastActive: string;
}

interface OtpRecord {
  code: string;
  expiresAt: number;
  attempts: number;
  lockedUntil?: number;
}

const leaderboardStore = new Map<string, LeaderboardEntry>(
  loadLocalStore<[string, LeaderboardEntry][]>('leaderboard', [])
);

const otpStore = new Map<string, OtpRecord>(
  loadLocalStore<[string, OtpRecord][]>('otps', [])
);

function persistLeaderboard(): void {
  saveLocalStore('leaderboard', Array.from(leaderboardStore.entries()));
}

function persistOtps(): void {
  const now = Date.now();
  for (const [k, v] of otpStore.entries()) {
    if (!v || (now > v.expiresAt && (!v.lockedUntil || now > v.lockedUntil))) {
      otpStore.delete(k);
    }
  }
  saveLocalStore('otps', Array.from(otpStore.entries()));
}

function constantTimeOtpEquals(expectedCode: string, suppliedCode: string): boolean {
  const a = String(expectedCode || '').trim();
  const b = String(suppliedCode || '').trim();
  if (!a || !b || a.length !== b.length) return false;
  const bufA = Buffer.from(a.padEnd(16, '\0'), 'utf8');
  const bufB = Buffer.from(b.padEnd(16, '\0'), 'utf8');
  return crypto.timingSafeEqual(bufA, bufB);
}

export function buildUpdatedLeaderboardEntry(
  existing: LeaderboardEntry | undefined,
  profile: {
    name?: string;
    avatar?: string;
    stars?: number;
    level?: number;
    solvedCount?: number;
    unlockedBadges?: string[];
    chapterMastery?: Record<string, number>;
  },
  publicBoardId: string,
  currentWeek: string = getTehranWeekKey(),
  currentMonth: string = getTehranMonthKey()
): LeaderboardEntry {
  const serverStars = Math.max(0, Number(profile.stars) || 0);
  const starDiff = existing ? Math.max(0, serverStars - (existing.stars || 0)) : serverStars;

  const sameWeek = existing?.weekKey === currentWeek;
  const sameMonth = existing?.monthKey === currentMonth;

  const weeklyStars = existing
    ? sameWeek
      ? Math.max(0, (existing.weeklyStars || 0) + starDiff)
      : starDiff
    : serverStars;

  const monthlyStars = existing
    ? sameMonth
      ? Math.max(0, (existing.monthlyStars || 0) + starDiff)
      : starDiff
    : serverStars;

  const safeFirstName =
    String(profile.name || 'دانش‌آموز')
      .trim()
      .split(/\s+/)[0]
      .slice(0, 24) || 'دانش‌آموز';

  return {
    id: publicBoardId,
    name: safeFirstName,
    avatar: profile.avatar || 'fox',
    stars: serverStars,
    level: Math.max(1, Number(profile.level) || 1),
    solvedCount: Math.max(0, Number(profile.solvedCount) || 0),
    weeklyStars,
    monthlyStars,
    yearlyStars: Math.max(serverStars, existing?.yearlyStars || 0),
    weekKey: currentWeek,
    monthKey: currentMonth,
    unlockedBadges: Array.isArray(profile.unlockedBadges) ? profile.unlockedBadges : [],
    chapterMastery: profile.chapterMastery || {},
    lastActive: new Date().toISOString(),
  };
}

export function normalizeLeaderboardEntryForDisplay(
  entry: LeaderboardEntry,
  currentWeek: string = getTehranWeekKey(),
  currentMonth: string = getTehranMonthKey()
): LeaderboardEntry {
  return {
    ...entry,
    id: /^09\d{9}$/.test(entry.id) ? toPublicBoardId(entry.id) : entry.id,
    phoneNumber: undefined,
    weeklyStars: !entry.weekKey || entry.weekKey === currentWeek ? Math.max(0, entry.weeklyStars || 0) : 0,
    monthlyStars: !entry.monthKey || entry.monthKey === currentMonth ? Math.max(0, entry.monthlyStars || 0) : 0,
  };
}

export function createUserRouter() {
  const router = express.Router();

  // Authenticated Mistakes notebook endpoints (strict owner isolation)
  router.get('/api/user/mistakes/:userId', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const requestedId = String(req.params.userId || '').trim().replace(/[^\d+]/g, '');
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز به دفترچه اشتباهات کاربر دیگر.' });
      }
      const mistakes = await getMistakes(authPhone);
      res.json({ mistakes });
    } catch {
      res.status(500).json({ error: 'خطا در دریافت اشتباهات' });
    }
  });

  router.post('/api/user/mistakes', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const { userId, mistake } = req.body || {};
      const requestedId = userId ? String(userId).trim().replace(/[^\d+]/g, '') : authPhone;
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز به ثبت اشتباه برای کاربر دیگر.' });
      }
      if (!mistake || typeof mistake !== 'object') {
        return res.status(400).json({ error: 'اطلاعات اشتباه ناقص است.' });
      }
      const question = String(mistake.question || '').trim().slice(0, 600);
      if (!question) {
        return res.status(400).json({ error: 'متن سوال الزامی است.' });
      }
      const userAnswer = String(mistake.userAnswer ?? mistake.wrongAnswer ?? '').trim().slice(0, 200);
      const correctAnswer = String(mistake.correctAnswer ?? '').trim().slice(0, 200);
      const chapterId = typeof mistake.chapterId === 'string' ? mistake.chapterId.trim().slice(0, 48) : undefined;
      const explanation = typeof mistake.explanation === 'string' ? mistake.explanation.trim().slice(0, 800) : undefined;
      const saved = await saveMistake(authPhone, {
        userId: authPhone,
        question,
        userAnswer,
        wrongAnswer: userAnswer,
        correctAnswer,
        chapterId,
        explanation,
        attempts: typeof mistake.attempts === 'number' && Number.isFinite(mistake.attempts) ? Math.max(1, Math.min(99, Math.floor(mistake.attempts))) : 1,
        retryCount: typeof mistake.retryCount === 'number' && Number.isFinite(mistake.retryCount) ? Math.max(0, Math.min(99, Math.floor(mistake.retryCount))) : 0,
      });
      res.json({ success: true, mistake: saved });
    } catch {
      res.status(500).json({ error: 'خطا در ذخیره اشتباه' });
    }
  });

  router.post('/api/user/mistakes/resolve', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const { userId, mistakeId } = req.body || {};
      const requestedId = userId ? String(userId).trim().replace(/[^\d+]/g, '') : authPhone;
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز به ویرایش اشتباهات کاربر دیگر.' });
      }
      if (!mistakeId) {
        return res.status(400).json({ error: 'شناسه اشتباه الزامی است.' });
      }
      const resolvedCount = await resolveMistake(authPhone, String(mistakeId));
      res.json({ success: true, resolvedCount });
    } catch {
      res.status(500).json({ error: 'خطا در به‌روزرسانی اشتباه' });
    }
  });

  // Leaderboard endpoints
  router.get('/api/leaderboard', (req, res) => {
    try {
      const timeframe = (req.query.timeframe as string) || 'weekly';
      const currentWeek = getTehranWeekKey();
      const currentMonth = getTehranMonthKey();
      const users = Array.from(leaderboardStore.values()).map((u) =>
        normalizeLeaderboardEntryForDisplay(u, currentWeek, currentMonth)
      );

      users.sort((a, b) => {
        if (timeframe === 'weekly') return b.weeklyStars - a.weeklyStars || b.stars - a.stars;
        if (timeframe === 'monthly') return b.monthlyStars - a.monthlyStars || b.stars - a.stars;
        return b.yearlyStars - a.yearlyStars || b.stars - a.stars;
      });

      const rankedUsers = users.map((user, idx) => ({
        ...user,
        rank: idx + 1,
      }));

      res.json({ timeframe, users: rankedUsers });
    } catch (err: any) {
      console.error('Error fetching leaderboard:', err);
      res.status(500).json({ error: 'خطا در دریافت جدول برترین‌ها' });
    }
  });

  router.post('/api/leaderboard/sync', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const storedProfile = await userStore.getProfile(authPhone);
      if (!storedProfile) {
        return res.status(404).json({ error: 'پروفایل کاربری یافت نشد.' });
      }

      const publicBoardId = toPublicBoardId(authPhone);
      const existing = leaderboardStore.get(publicBoardId);
      const updatedEntry = buildUpdatedLeaderboardEntry(existing, storedProfile, publicBoardId);

      leaderboardStore.set(publicBoardId, updatedEntry);
      persistLeaderboard();

      res.json({
        success: true,
        publicBoardId,
        entry: { ...updatedEntry, phoneNumber: undefined },
      });
    } catch (err: any) {
      console.error('Error syncing leaderboard:', err);
      res.status(500).json({ error: 'خطا در همگام‌سازی کارنامه' });
    }
  });

  router.get('/api/leaderboard/report-card/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const rawUser = leaderboardStore.get(userId);
      if (!rawUser) {
        return res.status(404).json({ error: 'کارنامه کاربر یافت نشد.' });
      }
      const normalized = normalizeLeaderboardEntryForDisplay(rawUser);
      res.json({ reportCard: { ...normalized, phoneNumber: undefined } });
    } catch (err: any) {
      console.error('Error fetching public report card:', err);
      res.status(500).json({ error: 'خطا در دریافت کارنامه عمومی' });
    }
  });

  // Mobile OTP Authentication
  router.post('/api/auth/send-otp', async (req, res) => {
    try {
      const { phoneNumber } = req.body;
      if (!phoneNumber || typeof phoneNumber !== 'string') {
        return res.status(400).json({ error: 'شماره موبایل وارد نشده است.' });
      }

      const cleanPhone = phoneNumber.trim().replace(/[^\d+]/g, '');
      if (!/^09\d{9}$/.test(cleanPhone) && !/^\+989\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({
          error: 'شماره موبایل وارد شده معتبر نیست. نمونه معتبر: 09123456789',
        });
      }

      const clientIp =
        (req.headers['x-vercel-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.socket.remoteAddress ||
        'anonymous-ip';

      const [ipOtpRate, phoneOtpRate] = await Promise.all([
        checkRateLimit(clientIp, 10, 600, 'rl_otp_ip'),
        checkRateLimit(cleanPhone, 5, 600, 'rl_otp_phone'),
      ]);
      if (!ipOtpRate.success || !phoneOtpRate.success) {
        return res.status(429).json({
          error: 'درخواست ارسال کد تایید بیش از حد مجاز است. لطفاً چند دقیقه صبر کنید.',
        });
      }

      const existingRecord = otpStore.get(cleanPhone);
      const now = Date.now();
      if (existingRecord?.lockedUntil && now < existingRecord.lockedUntil) {
        const waitSeconds = Math.ceil((existingRecord.lockedUntil - now) / 1000);
        return res.status(429).json({
          error: `تعداد تلاش‌های ناموفق شما بیش از حد بوده است. لطفاً ${waitSeconds} ثانیه دیگر صبر کنید.`,
        });
      }

      const code = crypto.randomInt(1000, 10000).toString();
      const expiresAt = now + 3 * 60 * 1000;
      otpStore.set(cleanPhone, { code, expiresAt, attempts: 0 });
      persistOtps();

      const activeSmsService = getSmsService();
      const smsResult = await activeSmsService.sendOtp(cleanPhone, code);
      if (!smsResult.success) {
        console.error(`[AUTH OTP] SMS Send Fail: ${smsResult.error}`);
        return res.status(500).json({ error: 'خطا در ارسال پیامک. لطفاً بعداً تلاش کنید.' });
      }

      res.json({
        success: true,
        message: 'کد تایید ۴ رقمی پیامک شد.',
        demoCode: !IS_PRODUCTION ? code : undefined,
        expiresInSeconds: 180,
      });
    } catch (err: any) {
      console.error('Error sending OTP:', err);
      res.status(500).json({ error: 'خطا در ارسال کد تایید' });
    }
  });

  router.post('/api/auth/verify-otp', async (req, res) => {
    try {
      const { phoneNumber, code, studentName } = req.body;
      if (!phoneNumber || !code) {
        return res.status(400).json({ error: 'شماره موبایل و کد تایید الزامی است.' });
      }

      const cleanPhone = phoneNumber.trim().replace(/[^\d+]/g, '');
      const record = otpStore.get(cleanPhone);
      const now = Date.now();

      if (!record) {
        return res.status(400).json({ error: 'کد تایید منقضی شده یا درخواست نشده است. دوباره تلاش کنید.' });
      }

      if (record.lockedUntil && now < record.lockedUntil) {
        const waitSec = Math.ceil((record.lockedUntil - now) / 1000);
        return res.status(429).json({ error: `حساب موقتاً قفل است. ${waitSec} ثانیه بعد تلاش کنید.` });
      }

      if (now > record.expiresAt) {
        otpStore.delete(cleanPhone);
        persistOtps();
        return res.status(400).json({ error: 'کد تایید منقضی شده است. درخواست مجدد ارسال کنید.' });
      }

      if (!constantTimeOtpEquals(record.code, String(code))) {
        record.attempts = (record.attempts || 0) + 1;
        if (record.attempts >= 4) {
          record.lockedUntil = now + 5 * 60 * 1000;
          persistOtps();
          return res.status(429).json({ error: 'تعداد تلاش‌های اشتباه بیش از حد بود. حساب ۵ دقیقه قفل شد.' });
        }
        persistOtps();
        return res.status(400).json({
          error: `کد تایید وارد شده اشتباه است. (تلاش ${record.attempts} از ۴)`,
        });
      }
      otpStore.delete(cleanPhone);
      persistOtps();

      let existingProfile = await userStore.getProfile(cleanPhone);
      if (!existingProfile) {
        const nowIso = new Date().toISOString();
        existingProfile = {
          userId: cleanPhone,
          maskedPhone: maskPhoneNumber(cleanPhone),
          phoneNumber: cleanPhone,
          isLoggedIn: true,
          name: studentName && studentName.trim() ? studentName.trim() : 'دانش‌آموز کوشا',
          avatar: 'fox',
          stars: 0,
          xp: 0,
          level: 1,
          streakDays: 1,
          solvedCount: 0,
          unlockedBadges: [],
          chapterMastery: {
            patterns: 0,
            place_value: 0,
            fractions: 0,
            multiplication_division: 0,
            perimeter_area: 0,
            regrouping: 0,
            statistics: 0,
            advanced_multiplication: 0,
          },
          history: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          serverVersion: 1,
        };
        await userStore.saveProfile(existingProfile);
      }

      const sessionToken = signSessionToken(cleanPhone);
      const publicBoardId = toPublicBoardId(cleanPhone);

      res.json({
        success: true,
        message: 'ورود با موفقیت انجام شد.',
        token: sessionToken,
        publicBoardId,
        profile: { ...existingProfile, publicBoardId },
      });
    } catch (err: any) {
      console.error('Error verifying OTP:', err);
      res.status(500).json({ error: 'خطا در بررسی کد تایید' });
    }
  });

  // Explicit session logout & revocation
  router.post('/api/auth/logout', requireStudentAuth, (req, res) => {
    const token = (req as any).sessionToken as string;
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ success: true, message: 'نشست کاربری با موفقیت بسته و باطل شد.' });
  });

  // Protected Student Profile, Sync & Parental Erasure
  router.get('/api/user/profile', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const requestedPhone =
        typeof req.query.phone === 'string'
          ? req.query.phone.trim().replace(/[^\d+]/g, '')
          : authPhone;
      if (requestedPhone !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز به پروفایل کاربر دیگر.' });
      }
      const profile = await userStore.getProfile(authPhone);
      if (!profile) {
        return res.status(404).json({ error: 'پروفایل یافت نشد.' });
      }
      const publicBoardId = toPublicBoardId(authPhone);
      res.json({ success: true, publicBoardId, profile: { ...profile, publicBoardId } });
    } catch (err: any) {
      console.error('Error fetching user profile:', err);
      res.status(500).json({ error: 'خطا در دریافت پروفایل' });
    }
  });

  router.post('/api/user/sync', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const { phoneNumber, profile } = req.body;
      if (!profile) {
        return res.status(400).json({ error: 'اطلاعات همگام‌سازی ناقص است.' });
      }

      const cleanPhone = phoneNumber
        ? String(phoneNumber).trim().replace(/[^\d+]/g, '')
        : authPhone;
      if (cleanPhone !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز به همگام‌سازی حساب دیگر.' });
      }

      const { mergedProfile, conflictResolved } = await userStore.syncProgress(authPhone, profile);

      const publicBoardId = toPublicBoardId(authPhone);
      const existingLeaderboard = leaderboardStore.get(publicBoardId);
      const updatedLeaderboard = buildUpdatedLeaderboardEntry(
        existingLeaderboard,
        mergedProfile,
        publicBoardId
      );
      leaderboardStore.set(publicBoardId, updatedLeaderboard);
      persistLeaderboard();

      res.json({
        success: true,
        publicBoardId,
        mergedProfile: { ...mergedProfile, publicBoardId },
        conflictResolved,
      });
    } catch (err: any) {
      console.error('Error syncing user progress:', err);
      res.status(500).json({ error: 'خطا در همگام‌سازی پیشرفت' });
    }
  });

  router.delete('/api/user/data', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const sessionToken = (req as any).sessionToken as string;
      const cleanPhone = req.body?.phoneNumber
        ? String(req.body.phoneNumber).trim().replace(/[^\d+]/g, '')
        : authPhone;

      if (cleanPhone !== authPhone) {
        return res.status(403).json({ error: 'دسترسی غیرمجاز برای حذف حساب کاربر دیگر.' });
      }

      const publicBoardId = toPublicBoardId(authPhone);

      await userStore.deleteProfile(authPhone);
      await deleteMistakesForUser(authPhone);
      await paymentStore.deleteUserPaymentData(authPhone);
      await reportStore.deleteReportsForUser(authPhone);
      leaderboardStore.delete(authPhone);
      leaderboardStore.delete(publicBoardId);
      persistLeaderboard();
      otpStore.delete(authPhone);
      persistOtps();
      if (sessionToken) revokeSessionToken(sessionToken);
      revokeAllSessionsForUser(authPhone);

      res.json({
        success: true,
        erasedAt: new Date().toISOString(),
        deletedScope: ['profile', 'mistakes', 'leaderboard', 'otp', 'sessions', 'reports', 'payment_history'],
        message: 'تمام اطلاعات، سوابق آموزشی، گزارش‌ها و نشست‌های حساب کاربری با موفقیت پاک شد.',
      });
    } catch (err: any) {
      console.error('Error deleting user data:', err);
      res.status(500).json({ error: 'خطا در پاک‌سازی داده‌های کاربر' });
    }
  });

  return router;
}
