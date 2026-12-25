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
import { getTehranDateKey } from '../../utils/tehranDate';
import {
  generateGeminiContentWithFallback,
  callDeepSeekChat,
  generateGroqContent,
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
    let identity = tokenManager.resolveIdentity(req);
    let quotaReserved = false;

    try {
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

      // ۲. ابتدا محدودیت سرعت (Rate Limit) بر اساس کلید امن هویت/IP
      const rateLimit = await checkRateLimit(identity.primaryKey, 50, 3600, 'rl_tutor_chat');
      if (!rateLimit.success) {
        const resetTime = new Date(rateLimit.resetTime).toLocaleTimeString('fa-IR');
        return res.status(429).json({
          error: `تعداد سوالات شما در این ساعت به پایان رسیده است. لطفاً بعد از ساعت ${resetTime} مجدداً تمرین کنیم قهرمانم! 🌟`,
        });
      }

      // ۳. بررسی و ثبت سهمیه روزانه در TokenManager سمت سرور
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

      quotaReserved = true;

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

      const persistAndReturnQuota = async () => {
        if (!storedProfile) return undefined;
        const updatedStored = consumeAiQuota(storedProfile);
        await userStore
          .saveProfile({ ...storedProfile, ...updatedStored, updatedAt: new Date().toISOString() })
          .catch(() => {});
        return updatedStored.subscription;
      };

      if (responseText && responseText.trim()) {
        const subscription = await persistAndReturnQuota();
        quotaReserved = false;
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
          ...(subscription ? { subscription } : {}),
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
            const subscription = await persistAndReturnQuota();
            quotaReserved = false;
            const validated = validateAndCorrectTutorResponse(groqText, {
              userTurns,
              studentPrompt: prompt,
            });
            return res.json({
              text: validated.cleanText,
              provider: 'groq',
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit,
              ...(subscription ? { subscription } : {}),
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
            const subscription = await persistAndReturnQuota();
            quotaReserved = false;
            const validated = validateAndCorrectTutorResponse(dsText, {
              userTurns,
              studentPrompt: prompt,
            });
            return res.json({
              text: validated.cleanText,
              provider: 'deepseek',
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit,
              ...(subscription ? { subscription } : {}),
            });
          }
        } catch (dsErr: any) {
          console.warn('[DeepSeek Chat Error]:', dsErr?.message || dsErr);
        }
      }

      if (quotaReserved) {
        await tokenManager.refundRequest(identity, 'tutor_chat').catch(() => {});
        quotaReserved = false;
      }

      const fallbackMessage = `سلام قهرمان! استاد دانا در این لحظه ترافیک سنگینی از سوالات بچه‌ها رو داره و تارهای صوتی‌اش کمی خسته شده! 🦉☕\n\nاما ریاضی سوم دبستان هیچ‌وقت متوقف نمیشه! برای سوال جالب تو: «${prompt}»، یادت باشه که توی حل مسئله‌های ریاضی همیشه اول باید داده‌ها رو جدا کنیم و قدم‌به‌قدم پیش بریم. دوست داری کدوم بخش از این مسئله رو با کمک جدول ارزش مکانی یا رسم شکل حل کنیم؟ ✨`;
      const quotaValidated = validateAndCorrectTutorResponse(fallbackMessage);
      return res.json({
        text: quotaValidated.cleanText,
        isQuotaFallback: true,
        refunded: true,
      });
    } catch (criticalErr: any) {
      if (quotaReserved) {
        await tokenManager.refundRequest(identity, 'tutor_chat').catch(() => {});
      }
      console.error('[Critical Tutor Chat Exception]:', criticalErr);
      const safeFallback = generateFallbackTutorResponse(prompt);
      const validatedFallback = validateAndCorrectTutorResponse(safeFallback);
      return res.json({ text: validatedFallback.cleanText, isFallback: true, refunded: quotaReserved });
    }
  });

  // 2. Generate Custom Quiz Questions API
  router.post(['/api/tutor/generate-quiz', '/tutor/generate-quiz', '/generate-quiz'], async (req, res) => {
    const { chapterId = 'patterns', chapterTitle, difficulty = 'medium', count = 3 } = req.body || {};
    const safeCount = Math.min(5, Math.max(1, Number(count) || 3));
    const identity = tokenManager.resolveIdentity(req);
    let quotaReserved = false;

    try {
      const rateLimit = await checkRateLimit(identity.primaryKey, 30, 3600, 'rl_generate_quiz');
      if (!rateLimit.success) {
        const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
        return res.json({
          questions: [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, safeCount),
          fallback: true,
          rateLimited: true,
        });
      }

      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, 'generate_quiz');

      if (!tmCheck.allowed) {
        const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
        const questions = [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, safeCount);
        return res.json({ questions, fallback: true, quotaLimited: true });
      }
      quotaReserved = true;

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
            quotaReserved = false;
            return res.json({ questions: quizData });
          }
        } catch {
          console.warn('Quiz JSON parse failed, falling back to curriculum bank');
        }
      }

      if (quotaReserved) {
        await tokenManager.refundRequest(identity, 'generate_quiz').catch(() => {});
        quotaReserved = false;
      }

      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
      const questions = [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, safeCount);
      return res.json({ questions, fallback: true, refunded: true });
    } catch {
      if (quotaReserved) {
        await tokenManager.refundRequest(identity, 'generate_quiz').catch(() => {});
      }
      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES['patterns'] || [];
      return res.json({ questions: fallbackList.slice(0, safeCount), fallback: true });
    }
  });

  // 4. Cached Daily Math Tip Engine
  router.get(['/api/tutor/daily-tip', '/tutor/daily-tip', '/daily-tip'], async (req, res) => {
    const forceRefresh = req.query.refresh === 'true';
    const todayDateStr = getTehranDateKey();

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
