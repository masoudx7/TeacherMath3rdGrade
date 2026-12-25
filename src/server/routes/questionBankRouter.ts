import express from 'express';
import { checkRateLimit } from '../../../middleware/rateLimit';
import { questionBankService } from '../../services/questionBankService';
import { reportStore } from '../../services/reportStore';
import { tokenManager } from '../../services/tokenManager';
import {
  ADMIN_SECRET,
  isValidAdminSecretHeader,
  getOrCreateStoredProfile,
  getTodayKey,
  requireStudentAuth,
} from '../authMiddleware';
import { generateAndPersistQuestionBatch } from '../aiProviders';

let lastAutoGrowAt = 0;
const AUTO_GROW_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_DAILY_AI_AUTOGROW = 6;
let autoGrowAiTracker = { date: getTodayKey(), count: 0 };

export function createQuestionBankRouter() {
  const router = express.Router();

  router.get('/api/questions', async (req, res) => {
    try {
      const chapterId = (req.query.chapterId as any) || 'patterns';
      const difficulty = (req.query.difficulty as any) || undefined;
      const questions = await questionBankService.getQuestions(chapterId, difficulty);
      res.json({ success: true, chapterId, difficulty, count: questions.length, questions });
    } catch (err: any) {
      console.error('Error fetching questions:', err);
      res.status(500).json({ error: 'خطا در دریافت سوالات' });
    }
  });

  router.get('/api/questions/random', async (req, res) => {
    try {
      const chapterId = (req.query.chapterId as any) || 'patterns';
      const difficulty = (req.query.difficulty as any) || undefined;
      const count = parseInt(req.query.count as string, 10) || 5;
      const questions = await questionBankService.getRandomQuestions(chapterId, difficulty, count);
      res.json({ success: true, chapterId, difficulty, count: questions.length, questions });
    } catch (err: any) {
      console.error('Error fetching random questions:', err);
      res.status(500).json({ error: 'خطا در دریافت سوالات تصادفی' });
    }
  });

  router.post('/api/questions/answer', async (req, res) => {
    try {
      const { questionId, isCorrect } = req.body;
      if (questionId) {
        await questionBankService.recordAnswer(questionId, Boolean(isCorrect));
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'خطا در ثبت پاسخ' });
    }
  });

  router.post('/api/report-answer', async (req, res) => {
    try {
      const { sessionId, messageId, question, aiResponse, issueType, explanation, timestamp } =
        req.body || {};

      if (!messageId || !question || !aiResponse || !issueType) {
        return res.status(400).json({
          error: 'اطلاعات گزارش ناقص است. لطفاً تمامی فیلدهای الزامی را ارسال کنید.',
        });
      }

      const validTypes = ['wrong_calculation', 'wrong_method', 'irrelevant', 'inappropriate'];
      if (!validTypes.includes(issueType)) {
        return res.status(400).json({ error: 'نوع اشکال انتخابی معتبر نیست.' });
      }

      const identity = tokenManager.resolveIdentity(req);
      const rateCheck = await checkRateLimit(identity.primaryKey, 10, 3600, 'reports_user');
      if (!rateCheck.success) {
        return res.status(429).json({
          error: 'تعداد گزارش‌های شما در این ساعت بیش از حد مجاز (حداکثر ۱۰ گزارش در ساعت) است. لطفاً بعداً دوباره تلاش کنید.',
        });
      }

      const safeReporterId = identity.userId || identity.primaryKey;
      const saved = await reportStore.saveReport({
        sessionId: sessionId || 'default_session',
        messageId,
        question,
        aiResponse,
        issueType,
        explanation,
        userId: safeReporterId,
        timestamp: timestamp || Date.now(),
      });

      res.json({
        success: true,
        message: 'گزارش شما با موفقیت ثبت شد.',
        reportId: saved.id,
      });
    } catch (err: any) {
      console.error('[Report API Exception]:', err);
      res.status(500).json({ error: 'خطا در ثبت گزارش پاسخ اشتباه' });
    }
  });

  router.get('/api/admin/reports', async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
      }
      if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
        return res.status(401).json({ error: 'دسترسی غیرمجاز. کلید ادمین معتبر نیست.' });
      }

      const { status, issueType, search } = req.query as any;
      const reports = await reportStore.getAllReports({ status, issueType, search });
      res.json({ success: true, count: reports.length, reports });
    } catch (err: any) {
      console.error('[Admin Reports Exception]:', err);
      res.status(500).json({ error: 'خطا در دریافت لیست گزارش‌ها' });
    }
  });

  router.post('/api/admin/reports/action', async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
      }
      if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
        return res.status(401).json({ error: 'دسترسی غیرمجاز. کلید ادمین معتبر نیست.' });
      }

      const { reportKey, action } = req.body;
      if (!reportKey || !action) {
        return res.status(400).json({ error: 'شناسه گزارش و نوع عملیات الزامی است.' });
      }

      if (action === 'mark_reviewed') {
        await reportStore.markReviewed(reportKey);
        return res.json({ success: true, message: 'گزارش به عنوان بررسی‌شده علامت‌گذاری شد.' });
      } else if (action === 'delete') {
        await reportStore.deleteReport(reportKey);
        return res.json({ success: true, message: 'گزارش با موفقیت حذف شد.' });
      } else {
        return res.status(400).json({ error: 'نوع عملیات مشخص شده معتبر نیست.' });
      }
    } catch (err: any) {
      console.error('[Admin Report Action Exception]:', err);
      res.status(500).json({ error: 'خطا در انجام عملیات روی گزارش' });
    }
  });

  router.post('/api/questions/:id/flag', requireStudentAuth, async (req, res) => {
    try {
      const authPhone = (req as any).authenticatedPhone as string;
      const rateCheck = await checkRateLimit(authPhone, 5, 3600, 'rl_flag_q');
      if (!rateCheck.success) {
        return res.status(429).json({
          error: 'تعداد گزارش سوال در این ساعت بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
        });
      }
      const questionId = req.params.id;
      const { reason = 'گزارش اشکال توسط کاربر' } = req.body || {};
      const result = await questionBankService.flagQuestion(questionId, String(reason).slice(0, 200));
      if (!result) {
        return res.status(404).json({ error: 'سوال مورد نظر یافت نشد' });
      }
      res.json({
        success: true,
        message: 'سوال با موفقیت گزارش و موقتاً از چرخه آزمون خارج گردید.',
        questionId,
      });
    } catch (err: any) {
      console.error('Error flagging question:', err);
      res.status(500).json({ error: 'خطا در ثبت گزارش سوال' });
    }
  });

  router.post('/api/questions/:id/approve', async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
      }
      if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
        return res.status(401).json({ error: 'دسترسی غیرمجاز. کلید ادمین معتبر نیست.' });
      }

      const questionId = req.params.id;
      const result = await questionBankService.approveQuestion(questionId);
      if (!result) {
        return res.status(404).json({ error: 'سوال مورد نظر یافت نشد' });
      }
      res.json({
        success: true,
        message: 'سوال با موفقیت تایید و به بانک رسمی اضافه شد.',
        question: result,
      });
    } catch (err: any) {
      console.error('Error approving question:', err);
      res.status(500).json({ error: 'خطا در تایید سوال' });
    }
  });

  router.post('/api/questions/:id/reject', async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: 'ADMIN_SECRET در تنظیمات سرور تعریف نشده است.' });
      }
      if (!isValidAdminSecretHeader(req.headers['x-admin-secret'] || req.headers['authorization'])) {
        return res.status(401).json({ error: 'دسترسی غیرمجاز. کلید ادمین معتبر نیست.' });
      }

      const questionId = req.params.id;
      const { reason = 'رد توسط کارشناس محتوا' } = req.body;
      const result = await questionBankService.rejectQuestion(questionId, reason);
      if (!result) {
        return res.status(404).json({ error: 'سوال مورد نظر یافت نشد' });
      }
      res.json({ success: true, message: 'سوال با موفقیت رد شد.', questionId });
    } catch (err: any) {
      console.error('Error rejecting question:', err);
      res.status(500).json({ error: 'خطا در رد سوال' });
    }
  });

  router.post('/api/questions/generate', async (req, res) => {
    try {
      const { chapterId = 'patterns', difficulty = 'medium', existingTitles = [], count = 5 } = req.body;
      const preStats = await questionBankService.getStats();

      if (preStats.remainingCapacity <= 0) {
        return res.json({
          success: true,
          limitReached: true,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: `بانک سوالات به سقف کامل (${preStats.maxQuestions} سوال) رسیده است.`,
        });
      }

      const identity = tokenManager.resolveIdentity(req);
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, 'question_bank');

      const safeCount = Math.min(5, Math.max(3, Number(count) || 5), preStats.remainingCapacity);
      const { saved, stats } = await generateAndPersistQuestionBatch(
        chapterId,
        difficulty,
        existingTitles,
        safeCount,
        !tmCheck.allowed,
        identity
      );

      res.json({
        success: true,
        limitReached: stats.remainingCapacity <= 0,
        quotaFallbackUsed: !tmCheck.allowed,
        generatedCount: saved.length,
        newQuestions: saved,
        stats,
        message: `تعداد ${saved.length} سوال جدید با موفقیت در دیتابیس ذخیره شد.`,
      });
    } catch (err: any) {
      console.error('Error generating questions batch:', err);
      res.status(500).json({ error: 'خطا در فرآیند تولید سوال' });
    }
  });

  router.post('/api/questions/auto-grow', async (req, res) => {
    try {
      const preStats = await questionBankService.getStats();
      if (preStats.remainingCapacity <= 0) {
        return res.json({
          success: true,
          limitReached: true,
          skipped: false,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: 'بانک سوالات به ظرفیت نهایی ۵۰۰۰ سوال رسیده است.',
        });
      }

      const now = Date.now();
      if (now - lastAutoGrowAt < AUTO_GROW_COOLDOWN_MS) {
        return res.json({
          success: true,
          skipped: true,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: 'رشد خودکار به‌تازگی انجام شده است.',
        });
      }
      lastAutoGrowAt = now;

      const today = getTodayKey();
      if (autoGrowAiTracker.date !== today) {
        autoGrowAiTracker = { date: today, count: 0 };
      }
      const budgetOk = await tokenManager.isGlobalBudgetAvailable();
      const useDeterministicOnly = !budgetOk || autoGrowAiTracker.count >= MAX_DAILY_AI_AUTOGROW;
      if (!useDeterministicOnly) {
        autoGrowAiTracker.count += 1;
      }

      const { chapterId, difficulty } = await questionBankService.pickNextGrowthTarget();
      const existingInBucket = await questionBankService.getQuestions(chapterId, difficulty);
      const recentTitles = existingInBucket.slice(-5).map((q) => q.question);
      const batchCount = Math.min(5, preStats.remainingCapacity);

      const { saved, stats } = await generateAndPersistQuestionBatch(
        chapterId,
        difficulty,
        recentTitles,
        batchCount,
        useDeterministicOnly
      );

      res.json({
        success: true,
        skipped: false,
        limitReached: stats.remainingCapacity <= 0,
        chapterId,
        difficulty,
        generatedCount: saved.length,
        newQuestions: saved,
        stats,
        message: `تعداد ${saved.length} سوال جدید برای فصل ${chapterId} تولید و در دیتابیس ذخیره شد.`,
      });
    } catch (err: any) {
      console.warn('[AutoGrow] Background generation skipped due to error:', err?.message || err);
      const stats = await questionBankService.getStats().catch(() => null);
      res.json({
        success: false,
        skipped: true,
        generatedCount: 0,
        newQuestions: [],
        stats,
        message: 'در این لحظه تولید خودکار انجام نشد؛ سوالات ذخیره‌شده آماده استفاده هستند.',
      });
    }
  });

  router.get('/api/questions/export-offline', async (req, res) => {
    try {
      const [questions, stats] = await Promise.all([
        questionBankService.getAllExportQuestions(),
        questionBankService.getStats(),
      ]);
      res.json({ success: true, count: questions.length, stats, questions });
    } catch (err: any) {
      console.error('Error exporting offline question bank:', err);
      res.status(500).json({ error: 'خطا در خروجی بانک سوالات آفلاین' });
    }
  });

  router.get('/api/questions/stats', async (req, res) => {
    try {
      const stats = await questionBankService.getStats();
      res.json({ success: true, stats });
    } catch (err: any) {
      console.error('Error getting question stats:', err);
      res.status(500).json({ error: 'خطا در دریافت آمار بانک سوالات' });
    }
  });

  return router;
}
