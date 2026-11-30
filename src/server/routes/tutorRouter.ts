import express from 'express';
import { Type } from '@google/genai';
import { generateFallbackTutorResponse } from '../../utils/tutorFallback';
import { SAMPLE_QUIZZES } from '../../data/curriculum';
import { checkRateLimit } from '../../../middleware/rateLimit';
import {
  findVerifiedSafeResponse,
  validateAndCorrectTutorResponse,
  buildDynamicTutorSystemInstruction,
} from '../../utils/safeTutorEngine';
import { userStore } from '../../services/userStore';
import { COMPACT_QUESTION_SYSTEM_PROMPT } from '../../services/questionBankService';
import { checkAiQuota, consumeAiQuota } from '../../utils/subscriptionManager';
import { tokenManager } from '../../services/tokenManager';
import { getOrCreateStoredProfile } from '../authMiddleware';
import {
  generateGeminiContentWithFallback,
  callDeepSeekChat,
  generateGroqContent,
  parseBase64Image,
  IMAGE_SOLVER_SYSTEM_INSTRUCTION,
  DAILY_TIP_SYSTEM_INSTRUCTION,
} from '../aiProviders';

let dailyTipCache: { date: string; tip: string; lastAiAt: number } | null = null;
const DAILY_TIP_AI_COOLDOWN_MS = 5 * 60 * 1000;

export function getCachedDailyTipDate(): string | null {
  return dailyTipCache?.date || null;
}

export function createTutorRouter() {
  const router = express.Router();

  // 1. Chat with Math Tutor API (verified bank, TokenManager, adaptive Socratic prompt & math validation)
  router.post(['/api/tutor/chat', '/tutor/chat', '/chat', '/api/chat'], async (req, res) => {
    const { prompt: rawPrompt, history, chapterId, chapterMastery: clientMastery } = req.body || {};
    if (!rawPrompt || typeof rawPrompt !== 'string' || !rawPrompt.trim()) {
      return res.status(400).json({ error: 'متن سوال الزامی است.' });
    }
    const prompt = rawPrompt.trim().slice(0, 1200);

    try {
      const identity = tokenManager.resolveIdentity(req);
      // Only load persistent VIP profile for JWT-authenticated students (never spoofable via body)
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;

      // ۱. بررسی بانک پاسخ‌های ایمن و از پیش تأییدشده (Safe Fast-Path — مصرف ۰ توکن)
      const safeMatch = findVerifiedSafeResponse(prompt);
      if (safeMatch) {
        tokenManager.recordCacheHitSaved('tutor_chat');
        const verifiedText = safeMatch.svgDiagram
          ? `${safeMatch.socraticResponse}\n\n${safeMatch.svgDiagram}`
          : safeMatch.socraticResponse;

        const validated = validateAndCorrectTutorResponse(verifiedText, {
          userTurns: 1,
          studentPrompt: prompt,
        });
        return res.json({
          text: validated.cleanText,
          isVerified: true,
          safeTopic: safeMatch.title,
        });
      }

      // ۲. بررسی و ثبت سهمیه روزانه در TokenManager سمت سرور
      const profileQuota = checkAiQuota(storedProfile);
      if (!profileQuota.allowed) {
        return res.status(402).json({
          error: 'سهمیه رایگان امروز تمام شد',
          code: 'QUOTA_EXCEEDED',
        });
      }

      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, 'tutor_chat');
      if (!tmCheck.allowed) {
        return res.status(429).json({
          error: tmCheck.message || 'سهمیه درخواست‌های روزانه هوش مصنوعی شما تکمیل شده است.',
          code: 'QUOTA_EXCEEDED',
          reason: tmCheck.reason,
          remainingRequests: 0,
          dailyLimit: tmCheck.dailyLimit,
          resetAtIso: tmCheck.resetAtIso,
        });
      }

      const userId = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'anonymous';
      if (userId) {
        const rateLimit = await checkRateLimit(userId, 50);
        if (!rateLimit.success) {
          const resetTime = new Date(rateLimit.resetTime).toLocaleTimeString('fa-IR');
          return res.status(429).json({
            error: `تعداد سوالات شما در این ساعت به پایان رسیده است. لطفاً بعد از ساعت ${resetTime} مجدداً تمرین کنیم قهرمانم! 🌟`,
          });
        }
      }

      const contents: any[] = [];
      if (Array.isArray(history) && history.length > 0) {
        let lastRole: string | null = null;
        history.slice(-6).forEach((msg: any) => {
          if (!msg || typeof msg.text !== 'string' || !msg.text.trim()) return;
          const role = msg.sender === 'user' ? 'user' : 'model';
          if (contents.length === 0 && role === 'model') return;
          const compactText = msg.text
            .replace(/<svg[\s\S]*?<\/svg>/gi, '[شکل آموزشی]')
            .trim()
            .slice(0, 400);
          if (!compactText) return;
          if (role !== lastRole) {
            contents.push({ role, parts: [{ text: compactText }] });
            lastRole = role;
          }
        });
      }

      if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
        contents[contents.length - 1] = { role: 'user', parts: [{ text: prompt.slice(0, 500) }] };
      } else {
        contents.push({ role: 'user', parts: [{ text: prompt.slice(0, 500) }] });
      }

      const userTurns = (Array.isArray(history) ? history.filter((m: any) => m?.sender === 'user').length : 0) + 1;
      const mergedMastery: Record<string, number> = {
        ...(clientMastery && typeof clientMastery === 'object' ? clientMastery : {}),
        ...(storedProfile?.chapterMastery || {}),
      };
      const { systemInstruction: systemInstructionWithTurn } = buildDynamicTutorSystemInstruction({
        userTurns,
        prompt,
        history: Array.isArray(history) ? history : [],
        chapterId: typeof chapterId === 'string' ? chapterId : undefined,
        chapterMastery: mergedMastery,
      });

      let responseText = '';

      try {
        responseText = await generateGeminiContentWithFallback(contents, {
          systemInstruction: systemInstructionWithTurn,
          temperature: 0.45,
          maxOutputTokens: 600,
          endpointTag: 'tutor_chat',
          identity,
        });
      } catch (err: any) {
        console.warn('[Gemini Chat Error / Quota Exhausted]:', err?.message || err);
      }

      if (responseText && responseText.trim()) {
        if (storedProfile) {
          const updatedStored = consumeAiQuota(storedProfile);
          await userStore
            .saveProfile({ ...storedProfile, ...updatedStored, updatedAt: new Date().toISOString() })
            .catch(() => {});
        }
        const validated = validateAndCorrectTutorResponse(responseText, {
          userTurns,
          studentPrompt: prompt,
        });
        return res.json({
          text: validated.cleanText,
          corrected: validated.corrected,
          issuesCount: validated.issues.length,
          remainingRequests: tmCheck.remainingRequests,
          dailyLimit: tmCheck.dailyLimit,
        });
      }

      if (process.env.GROQ_API_KEY) {
        try {
          const groqText = await generateGroqContent(
            contents,
            systemInstructionWithTurn,
            450,
            identity,
            'tutor_chat'
          );
          if (groqText && groqText.trim()) {
            if (storedProfile) {
              const updatedStored = consumeAiQuota(storedProfile);
              await userStore
                .saveProfile({ ...storedProfile, ...updatedStored, updatedAt: new Date().toISOString() })
                .catch(() => {});
            }
            const validated = validateAndCorrectTutorResponse(groqText, {
              userTurns,
              studentPrompt: prompt,
            });
            return res.json({
              text: validated.cleanText,
              provider: 'groq',
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit,
            });
          }
        } catch (groqErr: any) {
          console.warn('[Groq Chat Error]:', groqErr?.message || groqErr);
        }
      }

      if (process.env.DEEPSEEK_API_KEY) {
        try {
          const dsText = await callDeepSeekChat(
            systemInstructionWithTurn,
            contents,
            prompt,
            identity,
            'tutor_chat'
          );
          if (dsText && dsText.trim()) {
            if (storedProfile) {
              const updatedStored = consumeAiQuota(storedProfile);
              await userStore
                .saveProfile({ ...storedProfile, ...updatedStored, updatedAt: new Date().toISOString() })
                .catch(() => {});
            }
            const validated = validateAndCorrectTutorResponse(dsText, {
              userTurns,
              studentPrompt: prompt,
            });
            return res.json({
              text: validated.cleanText,
              provider: 'deepseek',
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit,
            });
          }
        } catch (dsErr: any) {
          console.warn('[DeepSeek Chat Error]:', dsErr?.message || dsErr);
        }
      }

      const fallbackMessage = `سلام قهرمان! استاد دانا در این لحظه ترافیک سنگینی از سوالات بچه‌ها رو داره و تارهای صوتی‌اش کمی خسته شده! 🦉☕\n\nاما ریاضی سوم دبستان هیچ‌وقت متوقف نمیشه! برای سوال جالب تو: «${prompt}»، یادت باشه که توی حل مسئله‌های ریاضی همیشه اول باید داده‌ها رو جدا کنیم و قدم‌به‌قدم پیش بریم. دوست داری کدوم بخش از این مسئله رو با کمک جدول ارزش مکانی یا رسم شکل حل کنیم؟ ✨`;
      const quotaValidated = validateAndCorrectTutorResponse(fallbackMessage);
      return res.json({
        text: quotaValidated.cleanText,
        isQuotaFallback: true,
      });
    } catch (criticalErr: any) {
      console.error('[Critical Tutor Chat Exception]:', criticalErr);
      const safeFallback = generateFallbackTutorResponse(prompt);
      const validatedFallback = validateAndCorrectTutorResponse(safeFallback);
      return res.json({ text: validatedFallback.cleanText, isFallback: true });
    }
  });

  // 2. Solve Image Math Problem API (OCR & Step-by-Step)
  router.post(['/api/tutor/solve-image', '/tutor/solve-image', '/solve-image'], async (req, res) => {
    try {
      const { imageBase64, mimeType = 'image/png', userQuestion = '' } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'تصویر ارسال نشده است.' });
      }
      if (imageBase64.length > 5_000_000) {
        return res.status(413).json({ error: 'حجم تصویر ارسالی بیش از حد مجاز (حداکثر ۳.۵ مگابایت) است.' });
      }

      const { cleanBase64, mimeType: extractedMime } = parseBase64Image(imageBase64, mimeType);
      const allowedImageMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
      if (!allowedImageMimes.has(extractedMime.toLowerCase())) {
        return res.status(400).json({ error: 'فرمت تصویر پشتیبانی نمی‌شود. لطفاً عکس PNG، JPG یا WEBP ارسال کنید.' });
      }

      const identity = tokenManager.resolveIdentity(req);
      const ocrRate = await checkRateLimit(identity.primaryKey, 20, 3600, 'rl_ocr');
      if (!ocrRate.success) {
        return res.status(429).json({
          error: 'تعداد اسکن عکس در این ساعت به حد مجاز رسیده است. لطفاً کمی بعد دوباره تلاش کنید.',
          code: 'RATE_LIMIT_EXCEEDED',
        });
      }

      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, 'solve_image');
      if (!tmCheck.allowed) {
        return res.status(429).json({
          error: tmCheck.message || 'سهمیه روزانه پردازش تصویر شما به پایان رسیده است. لطفاً فردا دوباره امتحان کنید.',
          code: 'QUOTA_EXCEEDED',
          reason: tmCheck.reason,
          remainingRequests: 0,
          dailyLimit: tmCheck.dailyLimit,
          resetAtIso: tmCheck.resetAtIso,
        });
      }

      const promptText = `این تصویر تمرین ریاضی سوم دبستان را تحلیل کن و قدم‌به‌گام حلش کن.${
        userQuestion ? ` یادداشت دانش‌آموز: ${String(userQuestion).slice(0, 200)}` : ''
      }`;

      let responseText = '';
      try {
        responseText = await generateGeminiContentWithFallback(
          [
            {
              role: 'user',
              parts: [
                { inlineData: { data: cleanBase64, mimeType: extractedMime } },
                { text: promptText },
              ],
            },
          ],
          {
            systemInstruction: IMAGE_SOLVER_SYSTEM_INSTRUCTION,
            temperature: 0.35,
            maxOutputTokens: 700,
            endpointTag: 'solve_image',
            identity,
          }
        );
      } catch (err: any) {
        if (err?.message === 'GEMINI_API_KEY_MISSING') {
          throw err;
        }
      }

      if (responseText) {
        if (storedProfile) {
          const updatedStored = consumeAiQuota(storedProfile);
          await userStore
            .saveProfile({ ...storedProfile, ...updatedStored, updatedAt: new Date().toISOString() })
            .catch(() => {});
        }
        return res.json({
          explanation: responseText,
          remainingRequests: tmCheck.remainingRequests,
          dailyLimit: tmCheck.dailyLimit,
        });
      }

      throw new Error('امکان تحلیل تصویر با مدل‌های هوش مصنوعی وجود نداشت.');
    } catch (err: any) {
      console.warn('[Image Solver Quota/Error Fallback]:', err?.message || err);
      if (err?.message === 'GEMINI_API_KEY_MISSING') {
        return res.status(500).json({
          error: 'کلید API تنظیم نشده است. لطفاً در تنظیمات محیطی متغیر GEMINI_API_KEY را تنظیم کنید.',
        });
      }
      return res.json({
        explanation: `تصویر تمرین شما دریافت شد! 📸🦉\n\nاز آنجا که در این لحظه ترافیک پردازش تصویر بالاست، استاد دانا پیشنهاد می‌کند ابتدا به سوالات تمرین نگاهی بیندازید. برای حل این تمرین، کافی است اعداد را یادداشت کنید و قدم‌به‌قدم با کمک روش کتاب درسی حلش کنید. دوست داری در کدام بخش بیشتر راهنمایی‌ات کنم؟ ✨`,
        isQuotaFallback: true,
      });
    }
  });

  // 3. Generate Custom Quiz Questions API
  router.post(['/api/tutor/generate-quiz', '/tutor/generate-quiz', '/generate-quiz'], async (req, res) => {
    const { chapterId = 'patterns', chapterTitle, difficulty = 'medium', count = 3 } = req.body;
    const safeCount = Math.min(5, Math.max(1, Number(count) || 3));

    try {
      const identity = tokenManager.resolveIdentity(req);
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, 'generate_quiz');

      if (!tmCheck.allowed) {
        const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
        const questions = [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, safeCount);
        return res.json({ questions, fallback: true, quotaLimited: true });
      }

      let responseText = '';
      const prompt = `${safeCount} سوال چهارگزینه‌ای ریاضی سوم دبستان فصل «${chapterTitle || chapterId}» سطح «${difficulty}» بساز.`;

      try {
        responseText = await generateGeminiContentWithFallback(prompt, {
          systemInstruction: COMPACT_QUESTION_SYSTEM_PROMPT,
          maxOutputTokens: 1000,
          endpointTag: 'generate_quiz',
          identity,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            description: 'فهرستی از سوالات چهارگزینه‌ای ریاضی سوم دبستان',
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING, description: 'متن سوال با اعداد فارسی و واضح' },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '4 گزینه برای پاسخ',
                },
                correctAnswerIndex: { type: Type.INTEGER, description: 'اندیس گزینه صحیح از 0 تا 3' },
                explanation: { type: Type.STRING, description: 'توضیح کوتاه پاسخ' },
                hint: { type: Type.STRING, description: 'یک راهنمایی کوتاه' },
              },
              required: ['question', 'options', 'correctAnswerIndex', 'explanation', 'hint'],
            },
          },
        });
      } catch {
        // Graceful fallback below
      }

      if (responseText) {
        try {
          const quizData = JSON.parse(responseText);
          if (Array.isArray(quizData) && quizData.length > 0) {
            return res.json({ questions: quizData });
          }
        } catch {
          console.warn('Quiz JSON parse failed, falling back to curriculum bank');
        }
      }

      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
      const questions = [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, count);
      return res.json({ questions, fallback: true });
    } catch {
      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
      return res.json({ questions: fallbackList.slice(0, count), fallback: true });
    }
  });

  // 4. Cached Daily Math Tip Engine
  router.get(['/api/tutor/daily-tip', '/tutor/daily-tip', '/daily-tip'], async (req, res) => {
    const forceRefresh = req.query.refresh === 'true';
    const todayDateStr = new Date().toISOString().split('T')[0];

    if (!forceRefresh && dailyTipCache && dailyTipCache.date === todayDateStr && dailyTipCache.tip) {
      tokenManager.recordCacheHitSaved('daily_tip');
      return res.json({ tip: dailyTipCache.tip, cached: true, date: todayDateStr });
    }

    if (
      forceRefresh &&
      dailyTipCache &&
      dailyTipCache.tip &&
      Date.now() - dailyTipCache.lastAiAt < DAILY_TIP_AI_COOLDOWN_MS
    ) {
      tokenManager.recordCacheHitSaved('daily_tip');
      return res.json({ tip: dailyTipCache.tip, cached: true, cooldown: true, date: todayDateStr });
    }

    const fallbacks = [
      'راز جدول ضرب ۹: انگشتان دو دستت رو باز کن! برای ضرب در ۳، انگشت سوم رو خم کن؛ ۲ تا سمت چپ و ۷ تا سمت راست یعنی ۲۷! ✋✨',
      'نکته تند و تیز: برای به دست آوردن محیط هر شکلی، کافیه مثل یک مورچه دور تا دور ضلع‌هاش راه بری و همشون رو با هم جمع کنی! 🐜📏',
      'یادت باشه در کسرها، عدد پایینی (مخرج) همیشه میگه کیک یا پیتزامون به چند تا تیکه مساوی بریده شده! 🍕🍰',
      'ترفند جالب ساعت بعدازظهر: هر وقت خواستی بدونی ساعت ۳ بعدازظهر در سیستم ۲۴ ساعته چند میشه، کافیه با ۱۲ جمعش کنی (۳ + ۱۲ = ۱۵)! ⏰☀️',
      'عدد ۴ رقمی از ۴ تا خونه تشکیل شده: یکی، ده‌تایی، صدتایی و هزارتایی! هر ۱۰ تا صدتایی یک هزارتایی میسازه! 🏛️🔢',
    ];

    try {
      const identity = tokenManager.resolveIdentity(req);
      const budgetAvailable = await tokenManager.isGlobalBudgetAvailable();
      if (!budgetAvailable) {
        const randomTip = fallbacks[Math.floor(Math.random() * fallbacks.length)];
        dailyTipCache = { date: todayDateStr, tip: randomTip, lastAiAt: Date.now() };
        return res.json({ tip: randomTip, cached: false, fallback: true, date: todayDateStr });
      }

      const prompt = 'یک نکته ریاضی جالب و بسیار کوتاه برای دانش‌آموز کلاس سوم دبستان بنویس.';
      let responseText = '';
      try {
        responseText = await generateGeminiContentWithFallback(prompt, {
          systemInstruction: DAILY_TIP_SYSTEM_INSTRUCTION,
          temperature: 0.7,
          maxOutputTokens: 180,
          endpointTag: 'daily_tip',
          identity,
        });
      } catch {
        // Handled by fallback list
      }

      if (responseText) {
        dailyTipCache = { date: todayDateStr, tip: responseText.trim(), lastAiAt: Date.now() };
        return res.json({ tip: responseText.trim(), cached: false, date: todayDateStr });
      }

      const randomTip = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      dailyTipCache = { date: todayDateStr, tip: randomTip, lastAiAt: Date.now() };
      return res.json({ tip: randomTip, cached: false, fallback: true, date: todayDateStr });
    } catch {
      const randomTip = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      return res.json({ tip: randomTip, cached: false, fallback: true, date: todayDateStr });
    }
  });

  return router;
}
