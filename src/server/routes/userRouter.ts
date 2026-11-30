import crypto from 'crypto';
import express from 'express';
import { saveMistake, getMistakes, resolveMistake, deleteMistakesForUser } from '../../utils/mistakeStore';
import { getSmsService } from '../../services/smsService';
import { userStore, maskPhoneNumber } from '../../services/userStore';
import { paymentStore } from '../../services/paymentStore';
import { reportStore } from '../../services/reportStore';
import { checkRateLimit } from '../../../middleware/rateLimit';
import {
  IS_PRODUCTION,
  signSessionToken,
  requireStudentAuth,
  revokeSessionToken,
  revokeAllSessionsForUser,
} from '../authMiddleware';

interface LeaderboardEntry {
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
  unlockedBadges: string[];
  chapterMastery: Record<string, number>;
  lastActive: string;
}

const leaderboardStore = new Map<string, LeaderboardEntry>([
  ['sara_m', {
    id: 'sara_m',
    name: 'سارا محمدی',
    avatar: 'fox',
    stars: 185,
    level: 7,
    solvedCount: 124,
    weeklyStars: 42,
    monthlyStars: 110,
    yearlyStars: 185,
    unlockedBadges: ['b1', 'b2', 'b3', 'b4'],
    chapterMastery: { patterns: 95, place_value: 90, fractions: 85, multiplication_division: 80, perimeter_area: 75 },
    lastActive: new Date().toISOString(),
  }],
  ['amir_r', {
    id: 'amir_r',
    name: 'امیررضا رضایی',
    avatar: 'lion',
    stars: 162,
    level: 6,
    solvedCount: 98,
    weeklyStars: 38,
    monthlyStars: 92,
    yearlyStars: 162,
    unlockedBadges: ['b1', 'b2', 'b3'],
    chapterMastery: { patterns: 90, place_value: 88, fractions: 80, multiplication_division: 75 },
    lastActive: new Date().toISOString(),
  }],
  ['kian_h', {
    id: 'kian_h',
    name: 'کیان حسینی',
    avatar: 'bear',
    stars: 145,
    level: 5,
    solvedCount: 86,
    weeklyStars: 35,
    monthlyStars: 85,
    yearlyStars: 145,
    unlockedBadges: ['b1', 'b2'],
    chapterMastery: { patterns: 88, place_value: 85, fractions: 75 },
    lastActive: new Date().toISOString(),
  }],
  ['ava_a', {
    id: 'ava_a',
    name: 'آوا احمدی',
    avatar: 'owl',
    stars: 128,
    level: 5,
    solvedCount: 74,
    weeklyStars: 28,
    monthlyStars: 70,
    yearlyStars: 128,
    unlockedBadges: ['b1', 'b3'],
    chapterMastery: { patterns: 82, place_value: 80, fractions: 70 },
    lastActive: new Date().toISOString(),
  }],
  ['mamin_k', {
    id: 'mamin_k',
    name: 'محمدامین کریمی',
    avatar: 'rabbit',
    stars: 110,
    level: 4,
    solvedCount: 62,
    weeklyStars: 22,
    monthlyStars: 60,
    yearlyStars: 110,
    unlockedBadges: ['b1'],
    chapterMastery: { patterns: 80, place_value: 75 },
    lastActive: new Date().toISOString(),
  }],
  ['raha_k', {
    id: 'raha_k',
    name: 'رها کاظمی',
    avatar: 'panda',
    stars: 95,
    level: 4,
    solvedCount: 51,
    weeklyStars: 19,
    monthlyStars: 52,
    yearlyStars: 95,
    unlockedBadges: ['b1'],
    chapterMastery: { patterns: 78, place_value: 70 },
    lastActive: new Date().toISOString(),
  }],
  ['soheil_z', {
    id: 'soheil_z',
    name: 'سهیل زارعی',
    avatar: 'fox',
    stars: 88,
    level: 3,
    solvedCount: 45,
    weeklyStars: 15,
    monthlyStars: 45,
    yearlyStars: 88,
    unlockedBadges: ['b1'],
    chapterMastery: { patterns: 75, place_value: 65 },
    lastActive: new Date().toISOString(),
  }],
  ['fateme_s', {
    id: 'fateme_s',
    name: 'فاطمه سادات موسوی',
    avatar: 'owl',
    stars: 76,
    level: 3,
    solvedCount: 38,
    weeklyStars: 12,
    monthlyStars: 40,
    yearlyStars: 76,
    unlockedBadges: ['b1'],
    chapterMastery: { patterns: 70, place_value: 60 },
    lastActive: new Date().toISOString(),
  }],
]);

const otpStore = new Map<
  string,
  { code: string; expiresAt: number; attempts: number; lockedUntil?: number }
>();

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
      const saved = await saveMistake(authPhone, mistake);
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
      const users = Array.from(leaderboardStore.values());

      users.sort((a, b) => {
        if (timeframe === 'weekly') return b.weeklyStars - a.weeklyStars || b.stars - a.stars;
        if (timeframe === 'monthly') return b.monthlyStars - a.monthlyStars || b.stars - a.stars;
        return b.yearlyStars - a.yearlyStars || b.stars - a.stars;
      });

      const rankedUsers = users.map((user, idx) => ({
        ...user,
        id: /^09\d{9}$/.test(user.id)
          ? `stu_${crypto.createHash('sha256').update(user.id).digest('hex').slice(0, 12)}`
          : user.id,
        phoneNumber: undefined,
        rank: idx + 1,
      }));

      res.json({ timeframe, users: rankedUsers });
    } catch (err: any) {
      console.error('Error fetching leaderboard:', err);
      res.status(500).json({ error: 'خطا در دریافت جدول برترین‌ها' });
    }
  });

  router.post('/api/leaderboard/sync', (req, res) => {
    try {
      const { userId, name, avatar, stars, level, solvedCount, unlockedBadges, chapterMastery } = req.body;

      if (!userId || !name) {
        return res.status(400).json({ error: 'شناسه کاربر و نام الزامی است.' });
      }

      const safeUserId = /^09\d{9}$/.test(String(userId))
        ? `stu_${crypto.createHash('sha256').update(String(userId)).digest('hex').slice(0, 12)}`
        : String(userId).slice(0, 64);

      const existing = leaderboardStore.get(safeUserId);
      const prevWeekly = existing?.weeklyStars || 0;
      const prevMonthly = existing?.monthlyStars || 0;
      const prevYearly = existing?.yearlyStars || 0;
      const starDiff = stars - (existing?.stars || 0);

      const updatedEntry: LeaderboardEntry = {
        id: safeUserId,
        name: String(name).slice(0, 32) || 'دانش‌آموز کوشا',
        avatar: avatar || 'fox',
        phoneNumber: '',
        stars: stars || 0,
        level: level || 1,
        solvedCount: solvedCount || 0,
        weeklyStars: Math.max(0, prevWeekly + (starDiff > 0 ? starDiff : 0)),
        monthlyStars: Math.max(0, prevMonthly + (starDiff > 0 ? starDiff : 0)),
        yearlyStars: Math.max(stars || 0, prevYearly),
        unlockedBadges: unlockedBadges || [],
        chapterMastery: chapterMastery || {},
        lastActive: new Date().toISOString(),
      };

      leaderboardStore.set(safeUserId, updatedEntry);

      res.json({
        success: true,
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
      const user = leaderboardStore.get(userId);
      if (!user) {
        return res.status(404).json({ error: 'کارنامه کاربر یافت نشد.' });
      }
      res.json({ reportCard: { ...user, phoneNumber: undefined } });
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
        return res.status(400).json({ error: 'کد تایید منقضی شده است. درخواست مجدد ارسال کنید.' });
      }

      if (record.code !== String(code).trim()) {
        record.attempts = (record.attempts || 0) + 1;
        if (record.attempts >= 4) {
          record.lockedUntil = now + 5 * 60 * 1000;
          return res.status(429).json({ error: 'تعداد تلاش‌های اشتباه بیش از حد بود. حساب ۵ دقیقه قفل شد.' });
        }
        return res.status(400).json({
          error: `کد تایید وارد شده اشتباه است. (تلاش ${record.attempts} از ۴)`,
        });
      }
      otpStore.delete(cleanPhone);

      let existingProfile = await userStore.getProfile(cleanPhone);
      if (!existingProfile) {
        const nowIso = new Date().toISOString();
        existingProfile = {
          userId: cleanPhone,
          hashedPhone: maskPhoneNumber(cleanPhone),
          phoneNumber: cleanPhone,
          isLoggedIn: true,
          name: studentName && studentName.trim() ? studentName.trim() : 'دانش‌آموز کوشا',
          avatar: 'fox',
          stars: 0,
          xp: 0,
          level: 1,
          streakDays: 1,
          solvedCount: 0,
          scannedImagesCount: 0,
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

      res.json({
        success: true,
        message: 'ورود با موفقیت انجام شد.',
        token: sessionToken,
        profile: existingProfile,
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
      res.json({ success: true, profile });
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

      const publicBoardId = `stu_${crypto
        .createHash('sha256')
        .update(authPhone)
        .digest('hex')
        .slice(0, 12)}`;
      const existingLeaderboard = leaderboardStore.get(publicBoardId);
      leaderboardStore.set(publicBoardId, {
        id: publicBoardId,
        name: mergedProfile.name || 'دانش‌آموز کوشا',
        avatar: mergedProfile.avatar || 'fox',
        phoneNumber: '',
        stars: mergedProfile.stars || 0,
        level: mergedProfile.level || 1,
        solvedCount: mergedProfile.solvedCount || 0,
        weeklyStars: Math.max(existingLeaderboard?.weeklyStars || 0, mergedProfile.stars || 0),
        monthlyStars: Math.max(existingLeaderboard?.monthlyStars || 0, mergedProfile.stars || 0),
        yearlyStars: Math.max(existingLeaderboard?.yearlyStars || 0, mergedProfile.stars || 0),
        unlockedBadges: mergedProfile.unlockedBadges || [],
        chapterMastery: mergedProfile.chapterMastery || {},
        lastActive: new Date().toISOString(),
      });

      res.json({ success: true, mergedProfile, conflictResolved });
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

      const publicBoardId = `stu_${crypto
        .createHash('sha256')
        .update(authPhone)
        .digest('hex')
        .slice(0, 12)}`;

      await userStore.deleteProfile(authPhone);
      await deleteMistakesForUser(authPhone);
      await paymentStore.deleteUserPaymentData(authPhone);
      await reportStore.deleteReportsForUser(authPhone);
      leaderboardStore.delete(authPhone);
      leaderboardStore.delete(publicBoardId);
      otpStore.delete(authPhone);
      if (sessionToken) revokeSessionToken(sessionToken);
      revokeAllSessionsForUser(authPhone);

      res.json({
        success: true,
        erasedAt: new Date().toISOString(),
        deletedScope: ['profile', 'mistakes', 'leaderboard', 'otp', 'sessions', 'reports', 'payment_history'],
        message: 'تمام اطلاعات، سوابق آموزشی، گزارش‌ها و نشست‌های حساب کاربری با موفقیت پاک شد.',
      });
    } catch {
      res.status(500).json({ error: 'خطا در پاک‌سازی داده‌های کاربر' });
    }
  });

  return router;
}
