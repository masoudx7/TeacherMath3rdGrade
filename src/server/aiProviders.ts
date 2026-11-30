import { GoogleGenAI } from '@google/genai';
import {
  tokenManager,
  ResolvedIdentity,
  AiEndpointTag,
} from '../services/tokenManager';
import {
  questionBankService,
  COMPACT_QUESTION_SYSTEM_PROMPT,
} from '../services/questionBankService';

// High-availability Gemini Models Hierarchy (Tuned for Persian 3rd grade math reasoning & OCR)
export const PRIMARY_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
];

export const IMAGE_SOLVER_SYSTEM_INSTRUCTION =
  'تو «استاد دانا» معلم ریاضی سوم دبستان ایران هستی. تصویر تمرین را با دقت بخوان، گام‌به‌گام با زبان ساده و ارقام فارسی (۰-۹) حل کن، جواب نهایی را مشخص کن و یک سوال تمرینی مشابه کوتاه بده.';

export const DAILY_TIP_SYSTEM_INSTRUCTION =
  'معلم شاد ریاضی سوم دبستان ایران؛ فقط یک نکته کوتاه ۲ جمله‌ای با ایموجی و ارقام فارسی بنویس.';

export function parseBase64Image(dataUrl: string, defaultMime = 'image/png') {
  let cleanBase64 = dataUrl ? dataUrl.trim() : '';
  let mimeType = defaultMime;

  if (cleanBase64.includes(';base64,')) {
    const parts = cleanBase64.split(';base64,');
    const headerMatch = parts[0].match(/data:(.*?)$/);
    if (headerMatch && headerMatch[1]) {
      mimeType = headerMatch[1];
    }
    cleanBase64 = parts[1];
  } else if (cleanBase64.includes(',')) {
    const parts = cleanBase64.split(',');
    cleanBase64 = parts[1];
  }

  cleanBase64 = cleanBase64.replace(/\s/g, '');
  return { cleanBase64, mimeType };
}

export function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateGeminiContentWithFallback(
  contents: any,
  options: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
    responseSchema?: any;
    models?: string[];
    endpointTag?: AiEndpointTag;
    identity?: ResolvedIdentity | null;
  } = {}
): Promise<string> {
  const client = getAIClient();
  const models = options.models || PRIMARY_MODELS;
  let lastError: any = null;

  for (const modelName of models) {
    try {
      const config: any = {};
      if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
      if (options.temperature !== undefined) config.temperature = options.temperature;
      if (options.maxOutputTokens !== undefined) config.maxOutputTokens = options.maxOutputTokens;
      if (options.responseMimeType) config.responseMimeType = options.responseMimeType;
      if (options.responseSchema) config.responseSchema = options.responseSchema;

      const response = await client.models.generateContent({
        model: modelName,
        contents,
        config: Object.keys(config).length > 0 ? config : undefined,
      });

      if (response && response.text) {
        const meta = (response as any).usageMetadata;
        await tokenManager.recordUsage({
          identity: options.identity,
          provider: 'gemini',
          model: modelName,
          endpoint: options.endpointTag || 'general',
          promptTokens: meta?.promptTokenCount,
          outputTokens: meta?.candidatesTokenCount,
          totalTokens: meta?.totalTokenCount,
        });
        return response.text;
      }
    } catch (err: any) {
      lastError = err;
      const isCapacityError =
        err?.message?.includes('503') ||
        err?.message?.includes('UNAVAILABLE') ||
        err?.message?.includes('high demand') ||
        err?.message?.includes('429') ||
        err?.message?.includes('RESOURCE_EXHAUSTED');

      console.log(
        `[Gemini Fallback] Model ${modelName} returned status (${err?.status || err?.code || 'error'}). Proceeding to next model...`
      );

      if (isCapacityError) {
        const attemptIndex = models.indexOf(modelName);
        const backoffMs = Math.min(
          1200,
          Math.floor(Math.pow(1.8, Math.min(attemptIndex, 3)) * 180 + Math.random() * 120)
        );
        await new Promise((res) => setTimeout(res, backoffMs));
      }
    }
  }

  throw lastError || new Error('امکان پاسخگویی از طریق مدل‌های هوش مصنوعی وجود نداشت.');
}

export async function callDeepSeekChat(
  systemInstruction: string,
  messages: any[],
  userPrompt: string,
  identity?: ResolvedIdentity | null,
  endpointTag: AiEndpointTag = 'general'
): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error('DEEPSEEK_API_KEY تنظیم نشده است.');

  const formattedMessages: any[] = [{ role: 'system', content: systemInstruction }];

  if (Array.isArray(messages)) {
    messages.forEach((m) => {
      if (m && m.parts && m.parts[0]?.text) {
        formattedMessages.push({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.parts[0].text,
        });
      }
    });
  }

  const lastMsg = formattedMessages[formattedMessages.length - 1];
  if (!lastMsg || lastMsg.role !== 'user' || lastMsg.content !== userPrompt) {
    formattedMessages.push({ role: 'user', content: userPrompt });
  }

  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: formattedMessages,
      max_tokens: 600,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`خطای سرویس دیپ‌سیک (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  await tokenManager.recordUsage({
    identity,
    provider: 'deepseek',
    model: 'deepseek-chat',
    endpoint: endpointTag,
    promptTokens: data?.usage?.prompt_tokens,
    outputTokens: data?.usage?.completion_tokens,
    totalTokens: data?.usage?.total_tokens,
  });
  return data.choices?.[0]?.message?.content || 'پاسخی از دیپ‌سیک دریافت نشد.';
}

export async function generateGroqContent(
  prompt: string | any[],
  systemInstruction?: string,
  maxTokens: number = 450,
  identity?: ResolvedIdentity | null,
  endpointTag: AiEndpointTag = 'general'
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY تنظیم نشده است.');

  const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
  const formattedMessages: any[] = [];

  if (systemInstruction) {
    formattedMessages.push({ role: 'system', content: systemInstruction });
  }

  if (Array.isArray(prompt)) {
    prompt.forEach((m) => {
      if (m && m.parts && m.parts[0]?.text) {
        formattedMessages.push({
          role: m.role === 'user' ? 'user' : 'assistant',
          content: m.parts[0].text,
        });
      } else if (m && m.role && m.content) {
        formattedMessages.push(m);
      }
    });
  } else if (typeof prompt === 'string') {
    formattedMessages.push({ role: 'user', content: prompt });
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      max_tokens: maxTokens,
      temperature: 0.6,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`خطای سرویس Groq (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('پاسخ معتبری از Groq دریافت نشد.');
  }
  await tokenManager.recordUsage({
    identity,
    provider: 'groq',
    model,
    endpoint: endpointTag,
    promptTokens: data?.usage?.prompt_tokens,
    outputTokens: data?.usage?.completion_tokens,
    totalTokens: data?.usage?.total_tokens,
  });
  return content;
}

export async function generateAndPersistQuestionBatch(
  chapterId: any,
  difficulty: any,
  existingTitles: string[] = [],
  count: number = 5,
  useDeterministicOnly: boolean = false,
  identity?: ResolvedIdentity | null
) {
  let rawResponse = '';

  if (!useDeterministicOnly) {
    const promptText = questionBankService.buildPromptForBatch(
      chapterId,
      difficulty,
      existingTitles,
      count
    );

    try {
      rawResponse = await generateGeminiContentWithFallback(promptText, {
        systemInstruction: COMPACT_QUESTION_SYSTEM_PROMPT,
        temperature: 0.7,
        maxOutputTokens: 1100,
        responseMimeType: 'application/json',
        endpointTag: 'question_bank',
        identity,
      });
    } catch (genErr: any) {
      console.warn('[Question Gen] Gemini call error, trying Groq fallback:', genErr?.message);
    }

    if (!rawResponse && process.env.GROQ_API_KEY) {
      try {
        rawResponse = await generateGroqContent(
          promptText,
          COMPACT_QUESTION_SYSTEM_PROMPT,
          1200,
          identity,
          'question_bank'
        );
      } catch (groqErr: any) {
        console.warn('[Question Gen] Groq fallback error:', groqErr?.message);
      }
    }

    if (!rawResponse && process.env.DEEPSEEK_API_KEY) {
      try {
        rawResponse = await callDeepSeekChat(
          COMPACT_QUESTION_SYSTEM_PROMPT,
          [],
          promptText,
          identity,
          'question_bank'
        );
      } catch (dsErr: any) {
        console.warn('[Question Gen] DeepSeek fallback error:', dsErr?.message);
      }
    }
  } else {
    tokenManager.recordCacheHitSaved('question_bank');
  }

  let parsedArray: any[] = [];
  if (rawResponse) {
    try {
      const noThink = rawResponse.replace(/<think>[\s\S]*?<\/think>/gi, '');
      const cleanJson = noThink.replace(/```json/gi, '').replace(/```/g, '').trim();
      const arrayMatch = cleanJson.match(/\[[\s\S]*\]/);
      const jsonToParse = arrayMatch ? arrayMatch[0] : cleanJson;
      const parsed = JSON.parse(jsonToParse);
      if (Array.isArray(parsed)) {
        parsedArray = parsed;
      } else if (parsed && typeof parsed === 'object') {
        parsedArray = parsed.questions || [parsed];
      }
    } catch (parseErr: any) {
      console.warn(
        '[Question Gen] AI JSON parse failed, using deterministic curriculum generator:',
        parseErr?.message
      );
    }
  }

  let saved = await questionBankService.saveNewQuestions(chapterId, difficulty, parsedArray);

  if (saved.length === 0) {
    const deterministic = questionBankService.generateDeterministicBatch(
      chapterId,
      difficulty,
      count
    );
    saved = await questionBankService.saveNewQuestions(chapterId, difficulty, deterministic);
  }

  const stats = await questionBankService.getStats();
  return { saved, stats };
}
